import gameConfig from "@app/config/gameConfig";
import type Deposit from "@app/world/Deposit";
import type Building from "@app/buildings/Building";

export default class Tile {
  x: number;

  y: number;

  occupied: boolean;

  passable: boolean;

  speedMultiplier: number;

  cost: number;

  deposit: Deposit | null;

  building: Building | null;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.occupied = false;
    this.passable = true;
    this.speedMultiplier = 1;
    this.cost = gameConfig.world.defaultTileCost;
    this.deposit = null;
    this.building = null;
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
    this.passable = false;
  }

  isPassable(): boolean {
    return this.passable;
  }

  setPassable(value: boolean): void {
    this.passable = value;
  }

  getSpeedMultiplier(): number {
    return this.speedMultiplier;
  }

  setSpeedMultiplier(value: number): void {
    this.speedMultiplier = value;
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

  getBuilding(): Building | null {
    return this.building;
  }

  setBuilding(building: Building | null): void {
    this.building = building;
  }

  hasBuilding(): boolean {
    return this.building !== null;
  }
}
