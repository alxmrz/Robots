import gameConfig from "@app/config/gameConfig";
import Tile from "@app/world/Tile";
import Point from "@app/core/Point";
import type Deposit from "@app/world/Deposit";
import type Building from "@app/buildings/Building";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export default class WorldMap {
  widthTiles: number;

  heightTiles: number;

  tileSizePx: number;

  tiles: Tile[][];

  deposits: Deposit[];

  startZone: Rect;

  buildings: Building[];

  constructor() {
    this.widthTiles = gameConfig.world.widthTiles;
    this.heightTiles = gameConfig.world.heightTiles;
    this.tileSizePx = gameConfig.world.tileSizePx;
    this.tiles = this.createTiles();
    this.deposits = [];
    this.buildings = [];
    this.startZone = this.createStartZone();
  }

  createTiles(): Tile[][] {
    return Array.from({ length: this.heightTiles }, (row, y) =>
      Array.from({ length: this.widthTiles }, (cell, x) => new Tile(x, y))
    );
  }

  createStartZone(): Rect {
    const size = gameConfig.world.startZoneSizeTiles;
    const x = Math.floor((this.widthTiles - size) / 2);
    const y = Math.floor((this.heightTiles - size) / 2);

    return { x, y, width: size, height: size };
  }

  getWidthTiles(): number {
    return this.widthTiles;
  }

  getHeightTiles(): number {
    return this.heightTiles;
  }

  getWidthPx(): number {
    return this.widthTiles * this.tileSizePx;
  }

  getHeightPx(): number {
    return this.heightTiles * this.tileSizePx;
  }

  isInBounds(x: number, y: number): boolean {
    return x >= 0 && x < this.widthTiles && y >= 0 && y < this.heightTiles;
  }

  getTile(x: number, y: number): Tile | null {
    if (!this.isInBounds(x, y)) {
      return null;
    }

    return this.tiles[y]![x]!;
  }

  isFree(x: number, y: number): boolean {
    if (!this.isInBounds(x, y)) {
      return false;
    }

    return !this.tiles[y]![x]!.isOccupied();
  }

  isPassable(x: number, y: number): boolean {
    if (!this.isInBounds(x, y)) {
      return false;
    }

    return this.tiles[y]![x]!.isPassable();
  }

  occupy(x: number, y: number): boolean {
    if (!this.isFree(x, y)) {
      return false;
    }

    this.tiles[y]![x]!.occupy();

    return true;
  }

  cellToPixels(x: number, y: number): Point {
    return new Point(
      x * this.tileSizePx + this.tileSizePx / 2,
      y * this.tileSizePx + this.tileSizePx / 2
    );
  }

  pixelsToCell(px: number, py: number): Point {
    return new Point(Math.floor(px / this.tileSizePx), Math.floor(py / this.tileSizePx));
  }

  getTravelMultiplier(x: number, y: number): number {
    const tile = this.getTile(x, y);

    if (!tile) {
      return 1;
    }

    return tile.getSpeedMultiplier();
  }

  addDeposit(deposit: Deposit): void {
    this.deposits.push(deposit);
    deposit.getCells().forEach((cell) => this.attachDeposit(cell, deposit));
  }

  attachDeposit(cell: Point, deposit: Deposit): void {
    const tile = this.getTile(cell.getX(), cell.getY());
    if (!tile) {
      return;
    }

    tile.occupy();
    tile.setDeposit(deposit);
  }

  getDeposits(): Deposit[] {
    return this.deposits.slice();
  }

  getDepositAt(x: number, y: number): Deposit | null {
    const tile = this.getTile(x, y);
    if (!tile) {
      return null;
    }

    return tile.getDeposit();
  }

  addBuilding(building: Building): void {
    this.buildings.push(building);
    building.getCells().forEach((cell) => this.attachBuilding(cell, building));
  }

  attachBuilding(cell: Point, building: Building): void {
    const tile = this.getTile(cell.getX(), cell.getY());
    if (!tile) {
      return;
    }

    tile.occupy();
    tile.setBuilding(building);
    this.openIfPassable(tile, building);
  }

  /**
   * Проходимое здание (дорога) не перекрывает движение уже на площадке;
   * скорость и стоимость клетки появляются только при активации.
   */
  openIfPassable(tile: Tile, building: Building): void {
    if (building.getDefinition().isPassable()) {
      tile.setPassable(true);
    }
  }

  getBuildings(): Building[] {
    return this.buildings.slice();
  }

  applyBuildingPassage(building: Building): void {
    if (!building.getDefinition().isPassable()) {
      return;
    }

    building.getCells().forEach((cell) => this.openCell(cell));
  }

  openCell(cell: Point): void {
    const tile = this.getTile(cell.getX(), cell.getY());
    if (!tile) {
      return;
    }

    tile.setPassable(true);
    tile.setCost(gameConfig.world.roadTileCost);
    tile.setSpeedMultiplier(gameConfig.world.roadSpeedMultiplier);
  }

  getBuildingAt(x: number, y: number): Building | null {
    const tile = this.getTile(x, y);
    if (!tile) {
      return null;
    }

    return tile.getBuilding();
  }

  isStartZone(x: number, y: number): boolean {
    if (!this.isInBounds(x, y)) {
      return false;
    }

    const { x: startX, y: startY, width, height } = this.startZone;

    return x >= startX && x < startX + width && y >= startY && y < startY + height;
  }

  getStartZoneBounds(): Rect {
    return { ...this.startZone };
  }
}
