import gameConfig from "@app/config/gameConfig";
import Point from "@app/core/Point";

const MS_PER_SECOND = 1000;
const MIN_FRACTION = 0;

export type UnitType = "tank" | "truck" | "combatRobot" | "builder" | "scout";

export interface UnitInfo {
  type: UnitType;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  busy: boolean;
  state?: string;
  cargoType?: string;
  cargoAmount?: number;
}

export interface UnitMap {
  cellToPixels(x: number, y: number): Point;
  pixelsToCell(x: number, y: number): Point;
  getTravelMultiplier(x: number, y: number): number;
}

export default class Unit {
  private type: UnitType;

  private map: UnitMap;

  private hp: number;

  private pixelPosition: Point;

  private cell: Point;

  private path: Point[];

  private targetIndex: number;

  private finished: boolean;

  public constructor(type: UnitType, map: UnitMap, cell: Point) {
    this.type = type;
    this.map = map;
    this.hp = gameConfig.units.hp[type];
    this.cell = new Point(cell.getX(), cell.getY());
    this.pixelPosition = map.cellToPixels(cell.getX(), cell.getY());
    this.path = [];
    this.targetIndex = 0;
    this.finished = true;
  }

  public getType(): UnitType {
    return this.type;
  }

  public getHp(): number {
    return this.hp;
  }

  public getMaxHp(): number {
    return gameConfig.units.hp[this.type];
  }

  public damage(amount: number): number {
    if (amount <= 0) {
      return 0;
    }

    const actual = Math.min(amount, this.hp);
    this.hp -= actual;

    return actual;
  }

  public isDestroyed(): boolean {
    return this.hp === 0;
  }

  public isBusy(): boolean {
    return !this.finished && this.path.length > 0;
  }

  public hasArrived(): boolean {
    return this.finished;
  }

  public getPosition(): Point {
    return new Point(this.cell.getX(), this.cell.getY());
  }

  public getPixelPosition(): Point {
    return new Point(this.pixelPosition.getX(), this.pixelPosition.getY());
  }

  public setPath(cells: Point[]): void {
    this.path = cells.map((cell) => this.map.cellToPixels(cell.getX(), cell.getY()));
    this.targetIndex = 1;
    this.finished = this.path.length <= 1;
  }

  public update(elapsedMs: number): void {
    if (this.canMove(elapsedMs)) {
      this.advance(this.distanceFor(elapsedMs));
    }
  }

  private canMove(elapsedMs: number): boolean {
    return elapsedMs > 0 && !this.finished;
  }

  private advance(remaining: number): void {
    this.stepAlong(remaining);
    this.finished = this.targetIndex >= this.path.length;
    this.refreshCell();
  }

  private stepAlong(remaining: number): void {
    if (this.shouldStep(remaining)) {
      this.advanceToTarget(this.path[this.targetIndex] as Point, remaining);
    }
  }

  private advanceToTarget(target: Point, remaining: number): void {
    this.stepAlong(this.stepToward(target, remaining));
  }

  private shouldStep(remaining: number): boolean {
    return remaining > MIN_FRACTION && this.targetIndex < this.path.length;
  }

  public distanceFor(elapsedMs: number): number {
    return (
      ((gameConfig.units.speedPxPerSecond * elapsedMs) / MS_PER_SECOND) *
      this.currentTravelMultiplier()
    );
  }

  public currentTravelMultiplier(): number {
    return this.map.getTravelMultiplier(this.cell.getX(), this.cell.getY());
  }

  private stepToward(target: Point, remaining: number): number {
    const distance = this.distanceTo(target);
    if (distance > remaining) {
      this.moveFraction(target, remaining / distance);
      return 0;
    }

    this.pixelPosition = new Point(target.getX(), target.getY());
    this.targetIndex += 1;

    return remaining - distance;
  }

  private distanceTo(target: Point): number {
    return Math.hypot(
      target.getX() - this.pixelPosition.getX(),
      target.getY() - this.pixelPosition.getY()
    );
  }

  private moveFraction(target: Point, fraction: number): void {
    const x = this.pixelPosition.getX() + (target.getX() - this.pixelPosition.getX()) * fraction;
    const y = this.pixelPosition.getY() + (target.getY() - this.pixelPosition.getY()) * fraction;

    this.pixelPosition = new Point(x, y);
  }

  private refreshCell(): void {
    this.cell = this.map.pixelsToCell(
      this.pixelPosition.getX(),
      this.pixelPosition.getY()
    );
  }

  public getInfo(): UnitInfo {
    return {
      type: this.type,
      x: this.cell.getX(),
      y: this.cell.getY(),
      hp: this.hp,
      maxHp: this.getMaxHp(),
      destroyed: this.isDestroyed(),
      busy: this.isBusy(),
    };
  }
}
