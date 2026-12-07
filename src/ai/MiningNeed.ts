import gameConfig from "@app/config/gameConfig";
import type { PlanningWorld } from "@app/ai/PlanningWorld";
import type { PlannerNeed } from "@app/ai/PlannerNeed";
import type PlannerPlacement from "@app/ai/PlannerPlacement";
import type { ResourceType } from "@app/economy/ResourceType";
import type Building from "@app/buildings/Building";
import type Deposit from "@app/world/Deposit";

const MINE_TYPE = "mine";
const DESTROYED_STATE = "destroyed";

/**
 * Добыча под дефицит ресурса.
 *
 * Тип ресурса из `economy.minableResources` разбирается в фиксированном порядке:
 * если запаса на складах меньше порога и тип никто не добывает, ставится рудник
 * на свободное месторождение этого типа. Исчерпанный или разрушенный рудник
 * добычей не считается, поэтому вместо него ищется новое месторождение.
 */
export default class MiningNeed implements PlannerNeed {
  private world: PlanningWorld;

  private placement: PlannerPlacement;

  public constructor(world: PlanningWorld, placement: PlannerPlacement) {
    this.world = world;
    this.placement = placement;
  }

  public plan(): boolean {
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
    return this.world.getMap().getDepositAt(building.getX(), building.getY());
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
