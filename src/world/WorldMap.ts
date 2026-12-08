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
  private widthTiles: number;

  private heightTiles: number;

  private tileSizePx: number;

  private tiles: Tile[][];

  private deposits: Deposit[];

  private startZone: Rect;

  private buildings: Building[];

  public constructor() {
    this.widthTiles = gameConfig.world.widthTiles;
    this.heightTiles = gameConfig.world.heightTiles;
    this.tileSizePx = gameConfig.world.tileSizePx;
    this.tiles = this.createTiles();
    this.deposits = [];
    this.buildings = [];
    this.startZone = this.createStartZone();
  }

  private createTiles(): Tile[][] {
    return Array.from({ length: this.heightTiles }, (row, y) =>
      Array.from({ length: this.widthTiles }, (cell, x) => new Tile(x, y))
    );
  }

  private createStartZone(): Rect {
    const size = gameConfig.world.startZoneSizeTiles;
    const x = Math.floor((this.widthTiles - size) / 2);
    const y = Math.floor((this.heightTiles - size) / 2);

    return { x, y, width: size, height: size };
  }

  public getWidthTiles(): number {
    return this.widthTiles;
  }

  public getHeightTiles(): number {
    return this.heightTiles;
  }

  public getWidthPx(): number {
    return this.widthTiles * this.tileSizePx;
  }

  public getHeightPx(): number {
    return this.heightTiles * this.tileSizePx;
  }

  public isInBounds(x: number, y: number): boolean {
    return this.isAxisInBounds(x, this.widthTiles) && this.isAxisInBounds(y, this.heightTiles);
  }

  private isAxisInBounds(value: number, limit: number): boolean {
    return value >= 0 && value < limit;
  }

  public getTile(x: number, y: number): Tile | null {
    if (!this.isInBounds(x, y)) {
      return null;
    }

    return this.cellAt(x, y);
  }

  /**
   * Клетка по координатам внутри карты: `getTile` уже проверил границы, а сетка
   * создаётся целиком, поэтому элемент по этим индексам существует.
   */
  private cellAt(x: number, y: number): Tile {
    return (this.tiles[y] as Tile[])[x] as Tile;
  }

  public isFree(x: number, y: number): boolean {
    const tile = this.getTile(x, y);

    return tile ? !tile.isOccupied() : false;
  }

  public isPassable(x: number, y: number): boolean {
    const tile = this.getTile(x, y);

    return tile ? tile.isPassable() : false;
  }

  public occupy(x: number, y: number): boolean {
    const tile = this.getTile(x, y);

    return this.claim(tile);
  }

  private claim(tile: Tile | null): boolean {
    if (this.isTaken(tile)) {
      return false;
    }

    (tile as Tile).occupy();

    return true;
  }

  private isTaken(tile: Tile | null): boolean {
    return tile === null || tile.isOccupied();
  }

  public cellToPixels(x: number, y: number): Point {
    return new Point(
      x * this.tileSizePx + this.tileSizePx / 2,
      y * this.tileSizePx + this.tileSizePx / 2
    );
  }

  public pixelsToCell(px: number, py: number): Point {
    return new Point(Math.floor(px / this.tileSizePx), Math.floor(py / this.tileSizePx));
  }

  public getTravelMultiplier(x: number, y: number): number {
    const tile = this.getTile(x, y);

    if (!tile) {
      return 1;
    }

    return tile.getSpeedMultiplier();
  }

  public addDeposit(deposit: Deposit): void {
    this.deposits.push(deposit);
    deposit.getCells().forEach((cell) => this.attachDeposit(cell, deposit));
  }

  private attachDeposit(cell: Point, deposit: Deposit): void {
    const tile = this.getTile(cell.getX(), cell.getY());
    if (!tile) {
      return;
    }

    tile.occupy();
    tile.setDeposit(deposit);
  }

  public getDeposits(): Deposit[] {
    return this.deposits.slice();
  }

  public getDepositAt(x: number, y: number): Deposit | null {
    const tile = this.getTile(x, y);
    if (!tile) {
      return null;
    }

    return tile.getDeposit();
  }

  public addBuilding(building: Building): void {
    this.buildings.push(building);
    building.getCells().forEach((cell) => this.attachBuilding(cell, building));
  }

  private attachBuilding(cell: Point, building: Building): void {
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
  private openIfPassable(tile: Tile, building: Building): void {
    if (building.getDefinition().isPassable()) {
      tile.setPassable(true);
    }
  }

  public getBuildings(): Building[] {
    return this.buildings.slice();
  }

  public removeBuilding(building: Building): void {
    this.buildings = this.buildings.filter((candidate) => candidate !== building);
    building.getCells().forEach((cell) => this.releaseCell(cell));
  }

  private releaseCell(cell: Point): void {
    this.getTile(cell.getX(), cell.getY())?.releaseBuilding();
  }

  public applyBuildingPassage(building: Building): void {
    if (!building.getDefinition().isPassable()) {
      return;
    }

    building.getCells().forEach((cell) => this.openCell(cell));
  }

  private openCell(cell: Point): void {
    const tile = this.getTile(cell.getX(), cell.getY());
    if (!tile) {
      return;
    }

    tile.setPassable(true);
    tile.setCost(gameConfig.world.roadTileCost);
    tile.setSpeedMultiplier(gameConfig.world.roadSpeedMultiplier);
  }

  public getBuildingAt(x: number, y: number): Building | null {
    const tile = this.getTile(x, y);
    if (!tile) {
      return null;
    }

    return tile.getBuilding();
  }

  public isStartZone(x: number, y: number): boolean {
    return this.isInBounds(x, y) && this.withinStart(x, y);
  }

  private withinStart(x: number, y: number): boolean {
    const { x: startX, y: startY, width, height } = this.startZone;

    return this.isWithinStart(x, startX, width) && this.isWithinStart(y, startY, height);
  }

  private isWithinStart(value: number, start: number, size: number): boolean {
    return value >= start && value < start + size;
  }

  public getStartZoneBounds(): Rect {
    return { ...this.startZone };
  }
}
