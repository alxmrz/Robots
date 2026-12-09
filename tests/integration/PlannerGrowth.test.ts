import GameWorld from "@app/core/GameWorld";
import WorldMap from "@app/world/WorldMap";
import MapGenerator from "@app/world/MapGenerator";
import Random from "@app/core/Random";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import type Building from "@app/buildings/Building";
import { powerEveryBuilding } from "../helpers/power";
import { runTicks } from "../helpers/loop";

const TICK_MS = 500;
const MAX_TICKS = 3000;
const MINED_RESOURCE = "iron_ore";

function makeWorld(): GameWorld {
  const map = new WorldMap();
  map.addDeposit(
    new Deposit(MINED_RESOURCE, 600, [new Point(40, 40), new Point(41, 40)])
  );
  const world = new GameWorld(map);

  powerEveryBuilding(world);

  return world;
}

function makeUnpoweredWorld(): GameWorld {
  const map = new WorldMap();
  map.addDeposit(new Deposit(MINED_RESOURCE, 600, [new Point(40, 40)]));

  return new GameWorld(map);
}

function runUntil(world: GameWorld, predicate: () => boolean): boolean {
  return runTicks(() => world.update(TICK_MS), predicate, MAX_TICKS);
}

function makeSeedWorld(): GameWorld {
  const map = new MapGenerator(new WorldMap(), new Random(gameConfig.world.seed)).generate() as WorldMap;

  return new GameWorld(map);
}

test("планировщик ставит АЭС и ЛЭП", function () {
  const world = makeUnpoweredWorld();

  const planned = runUntil(world, () => hasPowerPlant(world) && hasLine(world));

  expect(planned).toBe(true);
});

function hasPowerPlant(world: GameWorld): boolean {
  return world.getBuildings().some((building) => building.getType() === "powerPlant");
}

function hasLine(world: GameWorld): boolean {
  return world.getBuildings().some((building) => building.getType() === "powerLine");
}

function mineBuilding(world: GameWorld) {
  return world.getBuildings().find((building) => building.getType() === "mine") ?? null;
}

test("планировщик строит рудник и добыча идёт", function () {
  const world = makeWorld();

  const built = runUntil(world, () => mineBuilding(world)?.getState() === "active");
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

test("два мира — одинаковые задачи", function () {
  const first = makeWorld();
  const second = makeWorld();

  [first, second].forEach((world) => {
    for (let tick = 0; tick < 20; tick += 1) {
      world.update(TICK_MS);
    }
  });

  expect(taskSignatures(first)).toEqual(taskSignatures(second));
  expect(buildingSignatures(first)).toEqual(buildingSignatures(second));
});

function taskSignatures(world: GameWorld): string[] {
  return world
    .getQueue()
    .list()
    .map((task) => `${task.getKind()}:${task.getBuilding().getType()}:${task.getBuilding().getX()},${task.getBuilding().getY()}`);
}

function buildingSignatures(world: GameWorld): string[] {
  return world
    .getBuildings()
    .map((building) => `${building.getType()}:${building.getX()},${building.getY()}`);
}

test("планировщик ставит дубль только после исчерпания", function () {
  const world = makeUnpoweredWorld();

  world.update(gameConfig.planner.intervalMs);
  world.update(gameConfig.planner.intervalMs);
  const mines = world.getBuildings().filter((building) => building.getType() === "mine");
  expect(mines).toHaveLength(1);
});

test("разрушенное восстанавливается", function () {
  const world = makeWorld();
  const built = runUntil(world, () => mineBuilding(world) !== null);
  expect(built).toBe(true);

  const mine = mineBuilding(world)!;
  mine.damage(mine.getMaxHp());
  world.update(TICK_MS);

  const rebuilt = runUntil(
    world,
    () => world.getBuildings().filter((building) => building.getType() === "mine").length > 0
  );
  expect(rebuilt).toBe(true);
  expect(world.getBuildings()).not.toContain(mine);
});

function repairs(world: GameWorld): number {
  return world.getQueue().list().filter((task) => task.getKind() === "repair").length;
}

test("повреждённое здание получает ремонт", function () {
  const world = makeWorld();
  const warehouse = world.getBuildings().find((building) => building.getType() === "warehouse")!;
  warehouse.damage(100);
  world.update(gameConfig.planner.intervalMs);

  expect(repairs(world)).toBeGreaterThan(0);
});

function hasActive(world: GameWorld, type: string): boolean {
  return world
    .getBuildings()
    .some((building) => building.getType() === type && building.getState() === "active");
}

test("поселение строит завод и юнитов", function () {
  const world = makeSeedWorld();
  const startingUnits = world.getUnits().length;

  const cycle = runUntil(
    world,
    () => factoryAndConverter(world) && grewUnits(world, startingUnits)
  );

  expect(cycle).toBe(true);
  expect(hasActive(world, "powerPlant")).toBe(true);
  expect(world.getBuildings().some((building) => building.getType() === "powerLine")).toBe(true);
});

function factoryAndConverter(world: GameWorld): boolean {
  return hasActive(world, "factory") && hasActive(world, "converter");
}

function grewUnits(world: GameWorld, startingUnits: number): boolean {
  return world.getUnits().length > startingUnits;
}

test("метеорит и восстановление не останавливают развитие", function () {
  const world = makeSeedWorld();
  const startingUnits = world.getUnits().length;
  const cycle = runUntil(
    world,
    () => hasActive(world, "factory") && world.getUnits().length > startingUnits
  );
  expect(cycle).toBe(true);

  const victim = firstMine(world);
  expect(victim).toBeDefined();
  const minesBefore = mineCount(world);
  world.getGodTools().strike(new Point(victim!.getX(), victim!.getY()));
  world.update(gameConfig.god.meteorFlightSeconds * 1000);

  const rebuilt = runUntil(
    world,
    () => mineCount(world) >= minesBefore && hasActive(world, "factory")
  );

  expect(world.getBuildings()).not.toContain(victim);
  expect(rebuilt).toBe(true);
});

function firstMine(world: GameWorld) {
  return world.getBuildings().find((building) => building.getType() === "mine");
}

function mineCount(world: GameWorld): number {
  return world.getBuildings().filter((building) => building.getType() === "mine").length;
}

function activeMine(world: GameWorld) {
  return (
    world
      .getBuildings()
      .find((building) => building.getType() === "mine" && building.getState() === "active") ??
    null
  );
}

test("исчерпанный рудник исчезает, добыча продолжается на новом", function () {
  const map = new WorldMap();
  map.addDeposit(new Deposit(MINED_RESOURCE, 5, [new Point(44, 44)]));
  const world = new GameWorld(map);
  powerEveryBuilding(world);
  jest.spyOn(world, "getLineZones").mockReturnValue([{ cell: new Point(0, 0), radius: 1000 }]);

  expect(runUntil(world, () => activeMine(world) !== null)).toBe(true);
  const first = activeMine(world)!;

  world.getMap().addDeposit(new Deposit(MINED_RESOURCE, 600, [new Point(40, 40)]));

  expect(runUntil(world, () => !world.getBuildings().includes(first))).toBe(true);
  expect(runUntil(world, () => freshActiveMine(world, first) !== null)).toBe(true);

  const replacement = freshActiveMine(world, first)!;

  expect(minedFrom(world, replacement)).toBe(true);
});

function minedFrom(world: GameWorld, mine: Building): boolean {
  return runTicks(
    () => world.update(TICK_MS),
    () => bufferHasResource(world, mine),
    MAX_TICKS
  );
}

function bufferHasResource(world: GameWorld, mine: Building): boolean {
  return world
    .getMines()
    .some(
      (entry) =>
        entry.getBuilding() === mine && entry.getBuffer().getAmount(MINED_RESOURCE) > 0
    );
}

function freshActiveMine(world: GameWorld, previous: Building): Building | null {
  return (
    world
      .getBuildings()
      .find((building) => isFreshActiveMine(building, previous)) ?? null
  );
}

function isFreshActiveMine(building: Building, previous: Building): boolean {
  return isActiveMine(building) && !isSameCell(building, previous);
}

function isActiveMine(building: Building): boolean {
  return building.getType() === "mine" && building.getState() === "active";
}

function isSameCell(first: Building, second: Building): boolean {
  return first.getX() === second.getX() && first.getY() === second.getY();
}
