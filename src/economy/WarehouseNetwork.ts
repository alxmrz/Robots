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

  constructor() {
    this.stores = new Map<Building, ResourceStore>();
  }

  addWarehouse(building: Building, store: ResourceStore = new ResourceStore()): ResourceStore {
    this.stores.set(building, store);

    return store;
  }

  getStore(building: Building): ResourceStore | null {
    return this.stores.get(building) ?? null;
  }

  getStoreInfo(building: Building): ResourceStoreInfo | null {
    return this.getStore(building)?.getInfo() ?? null;
  }

  getStores(): ResourceStore[] {
    return Array.from(this.stores.values());
  }

  getWarehouses(): Building[] {
    return Array.from(this.stores.keys());
  }

  getWarehouseEntries(): [Building, ResourceStore][] {
    return Array.from(this.stores.entries());
  }

  hasStore(building: Building): boolean {
    return this.stores.has(building);
  }

  getTotal(resourceType: ResourceType): number {
    return this.getStores().reduce(
      (total, store) => total + store.getAmount(resourceType),
      0
    );
  }

  canTake(inputs: ResourceStoreSnapshot): boolean {
    return (Object.entries(inputs) as [ResourceType, number][]).every(
      ([type, amount]) => this.getTotal(type) >= amount
    );
  }
}
