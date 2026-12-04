export default class Deposit {
  constructor(resourceType, amount, cells) {
    this.resourceType = resourceType;
    this.initialAmount = amount;
    this.amount = amount;
    this.cells = cells.slice();
  }

  getResourceType() {
    return this.resourceType;
  }

  getAmount() {
    return this.amount;
  }

  getInitialAmount() {
    return this.initialAmount;
  }

  take(amount) {
    if (amount <= 0) {
      return 0;
    }

    const taken = Math.min(amount, this.amount);
    this.amount -= taken;

    return taken;
  }

  isEmpty() {
    return this.amount === 0;
  }

  containsCell(point) {
    if (!point) {
      return false;
    }

    return this.cells.some((cell) => cell.equals(point));
  }

  getCells() {
    return this.cells.slice();
  }

  getInfo() {
    return {
      resourceType: this.resourceType,
      amount: this.amount,
      initialAmount: this.initialAmount,
      depleted: this.isEmpty(),
    };
  }
}
