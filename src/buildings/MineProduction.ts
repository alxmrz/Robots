import gameConfig from "@app/config/gameConfig";
import ResourceStore from "@app/economy/ResourceStore";
import type Deposit from "@app/world/Deposit";
import type Building from "@app/buildings/Building";
import type { ResourceType } from "@app/economy/ResourceType";

const MS_PER_SECOND = 1000;

/**
 * Рудник копит добычу в локальный буфер ограниченной ёмкости. Грузовики
 * забирают его через `take`, а не склад: логистика решает, куда увезти.
 */
export default class MineProduction {
  private building: Building;

  private deposit: Deposit;

  private buffer: ResourceStore;

  private elapsedMs: number;

  constructor(
    building: Building,
    deposit: Deposit,
    bufferCapacity: number = gameConfig.production.mine.bufferCapacity
  ) {
    this.building = building;
    this.deposit = deposit;
    this.buffer = new ResourceStore(bufferCapacity);
    this.elapsedMs = 0;
  }

  getBuilding(): Building {
    return this.building;
  }

  getBuffer(): ResourceStore {
    return this.buffer;
  }

  getResourceType(): ResourceType {
    return this.deposit.getResourceType();
  }

  getSupplyTypes(): ResourceType[] {
    const type = this.getResourceType();

    return this.buffer.getAmount(type) > 0 ? [type] : [];
  }

  take(amount: number): number {
    return this.takeFromBuffer(Math.max(0, amount));
  }

  takeFromBuffer(amount: number): number {
    const type = this.getResourceType();
    const taken = Math.min(amount, this.buffer.getAmount(type));

    this.buffer.remove(type, taken);
    this.unlockProduction();

    return taken;
  }

  unlockProduction(): void {
    this.elapsedMs = 0;
  }

  update(elapsedMs: number): void {
    if (this.isActive() && elapsedMs > 0) {
      this.elapsedMs += elapsedMs;
      this.produceIntervals();
    }
  }

  produceIntervals(): void {
    while (this.shouldProduce()) {
      this.elapsedMs -= this.intervalMs();
      this.produceOnce();
    }

    this.resetIfBlocked();
  }

  shouldProduce(): boolean {
    return this.isIntervalReady() && this.canProduce();
  }

  resetIfBlocked(): void {
    if (this.isIntervalReady() && !this.canProduce()) {
      this.elapsedMs = 0;
    }
  }

  isActive(): boolean {
    return this.building.getState() === "active";
  }

  isIntervalReady(): boolean {
    return this.elapsedMs >= this.intervalMs();
  }

  canProduce(): boolean {
    return this.nextTakeAmount() > 0 && this.buffer.canAdd(this.nextTakeAmount());
  }

  intervalMs(): number {
    return gameConfig.production.mine.seconds * MS_PER_SECOND;
  }

  produceOnce(): void {
    this.buffer.add(this.getResourceType(), this.deposit.take(this.nextTakeAmount()));
  }

  nextTakeAmount(): number {
    return Math.min(gameConfig.production.mine.amount, this.deposit.getAmount());
  }
}
