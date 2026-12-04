import Point from "@app/core/Point";
import Unit from "@app/units/Unit";
import type { UnitMap, UnitType } from "@app/units/Unit";
import type ConstructionTask from "@app/construction/ConstructionTask";

export type BuilderState = "idle" | "moving" | "working";

export default class Builder extends Unit {
  private state: BuilderState;

  private task: ConstructionTask | null;

  constructor(map: UnitMap, cell: Point, type: UnitType = "builder") {
    super(type, map, cell);
    this.state = "idle";
    this.task = null;
  }

  getState(): BuilderState {
    return this.state;
  }

  getTask(): ConstructionTask | null {
    return this.task;
  }

  override isBusy(): boolean {
    return this.task !== null || this.state !== "idle";
  }

  assignTask(task: ConstructionTask): boolean {
    if (this.isBusy()) {
      return false;
    }

    this.task = task;
    this.state = "moving";

    return true;
  }

  startWork(): void {
    if (!this.task) {
      return;
    }

    this.state = "working";
  }

  clearTask(): void {
    this.task = null;
    this.state = "idle";
  }

  override setPath(cells: Point[]): void {
    super.setPath(cells);

    if (!this.task && cells.length > 1) {
      this.state = "moving";
    }
  }

  override update(elapsedMs: number): void {
    super.update(elapsedMs);
    this.settleIdle();
  }

  settleIdle(): void {
    if (this.isWalkingWithoutTask()) {
      this.state = this.arrivedState();
    }
  }

  isWalkingWithoutTask(): boolean {
    return !this.task && this.state === "moving";
  }

  arrivedState(): BuilderState {
    return this.hasArrived() ? "idle" : this.state;
  }
}
