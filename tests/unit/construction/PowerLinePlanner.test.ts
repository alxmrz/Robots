import PowerLinePlanner from "@app/construction/PowerLinePlanner";
import ConstructionQueue from "@app/construction/ConstructionQueue";
import BuildingRegistry from "@app/buildings/BuildingRegistry";
import WorldMap from "@app/world/WorldMap";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";
import type Building from "@app/buildings/Building";
import { blockSquare } from "../../helpers/grid";
import type { PowerLineMap } from "@app/construction/PowerLinePlanner";

const registry = new BuildingRegistry();
const RANGE = gameConfig.energy.powerLinkRangeTiles;
const RADIUS = gameConfig.energy.powerLineRadius;

function makePlanner(): {
  planner: PowerLinePlanner;
  map: WorldMap;
  queue: ConstructionQueue;
} {
  return {
    planner: new PowerLinePlanner(registry),
    map: new WorldMap(),
    queue: new ConstructionQueue(),
  };
}

function distance(first: Point, second: Point): number {
  return Math.hypot(first.getX() - second.getX(), first.getY() - second.getY());
}

function stepsOf(cells: Point[]): number[] {
  return cells.map((cell, index) =>
    index === 0 ? distance(new Point(10, 10), cell) : distance(cells[index - 1]!, cell)
  );
}

test("трасса ставит опоры с шагом не больше десяти", function () {
  const { planner, map, queue } = makePlanner();
  const target = makeBuilding("mine", 60, 10, "active");
  map.addBuilding(target);

  const cells = planner.plan(map, queue, new Point(10, 10), target, 12);

  expect(cells.length).toBeGreaterThan(1);
  stepsOf(cells).forEach((step) => expect(step).toBeLessThanOrEqual(RANGE));
});

test("последняя опора покрывает цель", function () {
  const { planner, map, queue } = makePlanner();
  const target = makeBuilding("mine", 60, 10, "active");
  map.addBuilding(target);

  const cells = planner.plan(map, queue, new Point(10, 10), target, 12);
  const last = cells[cells.length - 1]!;

  expect(distance(last, new Point(60, 10))).toBeLessThanOrEqual(RADIUS);
});

test("нет свободной клетки — трасса обрывается", function () {
  const { planner, map, queue } = makePlanner();
  const target = makeBuilding("mine", 40, 10, "active");
  map.addBuilding(target);
  blockSquare(map, new Point(20, 10), RANGE);

  const cells = planner.plan(map, queue, new Point(10, 10), target, 12);

  expect(cells).toHaveLength(0);
  expect(queue.isEmpty()).toBe(true);
});

test("не больше опор за такт", function () {
  const { planner, map, queue } = makePlanner();
  const target = makeBuilding("mine", 60, 10, "active");
  map.addBuilding(target);

  const cells = planner.plan(map, queue, new Point(10, 10), target, 2);

  expect(cells.length).toBeLessThanOrEqual(2);
  expect(queue.size()).toBe(cells.length);
});

test("каждая опора становится задачей стройки", function () {
  const { planner, map, queue } = makePlanner();
  const target = makeBuilding("mine", 60, 10, "active");
  map.addBuilding(target);

  const cells = planner.plan(map, queue, new Point(10, 10), target, 12);

  expect(queue.size()).toBe(cells.length);
  expect(
    map.getBuildings().filter((building: Building) => building.getType() === "powerLine")
  ).toHaveLength(cells.length);
});

test("чистая трасса идёт шагами до цели", function () {
  const { planner } = makePlanner();
  const target = makeBuilding("mine", 40, 10, "active");

  const cells = planner.stepCells(new Point(10, 10), target, RANGE);
  const last = cells[cells.length - 1]!;

  expect(cells.length).toBeGreaterThan(0);
  stepsOf(cells).forEach((step) => expect(step).toBeLessThanOrEqual(RANGE));
  expect(distance(last, new Point(40, 10))).toBeLessThanOrEqual(RADIUS);
});

test("бюджет ноль — опор нет", function () {
  const { planner, map, queue } = makePlanner();
  const target = makeBuilding("mine", 40, 10, "active");
  map.addBuilding(target);

  expect(planner.plan(map, queue, new Point(10, 10), target, 0)).toHaveLength(0);
  expect(queue.isEmpty()).toBe(true);
});


test("шаг, уводящий от цели, трассу не продолжает", function () {
  const planner = new PowerLinePlanner(registry);
  const queue = new ConstructionQueue();
  const map = freeCellsMap([new Point(44, 47)], new Point(40, 40));
  const target = makeBuilding("mine", 47, 40, "active");

  expect(planner.plan(map, queue, new Point(40, 40), target, RANGE)).toHaveLength(0);
  expect(queue.isEmpty()).toBe(true);
});

function freeCellsMap(cells: Point[], poleAt?: Point): PowerLineMap {
  return {
    isInBounds: () => true,
    isFree: (x, y) => cells.some((cell) => cell.equals(new Point(x, y))),
    getBuildingAt: (x, y) => buildingAtPole(poleAt, x, y),
    addBuilding: () => undefined,
  };
}

function buildingAtPole(poleAt: Point | undefined, x: number, y: number): Building | null {
  return isPoleAt(poleAt, x, y) ? makeBuilding("powerLine", x, y) : null;
}

function isPoleAt(poleAt: Point | undefined, x: number, y: number): boolean {
  return poleAt !== undefined && poleAt.equals(new Point(x, y));
}
