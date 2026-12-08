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

  public constructor(
    building: Building,
    deposit: Deposit,
    bufferCapacity: number = gameConfig.production.mine.bufferCapacity
  ) {
    this.building = building;
    this.deposit = deposit;
    this.buffer = new ResourceStore(bufferCapacity);
    this.elapsedMs = 0;
  }

  public getBuilding(): Building {
    return this.building;
  }

  public getBuffer(): ResourceStore {
    return this.buffer;
  }

  public getResourceType(): ResourceType {
    return this.deposit.getResourceType();
  }

  public getSupplyTypes(): ResourceType[] {
    const type = this.getResourceType();

    return this.buffer.getAmount(type) > 0 ? [type] : [];
  }

  public take(amount: number): number {
    return this.takeFromBuffer(Math.max(0, amount));
  }

  private takeFromBuffer(amount: number): number {
    const type = this.getResourceType();
    const taken = Math.min(amount, this.buffer.getAmount(type));

    this.buffer.remove(type, taken);
    this.unlockProduction();

    return taken;
  }

  private unlockProduction(): void {
    this.elapsedMs = 0;
  }

  public update(elapsedMs: number, powered?: boolean): void {
    if (this.isTicking(elapsedMs, this.isPowered(powered))) {
      this.elapsedMs += elapsedMs;
      this.produceIntervals();
    }
  }

  private isPowered(powered: boolean | undefined): boolean {
    return powered ?? true;
  }

  private isTicking(elapsedMs: number, powered: boolean): boolean {
    return powered && this.canTick(elapsedMs);
  }

  private canTick(elapsedMs: number): boolean {
    return this.isActive() && elapsedMs > 0;
  }

  private produceIntervals(): void {
    while (this.shouldProduce()) {
      this.elapsedMs -= this.intervalMs();
      this.produceOnce();
    }

    this.resetIfBlocked();
  }

  private shouldProduce(): boolean {
    return this.isIntervalReady() && this.canProduce();
  }

  private resetIfBlocked(): void {
    if (this.isStalled()) {
      this.elapsedMs = 0;
    }
  }

  private isStalled(): boolean {
    return this.isIntervalReady() && !this.canProduce();
  }

  private isActive(): boolean {
    return this.building.getState() === "active";
  }

  private isIntervalReady(): boolean {
    return this.elapsedMs >= this.intervalMs();
  }

  private canProduce(): boolean {
    return this.nextTakeAmount() > 0 && this.buffer.canAdd(this.nextTakeAmount());
  }

  private intervalMs(): number {
    return gameConfig.production.mine.seconds * MS_PER_SECOND;
  }

  private produceOnce(): void {
    this.buffer.add(this.getResourceType(), this.deposit.take(this.nextTakeAmount()));
  }

  private nextTakeAmount(): number {
    return Math.min(gameConfig.production.mine.amount, this.deposit.getAmount());
  }
}
