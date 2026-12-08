import GameWorld from "@app/core/GameWorld";
import WorldMap from "@app/world/WorldMap";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";

const TICK_MS = 500;
const MAX_TICKS = 4000;
const MINE_CELL = new Point(62, 40);
const PLANT_CELL = new Point(49, 46);

function makeWorld(): GameWorld {
  const map = new WorldMap();
  map.addDeposit(new Deposit("iron_ore", 600, [MINE_CELL]));

  return new GameWorld(map);
}

function runUntil(world: GameWorld, predicate: () => boolean): boolean {
  for (let tick = 0; tick < MAX_TICKS && !predicate(); tick += 1) {
    world.update(TICK_MS);
  }

  return predicate();
}

test("дальний рудник получает питание цепочкой", function () {
  const world = makeWorld();
  world.addActiveBuilding("powerPlant", PLANT_CELL);
  const mine = world.addActiveBuilding("mine", MINE_CELL);

  const powered = runUntil(world, () => world.isPowered(mine));

  expect(powered).toBe(true);
  expect(world.getBuildings().filter((building) => building.getType() === "powerLine").length).toBeGreaterThan(1);
  expect(world.getPowerLinks().length).toBeGreaterThan(0);
});
