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

  constructor(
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

  getType(): BuildingType {
    return this.definition.getType();
  }

  getDefinition(): BuildingDefinition {
    return this.definition;
  }

  getState(): BuildingState {
    return this.state;
  }

  setState(state: BuildingState): void {
    this.state = state;
  }

  getHp(): number {
    return this.hp;
  }

  getMaxHp(): number {
    return this.definition.getMaxHp();
  }

  getX(): number {
    return this.x;
  }

  getY(): number {
    return this.y;
  }

  getWidth(): number {
    return this.definition.getWidth();
  }

  getHeight(): number {
    return this.definition.getHeight();
  }

  getCells(): Point[] {
    const cells: Point[] = [];

    for (let dy = 0; dy < this.getHeight(); dy += 1) {
      for (let dx = 0; dx < this.getWidth(); dx += 1) {
        cells.push(new Point(this.x + dx, this.y + dy));
      }
    }

    return cells;
  }

  damage(amount: number): number {
    if (amount <= 0) {
      return 0;
    }

    const actual = Math.min(amount, this.hp);
    this.hp -= actual;
    this.updateDestroyedState();

    return actual;
  }

  repair(amount: number): number {
    if (amount <= 0) {
      return 0;
    }

    return this.restore(amount);
  }

  restore(amount: number): number {
    const before = this.hp;
    this.hp = Math.min(this.getMaxHp(), this.hp + amount);

    return this.hp - before;
  }

  updateDestroyedState(): void {
    this.state = this.destroyedState();
  }

  destroyedState(): BuildingState {
    return this.hp === 0 ? "destroyed" : this.state;
  }

  getInfo(): BuildingInfo {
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
