import WorldMap from "@app/world/WorldMap";
import PathFinder from "@app/pathfinding/PathFinder";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import type { PathResult } from "@app/pathfinding/PathFinder";
import { makeBuilding } from "../../helpers/buildings";

interface FinderSetup {
  map: WorldMap;
  finder: PathFinder;
}

function makeFinder(): FinderSetup {
  const map = new WorldMap();

  return { map, finder: new PathFinder(map) };
}

function keys(path: Point[]): string[] {
  return path.map((cell) => `${cell.getX()},${cell.getY()}`);
}

function isOrthogonal(path: Point[]): boolean {
  return path.slice(1).every((cell, index) => {
    const previous = path[index]!;

    return Math.abs(cell.getX() - previous.getX()) + Math.abs(cell.getY() - previous.getY()) === 1;
  });
}

function isInsideColumn(cell: Point): boolean {
  return cell.getX() === 2 && insideRow(cell);
}

function insideRow(cell: Point): boolean {
  return cell.getY() <= 2 && cell.getY() >= 0;
}

function found(result: PathResult | null): PathResult {
  if (!result) {
    throw new Error("ожидался путь");
  }

  return result;
}

test("прямой путь", function () {
  const { finder } = makeFinder();
  const from = new Point(0, 0);
  const to = new Point(3, 0);

  const result = found(finder.findPath(from, to));

  expect(result.path).toHaveLength(4);
  expect(keys(result.path)).toEqual(["0,0", "1,0", "2,0", "3,0"]);
  expect(isOrthogonal(result.path)).toBe(true);
  expect(result.cost).toBe(3 * gameConfig.world.defaultTileCost);
});

test("цель совпадает со стартом", function () {
  const { finder } = makeFinder();
  const start = new Point(5, 5);

  const result = found(finder.findPath(start, start));

  expect(result.path).toHaveLength(1);
  expect(result.path[0]).toBe(start);
  expect(result.cost).toBe(0);
});

test("обход препятствия", function () {
  const { map, finder } = makeFinder();
  ([[2, 0], [2, 1], [2, 2]] as [number, number][]).forEach(([x, y]) => map.occupy(x, y));

  const result = found(finder.findPath(new Point(0, 0), new Point(4, 0)));

  expect(result).not.toBeNull();
  result.path.forEach((cell) => expect(isInsideColumn(cell)).toBe(false));
  expect(isOrthogonal(result.path)).toBe(true);
});

test("дорога выгоднее обычной клетки", function () {
  const { map, finder } = makeFinder();
  ([[1, 0], [2, 0], [2, 1]] as [number, number][]).forEach(([x, y]) => {
    map.getTile(x, y)!.setCost(gameConfig.world.roadTileCost);
  });

  const result = found(finder.findPath(new Point(0, 0), new Point(2, 2)));

  expect(keys(result.path)).toEqual(["0,0", "1,0", "2,0", "2,1", "2,2"]);
  expect(result.cost).toBe(3 * gameConfig.world.roadTileCost + gameConfig.world.defaultTileCost);
});

test("цель отрезана", function () {
  const { map, finder } = makeFinder();
  ([[1, 0], [0, 1], [2, 1], [1, 2]] as [number, number][]).forEach(([x, y]) => map.occupy(x, y));

  expect(finder.findPath(new Point(0, 0), new Point(1, 1))).toBeNull();
});

test("цель за границей", function () {
  const { finder } = makeFinder();

  expect(finder.findPath(new Point(0, 0), new Point(100, 0))).toBeNull();
});

test("старт за границей", function () {
  const { finder } = makeFinder();

  expect(finder.findPath(new Point(-1, 0), new Point(5, 5))).toBeNull();
});

test("старт занят", function () {
  const { map, finder } = makeFinder();
  map.occupy(0, 0);

  expect(finder.findPath(new Point(0, 0), new Point(5, 5))).toBeNull();
});

test("цель занята", function () {
  const { map, finder } = makeFinder();
  map.occupy(5, 5);

  expect(finder.findPath(new Point(0, 0), new Point(5, 5))).toBeNull();
});

test("стоимость с дорогой", function () {
  const { map, finder } = makeFinder();
  map.getTile(1, 0)!.setCost(gameConfig.world.roadTileCost);

  const result = found(finder.findPath(new Point(0, 0), new Point(1, 0)));

  expect(result.cost).toBe(gameConfig.world.roadTileCost);
});

test("здание не проходимо, дорога проходима", function () {
  const { map, finder } = makeFinder();
  const warehouse = makeBuilding("warehouse", 1, 0);
  const road = makeBuilding("road", 1, 1);
  map.addBuilding(warehouse);
  map.addBuilding(road);
  map.getTile(1, 1)!.setPassable(true);

  expect(finder.findPath(new Point(1, 0), new Point(1, 0))).toBeNull();
  expect(finder.findPath(new Point(0, 1), new Point(1, 1))).not.toBeNull();
});
