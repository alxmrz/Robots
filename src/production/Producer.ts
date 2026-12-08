import ResourceStore from "@app/economy/ResourceStore";
import { RESOURCE_TYPES, type ResourceType } from "@app/economy/ResourceType";
import type { ResourceStoreSnapshot } from "@app/economy/ResourceStore";
import type Point from "@app/core/Point";
import type Building from "@app/buildings/Building";
import type { UnitType } from "@app/units/Unit";
import type {
  ProductionInfo,
  ProductionOrder,
  ProductionOrderKey,
  UnitOrder,
} from "@app/production/ProductionOrder";
import { isUnitOrder } from "@app/production/ProductionOrder";

const MS_PER_SECOND = 1000;
const ZERO = 0;
const FULL_PROGRESS = 1;

/**
 * Узкий контракт мира, который нужен производителю: склады поселения и спавн юнитов.
 *
 * Реализуется `GameWorld`; сам производитель про карту, пути и логистику не знает.
 */
export interface ProductionWorld {
  hasInputs(inputs: ResourceStoreSnapshot): boolean;
  takeInputs(building: Building, inputs: ResourceStoreSnapshot): boolean;
  canSpawnUnit(): boolean;
  spawnCellFor(building: Building): Point | null;
  spawnUnit(type: UnitType, cell: Point): void;
  isPowered(building: Building): boolean;
}

/**
 * Общий цикл производителя: один текущий заказ, списание входов на старте,
 * прогресс по игровому времени и выход в локальный буфер.
 *
 * Завод берёт следующий заказ из программы, преобразователь — всегда топливо.
 * Разницу задают наследники; база держит состояние цикла и отказ от старта,
 * когда не хватает входов, места в буфере, лимита юнитов или клетки выхода.
 */
export default abstract class Producer {
  protected building: Building;

  protected buffer: ResourceStore;

  protected elapsedMs: number;

  protected current: ProductionOrder | null;

  private stalled: boolean;

  protected world: ProductionWorld;

  public constructor(building: Building, world: ProductionWorld, bufferCapacity: number) {
    this.building = building;
    this.world = world;
    this.buffer = new ResourceStore(bufferCapacity);
    this.elapsedMs = ZERO;
    this.current = null;
    this.stalled = false;
  }

  public update(elapsedMs: number): void {
    if (this.isTicking(elapsedMs)) {
      this.advance(elapsedMs);
      return;
    }

    this.resetIfUnpowered();
  }

  private isTicking(elapsedMs: number): boolean {
    return this.canTick(elapsedMs) && this.isPowered();
  }

  private canTick(elapsedMs: number): boolean {
    return this.isActive() && elapsedMs > ZERO;
  }

  private isPowered(): boolean {
    return this.world.isPowered(this.building);
  }

  private resetIfUnpowered(): void {
    if (this.canReset()) {
      this.stalled = true;
      this.current = null;
      this.elapsedMs = ZERO;
    }
  }

  private canReset(): boolean {
    return this.hasCycle() && this.isUnpowered();
  }

  private hasCycle(): boolean {
    return this.current !== null && this.isActive();
  }

  private isUnpowered(): boolean {
    return !this.isPowered();
  }

  private advance(elapsedMs: number): void {
    const order = this.current;

    if (order) {
      this.progressCycle(order, elapsedMs);
      return;
    }

    this.startNextCycle(elapsedMs);
  }

  private progressCycle(order: ProductionOrder, elapsedMs: number): void {
    this.elapsedMs += elapsedMs;
    this.finishIfDone(order);
  }

  private startNextCycle(elapsedMs: number): void {
    const order = this.nextOrder();

    if (!order) {
      return;
    }

    this.resumeOrStart(order, elapsedMs);
  }

  private resumeOrStart(order: ProductionOrder, elapsedMs: number): void {
    if (this.stalled) {
      this.restartCycle(order, elapsedMs);
      return;
    }

    this.beginCycleIfReady(order, elapsedMs);
  }

  private restartCycle(order: ProductionOrder, elapsedMs: number): void {
    this.stalled = false;
    this.startCycle(order, elapsedMs);
  }

  private beginCycleIfReady(order: ProductionOrder, elapsedMs: number): void {
    if (this.canStart(order)) {
      this.beginCycle(order, elapsedMs);
    }
  }

  private canStart(order: ProductionOrder): boolean {
    return this.hasRoom(order) && this.world.hasInputs(order.inputs);
  }

  private hasRoom(order: ProductionOrder): boolean {
    return isUnitOrder(order) ? this.canPlaceUnit() : this.outputFits(order);
  }

  private canPlaceUnit(): boolean {
    return this.world.canSpawnUnit() && this.world.spawnCellFor(this.building) !== null;
  }

  private outputFits(order: ProductionOrder): boolean {
    return this.buffer.canAdd(totalAmount(order.output));
  }

  private beginCycle(order: ProductionOrder, elapsedMs: number): void {
    if (this.world.takeInputs(this.building, order.inputs)) {
      this.startCycle(order, elapsedMs);
    }
  }

  private startCycle(order: ProductionOrder, elapsedMs: number): void {
    this.current = order;
    this.elapsedMs = ZERO;
    this.progressCycle(order, elapsedMs);
  }

  private finishIfDone(order: ProductionOrder): void {
    if (this.elapsedMs >= order.seconds * MS_PER_SECOND) {
      this.dispatchFinish(order);
    }
  }

  private dispatchFinish(order: ProductionOrder): void {
    if (isUnitOrder(order)) {
      this.finishUnit(order);
      return;
    }

    this.finishRecipe(order);
  }

  private finishRecipe(order: ProductionOrder): void {
    outputEntries(order).forEach(([type, amount]) => this.buffer.add(type, amount));
    this.completeCycle(order);
  }

  private finishUnit(order: UnitOrder): void {
    const cell = this.freeExitCell();

    if (cell) {
      this.world.spawnUnit(order.unitType, cell);
      this.completeCycle(order);
    }
  }

  private freeExitCell(): Point | null {
    return this.world.canSpawnUnit() ? this.world.spawnCellFor(this.building) : null;
  }

  private completeCycle(order: ProductionOrder): void {
    this.current = null;
    this.elapsedMs = ZERO;
    this.onOrderFinished(order);
  }

  public take(type: ResourceType, amount: number): number {
    return this.takeFromBuffer(type, Math.max(ZERO, amount));
  }

  private takeFromBuffer(type: ResourceType, amount: number): number {
    const taken = Math.min(amount, this.buffer.getAmount(type));

    this.buffer.remove(type, taken);

    return taken;
  }

  public isActive(): boolean {
    return this.building.getState() === "active";
  }

  public getBuilding(): Building {
    return this.building;
  }

  public getBuffer(): ResourceStore {
    return this.buffer;
  }

  public getSupplyTypes(): ResourceType[] {
    return RESOURCE_TYPES.filter((type) => this.buffer.getAmount(type) > ZERO);
  }

  public getInfo(): ProductionInfo {
    return {
      current: this.currentLabel(),
      progress: this.progress(),
      queue: this.queueLabels(),
    };
  }

  private currentLabel(): string {
    return this.current ? this.current.label : "";
  }

  private progress(): number {
    return this.current ? this.progressFraction(this.current) : ZERO;
  }

  private progressFraction(order: ProductionOrder): number {
    return Math.min(FULL_PROGRESS, this.elapsedMs / (order.seconds * MS_PER_SECOND));
  }

  private queueLabels(): string[] {
    return this.queueOrders().map((order) => order.label);
  }

  public getCurrentKey(): ProductionOrderKey | null {
    return this.current ? this.current.key : null;
  }

  protected queueOrders(): ProductionOrder[] {
    return [];
  }

  protected abstract nextOrder(): ProductionOrder | null;

  protected abstract onOrderFinished(order: ProductionOrder): void;
}

function totalAmount(amounts: ResourceStoreSnapshot): number {
  return Object.values(amounts).reduce((total, amount) => total + amount, ZERO);
}

function outputEntries(order: ProductionOrder): [ResourceType, number][] {
  return Object.entries(order.output) as [ResourceType, number][];
}
