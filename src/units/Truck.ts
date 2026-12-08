import gameConfig from "@app/config/gameConfig";
import type Point from "@app/core/Point";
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

  public constructor(map: UnitMap, cell: Point) {
    super("truck", map, cell);
    this.state = "idle";
    this.job = null;
    this.cargo = null;
    this.loadElapsedMs = 0;
    this.unloadElapsedMs = 0;
  }

  public getState(): TruckState {
    return this.state;
  }

  public getJob(): TruckJob | null {
    return this.job;
  }

  public getCargo(): TruckCargo | null {
    return this.cargo === null ? null : { ...this.cargo };
  }

  public getCapacity(): number {
    return gameConfig.units.truckCapacity;
  }

  public override isBusy(): boolean {
    return this.state !== "idle" || this.job !== null;
  }

  public assignJob(job: TruckJob): boolean {
    if (!this.isFree()) {
      return false;
    }

    this.job = this.copyJob(job);

    return true;
  }

  private isFree(): boolean {
    return this.state === "idle" && this.job === null;
  }

  private copyJob(job: TruckJob): TruckJob {
    return {
      request: job.request,
      type: job.type,
      source: job.source,
      target: job.target,
      amount: Math.min(Math.max(0, job.amount), this.getCapacity()),
    };
  }

  public setPickupPath(cells: Point[]): void {
    this.state = "to_pickup";
    this.setPath(cells);
  }

  public arriveAtPickup(): void {
    this.state = "loading";
    this.loadElapsedMs = 0;
  }

  public takeCargo(type: ResourceType, amount: number): number {
    const accepted = Math.max(0, Math.min(amount, this.getCapacity()));

    this.cargo = { type, amount: accepted };

    return accepted;
  }

  public setDeliveryPath(cells: Point[]): void {
    this.state = "to_delivery";
    this.setPath(cells);
  }

  public arriveAtDelivery(): void {
    this.state = "unloading";
    this.unloadElapsedMs = 0;
  }

  public finishUnloading(): void {
    this.cargo = null;
    this.state = "idle";
  }

  public clearJob(): void {
    this.job = null;
    this.cargo = null;
    this.state = "idle";
    this.loadElapsedMs = 0;
    this.unloadElapsedMs = 0;
  }

  public isLoadingDone(): boolean {
    return this.state === "loading" && this.loadElapsedMs >= this.loadMillis();
  }

  public isUnloadingDone(): boolean {
    return this.state === "unloading" && this.unloadElapsedMs >= this.unloadMillis();
  }

  public loadMillis(): number {
    return gameConfig.units.truckLoadSeconds * MS_PER_SECOND;
  }

  public unloadMillis(): number {
    return gameConfig.units.truckUnloadSeconds * MS_PER_SECOND;
  }

  public override update(elapsedMs: number): void {
    super.update(elapsedMs);
    this.loadElapsedMs += this.loadTick(elapsedMs);
    this.unloadElapsedMs += this.unloadTick(elapsedMs);
  }

  private loadTick(elapsedMs: number): number {
    return this.state === "loading" ? this.safeElapsed(elapsedMs) : 0;
  }

  private unloadTick(elapsedMs: number): number {
    return this.state === "unloading" ? this.safeElapsed(elapsedMs) : 0;
  }

  private safeElapsed(elapsedMs: number): number {
    return Math.max(0, elapsedMs);
  }

  public override getInfo(): TruckInfo {
    const cargo = this.cargo;

    return {
      ...super.getInfo(),
      state: this.state,
      cargoType: this.cargoType(cargo),
      cargoAmount: this.cargoAmount(cargo),
    };
  }

  private cargoType(cargo: TruckCargo | null): string {
    return cargo ? cargo.type : "";
  }

  private cargoAmount(cargo: TruckCargo | null): number {
    return cargo ? cargo.amount : 0;
  }
}
