import gameConfig from "@app/config/gameConfig";
import type Deposit from "@app/world/Deposit";
import type Building from "@app/buildings/Building";

export default class Tile {
  private x: number;

  private y: number;

  private occupied: boolean;

  private passable: boolean;

  private speedMultiplier: number;

  private cost: number;

  private deposit: Deposit | null;

  private building: Building | null;

  public constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.occupied = false;
    this.passable = true;
    this.speedMultiplier = 1;
    this.cost = gameConfig.world.defaultTileCost;
    this.deposit = null;
    this.building = null;
  }

  public getX(): number {
    return this.x;
  }

  public getY(): number {
    return this.y;
  }

  public isOccupied(): boolean {
    return this.occupied;
  }

  public occupy(): void {
    this.occupied = true;
    this.passable = false;
  }

  public isPassable(): boolean {
    return this.passable;
  }

  public setPassable(value: boolean): void {
    this.passable = value;
  }

  public getSpeedMultiplier(): number {
    return this.speedMultiplier;
  }

  public setSpeedMultiplier(value: number): void {
    this.speedMultiplier = value;
  }

  public getCost(): number {
    return this.cost;
  }

  public setCost(cost: number): void {
    this.cost = cost;
  }

  public getDeposit(): Deposit | null {
    return this.deposit;
  }

  public setDeposit(deposit: Deposit | null): void {
    this.deposit = deposit;
  }

  public hasDeposit(): boolean {
    return this.deposit !== null;
  }

  public getBuilding(): Building | null {
    return this.building;
  }

  public setBuilding(building: Building | null): void {
    this.building = building;
  }

  /**
   * Освобождает клетку от разрушенного здания. Занятость переходит к
   * месторождению, если оно здесь есть: иначе снесённый рудник оставил бы
   * непроходимую клетку. Стоимость и множитель скорости возвращаются к
   * значениям пустой клетки.
   */
  public releaseBuilding(): void {
    this.building = null;
    this.occupied = this.deposit !== null;
    this.passable = this.deposit === null;
    this.cost = gameConfig.world.defaultTileCost;
    this.speedMultiplier = 1;
  }

  public hasBuilding(): boolean {
    return this.building !== null;
  }
}
