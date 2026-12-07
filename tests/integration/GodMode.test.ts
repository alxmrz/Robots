import GameWorld from "@app/core/GameWorld";
import WorldMap from "@app/world/WorldMap";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import { powerEveryBuilding } from "../helpers/power";

const TICK_MS = 500;
const MAX_TICKS = 6000;
const FLIGHT_MS = gameConfig.god.meteorFlightSeconds * 1000;

function makeWorld(): GameWorld {
  const map = new WorldMap();

  map.addDeposit(new Deposit("iron_ore", 3000, [new Point(40, 40)]));

  return new GameWorld(map);
}

function runUntil(world: GameWorld, predicate: () => boolean): boolean {
  for (let tick = 0; tick < MAX_TICKS && !predicate(); tick += 1) {
    world.update(TICK_MS);
  }

  return predicate();
}

function building(world: GameWorld, type: string) {
  return world.getBuildings().find((candidate) => candidate.getType() === type) ?? null;
}

function strikeAt(world: GameWorld, cell: Point): void {
  world.getGodTools().strike(cell);
  world.update(FLIGHT_MS);
}

test("метеорит разрушает и ИИ ставит восстановление", function () {
  const world = makeWorld();

  powerEveryBuilding(world);

  const warehouse = building(world, "warehouse")!;

  strikeAt(world, new Point(warehouse.getX(), warehouse.getY()));

  expect(world.getBuildings()).not.toContain(warehouse);

  const rescheduled = runUntil(world, () => building(world, "warehouse") !== null);

  expect(rescheduled).toBe(true);
  expect(building(world, "warehouse")!.getState()).toBe("planned");
  expect(world.isDefeated()).toBe(false);
});

test("снос штаба завершает игру", function () {
  const world = makeWorld();
  const hq = building(world, "hq")!;

  world.getGodTools().demolish(new Point(hq.getX(), hq.getY()));
  world.update(1);

  expect(world.isDefeated()).toBe(true);

  const planner = (world as unknown as { planner: { update: (elapsedMs: number) => void } }).planner;
  const update = jest.spyOn(planner, "update");
  world.update(gameConfig.planner.intervalMs);

  expect(update).not.toHaveBeenCalled();
});

test("новая шахта на добавленном месторождении", function () {
  const world = makeWorld();

  powerEveryBuilding(world);

  const spot = new Point(60, 60);
  const placed = world.getGodTools().placeDeposit(spot, "copper_ore");
  world.update(1);

  expect(placed).toBe(true);
  expect(world.getMap().getDepositAt(spot.getX(), spot.getY())!.getResourceType()).toBe(
    "copper_ore"
  );

  const mined = runUntil(world, () =>
    world.getMines().some((mine) => mine.getBuffer().getAmount("copper_ore") > 0)
  );

  expect(mined).toBe(true);
});

test("метеорит не разрушает месторождение", function () {
  const world = makeWorld();
  const ore = new Point(70, 70);
  world.getMap().addDeposit(new Deposit("stone", 300, [ore]));

  strikeAt(world, ore);

  expect(world.getMap().getDepositAt(ore.getX(), ore.getY())).not.toBeNull();
});
