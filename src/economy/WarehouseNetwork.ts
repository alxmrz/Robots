import ResourceStore from "@app/economy/ResourceStore";
import type { ResourceStoreInfo } from "@app/economy/ResourceStore";
import { costTypes } from "@app/buildings/BuildingDefinition";
import type { BuildingCost } from "@app/buildings/BuildingDefinition";
import type { ResourceType } from "@app/economy/ResourceType";
import type Building from "@app/buildings/Building";

/**
 * Набор складов поселения: каждый склад хранит свои ресурсы отдельно.
 *
 * До этапа логистики ресурсы «текут» без перевозки, поэтому общие операции
 * (добыча и оплата строек) ищут подходящий склад сами:
 * - добыча кладёт в первый склад, где хватает места;
 * - оплата списывает из складов по порядку добавления.
 * На этапе 3 эти операции заменятся перевозкой грузовиками.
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

  hasStore(building: Building): boolean {
    return this.stores.has(building);
  }

  add(resourceType: ResourceType, amount: number): boolean {
    const store = this.findStoreWithRoom(amount);

    return store ? store.add(resourceType, amount) : false;
  }

  findStoreWithRoom(amount: number): ResourceStore | null {
    return this.getStores().find((store) => store.canAdd(amount)) ?? null;
  }

  getTotal(resourceType: ResourceType): number {
    return this.getStores().reduce(
      (total, store) => total + store.getAmount(resourceType),
      0
    );
  }

  canAfford(cost: BuildingCost): boolean {
    return costTypes(cost).every((type) => this.getTotal(type) >= (cost[type] ?? 0));
  }

  pay(cost: BuildingCost): void {
    costTypes(cost).forEach((type) => this.take(type, cost[type] ?? 0));
  }

  take(resourceType: ResourceType, amount: number): number {
    return this.getStores().reduce(
      (left, store) => this.takeFrom(store, resourceType, left),
      amount
    );
  }

  takeFrom(store: ResourceStore, resourceType: ResourceType, amount: number): number {
    const taken = Math.min(store.getAmount(resourceType), amount);
    store.remove(resourceType, taken);

    return amount - taken;
  }
}
