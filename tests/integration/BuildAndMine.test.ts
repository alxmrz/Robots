import GameWorld from "@app/core/GameWorld";
import WorldMap from "@app/world/WorldMap";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";

const TICK_MS = 500;
const MAX_TICKS = 3000;
const MINED_RESOURCE = "iron_ore";

function makeWorld(): GameWorld {
  const map = new WorldMap();
  map.addDeposit(
    new Deposit(MINED_RESOURCE, 600, [new Point(40, 40), new Point(41, 40)])
  );

  return new GameWorld(map);
}

function runUntil(world: GameWorld, predicate: () => boolean): boolean {
  for (let tick = 0; tick < MAX_TICKS && !predicate(); tick += 1) {
    world.update(TICK_MS);
  }

  return predicate();
}

function mineBuilding(world: GameWorld) {
  return world.getBuildings().find((building) => building.getType() === "mine") ?? null;
}

test("директор → стройка → добыча", function () {
  const world = makeWorld();

  const built = runUntil(
    world,
    () => mineBuilding(world)?.getState() === "active"
  );
  expect(built).toBe(true);
  expect(world.getBuildings().some((building) => building.getType() === "warehouse")).toBe(true);

  const mined = runUntil(
    world,
    () =>
      world
        .getMines()
        .some((mine) => mine.getBuffer().getAmount(MINED_RESOURCE) > 0)
  );
  expect(mined).toBe(true);
  expect(world.getBuildings().some((building) => building.getType() === "road")).toBe(true);
  expect(mineBuilding(world)!.getState()).toBe("active");
});

test("нехватка ресурсов останавливает стройку", function () {
  const world = makeWorld();
  const store = world.getStore();
  const warehouse = store.getWarehouses()[0]!;
  const warehouseStore = store.getStore(warehouse)!;
  warehouseStore.remove("stone", warehouseStore.getAmount("stone"));
  warehouseStore.remove("steel", warehouseStore.getAmount("steel"));

  const ticks = Math.ceil((gameConfig.director.intervalMs * 2) / TICK_MS);
  for (let tick = 0; tick < ticks; tick += 1) {
    world.update(TICK_MS);
  }

  const mine = mineBuilding(world);
  expect(mine).not.toBeNull();
  expect(mine!.getState()).toBe("planned");
  expect(world.getBuilders().every((builder) => !builder.isBusy())).toBe(true);
  expect(world.getQueue().size()).toBeGreaterThan(0);
});
