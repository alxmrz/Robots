import gameConfig from "@app/config/gameConfig";
import Point from "@app/core/Point";
import Unit from "@app/units/Unit";
import type { UnitInfo, UnitMap } from "@app/units/Unit";
import type Building from "@app/buildings/Building";
import type { ResourceType } from "@app/economy/ResourceType";
import type { LogisticsRequest } from "@app/logistics/RequestQueue";

const MS_PER_SECOND = 1000;

export type TruckState = "idle" | "to_pickup" | "loading" | "to_delivery" | "unloading";

export interface TruckCargo {
  type: ResourceType;
  amount: number;
}

export interface TruckJob {
  request: LogisticsRequest | null;
  type: ResourceType;
  source: Building;
  target: Building;
  amount: number;
}

export interface TruckInfo extends UnitInfo {
  state: TruckState;
  cargoType: string;
  cargoAmount: number;
}

/**
 * Грузовик везёт один тип ресурса до ёмкости. Переходы рейса делает
 * `Dispatcher`: грузовик только хранит состояние, груз, таймеры и путь.
 */
export default class Truck extends Unit {
  private state: TruckState;

  private job: TruckJob | null;

  private cargo: TruckCargo | null;

  private loadElapsedMs: number;

  private unloadElapsedMs: number;

  constructor(map: UnitMap, cell: Point) {
    super("truck", map, cell);
    this.state = "idle";
    this.job = null;
    this.cargo = null;
    this.loadElapsedMs = 0;
    this.unloadElapsedMs = 0;
  }

  getState(): TruckState {
    return this.state;
  }

  getJob(): TruckJob | null {
    return this.job;
  }

  getCargo(): TruckCargo | null {
    return this.cargo === null ? null : { ...this.cargo };
  }

  getCapacity(): number {
    return gameConfig.units.truckCapacity;
  }

  override isBusy(): boolean {
    return this.state !== "idle" || this.job !== null;
  }

  assignJob(job: TruckJob): boolean {
    if (this.state !== "idle" || this.job !== null) {
      return false;
    }

    this.job = {
      request: job.request,
      type: job.type,
      source: job.source,
      target: job.target,
      amount: Math.min(Math.max(0, job.amount), this.getCapacity()),
    };

    return true;
  }

  setPickupPath(cells: Point[]): void {
    this.state = "to_pickup";
    this.setPath(cells);
  }

  arriveAtPickup(): void {
    this.state = "loading";
    this.loadElapsedMs = 0;
  }

  takeCargo(type: ResourceType, amount: number): number {
    const accepted = Math.max(0, Math.min(amount, this.getCapacity()));

    this.cargo = { type, amount: accepted };

    return accepted;
  }

  setDeliveryPath(cells: Point[]): void {
    this.state = "to_delivery";
    this.setPath(cells);
  }

  arriveAtDelivery(): void {
    this.state = "unloading";
    this.unloadElapsedMs = 0;
  }

  finishUnloading(): void {
    this.cargo = null;
    this.state = "idle";
  }

  clearJob(): void {
    this.job = null;
    this.cargo = null;
    this.state = "idle";
    this.loadElapsedMs = 0;
    this.unloadElapsedMs = 0;
  }

  isLoadingDone(): boolean {
    return this.state === "loading" && this.loadElapsedMs >= this.loadMillis();
  }

  isUnloadingDone(): boolean {
    return this.state === "unloading" && this.unloadElapsedMs >= this.unloadMillis();
  }

  loadMillis(): number {
    return gameConfig.units.truckLoadSeconds * MS_PER_SECOND;
  }

  unloadMillis(): number {
    return gameConfig.units.truckUnloadSeconds * MS_PER_SECOND;
  }

  override update(elapsedMs: number): void {
    super.update(elapsedMs);
    this.loadElapsedMs += this.loadTick(elapsedMs);
    this.unloadElapsedMs += this.unloadTick(elapsedMs);
  }

  loadTick(elapsedMs: number): number {
    return this.state === "loading" ? this.safeElapsed(elapsedMs) : 0;
  }

  unloadTick(elapsedMs: number): number {
    return this.state === "unloading" ? this.safeElapsed(elapsedMs) : 0;
  }

  safeElapsed(elapsedMs: number): number {
    return Math.max(0, elapsedMs);
  }

  override getInfo(): TruckInfo {
    const cargo = this.cargo;

    return {
      ...super.getInfo(),
      state: this.state,
      cargoType: cargo ? cargo.type : "",
      cargoAmount: cargo ? cargo.amount : 0,
    };
  }
}
