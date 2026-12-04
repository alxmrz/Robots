import gameConfig from "@app/config/gameConfig";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";

export default class MapGenerator {
  constructor(map, random) {
    this.map = map;
    this.random = random;
    this.radius = gameConfig.world.depositShapeRadius;
  }

  generate() {
    gameConfig.economy.minableResources.forEach((resource) => this.placeDeposits(resource));

    return this.map;
  }

  placeDeposits(resourceType) {
    for (let index = 0; index < gameConfig.world.depositsPerResource; index += 1) {
      this.placeDeposit(resourceType);
    }
  }

  placeDeposit(resourceType) {
    const cells = this.findPlacement();
    if (!cells) {
      return;
    }

    this.createDeposit(resourceType, cells);
  }

  findPlacement() {
    const randomCells = this.tryRandomPlacements();
    if (randomCells) {
      return randomCells;
    }

    return this.findDeterministicPlacement();
  }

  tryRandomPlacements() {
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

  findDeterministicPlacement() {
    for (let y = this.radius; y < this.map.getHeightTiles() - this.radius; y += 1) {
      const cells = this.findPlacementInRow(y);
      if (cells) {
        return cells;
      }
    }

    return null;
  }

  findPlacementInRow(y) {
    for (let x = this.radius; x < this.map.getWidthTiles() - this.radius; x += 1) {
      const cells = this.buildDiamond(x, y);
      if (this.isPlacementFree(cells)) {
        return cells;
      }
    }

    return null;
  }

  buildDiamond(centerX, centerY) {
    const cells = [new Point(centerX, centerY)];

    for (let offset = 1; offset <= this.radius; offset += 1) {
      cells.push(new Point(centerX - offset, centerY));
      cells.push(new Point(centerX + offset, centerY));
      cells.push(new Point(centerX, centerY - offset));
      cells.push(new Point(centerX, centerY + offset));
    }

    return cells;
  }

  isPlacementFree(cells) {
    return cells.every((cell) => this.isCellFree(cell));
  }

  isCellFree(cell) {
    if (!this.map.isInBounds(cell.getX(), cell.getY())) {
      return false;
    }

    if (!this.map.isFree(cell.getX(), cell.getY())) {
      return false;
    }

    return !this.map.isStartZone(cell.getX(), cell.getY());
  }

  createDeposit(resourceType, cells) {
    const deposit = new Deposit(resourceType, gameConfig.world.depositAmount, cells);
    this.map.addDeposit(deposit);

    return deposit;
  }
}
