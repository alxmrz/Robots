import gameConfig from "@app/config/gameConfig";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import type { ResourceType } from "@app/economy/ResourceType";

export interface MapLike {
  getWidthTiles(): number;
  getHeightTiles(): number;
  isInBounds(x: number, y: number): boolean;
  isFree(x: number, y: number): boolean;
  isStartZone(x: number, y: number): boolean;
  addDeposit(deposit: Deposit): void;
}

export interface IntSource {
  nextInt(min: number, max: number): number;
}

export default class MapGenerator {
  private map: MapLike;

  private random: IntSource;

  private radius: number;

  public constructor(map: MapLike, random: IntSource) {
    this.map = map;
    this.random = random;
    this.radius = gameConfig.world.depositShapeRadius;
  }

  public generate(): MapLike {
    gameConfig.economy.minableResources.forEach((resource) => this.placeDeposits(resource));

    return this.map;
  }

  private placeDeposits(resourceType: ResourceType): void {
    for (let index = 0; index < gameConfig.world.depositsPerResource; index += 1) {
      this.placeDeposit(resourceType);
    }
  }

  private placeDeposit(resourceType: ResourceType): void {
    const cells = this.findPlacement();
    if (!cells) {
      return;
    }

    this.createDeposit(resourceType, cells);
  }

  private findPlacement(): Point[] | null {
    const randomCells = this.tryRandomPlacements();
    if (randomCells) {
      return randomCells;
    }

    return this.findDeterministicPlacement();
  }

  private tryRandomPlacements(): Point[] | null {
    return this.randomAttempt(0);
  }

  private randomAttempt(attempt: number): Point[] | null {
    if (attempt >= gameConfig.world.depositPlacementAttempts) {
      return null;
    }

    return this.placementOrRetry(attempt);
  }

  private placementOrRetry(attempt: number): Point[] | null {
    const center = this.randomCenter();
    const cells = this.buildDiamond(center.getX(), center.getY());

    return this.isPlacementFree(cells) ? cells : this.randomAttempt(attempt + 1);
  }

  private randomCenter(): Point {
    return new Point(
      this.random.nextInt(this.radius, this.map.getWidthTiles() - 1 - this.radius),
      this.random.nextInt(this.radius, this.map.getHeightTiles() - 1 - this.radius)
    );
  }

  private findDeterministicPlacement(): Point[] | null {
    return this.rowScan(this.radius);
  }

  private rowScan(y: number): Point[] | null {
    return this.hasRowLeft(y) ? this.rowPlacement(y) : null;
  }

  private rowPlacement(y: number): Point[] | null {
    return this.findPlacementInRow(y) ?? this.rowScan(y + 1);
  }

  private hasRowLeft(y: number): boolean {
    return y < this.map.getHeightTiles() - this.radius;
  }

  private findPlacementInRow(y: number): Point[] | null {
    return this.colScan(y, this.radius);
  }

  private colScan(y: number, x: number): Point[] | null {
    if (x >= this.map.getWidthTiles() - this.radius) {
      return null;
    }

    return this.rowMatch(y, x);
  }

  private rowMatch(y: number, x: number): Point[] | null {
    const cells = this.buildDiamond(x, y);

    return this.isPlacementFree(cells) ? cells : this.colScan(y, x + 1);
  }

  private buildDiamond(centerX: number, centerY: number): Point[] {
    const cells = [new Point(centerX, centerY)];

    for (let offset = 1; offset <= this.radius; offset += 1) {
      cells.push(new Point(centerX - offset, centerY));
      cells.push(new Point(centerX + offset, centerY));
      cells.push(new Point(centerX, centerY - offset));
      cells.push(new Point(centerX, centerY + offset));
    }

    return cells;
  }

  private isPlacementFree(cells: Point[]): boolean {
    return cells.every((cell) => this.isCellFree(cell));
  }

  private isCellFree(cell: Point): boolean {
    return (
      this.map.isInBounds(cell.getX(), cell.getY()) &&
      this.isOutsideStart(cell)
    );
  }

  private isOutsideStart(cell: Point): boolean {
    return (
      this.map.isFree(cell.getX(), cell.getY()) &&
      !this.map.isStartZone(cell.getX(), cell.getY())
    );
  }

  private createDeposit(resourceType: ResourceType, cells: Point[]): Deposit {
    const deposit = new Deposit(resourceType, gameConfig.world.depositAmount, cells);
    this.map.addDeposit(deposit);

    return deposit;
  }
}
