import gameConfig from "@app/config/gameConfig";
import { RESOURCE_TYPES, type ResourceType } from "@app/economy/ResourceType";

export type ResourceStoreSnapshot = Partial<Record<ResourceType, number>>;

/** Нулевой снимок по каждому виду ресурса: стартовое значение панели. */
export function emptyStoreSnapshot(): ResourceStoreSnapshot {
  const snapshot: ResourceStoreSnapshot = {};

  RESOURCE_TYPES.forEach((type) => {
    snapshot[type] = 0;
  });

  return snapshot;
}

export interface ResourceStoreInfo {
  amounts: ResourceStoreSnapshot;
  used: number;
  free: number;
  capacity: number;
}

export default class ResourceStore {
  private amounts: Map<ResourceType, number>;

  private capacity: number;

  public constructor(capacity: number = gameConfig.economy.storageCapacity) {
    this.amounts = new Map<ResourceType, number>();
    this.capacity = capacity;
  }

  public add(type: ResourceType, amount: number): boolean {
    if (!this.canAdd(amount)) {
      return false;
    }

    this.store(type, this.getAmount(type) + amount);

    return true;
  }

  public remove(type: ResourceType, amount: number): boolean {
    if (!this.canRemove(type, amount)) {
      return false;
    }

    this.store(type, this.getAmount(type) - amount);

    return true;
  }

  public canAdd(amount: number): boolean {
    return this.isValidAmount(amount) && this.getFree() >= amount;
  }

  private canRemove(type: ResourceType, amount: number): boolean {
    return this.isValidAmount(amount) && this.getAmount(type) >= amount;
  }

  private store(type: ResourceType, amount: number): void {
    this.amounts.set(type, amount);
  }

  private isValidAmount(amount: number): boolean {
    return amount > 0;
  }

  public getAmount(type: ResourceType): number {
    return this.amounts.get(type) ?? 0;
  }

  public getUsed(): number {
    return RESOURCE_TYPES.reduce((total, type) => total + this.getAmount(type), 0);
  }

  public getFree(): number {
    return this.capacity - this.getUsed();
  }

  public getCapacity(): number {
    return this.capacity;
  }

  public getInfo(): ResourceStoreInfo {
    return {
      amounts: this.snapshotAmounts(),
      used: this.getUsed(),
      free: this.getFree(),
      capacity: this.capacity,
    };
  }

  private snapshotAmounts(): ResourceStoreSnapshot {
    const snapshot: ResourceStoreSnapshot = {};

    RESOURCE_TYPES.forEach((type) => {
      snapshot[type] = this.getAmount(type);
    });

    return snapshot;
  }
}
