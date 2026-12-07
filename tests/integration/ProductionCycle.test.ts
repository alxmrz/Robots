import GameWorld from "@app/core/GameWorld";
import WorldMap from "@app/world/WorldMap";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import ConstructionTask from "@app/construction/ConstructionTask";
import { powerEveryBuilding } from "../helpers/power";

const TICK_MS = 100;
const MAX_TICKS = 8000;

interface DirectorLike {
  update(elapsedMs: number): void;
}

function makeWorld(): GameWorld {
  const world = new GameWorld(new WorldMap());

  disableDirector(world);
  powerEveryBuilding(world);

  return world;
}

/**
 * Интеграционные сценарии проверяют цепочку производства, а не сценарного
 * директора: его демо-стройка только отнимала бы сталь под сметы.
 */
function disableDirector(world: GameWorld): void {
  const director = (world as unknown as { director: DirectorLike }).director;

  director.update = () => undefined;
}

function runUntil(world: GameWorld, predicate: () => boolean): boolean {
  for (let tick = 0; tick < MAX_TICKS && !predicate(); tick += 1) {
    world.update(TICK_MS);
  }

  return predicate();
}

function hasTask(world: GameWorld, task: ConstructionTask): boolean {
  return world.getBuilders().some((builder) => builder.getTask() === task);
}

function firstWarehouseSteel(world: GameWorld): number {
  const warehouse = world.getStore().getWarehouses()[0]!;

  return world.getStore().getStore(warehouse)!.getAmount("steel");
}

test("руда → сталь → буфер → склад", function () {
  const world = makeWorld();
  world.getMap().addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));
  const factory = world.addActiveBuilding("factory", new Point(30, 30));
  const warehouse = world.getStore().getWarehouses()[0]!;
  world.getStore().getStore(warehouse)!.add("iron_ore", 4);
  const steelBefore = firstWarehouseSteel(world);

  world.syncProduction();
  world.addProductionOrder(factory, "steel");

  const produced = runUntil(
    world,
    () => world.getProductionInfo(factory)!.current === "сталь"
  );
  expect(produced).toBe(true);
  expect(world.getStore().getTotal("iron_ore")).toBe(2);

  const stored = runUntil(world, () => firstWarehouseSteel(world) > steelBefore);
  expect(stored).toBe(true);
});

test("завод выпускает строителя", function () {
  const world = makeWorld();
  const factory = world.addActiveBuilding("factory", new Point(30, 30));
  const warehouse = world.getStore().getWarehouses()[0]!;
  const steelBefore = world.getStore().getStore(warehouse)!.getAmount("steel");
  const buildersBefore = world.getBuilders().length;

  world.syncProduction();
  world.addProductionOrder(factory, "builder");

  const spawned = runUntil(world, () => world.getBuilders().length > buildersBefore);

  expect(spawned).toBe(true);
  expect(world.getUnits()).toContain(world.getBuilders().at(-1));
  expect(world.getBuilders().at(-1)!.getMaxHp()).toBe(gameConfig.units.hp.builder);
  expect(world.getStore().getStore(warehouse)!.getAmount("steel")).toBe(
    steelBefore - gameConfig.units.costs.builder.steel
  );
});

test("новый строитель берёт готовую задачу", function () {
  const world = makeWorld();
  const factory = world.addActiveBuilding("factory", new Point(30, 30));
  const buildersBefore = world.getBuilders().length;
  const readyTask = new ConstructionTask(
    "build",
    world.addActiveBuilding("warehouse", new Point(20, 30)),
    {},
    0,
    1
  );
  world.getQueue().add(readyTask);

  world.syncProduction();
  world.addProductionOrder(factory, "builder");

  const assigned = runUntil(
    world,
    () => world.getBuilders().length > buildersBefore && hasTask(world, readyTask)
  );

  expect(assigned).toBe(true);
});

test("завод выпускает грузовик", function () {
  const world = makeWorld();
  const hq = world.getBuildings().find((building) => building.getType() === "hq")!;
  const factory = world.addActiveBuilding("factory", new Point(30, 30));
  const trucksBefore = world.getTrucks().length;
  world.getQueue().add(new ConstructionTask("build", hq, { stone: 1000 }, 10_000_000, 1));

  world.syncProduction();
  world.addProductionOrder(factory, "truck");
  runUntil(world, () => world.getTrucks().length > trucksBefore);
  const truck = world.getTrucks().at(-1)!;
  world.update(TICK_MS);

  expect(truck.getMaxHp()).toBe(gameConfig.units.hp.truck);
  expect(truck.getCapacity()).toBe(gameConfig.units.truckCapacity);
  expect(truck.getJob()).not.toBeNull();
});

test("преобразователь делает топливо", function () {
  const world = makeWorld();
  world.addActiveBuilding("converter", new Point(30, 30));
  const warehouse = world.getStore().getWarehouses()[0]!;
  world.getStore().getStore(warehouse)!.add("uranium_ore", 2);
  const fuelBefore = world.getStore().getTotal("fuel");

  world.syncProduction();

  const fuelStored = runUntil(
    world,
    () => world.getStore().getTotal("fuel") > fuelBefore
  );

  expect(fuelStored).toBe(true);
});
