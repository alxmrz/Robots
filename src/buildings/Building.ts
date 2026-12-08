import Point from "@app/core/Point";
import type { BuildingDefinition } from "@app/buildings/BuildingDefinition";
import type { BuildingType } from "@app/buildings/BuildingType";

export type BuildingState = "planned" | "under_construction" | "active" | "destroyed";

export interface BuildingInfo {
  type: BuildingType;
  state: BuildingState;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export default class Building {
  private definition: BuildingDefinition;

  private x: number;

  private y: number;

  private hp: number;

  private state: BuildingState;

  public constructor(
    definition: BuildingDefinition,
    x: number,
    y: number,
    state: BuildingState = "planned"
  ) {
    this.definition = definition;
    this.x = x;
    this.y = y;
    this.hp = definition.getMaxHp();
    this.state = state;
  }

  public getType(): BuildingType {
    return this.definition.getType();
  }

  public getDefinition(): BuildingDefinition {
    return this.definition;
  }

  public getState(): BuildingState {
    return this.state;
  }

  public setState(state: BuildingState): void {
    this.state = state;
  }

  public getHp(): number {
    return this.hp;
  }

  public getMaxHp(): number {
    return this.definition.getMaxHp();
  }

  public getX(): number {
    return this.x;
  }

  public getY(): number {
    return this.y;
  }

  public getWidth(): number {
    return this.definition.getWidth();
  }

  public getHeight(): number {
    return this.definition.getHeight();
  }

  public getCells(): Point[] {
    const rows = Array.from({ length: this.getHeight() }, (_, dy) => this.rowCells(dy));

    return rows.flat();
  }

  private rowCells(dy: number): Point[] {
    return Array.from({ length: this.getWidth() }, (_, dx) => new Point(this.x + dx, this.y + dy));
  }

  public damage(amount: number): number {
    if (amount <= 0) {
      return 0;
    }

    const actual = Math.min(amount, this.hp);
    this.hp -= actual;
    this.updateDestroyedState();

    return actual;
  }

  public repair(amount: number): number {
    if (amount <= 0) {
      return 0;
    }

    return this.restore(amount);
  }

  private restore(amount: number): number {
    const before = this.hp;
    this.hp = Math.min(this.getMaxHp(), this.hp + amount);

    return this.hp - before;
  }

  private updateDestroyedState(): void {
    this.state = this.destroyedState();
  }

  private destroyedState(): BuildingState {
    return this.hp === 0 ? "destroyed" : this.state;
  }

  public getInfo(): BuildingInfo {
    return {
      type: this.getType(),
      state: this.state,
      hp: this.hp,
      maxHp: this.getMaxHp(),
      x: this.x,
      y: this.y,
      width: this.getWidth(),
      height: this.getHeight(),
    };
  }
}
