import gameConfig from "@app/config/gameConfig";
import Tile from "@app/world/Tile";
import Point from "@app/core/Point";

export default class WorldMap {
  constructor() {
    this.widthTiles = gameConfig.world.widthTiles;
    this.heightTiles = gameConfig.world.heightTiles;
    this.tileSizePx = gameConfig.world.tileSizePx;
    this.tiles = this.createTiles();
    this.deposits = [];
    this.startZone = this.createStartZone();
  }

  createTiles() {
    return Array.from({ length: this.heightTiles }, (row, y) =>
      Array.from({ length: this.widthTiles }, (cell, x) => new Tile(x, y))
    );
  }

  createStartZone() {
    const size = gameConfig.world.startZoneSizeTiles;
    const x = Math.floor((this.widthTiles - size) / 2);
    const y = Math.floor((this.heightTiles - size) / 2);

    return { x, y, width: size, height: size };
  }

  getWidthTiles() {
    return this.widthTiles;
  }

  getHeightTiles() {
    return this.heightTiles;
  }

  getWidthPx() {
    return this.widthTiles * this.tileSizePx;
  }

  getHeightPx() {
    return this.heightTiles * this.tileSizePx;
  }

  isInBounds(x, y) {
    return x >= 0 && x < this.widthTiles && y >= 0 && y < this.heightTiles;
  }

  getTile(x, y) {
    if (!this.isInBounds(x, y)) {
      return null;
    }

    return this.tiles[y][x];
  }

  isFree(x, y) {
    if (!this.isInBounds(x, y)) {
      return false;
    }

    return !this.tiles[y][x].isOccupied();
  }

  occupy(x, y) {
    if (!this.isFree(x, y)) {
      return false;
    }

    this.tiles[y][x].occupy();

    return true;
  }

  cellToPixels(x, y) {
    return new Point(
      x * this.tileSizePx + this.tileSizePx / 2,
      y * this.tileSizePx + this.tileSizePx / 2
    );
  }

  pixelsToCell(px, py) {
    return new Point(Math.floor(px / this.tileSizePx), Math.floor(py / this.tileSizePx));
  }

  addDeposit(deposit) {
    this.deposits.push(deposit);
    deposit.getCells().forEach((cell) => this.attachDeposit(cell, deposit));
  }

  attachDeposit(cell, deposit) {
    const tile = this.getTile(cell.getX(), cell.getY());
    if (!tile) {
      return;
    }

    tile.occupy();
    tile.setDeposit(deposit);
  }

  getDeposits() {
    return this.deposits.slice();
  }

  getDepositAt(x, y) {
    const tile = this.getTile(x, y);
    if (!tile) {
      return null;
    }

    return tile.getDeposit();
  }

  isStartZone(x, y) {
    if (!this.isInBounds(x, y)) {
      return false;
    }

    const { x: startX, y: startY, width, height } = this.startZone;

    return x >= startX && x < startX + width && y >= startY && y < startY + height;
  }

  getStartZoneBounds() {
    return { ...this.startZone };
  }
}
