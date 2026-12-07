import RoadPlanner from "@app/construction/RoadPlanner";
import ConstructionQueue from "@app/construction/ConstructionQueue";
import WorldMap from "@app/world/WorldMap";
import Point from "@app/core/Point";
import type Building from "@app/buildings/Building";
import BuildingRegistry from "@app/buildings/BuildingRegistry";
import { makeBuilding } from "../../helpers/buildings";

function makePlanner(): { planner: RoadPlanner; map: WorldMap; queue: ConstructionQueue } {
  const registry = new BuildingRegistry();

  return {
    planner: new RoadPlanner(registry),
    map: new WorldMap(),
    queue: new ConstructionQueue(),
  };
}

function keys(cells: Point[]): string[] {
  return cells.map((cell) => `${cell.getX()},${cell.getY()}`);
}

function addActive(map: WorldMap, type: "hq" | "road" | "warehouse", x: number, y: number): Building {
  const building = makeBuilding(type, x, y);
  map.addBuilding(building);

  return building;
}

function plannedWarehouse(map: WorldMap, x: number, y: number): Building {
  const building = makeBuilding("warehouse", x, y, "planned");
  map.addBuilding(building);

  return building;
}

test("подъезд от ближайшей дороги", function () {
  const { planner, map } = makePlanner();
  addActive(map, "road", 5, 5);
  const target = plannedWarehouse(map, 10, 5);

  const cells = planner.findRoadCells(map, new Point(target.getX(), target.getY()));

  expect(keys(cells)).toEqual(["9,5", "8,5", "7,5", "6,5"]);
});

test("подъезд от базы", function () {
  const { planner, map } = makePlanner();
  addActive(map, "hq", 10, 10);
  const target = plannedWarehouse(map, 20, 10);

  const cells = planner.findRoadCells(map, new Point(target.getX(), target.getY()));

  expect(cells).toHaveLength(7);
  expect(keys(cells)[0]).toBe("19,10");
  expect(keys(cells)[cells.length - 1]).toBe("13,10");
});

test("клетка уже дорога", function () {
  const { planner, map } = makePlanner();
  addActive(map, "road", 5, 5);
  addActive(map, "road", 7, 5);
  const target = plannedWarehouse(map, 10, 5);

  const cells = planner.findRoadCells(map, new Point(target.getX(), target.getY()));

  expect(cells.length).toBeGreaterThan(1);
  expect(keys(cells)).not.toContain("7,5");
});

test("нет свободного пути", function () {
  const { planner, map, queue } = makePlanner();
  const target = plannedWarehouse(map, 10, 10);
  surround(map, 10, 10);
  addActive(map, "road", 0, 0);

  expect(planner.findRoadCells(map, new Point(target.getX(), target.getY()))).toEqual([]);

  planner.plan(map, queue, target);

  expect(queue.isEmpty()).toBe(true);
});

test("дорога не прокладывает подъезд к дороге", function () {
  const { planner, map, queue } = makePlanner();
  addActive(map, "road", 0, 0);
  const road = makeBuilding("road", 10, 10, "planned");
  map.addBuilding(road);

  planner.plan(map, queue, road);

  expect(queue.isEmpty()).toBe(true);
});

test("enqueueCells создаёт planned-дорогу и задачу", function () {
  const { planner, map, queue } = makePlanner();
  const cells = [new Point(3, 3), new Point(4, 3)];

  planner.enqueueCells(map, queue, cells);

  expect(queue.size()).toBe(2);
  expect(map.getBuildingAt(3, 3)!.getType()).toBe("road");
  expect(map.getBuildingAt(3, 3)!.getState()).toBe("planned");
  expect(map.getBuildingAt(4, 3)!.getType()).toBe("road");
  expect(map.isFree(3, 3)).toBe(false);
});

test("enqueueCells пропускает занятую клетку", function () {
  const { planner, map, queue } = makePlanner();
  addActive(map, "warehouse", 3, 3);

  planner.enqueueCells(map, queue, [new Point(3, 3)]);

  expect(queue.isEmpty()).toBe(true);
});

test("plan прокладывает дорогу от сети до площадки", function () {
  const { planner, map, queue } = makePlanner();
  addActive(map, "road", 5, 5);
  const target = plannedWarehouse(map, 10, 5);

  planner.plan(map, queue, target);

  expect(queue.size()).toBe(4);
  expect(map.getBuildingAt(9, 5)!.getType()).toBe("road");
});

function surround(map: WorldMap, x: number, y: number): void {
  [
    [x - 1, y],
    [x + 1, y],
    [x, y - 1],
    [x, y + 1],
  ].forEach(([neighborX, neighborY]) => map.occupy(neighborX!, neighborY!));
}
