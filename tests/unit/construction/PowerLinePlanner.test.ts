import PowerLinePlanner from "@app/construction/PowerLinePlanner";
import ConstructionQueue from "@app/construction/ConstructionQueue";
import BuildingRegistry from "@app/buildings/BuildingRegistry";
import WorldMap from "@app/world/WorldMap";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";
import type Building from "@app/buildings/Building";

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

function blockSquare(map: WorldMap, center: Point, radius: number): void {
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      map.occupy(center.getX() + dx, center.getY() + dy);
    }
  }
}
