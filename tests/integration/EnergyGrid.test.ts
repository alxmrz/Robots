import GameWorld from "@app/core/GameWorld";
import WorldMap from "@app/world/WorldMap";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";

const TICK_MS = 500;
const MAX_TICKS = 8000;
const LINE = new Point(20, 20);

interface PlannerLike {
  update(elapsedMs: number): void;
}

function makeWorld(): GameWorld {
  const world = new GameWorld(new WorldMap());

  disablePlanner(world);

  return world;
}

/**
 * Интеграционные сценарии проверяют энергосеть, а не планировщика:
 * его постановки отнимали бы ресурсы под сметы и мешали расстановке.
 */
function disablePlanner(world: GameWorld): void {
  const planner = (world as unknown as { planner: PlannerLike }).planner;

  planner.update = () => undefined;
}

function runUntil(world: GameWorld, predicate: () => boolean): boolean {
  for (let tick = 0; tick < MAX_TICKS && !predicate(); tick += 1) {
    world.update(TICK_MS);
  }

  return predicate();
}

/**
 * Ставит АЭС и одну ЛЭП вдали от стартовой базы, чтобы баланс считали только
 * явно добавленные потребители.
 */
function placeGrid(world: GameWorld): void {
  const plant = world.addActiveBuilding("powerPlant", new Point(LINE.getX() + 1, LINE.getY()));
  const line = world.addActiveBuilding("powerLine", LINE);
  world.connectPower(plant, line);
}

function drainFuel(world: GameWorld): void {
  world.getStore().getStores().forEach((store) => store.remove("fuel", store.getAmount("fuel")));
}

test("АЭС → ЛЭП → рудник", function () {
  const world = makeWorld();
  placeGrid(world);
  const mineCell = new Point(LINE.getX(), LINE.getY() + 3);
  world.getMap().addDeposit(new Deposit("iron_ore", 600, [mineCell]));
  world.addActiveBuilding("mine", mineCell);

  const powered = runUntil(world, () => world.getPowerInfo().output > 0);
  const mined = runUntil(
    world,
    () => world.getMines().some((mine) => mine.getBuffer().getAmount("iron_ore") > 0)
  );

  expect(powered).toBe(true);
  expect(mined).toBe(true);
  expect(world.getLineZones()[0]!.cell.equals(new Point(LINE.getX(), LINE.getY()))).toBe(true);
});

test("дефицит останавливает рудник, завод работает", function () {
  const world = makeWorld();
  placeGrid(world);
  const mine = world.addActiveBuilding("mine", new Point(LINE.getX(), LINE.getY() + 3));
  const factory = world.addActiveBuilding(
    "factory",
    new Point(LINE.getX(), LINE.getY() + 1)
  );
  drainFuel(world);

  world.tickPower(TICK_MS);

  expect(world.isPowered(factory)).toBe(true);
  expect(world.isPowered(mine)).toBe(false);
  expect(world.getPowerInfo().consumption).toBe(
    (gameConfig.energy.consumption.factory ?? 0) + (gameConfig.energy.consumption.mine ?? 0)
  );
});

test("без топлива сеть на батарее", function () {
  const world = makeWorld();
  placeGrid(world);
  world.addActiveBuilding("factory", new Point(LINE.getX(), LINE.getY() + 1));
  drainFuel(world);

  world.tickPower(TICK_MS);
  const withCharge = world.getPowerInfo().battery;
  world.tickPower(TICK_MS);

  expect(world.getPowerInfo().output).toBe(0);
  expect(withCharge).toBeGreaterThan(0);
  expect(world.getPowerInfo().battery).toBeLessThan(withCharge);
});
