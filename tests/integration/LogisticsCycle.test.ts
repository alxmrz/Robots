import GameWorld from "@app/core/GameWorld";
import WorldMap from "@app/world/WorldMap";
import Building from "@app/buildings/Building";
import ConstructionTask from "@app/construction/ConstructionTask";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import { findFreeSpot } from "../helpers/world";
import { powerEveryBuilding } from "../helpers/power";

const TICK_MS = 500;
const MAX_TICKS = 2000;

function makeWorld(): GameWorld {
  return new GameWorld(new WorldMap());
}

function plannedWarehouse(world: GameWorld): ConstructionTask {
  const definition = world.getRegistry().get("warehouse");
  const spot = findFreeSpot(world, definition.getWidth(), definition.getHeight());
  const building = new Building(definition, spot.getX(), spot.getY(), "planned");
  world.getMap().addBuilding(building);

  return ConstructionTask.forBuild(definition, building);
}

function runUntil(world: GameWorld, predicate: () => boolean): boolean {
  for (let tick = 0; tick < MAX_TICKS && !predicate(); tick += 1) {
    world.update(TICK_MS);
  }

  return predicate();
}

test("склад → стройка: грузовик доставляет смету, задача стартует", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  world.getQueue().add(task);

  const started = runUntil(world, () => task.isReady());

  expect(started).toBe(true);
  expect(task.getDelivered()).toEqual({ stone: 50, steel: 20 });
});

test("стройка без доставки не стартует", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  world.getQueue().add(task);

  world.update(500);

  expect(task.isReady()).toBe(false);
  expect(task.getBuilding().getState()).toBe("planned");
  expect(world.getQueue().has(task)).toBe(true);
});

test("рудник → склад: добыча вывозится в склад", function () {
  const world = makeWorld();
  powerEveryBuilding(world);
  world.getMap().addDeposit(new Deposit("stone", 600, [new Point(60, 60), new Point(61, 60)]));
  world.addActiveBuilding("mine", new Point(60, 60));

  const before = world.getStore().getTotal("stone");
  const carried = runUntil(world, () => world.getStore().getTotal("stone") > before);

  expect(carried).toBe(true);
  expect(world.getMines()[0]!.getBuffer().getAmount("stone")).toBeLessThan(
    world.getMines()[0]!.getBuffer().getCapacity()
  );
});

test("пауза останавливает рейс грузовика", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  world.getQueue().add(task);

  const truck = world.getTrucks()[0]!;
  runUntil(world, () => truck.getState() === "to_pickup");
  const position = truck.getPosition();

  world.update(0);

  expect(truck.getPosition().equals(position)).toBe(true);
});
