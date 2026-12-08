import gameConfig from "@app/config/gameConfig";
import type { PlanningWorld } from "@app/ai/PlanningWorld";
import type { PlannerNeed } from "@app/ai/PlannerNeed";
import type PlannerPlacement from "@app/ai/PlannerPlacement";
import type Building from "@app/buildings/Building";
import type { BuildingCost } from "@app/buildings/BuildingDefinition";

const WAREHOUSE_TYPE = "warehouse";
const ENDED_STATES = ["planned", "under_construction"];

/**
 * Склад по заполнению ёмкости.
 *
 * Если свободная ёмкость сети складов ниже `planner.freeCapacityRatio` от
 * суммарной, а ресурсов на смету хватает, ставится новый склад. Склад, который
 * ещё строится, повторно не ставится: ёмкость в `planned` ещё не учитывается.
 */
export default class StorageNeed implements PlannerNeed {
  private world: PlanningWorld;

  private placement: PlannerPlacement;

  public constructor(world: PlanningWorld, placement: PlannerPlacement) {
    this.world = world;
    this.placement = placement;
  }

  public plan(): boolean {
    return this.isCapacityLow() && this.readyToBuild();
  }

  private readyToBuild(): boolean {
    return this.canBuild() && this.place();
  }

  private isCapacityLow(): boolean {
    return this.world.getStorageFree() < this.world.getStorageCapacity() * gameConfig.planner.freeCapacityRatio;
  }

  private canBuild(): boolean {
    return !this.isWarehousePending() && this.world.canAfford(this.warehouseCost());
  }

  private warehouseCost(): BuildingCost {
    return this.world.getRegistry().get(WAREHOUSE_TYPE).getCost();
  }

  private isWarehousePending(): boolean {
    return this.world
      .getBuildings()
      .some((building) => this.isPendingWarehouse(building));
  }

  private isPendingWarehouse(building: Building): boolean {
    return building.getType() === WAREHOUSE_TYPE && ENDED_STATES.includes(building.getState());
  }

  private place(): boolean {
    const spot = this.placement.freeSpot(this.world.getRegistry().get(WAREHOUSE_TYPE));

    if (!spot) {
      return false;
    }

    this.placement.place(this.world, { type: WAREHOUSE_TYPE, spot });

    return true;
  }
}
