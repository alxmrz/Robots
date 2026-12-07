import WorldMap from "@app/world/WorldMap";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import type Tile from "@app/world/Tile";
import Building from "@app/buildings/Building";
import { createDefinition } from "@app/buildings/BuildingDefinition";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";

const SIZE = gameConfig.world.tileSizePx;

function makeMap(): WorldMap {
  return new WorldMap();
}

function tileAt(map: WorldMap, x: number, y: number): Tile {
  const tile = map.getTile(x, y);

  if (!tile) {
    throw new Error(`нет клетки ${x},${y}`);
  }

  return tile;
}

test("размеры карты", function () {
  const map = makeMap();

  expect(map.getWidthTiles()).toBe(100);
  expect(map.getHeightTiles()).toBe(100);
  expect(map.getWidthPx()).toBe(5000);
  expect(map.getHeightPx()).toBe(5000);
});

test("границы клеток", function () {
  const map = makeMap();

  expect(map.isInBounds(0, 0)).toBe(true);
  expect(map.isInBounds(99, 99)).toBe(true);
  expect(map.isInBounds(-1, 0)).toBe(false);
  expect(map.isInBounds(100, 0)).toBe(false);
  expect(map.isInBounds(0, -1)).toBe(false);
  expect(map.isInBounds(0, 100)).toBe(false);
});

test("getTile за границей — null", function () {
  const map = makeMap();

  expect(map.getTile(100, 0)).toBeNull();
  expect(map.getTile(0, 0)).not.toBeNull();
});

test("getDepositAt за границей — null", function () {
  const map = makeMap();

  expect(map.getDepositAt(100, 0)).toBeNull();
  expect(map.getDepositAt(0, 0)).toBeNull();
});

test("addDeposit игнорирует клетки за границей", function () {
  const map = makeMap();
  const deposit = new Deposit("stone", 600, [new Point(0, 0), new Point(500, 500)]);

  map.addDeposit(deposit);

  expect(tileAt(map, 0, 0).isOccupied()).toBe(true);
  expect(map.getDeposits()).toEqual([deposit]);
});


test("новая клетка свободна", function () {
  const map = makeMap();

  expect(map.isFree(0, 0)).toBe(true);
});

test("occupy и повторный occupy", function () {
  const map = makeMap();

  expect(map.occupy(5, 5)).toBe(true);
  expect(map.occupy(5, 5)).toBe(false);
  expect(tileAt(map, 5, 5).isOccupied()).toBe(true);
});

test("occupy за границей", function () {
  const map = makeMap();

  expect(map.occupy(100, 0)).toBe(false);
  expect(tileAt(map, 0, 0).isOccupied()).toBe(false);
});

test("isPassable на дороге", function () {
  const map = makeMap();
  const road = makeBuilding("road", 7, 7);
  map.addBuilding(road);
  map.applyBuildingPassage(road);

  expect(map.isFree(7, 7)).toBe(false);
  expect(map.isPassable(7, 7)).toBe(true);
  expect(map.isPassable(100, 0)).toBe(false);
});

test("applyBuildingPassage только для дороги", function () {
  const map = makeMap();
  const warehouse = makeBuilding("warehouse", 20, 20);
  map.addBuilding(warehouse);

  map.applyBuildingPassage(warehouse);

  expect(map.isPassable(20, 20)).toBe(false);
});

test("дорога ставит стоимость и множитель", function () {
  const map = makeMap();
  const road = makeBuilding("road", 12, 12);
  map.addBuilding(road);

  map.applyBuildingPassage(road);

  const tile = tileAt(map, 12, 12);
  expect(tile.isPassable()).toBe(true);
  expect(tile.getCost()).toBe(gameConfig.world.roadTileCost);
  expect(tile.getSpeedMultiplier()).toBe(gameConfig.world.roadSpeedMultiplier);
  expect(map.getTravelMultiplier(12, 12)).toBe(gameConfig.world.roadSpeedMultiplier);
  expect(map.getTravelMultiplier(0, 0)).toBe(1);
  expect(map.getTravelMultiplier(100, 100)).toBe(1);
});

test("applyBuildingPassage игнорирует клетки за границей", function () {
  const map = makeMap();
  const definition = createDefinition({
    type: "road",
    width: 2,
    height: 2,
    maxHp: 100,
    cost: { stone: 1 },
    buildSeconds: 3,
    consumption: 0,
    priority: 4,
    requiresDeposit: false,
    isEnergySource: false,
    passable: true,
  });
  const road = new Building(definition, 99, 99, "planned");

  expect(() => map.applyBuildingPassage(road)).not.toThrow();
  expect(map.isPassable(99, 99)).toBe(true);
  expect(map.isPassable(100, 100)).toBe(false);
});

test("cellToPixels — центр клетки", function () {
  const map = makeMap();

  expect(map.cellToPixels(0, 0).getX()).toBe(SIZE / 2);
  expect(map.cellToPixels(0, 0).getY()).toBe(SIZE / 2);
  expect(map.cellToPixels(3, 4).getX()).toBe(175);
  expect(map.cellToPixels(3, 4).getY()).toBe(225);
});

test("pixelsToCell", function () {
  const map = makeMap();

  expect(map.pixelsToCell(60, 60).getX()).toBe(1);
  expect(map.pixelsToCell(60, 60).getY()).toBe(1);
  expect(map.pixelsToCell(50, 50).getX()).toBe(1);
  expect(map.pixelsToCell(50, 50).getY()).toBe(1);
});

test("addDeposit занимает клетки", function () {
  const map = makeMap();
  const deposit = new Deposit("stone", 600, [new Point(2, 2), new Point(3, 2)]);

  map.addDeposit(deposit);

  expect(tileAt(map, 2, 2).isOccupied()).toBe(true);
  expect(tileAt(map, 3, 2).isOccupied()).toBe(true);
  expect(tileAt(map, 4, 2).isOccupied()).toBe(false);
});

test("getDepositAt", function () {
  const map = makeMap();
  const deposit = new Deposit("stone", 600, [new Point(2, 2)]);

  map.addDeposit(deposit);

  expect(map.getDepositAt(2, 2)).toBe(deposit);
  expect(map.getDepositAt(4, 2)).toBeNull();
});

test("getDeposits сохраняет порядок", function () {
  const map = makeMap();
  const first = new Deposit("stone", 600, [new Point(1, 1)]);
  const second = new Deposit("iron_ore", 600, [new Point(5, 5)]);

  map.addDeposit(first);
  map.addDeposit(second);

  expect(map.getDeposits()).toEqual([first, second]);
});

test("addDeposit связывает месторождение и клетки", function () {
  const map = makeMap();
  const deposit = new Deposit("iron_ore", 600, [new Point(10, 10), new Point(11, 10)]);

  map.addDeposit(deposit);

  deposit.getCells().forEach((cell) => {
    const tile = tileAt(map, cell.getX(), cell.getY());
    expect(tile.isOccupied()).toBe(true);
    expect(tile.getDeposit()).toBe(deposit);
  });
  expect(map.getDepositAt(10, 10)).toBe(deposit);
  expect(map.getDepositAt(11, 10)).toBe(deposit);
});

test("стартовая зона", function () {
  const map = makeMap();
  const bounds = map.getStartZoneBounds();

  expect(map.isStartZone(50, 50)).toBe(true);
  expect(map.isStartZone(bounds.x, bounds.y)).toBe(true);
  expect(bounds.width).toBe(gameConfig.world.startZoneSizeTiles);
  expect(bounds.height).toBe(gameConfig.world.startZoneSizeTiles);
  expect(map.isStartZone(bounds.x + bounds.width, bounds.y)).toBe(false);
  expect(map.isStartZone(0, 0)).toBe(false);
  expect(map.isStartZone(-1, -1)).toBe(false);
});

test("addBuilding занимает footprint", function () {
  const map = makeMap();
  const building = makeBuilding("warehouse", 10, 10);
  map.addBuilding(building);

  expect(tileAt(map, 10, 10).isOccupied()).toBe(true);
  expect(tileAt(map, 11, 10).isOccupied()).toBe(true);
  expect(tileAt(map, 10, 11).isOccupied()).toBe(true);
  expect(tileAt(map, 11, 11).isOccupied()).toBe(true);
  expect(tileAt(map, 12, 10).isOccupied()).toBe(false);
  expect(tileAt(map, 10, 12).isOccupied()).toBe(false);
  expect(map.isFree(10, 10)).toBe(false);
});

test("getBuildingAt", function () {
  const map = makeMap();
  const building = makeBuilding("warehouse", 10, 10);
  map.addBuilding(building);

  expect(map.getBuildingAt(10, 10)).toBe(building);
  expect(map.getBuildingAt(11, 11)).toBe(building);
  expect(map.getBuildingAt(20, 20)).toBeNull();
  expect(map.getBuildingAt(100, 0)).toBeNull();
});

test("getBuildings порядок", function () {
  const map = makeMap();
  const first = makeBuilding("warehouse", 10, 10);
  const second = makeBuilding("mine", 20, 20);
  map.addBuilding(first);
  map.addBuilding(second);

  expect(map.getBuildings()).toEqual([first, second]);
  expect(map.getBuildings()).not.toBe(map.getBuildings());
});

test("addBuilding игнорирует клетки за границей", function () {
  const map = makeMap();
  const building = makeBuilding("warehouse", 99, 99);

  expect(() => map.addBuilding(building)).not.toThrow();
  expect(map.getBuildingAt(99, 99)).toBe(building);
  expect(map.isFree(0, 0)).toBe(true);
});

test("удаление здания освобождает клетки", function () {
  const map = makeMap();
  const building = makeBuilding("warehouse", 10, 10);
  map.addBuilding(building);

  map.removeBuilding(building);

  expect(map.getBuildings()).toEqual([]);
  expect(map.isFree(10, 10)).toBe(true);
  expect(map.isFree(11, 11)).toBe(true);
  expect(map.isPassable(10, 10)).toBe(true);
  expect(map.getBuildingAt(10, 10)).toBeNull();
});

test("клетка месторождения остаётся занятой", function () {
  const map = makeMap();
  const deposit = new Deposit("iron_ore", 600, [new Point(20, 20)]);
  map.addDeposit(deposit);
  const mine = makeBuilding("mine", 20, 20);
  map.addBuilding(mine);

  map.removeBuilding(mine);

  expect(map.isFree(20, 20)).toBe(false);
  expect(map.isPassable(20, 20)).toBe(false);
  expect(map.getBuildingAt(20, 20)).toBeNull();
  expect(map.getDepositAt(20, 20)).toBe(deposit);
});

test("удаление дороги сбрасывает стоимость и скорость", function () {
  const map = makeMap();
  const road = makeBuilding("road", 12, 12);
  map.addBuilding(road);
  map.applyBuildingPassage(road);

  map.removeBuilding(road);

  const tile = tileAt(map, 12, 12);
  expect(tile.getCost()).toBe(gameConfig.world.defaultTileCost);
  expect(tile.getSpeedMultiplier()).toBe(1);
  expect(map.isPassable(12, 12)).toBe(true);
});

test("добавленное месторождение занимает клетку", function () {
  const map = makeMap();
  const deposit = new Deposit("stone", 300, [new Point(7, 7)]);

  map.addDeposit(deposit);

  expect(tileAt(map, 7, 7).isOccupied()).toBe(true);
  expect(tileAt(map, 7, 7).hasDeposit()).toBe(true);
});

test("клетка добавленного месторождения не застраивается", function () {
  const map = makeMap();
  const deposit = new Deposit("stone", 300, [new Point(7, 7)]);

  map.addDeposit(deposit);

  expect(map.isFree(7, 7)).toBe(false);
});
