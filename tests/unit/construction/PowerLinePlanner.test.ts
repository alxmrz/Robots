import PowerLinePlanner from "@app/construction/PowerLinePlanner";
import ConstructionQueue from "@app/construction/ConstructionQueue";
import BuildingRegistry from "@app/buildings/BuildingRegistry";
import WorldMap from "@app/world/WorldMap";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";
import type Building from "@app/buildings/Building";

const registry = new BuildingRegistry();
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

test("цепочка ортогональна и связна", function () {
  const { planner, map, queue } = makePlanner();
  const target = makeBuilding("mine", 20, 20, "active");
  map.addBuilding(target);

  const cells = planner.plan(map, queue, new Point(10, 20), target, 20);

  const steps = cells.slice(0, -1).map((cell, index) => {
    const next = cells[index + 1]!;

    return Math.abs(cell.getX() - next.getX()) + Math.abs(cell.getY() - next.getY());
  });

  expect(cells.length).toBeGreaterThan(0);
  steps.forEach((step) => expect(step).toBe(1));
});

test("линия ставится в пределах бюджета", function () {
  const { planner, map, queue } = makePlanner();
  const target = makeBuilding("mine", 40, 40, "active");
  map.addBuilding(target);

  const cells = planner.plan(map, queue, new Point(10, 40), target, 3);

  expect(cells.length).toBeLessThanOrEqual(3);
  expect(queue.size()).toBe(cells.length);
});

test("занятые клетки обходятся", function () {
  const { planner, map, queue } = makePlanner();
  const target = makeBuilding("mine", 15, 10, "active");
  map.addBuilding(target);
  const blocker = makeBuilding("warehouse", 11, 10, "active");
  map.addBuilding(blocker);

  const cells = planner.plan(map, queue, new Point(10, 10), target, 20);

  cells.forEach((cell) => {
    expect(map.getBuildingAt(cell.getX(), cell.getY())).not.toBe(blocker);
  });
  expect(cells.length).toBeGreaterThan(0);
});

test("цель достигнута в радиусе", function () {
  const { planner, map } = makePlanner();
  const target = makeBuilding("mine", 20, 20, "active");
  map.addBuilding(target);

  const cells = planner.findCells(map, new Point(10, 20), target, 20);
  const last = cells[cells.length - 1]!;

  expect(distance(last, new Point(20, 20))).toBeLessThanOrEqual(RADIUS);
});

test("без свободного старта цепочки нет", function () {
  const { planner, map, queue } = makePlanner();
  const target = makeBuilding("mine", 10, 20, "active");
  map.addBuilding(target);
  occupyNeighbors(map, new Point(10, 10));

  const cells = planner.plan(map, queue, new Point(10, 10), target, 20);

  expect(cells).toHaveLength(0);
  expect(queue.isEmpty()).toBe(true);
});

test("каждая клетка становится задачей стройки", function () {
  const { planner, map, queue } = makePlanner();
  const target = makeBuilding("mine", 18, 10, "active");
  map.addBuilding(target);

  const cells = planner.plan(map, queue, new Point(10, 10), target, 20);

  expect(queue.size()).toBe(cells.length);
  expect(
    map.getBuildings().filter((building: Building) => building.getType() === "powerLine")
  ).toHaveLength(cells.length);
});

function occupyNeighbors(map: WorldMap, cell: Point): void {
  [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ].forEach(([dx, dy]) => map.occupy(cell.getX() + dx!, cell.getY() + dy!));
}

test("размер бюджета ноль — цепочки нет", function () {
  const { planner, map } = makePlanner();
  const target = makeBuilding("mine", 20, 20, "active");
  map.addBuilding(target);

  const cells = planner.findCells(map, new Point(10, 20), target, 0);

  expect(cells).toHaveLength(0);
});
