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
    for (let attempt = 0; attempt < gameConfig.world.depositPlacementAttempts; attempt += 1) {
      const cells = this.buildDiamond(
        this.random.nextInt(this.radius, this.map.getWidthTiles() - 1 - this.radius),
        this.random.nextInt(this.radius, this.map.getHeightTiles() - 1 - this.radius)
      );

      if (this.isPlacementFree(cells)) {
        return cells;
      }
    }

    return null;
  }

  private findDeterministicPlacement(): Point[] | null {
    for (let y = this.radius; y < this.map.getHeightTiles() - this.radius; y += 1) {
      const cells = this.findPlacementInRow(y);
      if (cells) {
        return cells;
      }
    }

    return null;
  }

  private findPlacementInRow(y: number): Point[] | null {
    for (let x = this.radius; x < this.map.getWidthTiles() - this.radius; x += 1) {
      const cells = this.buildDiamond(x, y);
      if (this.isPlacementFree(cells)) {
        return cells;
      }
    }

    return null;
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
    if (!this.map.isInBounds(cell.getX(), cell.getY())) {
      return false;
    }

    if (!this.map.isFree(cell.getX(), cell.getY())) {
      return false;
    }

    return !this.map.isStartZone(cell.getX(), cell.getY());
  }

  private createDeposit(resourceType: ResourceType, cells: Point[]): Deposit {
    const deposit = new Deposit(resourceType, gameConfig.world.depositAmount, cells);
    this.map.addDeposit(deposit);

    return deposit;
  }
}
