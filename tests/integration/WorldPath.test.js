import WorldMap from "@app/world/WorldMap";
import MapGenerator from "@app/world/MapGenerator";
import PathFinder from "@app/pathfinding/PathFinder";
import Random from "@app/core/Random";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";

function generatedMap(seed = gameConfig.world.seed) {
  return new MapGenerator(new WorldMap(), new Random(seed)).generate();
}

function isFreeCell(map, point) {
  return map.isFree(point.getX(), point.getY());
}

function touchesDeposit(map, point) {
  return map.getDepositAt(point.getX(), point.getY()) !== null;
}

test("сгенерированная карта даёт путь между свободными клетками", function () {
  const map = generatedMap();
  const finder = new PathFinder(map);
  const from = new Point(0, 0);
  const to = new Point(99, 99);

  const result = finder.findPath(from, to);

  expect(result).not.toBeNull();
  result.path.forEach((cell) => {
    expect(isFreeCell(map, cell)).toBe(true);
  });
  expect(result.path[0].equals(from)).toBe(true);
  expect(result.path[result.path.length - 1].equals(to)).toBe(true);
});

test("месторождение блокирует прямой путь и обходится", function () {
  const map = generatedMap();
  const finder = new PathFinder(map);
  const center = map.getDeposits()[0].getCells()[0];
  const from = findFreeLeft(map, center);
  const to = findFreeRight(map, center);

  const result = finder.findPath(from, to);

  expect(result).not.toBeNull();
  result.path.forEach((cell) => {
    expect(touchesDeposit(map, cell)).toBe(false);
  });
});

function findFreeLeft(map, center) {
  let offset = 1;
  while (!isFreeCell(map, new Point(center.getX() - offset, center.getY()))) {
    offset += 1;
  }

  return new Point(center.getX() - offset, center.getY());
}

function findFreeRight(map, center) {
  let offset = 1;
  while (!isFreeCell(map, new Point(center.getX() + offset, center.getY()))) {
    offset += 1;
  }

  return new Point(center.getX() + offset, center.getY());
}

test("цель внутри месторождения недостижима", function () {
  const map = generatedMap();
  const finder = new PathFinder(map);
  const target = map.getDeposits()[0].getCells()[0];

  expect(finder.findPath(new Point(0, 0), target)).toBeNull();
});
