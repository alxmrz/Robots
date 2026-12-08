import ResourceStore from "@app/economy/ResourceStore";
import type { ResourceStoreInfo, ResourceStoreSnapshot } from "@app/economy/ResourceStore";
import type { ResourceType } from "@app/economy/ResourceType";
import type Building from "@app/buildings/Building";

/**
 * Набор складов поселения: каждый склад хранит свои ресурсы отдельно.
 *
 * Сеть знает только «какие здания являются складами» и «сколько чего лежит
 * в каждом». Выбор источника под заявку и приёмника по ёмкости и расстоянию
 * делает `Dispatcher`: у него есть `PathFinder` и доступ к клеткам карты.
 */
export default class WarehouseNetwork {
  private stores: Map<Building, ResourceStore>;

  public constructor() {
    this.stores = new Map<Building, ResourceStore>();
  }

  public addWarehouse(building: Building, store: ResourceStore = new ResourceStore()): ResourceStore {
    this.stores.set(building, store);

    return store;
  }

  public removeWarehouse(building: Building): void {
    this.stores.delete(building);
  }

  public getStore(building: Building): ResourceStore | null {
    return this.stores.get(building) ?? null;
  }

  public getStoreInfo(building: Building): ResourceStoreInfo | null {
    const store = this.getStore(building);

    return store ? store.getInfo() : null;
  }

  public getStores(): ResourceStore[] {
    return Array.from(this.stores.values());
  }

  public getWarehouses(): Building[] {
    return Array.from(this.stores.keys());
  }

  public getWarehouseEntries(): [Building, ResourceStore][] {
    return Array.from(this.stores.entries());
  }

  public hasStore(building: Building): boolean {
    return this.stores.has(building);
  }

  public getTotal(resourceType: ResourceType): number {
    return this.getStores().reduce(
      (total, store) => total + store.getAmount(resourceType),
      0
    );
  }

  public canTake(inputs: ResourceStoreSnapshot): boolean {
    return (Object.entries(inputs) as [ResourceType, number][]).every(
      ([type, amount]) => this.getTotal(type) >= amount
    );
  }
}
