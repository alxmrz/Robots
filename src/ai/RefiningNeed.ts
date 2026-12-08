import gameConfig from "@app/config/gameConfig";
import type { PlanningWorld } from "@app/ai/PlanningWorld";
import type { PlannerNeed } from "@app/ai/PlannerNeed";
import type PlannerPlacement from "@app/ai/PlannerPlacement";
import type { ProductionOrderKey } from "@app/production/ProductionOrder";
import type Building from "@app/buildings/Building";
import type { BuildingType } from "@app/buildings/BuildingType";
import type { ResourceType } from "@app/economy/ResourceType";

const FACTORY_TYPE: BuildingType = "factory";
const CONVERTER_TYPE: BuildingType = "converter";
const ACTIVE_STATE = "active";
const DESTROYED_STATE = "destroyed";

/**
 * Переработка открывается сырьём и потребностями поселения.
 *
 * Завод ставится, если его нет и на складах есть руда; преобразователь — если
 * есть уран, а топлива меньше порога. Активному заводу потребность добирает
 * программу заказами стали и провода по порогам: без ключей, которые уже стоят,
 * и не сверх `planner.programLimit`. Заказы юнитов раздаёт `WorkforceNeed`.
 */
export default class RefiningNeed implements PlannerNeed {
  private world: PlanningWorld;

  private placement: PlannerPlacement;

  public constructor(world: PlanningWorld, placement: PlannerPlacement) {
    this.world = world;
    this.placement = placement;
  }

  public plan(): boolean {
    return this.planFactory() || this.planConverterOrProgram();
  }

  private planConverterOrProgram(): boolean {
    return this.planConverter() || this.planProgram();
  }

  private planFactory(): boolean {
    return this.factoryWanted() && this.place(FACTORY_TYPE);
  }

  private factoryWanted(): boolean {
    return !this.hasBuilding(FACTORY_TYPE) && this.hasOre();
  }

  private planConverter(): boolean {
    if (!this.needsConverter()) {
      return false;
    }

    return this.place(CONVERTER_TYPE);
  }

  private needsConverter(): boolean {
    return !this.hasBuilding(CONVERTER_TYPE) && this.hasConverterInputs();
  }

  private hasConverterInputs(): boolean {
    return this.hasUranium() && this.needsFuel();
  }

  private planProgram(): boolean {
    const factory = this.activeFactory();

    return factory !== null && this.enqueueOrder(factory);
  }

  private enqueueOrder(factory: Building): boolean {
    const key = this.missingOrder(factory);

    return key !== null && this.world.addProductionOrder(factory, key);
  }

  private missingOrder(factory: Building): ProductionOrderKey | null {
    const keys = this.world.getFactoryProgram(factory);

    return this.programFull(factory) ? null : this.firstMissing(keys);
  }

  private firstMissing(keys: ProductionOrderKey[]): ProductionOrderKey | null {
    return this.wantedOrders().find((key) => !keys.includes(key)) ?? null;
  }

  private wantedOrders(): ProductionOrderKey[] {
    return [...this.recipeOrders()];
  }

  private recipeOrders(): ProductionOrderKey[] {
    return [...this.steelOrders(), ...this.wireOrders()];
  }

  private steelOrders(): ProductionOrderKey[] {
    return this.needsSteel() ? ["steel"] : [];
  }

  private wireOrders(): ProductionOrderKey[] {
    return this.needsWire() ? ["wire"] : [];
  }

  private needsSteel(): boolean {
    return this.isBelowThreshold("steel") && this.hasAny("iron_ore");
  }

  private needsWire(): boolean {
    return this.isBelowThreshold("wire") && this.hasAny("copper_ore");
  }

  private needsFuel(): boolean {
    return this.isBelowThreshold("fuel");
  }

  private programFull(factory: Building): boolean {
    return this.world.getFactoryProgram(factory).length >= gameConfig.planner.programLimit;
  }

  private hasBuilding(type: BuildingType): boolean {
    return this.world
      .getBuildings()
      .some((building) => building.getType() === type && building.getState() !== DESTROYED_STATE);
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

  private hasOre(): boolean {
    return this.hasAny("iron_ore") || this.hasAny("copper_ore");
  }

  private hasUranium(): boolean {
    return this.hasAny("uranium_ore");
  }

  private hasAny(type: ResourceType): boolean {
    return this.world.getStorageTotal(type) > 0;
  }

  private isBelowThreshold(type: ResourceType): boolean {
    return this.world.getStorageTotal(type) < gameConfig.planner.resourceThreshold;
  }

  private place(type: BuildingType): boolean {
    const spot = this.placement.freeSpot(this.world.getRegistry().get(type));

    if (!spot) {
      return false;
    }

    this.placement.place(this.world, { type, spot });

    return true;
  }
}
