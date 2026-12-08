import gameConfig from "@app/config/gameConfig";
import type { PlanningWorld } from "@app/ai/PlanningWorld";
import type { PlannerNeed } from "@app/ai/PlannerNeed";
import type { ProductionOrderKey } from "@app/production/ProductionOrder";
import type Building from "@app/buildings/Building";

const FACTORY_TYPE = "factory";
const ACTIVE_STATE = "active";

/**
 * Юниты под нагрузку.
 *
 * Активному заводу планировщик заказывает строителя, когда свободных строителей
 * меньше `planner.freeBuildersMinimum`, и грузовика, когда невыполненных заявок
 * больше, чем свободных грузовиков. Заказ не выходит за лимит юнитов поселения.
 */
export default class WorkforceNeed implements PlannerNeed {
  private world: PlanningWorld;

  public constructor(world: PlanningWorld) {
    this.world = world;
  }

  public plan(): boolean {
    const factory = this.activeFactory();

    return factory !== null && this.planOrder(factory);
  }

  private planOrder(factory: Building): boolean {
    return this.world.canSpawnUnit() && this.orderSomething(factory);
  }

  private orderSomething(factory: Building): boolean {
    return this.planBuilder(factory) || this.planTruck(factory);
  }

  private planBuilder(factory: Building): boolean {
    return this.freeBuilders() < gameConfig.planner.freeBuildersMinimum && this.order(factory, "builder");
  }

  private planTruck(factory: Building): boolean {
    return this.world.getPendingRequests() > this.freeTrucks() && this.order(factory, "truck");
  }

  private order(factory: Building, key: ProductionOrderKey): boolean {
    return this.world.getFactoryProgram(factory).includes(key)
      ? false
      : this.world.addProductionOrder(factory, key);
  }

  private freeBuilders(): number {
    return this.world.getBuilders().filter((builder) => !builder.isBusy()).length;
  }

  private freeTrucks(): number {
    return this.world.getTrucks().filter((truck) => !truck.isBusy()).length;
  }

  private activeFactory(): Building | null {
    return (
      this.world
        .getBuildings()
        .find(
          (building) => building.getType() === FACTORY_TYPE && building.getState() === ACTIVE_STATE
        ) ?? null
    );
  }
}
