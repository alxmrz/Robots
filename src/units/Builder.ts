import type Point from "@app/core/Point";
import Unit from "@app/units/Unit";
import type { UnitMap, UnitType } from "@app/units/Unit";
import type ConstructionTask from "@app/construction/ConstructionTask";

export type BuilderState = "idle" | "moving" | "working";

export default class Builder extends Unit {
  private state: BuilderState;

  private task: ConstructionTask | null;

  public constructor(map: UnitMap, cell: Point, type: UnitType = "builder") {
    super(type, map, cell);
    this.state = "idle";
    this.task = null;
  }

  public getState(): BuilderState {
    return this.state;
  }

  public getTask(): ConstructionTask | null {
    return this.task;
  }

  public override isBusy(): boolean {
    return this.task !== null || this.state !== "idle";
  }

  public assignTask(task: ConstructionTask): boolean {
    if (this.isBusy()) {
      return false;
    }

    this.task = task;
    this.state = "moving";

    return true;
  }

  public startWork(): void {
    if (!this.task) {
      return;
    }

    this.state = "working";
  }

  public clearTask(): void {
    this.task = null;
    this.state = "idle";
  }

  public override setPath(cells: Point[]): void {
    super.setPath(cells);

    if (this.walksWithoutTask(cells)) {
      this.state = "moving";
    }
  }

  private walksWithoutTask(cells: Point[]): boolean {
    return !this.task && cells.length > 1;
  }

  public override update(elapsedMs: number): void {
    super.update(elapsedMs);
    this.settleIdle();
  }

  private settleIdle(): void {
    if (this.isWalkingWithoutTask()) {
      this.state = this.arrivedState();
    }
  }

  private isWalkingWithoutTask(): boolean {
    return !this.task && this.state === "moving";
  }

  private arrivedState(): BuilderState {
    return this.hasArrived() ? "idle" : this.state;
  }
}
