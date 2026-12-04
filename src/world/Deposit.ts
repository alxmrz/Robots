import type Point from "@app/core/Point";
import type { ResourceType } from "@app/economy/ResourceType";

export interface DepositInfo {
  resourceType: ResourceType;
  amount: number;
  initialAmount: number;
  depleted: boolean;
}

export default class Deposit {
  resourceType: ResourceType;

  initialAmount: number;

  amount: number;

  cells: Point[];

  constructor(resourceType: ResourceType, amount: number, cells: Point[]) {
    this.resourceType = resourceType;
    this.initialAmount = amount;
    this.amount = amount;
    this.cells = cells.slice();
  }

  getResourceType(): ResourceType {
    return this.resourceType;
  }

  getAmount(): number {
    return this.amount;
  }

  getInitialAmount(): number {
    return this.initialAmount;
  }

  take(amount: number): number {
    if (amount <= 0) {
      return 0;
    }

    const taken = Math.min(amount, this.amount);
    this.amount -= taken;

    return taken;
  }

  isEmpty(): boolean {
    return this.amount === 0;
  }

  containsCell(point: Point | null): boolean {
    if (!point) {
      return false;
    }

    return this.cells.some((cell) => cell.equals(point));
  }

  getCells(): Point[] {
    return this.cells.slice();
  }

  getInfo(): DepositInfo {
    return {
      resourceType: this.resourceType,
      amount: this.amount,
      initialAmount: this.initialAmount,
      depleted: this.isEmpty(),
    };
  }
}
