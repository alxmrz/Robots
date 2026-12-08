import GameWorld from "@app/core/GameWorld";
import WorldMap from "@app/world/WorldMap";
import Building from "@app/buildings/Building";
import ConstructionTask from "@app/construction/ConstructionTask";
import Point from "@app/core/Point";
import Truck from "@app/units/Truck";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../helpers/buildings";
import { findFreeSpot } from "../helpers/world";
import { runTicks } from "../helpers/loop";

const STEP_MS = 1000;
const TICK_MS = 1;
const MAX_STEPS = 120;
const MAX_TICKS = 5000;
const ROUTE_LENGTH = 7;

function makeWorld(): GameWorld {
  return new GameWorld(new WorldMap());
}


function advanceBuilders(world: GameWorld, predicate: () => boolean): boolean {
  return runTicks(() => world.tickBuilders(STEP_MS), predicate, MAX_STEPS);
}

function routeCells(): Point[] {
  return Array.from({ length: ROUTE_LENGTH }, (unused, x) => new Point(x, 0));
}

function travelTicks(truck: Truck): number {
  return ticksUntil(() => truck.update(TICK_MS), () => truck.hasArrived(), MAX_TICKS);
}

function ticksUntil(tick: () => void, done: () => boolean, limit: number): number {
  return countTicks(tick, done, limit, 0);
}

function countTicks(tick: () => void, done: () => boolean, limit: number, spent: number): number {
  return finished(done, limit, spent) ? spent : tickAndRecount(tick, done, limit, spent);
}

function finished(done: () => boolean, limit: number, spent: number): boolean {
  return done() || spent >= limit;
}

function tickAndRecount(tick: () => void, done: () => boolean, limit: number, spent: number): number {
  tick();

  return countTicks(tick, done, limit, spent + 1);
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
