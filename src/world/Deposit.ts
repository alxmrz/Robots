import type Point from "@app/core/Point";
import type { ResourceType } from "@app/economy/ResourceType";

export interface DepositInfo {
  resourceType: ResourceType;
  amount: number;
  initialAmount: number;
  depleted: boolean;
}

export default class Deposit {
  private resourceType: ResourceType;

  private initialAmount: number;

  private amount: number;

  private cells: Point[];

  public constructor(resourceType: ResourceType, amount: number, cells: Point[]) {
    this.resourceType = resourceType;
    this.initialAmount = amount;
    this.amount = amount;
    this.cells = cells.slice();
  }

  public getResourceType(): ResourceType {
    return this.resourceType;
  }

  public getAmount(): number {
    return this.amount;
  }

  public getInitialAmount(): number {
    return this.initialAmount;
  }

  public take(amount: number): number {
    if (amount <= 0) {
      return 0;
    }

    const taken = Math.min(amount, this.amount);
    this.amount -= taken;

    return taken;
  }

  public isEmpty(): boolean {
    return this.amount === 0;
  }

  public containsCell(point: Point | null): boolean {
    if (!point) {
      return false;
    }

    return this.cells.some((cell) => cell.equals(point));
  }

  public getCells(): Point[] {
    return this.cells.slice();
  }

  public getInfo(): DepositInfo {
    return {
      resourceType: this.resourceType,
      amount: this.amount,
      initialAmount: this.initialAmount,
      depleted: this.isEmpty(),
    };
  }
}
