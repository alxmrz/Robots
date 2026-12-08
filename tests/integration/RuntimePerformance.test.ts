import GameWorld from "@app/core/GameWorld";
import WorldMap from "@app/world/WorldMap";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import type { BuildingType } from "@app/buildings/BuildingType";

const FILLER_TYPES: BuildingType[] = [
  "warehouse",
  "factory",
  "converter",
  "powerLine",
  "road",
  "mine",
];

const TARGET_BUILDINGS = 123;
const BUILDING_COLUMNS = 20;
const BUILDING_SPACING = 4;
const BUILDING_ORIGIN = 5;
const FIRST_ROW_Y = 60;
const UNIT_CELL = new Point(20, 20);
const TICK_COUNT = 300;

function makeWorld(): GameWorld {
  const world = new GameWorld(new WorldMap());

  populateBuildings(world);
  spawnUnits(world);
  silencePlanner(world);

  return world;
}

function populateBuildings(world: GameWorld): void {
  for (let index = 0; world.getBuildings().length < TARGET_BUILDINGS; index += 1) {
    world.addActiveBuilding(fillerType(index), cellFor(index));
  }
}

function fillerType(index: number): BuildingType {
  return FILLER_TYPES[index % FILLER_TYPES.length] ?? "road";
}

function cellFor(index: number): Point {
  const column = index % BUILDING_COLUMNS;
  const row = Math.floor(index / BUILDING_COLUMNS);

  return new Point(
    BUILDING_ORIGIN + column * BUILDING_SPACING,
    FIRST_ROW_Y + row * BUILDING_SPACING
  );
}

function spawnUnits(world: GameWorld): void {
  while (world.getUnits().length < gameConfig.units.limit) {
    world.spawnUnit("builder", UNIT_CELL);
  }
}

function silencePlanner(world: GameWorld): void {
  const planner = (
    world as unknown as { planner: { update: (elapsedMs: number) => void } }
  ).planner;

  jest.spyOn(planner, "update").mockImplementation(() => undefined);
}

function measureTicks(world: GameWorld): number[] {
  return Array.from({ length: TICK_COUNT }, () => measureTick(world));
}

function measureTick(world: GameWorld): number {
  const started = process.hrtime.bigint();

  world.update(gameConfig.performance.frameBudgetMs);

  return Number(process.hrtime.bigint() - started) / 1e6;
}

function average(values: number[]): number {
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function percentile95(values: number[]): number {
  const sorted = [...values].sort((first, second) => first - second);

  return sorted[Math.floor((sorted.length - 1) * 0.95)] ?? 0;
}

test("тик укладывается в кадр на 50 юнитах и 123 зданиях", function () {
  const world = makeWorld();
  const durations = measureTicks(world);
  const budget = gameConfig.performance.frameBudgetMs;

  expect(world.getUnits()).toHaveLength(gameConfig.units.limit);
  expect(world.getBuildings()).toHaveLength(TARGET_BUILDINGS);
  expect(average(durations)).toBeLessThanOrEqual(budget);
  expect(percentile95(durations)).toBeLessThanOrEqual(budget);
});
