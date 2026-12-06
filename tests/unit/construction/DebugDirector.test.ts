import DebugDirector from "@app/construction/DebugDirector";
import ConstructionQueue from "@app/construction/ConstructionQueue";
import BuildingRegistry from "@app/buildings/BuildingRegistry";
import BuildingPlacement from "@app/buildings/BuildingPlacement";
import WorldMap from "@app/world/WorldMap";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";

function makeDirector(): { director: DebugDirector; queue: ConstructionQueue; map: WorldMap } {
  const map = new WorldMap();
  const queue = new ConstructionQueue();
  const registry = new BuildingRegistry();
  const placement = new BuildingPlacement(map);
  const director = new DebugDirector(queue, map, placement, registry);

  return { director, queue, map };
}

test("до интервала — тишина", function () {
  const { director, queue } = makeDirector();

  director.update(gameConfig.director.intervalMs - 1);

  expect(queue.isEmpty()).toBe(true);
});

test("интервал ставит задачи", function () {
  const { director, queue, map } = makeDirector();
  map.addDeposit(new Deposit("stone", 600, [new Point(20, 20)]));

  director.update(gameConfig.director.intervalMs);

  expect(queue.size()).toBe(2);
  expect(map.getBuildings().map((building) => building.getType()).sort()).toEqual([
    "mine",
    "warehouse",
  ]);
});

test("директор планирует подъезд", function () {
  const { director, queue, map } = makeDirector();
  map.addBuilding(makeBuilding("hq", 0, 0));

  director.update(gameConfig.director.intervalMs);

  const roads = map.getBuildings().filter((building) => building.getType() === "road");
  expect(roads.length).toBeGreaterThan(0);
  expect(queue.size()).toBeGreaterThan(2);
});

test("нет дублей", function () {
  const { director, queue, map } = makeDirector();
  map.addDeposit(new Deposit("stone", 600, [new Point(20, 20)]));

  director.update(gameConfig.director.intervalMs);
  const sizeAfterFirst = queue.size();
  const buildingsAfterFirst = map.getBuildings().length;
  director.update(gameConfig.director.intervalMs);

  expect(queue.size()).toBe(sizeAfterFirst);
  expect(map.getBuildings()).toHaveLength(buildingsAfterFirst);
});

test("нулевой интервал игнорируется", function () {
  const { director, queue } = makeDirector();

  director.update(0);

  expect(queue.isEmpty()).toBe(true);
});

test("рудник без месторождения не ставится", function () {
  const { director, queue, map } = makeDirector();

  director.update(gameConfig.director.intervalMs);

  const types = map.getBuildings().map((building) => building.getType());
  expect(types).toEqual(["warehouse"]);
  expect(queue.size()).toBe(1);
});

test("месторождение без свободного подхода пропускается", function () {
  const { director, queue, map } = makeDirector();
  map.addDeposit(new Deposit("stone", 600, [new Point(20, 20)]));
  occupyNeighbors(map, 20, 20);

  director.update(gameConfig.director.intervalMs);

  const types = map.getBuildings().map((building) => building.getType());
  expect(types).toEqual(["warehouse"]);
  expect(queue.size()).toBe(1);
});

function occupyNeighbors(map: WorldMap, x: number, y: number): void {
  [
    [x - 1, y],
    [x + 1, y],
    [x, y - 1],
    [x, y + 1],
  ].forEach(([neighborX, neighborY]) => map.occupy(neighborX!, neighborY!));
}

test("склад ищется вне стартовой зоны, если она занята", function () {
  const map = new WorldMap();
  const zone = map.getStartZoneBounds();
  const registry = new BuildingRegistry();
  const placement = new BuildingPlacement(map);
  const queue = new ConstructionQueue();
  const director = new DebugDirector(queue, map, placement, registry);
  fillRect(map, zone);

  director.update(gameConfig.director.intervalMs);

  const warehouse = map.getBuildings().find((building) => building.getType() === "warehouse");
  expect(warehouse).toBeDefined();
  expect(map.isStartZone(warehouse!.getX(), warehouse!.getY())).toBe(false);
});

test("нет места для склада — задача не ставится", function () {
  const map = new WorldMap();
  fillRect(map, {
    x: 0,
    y: 0,
    width: map.getWidthTiles(),
    height: map.getHeightTiles(),
  });
  const registry = new BuildingRegistry();
  const placement = new BuildingPlacement(map);
  const queue = new ConstructionQueue();
  const director = new DebugDirector(queue, map, placement, registry);

  director.update(gameConfig.director.intervalMs);

  expect(queue.isEmpty()).toBe(true);
});

function fillRect(
  map: WorldMap,
  rect: { x: number; y: number; width: number; height: number }
): void {
  for (let y = rect.y; y < rect.y + rect.height; y += 1) {
    for (let x = rect.x; x < rect.x + rect.width; x += 1) {
      map.occupy(x, y);
    }
  }
}
