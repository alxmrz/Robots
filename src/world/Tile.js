import gameConfig from "@app/config/gameConfig";

export default class Tile {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.occupied = false;
    this.cost = gameConfig.world.defaultTileCost;
    this.deposit = null;
  }

  getX() {
    return this.x;
  }

  getY() {
    return this.y;
  }

  isOccupied() {
    return this.occupied;
  }

  occupy() {
    this.occupied = true;
  }

  getCost() {
    return this.cost;
  }

  setCost(cost) {
    this.cost = cost;
  }

  getDeposit() {
    return this.deposit;
  }

  setDeposit(deposit) {
    this.deposit = deposit;
  }

  hasDeposit() {
    return this.deposit !== null;
  }
}
