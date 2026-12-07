import FactoryProduction from "@app/production/FactoryProduction";
import ConverterProduction from "@app/production/ConverterProduction";
import type Producer from "@app/production/Producer";
import type { ProductionWorld } from "@app/production/Producer";
import type { ProductionInfo, ProductionOrderKey } from "@app/production/ProductionOrder";
import type Building from "@app/buildings/Building";
import type { BuildingType } from "@app/buildings/BuildingType";

type ProducerCreator = (building: Building, world: ProductionWorld) => Producer;

const CREATORS: Partial<Record<BuildingType, ProducerCreator>> = {
  factory: (building, world) => new FactoryProduction(building, world),
  converter: (building, world) => new ConverterProduction(building, world),
};

/**
 * Держит по одному производителю на активное здание и тикает их вместе с миром.
 *
 * Производитель заводится один раз на здание, поэтому повторная синхронизация не
 * теряет программу. Карточка производства читает снимок отсюда, а логистика —
 * список источников предложения: только активные здания.
 */
export default class ProductionManager {
  private world: ProductionWorld;

  private producers: Map<Building, Producer>;

  public constructor(world: ProductionWorld) {
    this.world = world;
    this.producers = new Map<Building, Producer>();
  }

  public syncActive(buildings: Building[]): void {
    buildings
      .filter((building) => building.getState() === "active")
      .forEach((building) => this.register(building));
  }

  private register(building: Building): void {
    if (!this.producers.has(building)) {
      this.placeProducer(building);
    }
  }

  private placeProducer(building: Building): void {
    const creator = CREATORS[building.getType()];

    if (creator) {
      this.producers.set(building, creator(building, this.world));
    }
  }

  public update(elapsedMs: number): void {
    this.tickables().forEach((producer) => producer.update(elapsedMs));
  }

  public addOrder(building: Building, key: ProductionOrderKey): boolean {
    const producer = this.producers.get(building);

    return producer instanceof FactoryProduction ? producer.addOrder(key) : false;
  }

  public getInfo(building: Building): ProductionInfo | null {
    const producer = this.producers.get(building);

    return producer ? producer.getInfo() : null;
  }

  public getProgramKeys(building: Building): ProductionOrderKey[] {
    const producer = this.producers.get(building);

    return producer instanceof FactoryProduction ? producer.getProgramKeys() : [];
  }

  public forget(building: Building): void {
    this.producers.delete(building);
  }

  public getSupplies(): Producer[] {
    return this.tickables().filter((producer) => producer.isActive());
  }

  private tickables(): Producer[] {
    return [...this.producers.values()];
  }
}
