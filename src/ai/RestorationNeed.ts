import ConstructionTask from "@app/construction/ConstructionTask";
import type Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import type { PlanningWorld } from "@app/ai/PlanningWorld";
import type { PlannerNeed } from "@app/ai/PlannerNeed";
import type PlannerPlacement from "@app/ai/PlannerPlacement";
import type Building from "@app/buildings/Building";
import type { BuildingType } from "@app/buildings/BuildingType";
import type Deposit from "@app/world/Deposit";
import type { ResourceType } from "@app/economy/ResourceType";

const MINE_TYPE: BuildingType = "mine";

/**
 * Ремонт повреждённого и восстановление разрушенного.
 *
 * Повреждённое активное здание без задачи ремонта получает задачу ремонта: в
 * очереди она уступает стройке. Разрушенное здание уже освободило клетки, и тип
 * ждёт в `takePendingRebuild`; планировщик ставит его заново. Рудник
 * восстанавливается только на свободное месторождение с запасом, остальные
 * здания — на свободное место. Штаб в список восстановления не попадает.
 */
export default class RestorationNeed implements PlannerNeed {
  private world: PlanningWorld;

  private placement: PlannerPlacement;

  public constructor(world: PlanningWorld, placement: PlannerPlacement) {
    this.world = world;
    this.placement = placement;
  }

  public plan(): boolean {
    return this.planRepair() || this.planRebuild();
  }

  private planRepair(): boolean {
    const damaged = this.damagedBuilding();

    if (!damaged) {
      return false;
    }

    this.world.getQueue().add(ConstructionTask.forRepair(damaged));

    return true;
  }

  private planRebuild(): boolean {
    const type = this.world.takePendingRebuild();

    if (type === null) {
      return false;
    }

    return this.placeRebuild(type);
  }

  private placeRebuild(type: BuildingType): boolean {
    const spot = this.rebuildSpot(type);

    return spot !== null && this.place(type, spot);
  }

  private rebuildSpot(type: BuildingType): Point | null {
    return this.isMine(type) ? this.depositSpot() : this.freeSpot(type);
  }

  private place(type: BuildingType, spot: Point): boolean {
    this.placement.place(this.world, { type, spot });

    return true;
  }

  private depositSpot(): Point | null {
    const resource = this.restoreResource();

    return resource ? this.spotOnDeposit(resource) : null;
  }

  private spotOnDeposit(resource: ResourceType): Point | null {
    return this.placement.depositSpot(resource, this.world.getRegistry().get(MINE_TYPE));
  }

  private freeSpot(type: BuildingType): Point | null {
    return this.placement.freeSpot(this.world.getRegistry().get(type));
  }

  private isMine(type: BuildingType): boolean {
    return type === MINE_TYPE;
  }

  private restoreResource(): ResourceType | null {
    return this.availableResource() ?? this.defaultResource();
  }

  private availableResource(): ResourceType | null {
    return (
      this.minableResources()
        .filter((resource) => this.hasDepositWithStock(resource))
        .find((resource) => this.isDeficient(resource)) ?? null
    );
  }

  private defaultResource(): ResourceType | null {
    return this.minableResources().find((resource) => this.hasDepositWithStock(resource)) ?? null;
  }

  private minableResources(): ResourceType[] {
    return gameConfig.economy.minableResources;
  }

  private hasDepositWithStock(resource: ResourceType): boolean {
    return this.world
      .getDeposits()
      .some((deposit) => this.isStocked(deposit, resource));
  }

  private isStocked(deposit: Deposit, resource: ResourceType): boolean {
    return deposit.getResourceType() === resource && deposit.getAmount() > 0;
  }

  private isDeficient(resource: ResourceType): boolean {
    return this.world.getStorageTotal(resource) < gameConfig.planner.resourceThreshold;
  }

  private damagedBuilding(): Building | null {
    return this.world.getBuildings().find((building) => this.isDamaged(building)) ?? null;
  }

  private isDamaged(building: Building): boolean {
    return this.isActiveDamaged(building) && !this.hasRepairTask(building);
  }

  private isActiveDamaged(building: Building): boolean {
    return this.isStanding(building) && this.isHurt(building);
  }

  private isStanding(building: Building): boolean {
    return building.getState() === "active" && building.getHp() > 0;
  }

  private isHurt(building: Building): boolean {
    return building.getHp() < building.getMaxHp();
  }

  private hasRepairTask(building: Building): boolean {
    return this.world
      .getQueue()
      .list()
      .some((task) => task.getKind() === "repair" && task.getBuilding() === building);
  }
}
