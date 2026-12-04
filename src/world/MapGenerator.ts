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
  map: MapLike;

  random: IntSource;

  radius: number;

  constructor(map: MapLike, random: IntSource) {
    this.map = map;
    this.random = random;
    this.radius = gameConfig.world.depositShapeRadius;
  }

  generate(): MapLike {
    gameConfig.economy.minableResources.forEach((resource) => this.placeDeposits(resource));

    return this.map;
  }

  placeDeposits(resourceType: ResourceType): void {
    for (let index = 0; index < gameConfig.world.depositsPerResource; index += 1) {
      this.placeDeposit(resourceType);
    }
  }

  placeDeposit(resourceType: ResourceType): void {
    const cells = this.findPlacement();
    if (!cells) {
      return;
    }

    this.createDeposit(resourceType, cells);
  }

  findPlacement(): Point[] | null {
    const randomCells = this.tryRandomPlacements();
    if (randomCells) {
      return randomCells;
    }

    return this.findDeterministicPlacement();
  }

  tryRandomPlacements(): Point[] | null {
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

  findDeterministicPlacement(): Point[] | null {
    for (let y = this.radius; y < this.map.getHeightTiles() - this.radius; y += 1) {
      const cells = this.findPlacementInRow(y);
      if (cells) {
        return cells;
      }
    }

    return null;
  }

  findPlacementInRow(y: number): Point[] | null {
    for (let x = this.radius; x < this.map.getWidthTiles() - this.radius; x += 1) {
      const cells = this.buildDiamond(x, y);
      if (this.isPlacementFree(cells)) {
        return cells;
      }
    }

    return null;
  }

  buildDiamond(centerX: number, centerY: number): Point[] {
    const cells = [new Point(centerX, centerY)];

    for (let offset = 1; offset <= this.radius; offset += 1) {
      cells.push(new Point(centerX - offset, centerY));
      cells.push(new Point(centerX + offset, centerY));
      cells.push(new Point(centerX, centerY - offset));
      cells.push(new Point(centerX, centerY + offset));
    }

    return cells;
  }

  isPlacementFree(cells: Point[]): boolean {
    return cells.every((cell) => this.isCellFree(cell));
  }

  isCellFree(cell: Point): boolean {
    if (!this.map.isInBounds(cell.getX(), cell.getY())) {
      return false;
    }

    if (!this.map.isFree(cell.getX(), cell.getY())) {
      return false;
    }

    return !this.map.isStartZone(cell.getX(), cell.getY());
  }

  createDeposit(resourceType: ResourceType, cells: Point[]): Deposit {
    const deposit = new Deposit(resourceType, gameConfig.world.depositAmount, cells);
    this.map.addDeposit(deposit);

    return deposit;
  }
}
