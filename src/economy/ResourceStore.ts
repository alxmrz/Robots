import gameConfig from "@app/config/gameConfig";
import { RESOURCE_TYPES, type ResourceType } from "@app/economy/ResourceType";

export type ResourceStoreSnapshot = Partial<Record<ResourceType, number>>;

export interface ResourceStoreInfo {
  amounts: ResourceStoreSnapshot;
  used: number;
  free: number;
  capacity: number;
}

export default class ResourceStore {
  private amounts: Map<ResourceType, number>;

  private capacity: number;

  constructor(capacity: number = gameConfig.economy.storageCapacity) {
    this.amounts = new Map<ResourceType, number>();
    this.capacity = capacity;
  }

  add(type: ResourceType, amount: number): boolean {
    if (!this.canAdd(amount)) {
      return false;
    }

    this.store(type, this.getAmount(type) + amount);

    return true;
  }

  remove(type: ResourceType, amount: number): boolean {
    if (!this.canRemove(type, amount)) {
      return false;
    }

    this.store(type, this.getAmount(type) - amount);

    return true;
  }

  canAdd(amount: number): boolean {
    return this.isValidAmount(amount) && this.getFree() >= amount;
  }

  canRemove(type: ResourceType, amount: number): boolean {
    return this.isValidAmount(amount) && this.getAmount(type) >= amount;
  }

  store(type: ResourceType, amount: number): void {
    this.amounts.set(type, amount);
  }

  isValidAmount(amount: number): boolean {
    return amount > 0;
  }

  getAmount(type: ResourceType): number {
    return this.amounts.get(type) ?? 0;
  }

  getUsed(): number {
    return RESOURCE_TYPES.reduce((total, type) => total + this.getAmount(type), 0);
  }

  getFree(): number {
    return this.capacity - this.getUsed();
  }

  getCapacity(): number {
    return this.capacity;
  }

  getInfo(): ResourceStoreInfo {
    return {
      amounts: this.snapshotAmounts(),
      used: this.getUsed(),
      free: this.getFree(),
      capacity: this.capacity,
    };
  }

  snapshotAmounts(): ResourceStoreSnapshot {
    const snapshot: ResourceStoreSnapshot = {};

    RESOURCE_TYPES.forEach((type) => {
      snapshot[type] = this.getAmount(type);
    });

    return snapshot;
  }
}
