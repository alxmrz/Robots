import GameWorld from "@app/core/GameWorld";
import WorldMap from "@app/world/WorldMap";
import Building from "@app/buildings/Building";
import ConstructionTask from "@app/construction/ConstructionTask";
import Point from "@app/core/Point";
import Truck from "@app/units/Truck";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../helpers/buildings";

const STEP_MS = 1000;
const TICK_MS = 1;
const MAX_STEPS = 120;
const MAX_TICKS = 5000;
const ROUTE_LENGTH = 7;

function makeWorld(): GameWorld {
  return new GameWorld(new WorldMap());
}

function isAreaFree(
  world: GameWorld,
  x: number,
  y: number,
  width: number,
  height: number
): boolean {
  for (let dy = 0; dy < height; dy += 1) {
    for (let dx = 0; dx < width; dx += 1) {
      if (!world.getMap().isFree(x + dx, y + dy)) {
        return false;
      }
    }
  }

  return true;
}

function findFreeSpot(world: GameWorld, width: number, height: number): Point {
  const zone = world.getMap().getStartZoneBounds();

  for (let y = zone.y; y < zone.y + zone.height - height + 1; y += 1) {
    for (let x = zone.x; x < zone.x + zone.width - width + 1; x += 1) {
      if (isAreaFree(world, x, y, width, height)) {
        return new Point(x, y);
      }
    }
  }

  throw new Error("нет свободного места");
}

function advanceBuilders(world: GameWorld, predicate: () => boolean): boolean {
  for (let step = 0; step < MAX_STEPS && !predicate(); step += 1) {
    world.tickBuilders(STEP_MS);
  }

  return predicate();
}

function routeCells(): Point[] {
  return Array.from({ length: ROUTE_LENGTH }, (unused, x) => new Point(x, 0));
}

function travelTicks(truck: Truck): number {
  let ticks = 0;

  while (!truck.hasArrived() && ticks < MAX_TICKS) {
    truck.update(TICK_MS);
    ticks += 1;
  }

  return ticks;
}

function buildRoad(world: GameWorld): Building {
  const definition = world.getRegistry().get("road");
  const spot = findFreeSpot(world, definition.getWidth(), definition.getHeight());
  const building = new Building(definition, spot.getX(), spot.getY(), "planned");
  world.getMap().addBuilding(building);

  const task = ConstructionTask.forBuild(definition, building);
  task.deliver("stone", 1);
  world.getQueue().add(task);
  world.dispatchTasks();

  const builder = world.getBuilders().find((candidate) => candidate.isBusy())!;
  expect(advanceBuilders(world, () => task.isComplete())).toBe(true);
  world.tickBuilders(STEP_MS);

  return building;
}

function roadMap(): WorldMap {
  const map = new WorldMap();

  routeCells().forEach((cell) => {
    const road = makeBuilding("road", cell.getX(), cell.getY());
    map.addBuilding(road);
    map.applyBuildingPassage(road);
  });

  return map;
}

test("стройка дороги и рейс по ней", function () {
  const world = makeWorld();
  const building = buildRoad(world);
  const spot = new Point(building.getX(), building.getY());

  expect(building.getState()).toBe("active");
  expect(world.getMap().isFree(spot.getX(), spot.getY())).toBe(false);
  expect(world.getMap().isPassable(spot.getX(), spot.getY())).toBe(true);
  expect(world.getMap().getTile(spot.getX(), spot.getY())!.getSpeedMultiplier()).toBe(
    gameConfig.world.roadSpeedMultiplier
  );

  const plainTruck = new Truck(new WorldMap(), new Point(0, 0));
  plainTruck.assignJob({
    request: null,
    type: "stone",
    source: makeBuilding("warehouse", 0, 5),
    target: makeBuilding("warehouse", 0, 6),
    amount: 5,
  });
  plainTruck.takeCargo("stone", 5);
  plainTruck.setDeliveryPath(routeCells());
  const plainTicks = travelTicks(plainTruck);

  const fastTruck = new Truck(roadMap(), new Point(0, 0));
  fastTruck.assignJob({
    request: null,
    type: "stone",
    source: makeBuilding("warehouse", 0, 5),
    target: makeBuilding("warehouse", 0, 6),
    amount: 5,
  });
  fastTruck.takeCargo("stone", 5);
  fastTruck.setDeliveryPath(routeCells());
  const roadTicks = travelTicks(fastTruck);

  expect(plainTruck.hasArrived()).toBe(true);
  expect(fastTruck.hasArrived()).toBe(true);
  expect(roadTicks * 2).toBeLessThan(plainTicks);
  expect(plainTicks / roadTicks).toBeGreaterThan(2.5);
});
