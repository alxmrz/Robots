import gameConfig from "@app/config/gameConfig";
import ConstructionTask from "@app/construction/ConstructionTask";
import type { PlanningWorld } from "@app/ai/PlanningWorld";
import type { PlannerNeed } from "@app/ai/PlannerNeed";
import type PlannerPlacement from "@app/ai/PlannerPlacement";
import type { ResourceType } from "@app/economy/ResourceType";
import type Building from "@app/buildings/Building";
import type Builder from "@app/units/Builder";
import type Deposit from "@app/world/Deposit";

const MINE_TYPE = "mine";
const DESTROYED_STATE = "destroyed";
const ACTIVE_STATE = "active";

/**
 * Добыча под дефицит ресурса.
 *
 * Сначала исчерпанный рудник получает задачу демонтажа: месторождение под активным
 * рудником кончилось, и здание больше не нужно. Тип ресурса из
 * `economy.minableResources` разбирается в фиксированном порядке: если запаса на
 * складах меньше порога и тип никто не добывает, ставится рудник на свободное
 * месторождение этого типа. Исчерпанный или разрушенный рудник добычей не
 * считается, поэтому вместо него ищется новое месторождение.
 */
export default class MiningNeed implements PlannerNeed {
  private world: PlanningWorld;

  private placement: PlannerPlacement;

  public constructor(world: PlanningWorld, placement: PlannerPlacement) {
    this.world = world;
    this.placement = placement;
  }

  public plan(): boolean {
    return this.planDemolition() || this.planResourceNeeds();
  }

  private planDemolition(): boolean {
    const mine = this.depletedMine();

    return mine !== null && this.startDemolition(mine);
  }

  private startDemolition(building: Building): boolean {
    this.world.getQueue().add(ConstructionTask.forDemolish(building));

    return true;
  }

  private depletedMine(): Building | null {
    return this.world.getBuildings().find((building) => this.isDemolishable(building)) ?? null;
  }

  private isDemolishable(building: Building): boolean {
    return this.isActiveMine(building) && this.isDemolishableMine(building);
  }

  private isDemolishableMine(building: Building): boolean {
    return this.isOnEmptyDeposit(building) && !this.hasDemolishTask(building);
  }

  private isActiveMine(building: Building): boolean {
    return building.getType() === MINE_TYPE && building.getState() === ACTIVE_STATE;
  }

  private isOnEmptyDeposit(building: Building): boolean {
    return this.isDepleted(this.depositUnder(building));
  }

  private hasDemolishTask(building: Building): boolean {
    return this.hasQueuedDemolish(building) || this.hasBuilderDemolish(building);
  }

  private hasQueuedDemolish(building: Building): boolean {
    return this.world
      .getQueue()
      .list()
      .some((task) => task.getKind() === "demolish" && task.getBuilding() === building);
  }

  private hasBuilderDemolish(building: Building): boolean {
    return this.world.getBuilders().some((builder) => this.builderDemolishes(builder, building));
  }

  private builderDemolishes(builder: Builder, building: Building): boolean {
    const task = builder.getTask();

    return task !== null && this.isDemolishTaskFor(task, building);
  }

  private isDemolishTaskFor(task: ConstructionTask, building: Building): boolean {
    return task.getKind() === "demolish" && task.getBuilding() === building;
  }

  private planResourceNeeds(): boolean {
    return gameConfig.economy.minableResources.some((type) => this.planResource(type));
  }

  private planResource(type: ResourceType): boolean {
    if (this.isSupplyEnough(type)) {
      return false;
    }

    return this.placeMine(type);
  }

  private isSupplyEnough(type: ResourceType): boolean {
    return (
      this.world.getStorageTotal(type) >= gameConfig.planner.resourceThreshold ||
      this.hasWorkingMine(type)
    );
  }

  private hasWorkingMine(type: ResourceType): boolean {
    return this.world
      .getBuildings()
      .some((building) => this.isWorkingMineFor(building, type));
  }

  private isWorkingMineFor(building: Building, type: ResourceType): boolean {
    if (!this.isMine(building)) {
      return false;
    }

    return this.minesType(building, type);
  }

  private isMine(building: Building): boolean {
    return building.getType() === MINE_TYPE && building.getState() !== DESTROYED_STATE;
  }

  private minesType(building: Building, type: ResourceType): boolean {
    const deposit = this.depositUnder(building);

    return this.isDepositOf(deposit, type) && !this.isDepleted(deposit);
  }

  private depositUnder(building: Building): Deposit | null {
    return this.world.depositUnder(building);
  }

  private isDepositOf(deposit: Deposit | null, type: ResourceType): boolean {
    return deposit !== null && deposit.getResourceType() === type;
  }

  private isDepleted(deposit: Deposit | null): boolean {
    return deposit !== null && deposit.isEmpty();
  }

  private placeMine(type: ResourceType): boolean {
    const definition = this.world.getRegistry().get(MINE_TYPE);
    const spot = this.placement.depositSpot(type, definition);

    if (!spot) {
      return false;
    }

    this.placement.place(this.world, { type: MINE_TYPE, spot });

    return true;
  }
}
