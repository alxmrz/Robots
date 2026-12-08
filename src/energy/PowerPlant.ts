import gameConfig from "@app/config/gameConfig";
import type Building from "@app/buildings/Building";

const MS_PER_SECOND = 1000;
const ZERO = 0;

/** Узкий контракт мира для АЭС: списание топлива со складов поселения. */
export interface PowerPlantWorld {
  takeFuel(building: Building): boolean;
}

/**
 * АЭС на топливе: пока бак заправлен, здание даёт полную мощность.
 *
 * Топливо списывается со склада на старте интервала, поэтому без топлива
 * выработка нулевая сразу, а не через минуту. По истечении интервала бак
 * сбрасывается, и на следующем тике делается новая попытка списания.
 */
export default class PowerPlant {
  private building: Building;

  private loaded: boolean;

  private elapsedMs: number;

  public constructor(building: Building) {
    this.building = building;
    this.loaded = false;
    this.elapsedMs = ZERO;
  }

  public update(elapsedMs: number, world: PowerPlantWorld): void {
    if (!this.canTick(elapsedMs)) {
      return;
    }

    this.refuelIfEmpty(world);
    this.advance(elapsedMs);
  }

  private canTick(elapsedMs: number): boolean {
    return this.isActive() && elapsedMs > ZERO;
  }

  private refuelIfEmpty(world: PowerPlantWorld): void {
    if (!this.loaded) {
      this.loaded = world.takeFuel(this.building);
    }
  }

  private advance(elapsedMs: number): void {
    this.elapsedMs += elapsedMs;

    if (this.elapsedMs >= this.intervalMs()) {
      this.consumeFuel();
    }
  }

  private consumeFuel(): void {
    this.loaded = false;
    this.elapsedMs = ZERO;
  }

  private intervalMs(): number {
    return gameConfig.energy.powerPlantFuelIntervalSeconds * MS_PER_SECOND;
  }

  public getOutput(): number {
    return this.loaded ? gameConfig.energy.powerPlantOutput : ZERO;
  }

  public isActive(): boolean {
    return this.building.getState() === "active";
  }

  public getBuilding(): Building {
    return this.building;
  }
}
