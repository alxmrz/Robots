import gameConfig from "@app/config/gameConfig";
import type Deposit from "@app/world/Deposit";

export default class Tile {
  x: number;

  y: number;

  occupied: boolean;

  cost: number;

  deposit: Deposit | null;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.occupied = false;
    this.cost = gameConfig.world.defaultTileCost;
    this.deposit = null;
  }

  getX(): number {
    return this.x;
  }

  getY(): number {
    return this.y;
  }

  isOccupied(): boolean {
    return this.occupied;
  }

  occupy(): void {
    this.occupied = true;
  }

  getCost(): number {
    return this.cost;
  }

  setCost(cost: number): void {
    this.cost = cost;
  }

  getDeposit(): Deposit | null {
    return this.deposit;
  }

  setDeposit(deposit: Deposit | null): void {
    this.deposit = deposit;
  }

  hasDeposit(): boolean {
    return this.deposit !== null;
  }
}
