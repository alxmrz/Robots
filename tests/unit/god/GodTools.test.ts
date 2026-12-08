import GodTools from "@app/god/GodTools";
import type { GodWorld } from "@app/god/GodWorld";
import WorldMap from "@app/world/WorldMap";
import Deposit from "@app/world/Deposit";
import Building from "@app/buildings/Building";
import Builder from "@app/units/Builder";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import type { ResourceType } from "@app/economy/ResourceType";
import { definition } from "../../helpers/buildings";

interface StubWorld extends GodWorld {
  map: WorldMap;
  buildings: Building[];
  units: Builder[];
  demolished: Building[];
}

const FLIGHT_MS = gameConfig.god.meteorFlightSeconds * 1000;
const TILE = 20;

function makeWorld(): StubWorld {
  const map = new WorldMap();
  const buildings: Building[] = [];
  const units: Builder[] = [];
  const demolished: Building[] = [];
  const stub = {
    map,
    buildings,
    units,
    demolished,
    getMap: () => map,
    getBuildings: () => buildings,
    getUnits: () => units,
    buildingAt: (x: number, y: number) => map.getBuildingAt(x, y),
    depositAt: (x: number, y: number) => map.getDepositAt(x, y),
    inBounds: (x: number, y: number) => map.isInBounds(x, y),
    isCellFree: (x: number, y: number) => map.isFree(x, y),
    damageBuilding: (building: Building, amount: number) => building.damage(amount),
    damageUnit: (unit: Builder, amount: number) => unit.damage(amount),
    applyDemolish: (building: Building) => {
      demolished.push(building);
      map.removeBuilding(building);
      buildings.splice(buildings.indexOf(building), 1);
    },
    addDeposit: (target: Point, type: ResourceType) => {
      map.addDeposit(new Deposit(type, gameConfig.world.newDepositAmount, [target]));
    },
  } as StubWorld;

  return stub;
}

function addBuilding(world: StubWorld, type: "warehouse" | "hq", x: number, y: number): Building {
  const building = new Building(definition(type), x, y, "active");

  world.map.addBuilding(building);
  world.buildings.push(building);

  return building;
}

function addBuilder(world: StubWorld, x: number, y: number): Builder {
  const builder = new Builder(world.map, new Point(x, y));

  world.units.push(builder);

  return builder;
}

test("метеорит бьёт здания в радиусе", function () {
  const world = makeWorld();
  const warehouse = addBuilding(world, "warehouse", TILE, TILE);
  const god = new GodTools(world);

  god.strike(new Point(TILE, TILE));
  god.update(FLIGHT_MS);

  expect(warehouse.getHp()).toBe(0);
  expect(warehouse.getState()).toBe("destroyed");
});

test("цель за радиусом не получает урон", function () {
  const world = makeWorld();
  const far = gameConfig.god.meteorRadiusTiles + 2;
  const warehouse = addBuilding(world, "warehouse", TILE, TILE);
  const god = new GodTools(world);

  god.strike(new Point(TILE + far, TILE));
  god.update(FLIGHT_MS);

  expect(warehouse.getHp()).toBe(warehouse.getMaxHp());
});

test("здание краем footprint в радиусе получает урон", function () {
  const world = makeWorld();
  const radius = gameConfig.god.meteorRadiusTiles;
  const hq = addBuilding(world, "hq", TILE + radius, TILE);
  const god = new GodTools(world);

  god.strike(new Point(TILE, TILE));
  god.update(FLIGHT_MS);

  expect(hq.getHp()).toBe(hq.getMaxHp() - 4000);
});

test("юнит в радиусе погибает", function () {
  const world = makeWorld();
  const builder = addBuilder(world, TILE, TILE);
  const god = new GodTools(world);

  god.strike(new Point(TILE, TILE));
  god.update(FLIGHT_MS);

  expect(builder.isDestroyed()).toBe(true);
});

test("мишень видна до удара", function () {
  const world = makeWorld();
  const god = new GodTools(world);

  god.strike(new Point(TILE, TILE));

  expect(god.getMeteorTargets()).toHaveLength(1);
  expect(god.getMeteorTargets()[0]!.equals(new Point(TILE, TILE))).toBe(true);

  god.update(FLIGHT_MS);

  expect(god.getMeteorTargets()).toHaveLength(0);
});

test("мишень вне карты отклонена", function () {
  const world = makeWorld();
  const god = new GodTools(world);

  expect(god.strike(new Point(-1, 0))).toBe(false);
  expect(god.getMeteorTargets()).toHaveLength(0);
});

test("canStrike совпадает с применением", function () {
  const world = makeWorld();
  const god = new GodTools(world);

  expect(god.canStrike(new Point(0, 0))).toBe(true);
  expect(god.canStrike(new Point(world.map.getWidthTiles(), 0))).toBe(false);
});

test("нулевой тик не двигает полёт", function () {
  const world = makeWorld();
  const god = new GodTools(world);

  god.strike(new Point(TILE, TILE));
  god.update(0);

  expect(god.getMeteorTargets()).toHaveLength(1);
});

test("неполный тик не наносит урон", function () {
  const world = makeWorld();
  const warehouse = addBuilding(world, "warehouse", TILE, TILE);
  const god = new GodTools(world);

  god.strike(new Point(TILE, TILE));
  god.update(FLIGHT_MS - 1);

  expect(warehouse.getHp()).toBe(warehouse.getMaxHp());
  expect(god.getMeteorTargets()).toHaveLength(1);
});

test("несколько мишеней летят независимо", function () {
  const world = makeWorld();
  const god = new GodTools(world);

  god.strike(new Point(TILE, TILE));
  god.strike(new Point(TILE + 1, TILE));

  expect(god.getMeteorTargets()).toHaveLength(2);

  god.update(FLIGHT_MS);

  expect(god.getMeteorTargets()).toHaveLength(0);
});

test("снос встаёт в очередь и применяется на тике", function () {
  const world = makeWorld();
  const warehouse = addBuilding(world, "warehouse", TILE, TILE);
  const god = new GodTools(world);

  expect(god.demolish(new Point(TILE, TILE))).toBe("ok");
  expect(world.demolished).toHaveLength(0);

  god.update(1);

  expect(world.demolished).toEqual([warehouse]);
  expect(world.buildings).toHaveLength(0);
});

test("до тика мир не меняется", function () {
  const world = makeWorld();
  const warehouse = addBuilding(world, "warehouse", TILE, TILE);
  const god = new GodTools(world);

  god.demolish(new Point(TILE, TILE));

  expect(world.buildings).toContain(warehouse);
  expect(world.map.getBuildingAt(TILE, TILE)).toBe(warehouse);
});

test("снос пустой клетки отклонён", function () {
  const world = makeWorld();
  const god = new GodTools(world);

  expect(god.demolish(new Point(TILE, TILE))).toBe("empty");
  god.update(1);

  expect(world.demolished).toHaveLength(0);
});

test("снос месторождения отклонён", function () {
  const world = makeWorld();
  const deposit = new Deposit("stone", 300, [new Point(TILE, TILE)]);
  world.map.addDeposit(deposit);
  const god = new GodTools(world);

  expect(god.demolish(new Point(TILE, TILE))).toBe("deposit");
  god.update(1);

  expect(world.demolished).toHaveLength(0);
  expect(world.map.getDepositAt(TILE, TILE)).toBe(deposit);
});

test("canDemolish различает здание, пустую клетку и месторождение", function () {
  const world = makeWorld();
  addBuilding(world, "warehouse", TILE, TILE);
  world.map.addDeposit(new Deposit("stone", 300, [new Point(TILE + 5, TILE)]));
  const god = new GodTools(world);

  expect(god.canDemolish(new Point(TILE, TILE))).toBe(true);
  expect(god.canDemolish(new Point(TILE + 2, TILE))).toBe(false);
  expect(god.canDemolish(new Point(TILE + 5, TILE))).toBe(false);
});

test("снос отдаёт сообщение панели", function () {
  const world = makeWorld();
  addBuilding(world, "warehouse", TILE, TILE);
  const god = new GodTools(world);

  god.demolish(new Point(TILE, TILE));
  expect(god.getMessage()).toBe("ok");

  god.demolish(new Point(TILE + 3, TILE));
  expect(god.getMessage()).toBe("empty");

  god.clearMessage();
  expect(god.getMessage()).toBeNull();
});

test("нулевой тик не применяет снос", function () {
  const world = makeWorld();
  addBuilding(world, "warehouse", TILE, TILE);
  const god = new GodTools(world);

  god.demolish(new Point(TILE, TILE));
  god.update(0);

  expect(world.demolished).toHaveLength(0);
});

test("метеорит не убирает месторождение", function () {
  const world = makeWorld();
  const deposit = new Deposit("stone", 300, [new Point(TILE, TILE)]);
  world.map.addDeposit(deposit);
  const god = new GodTools(world);

  god.strike(new Point(TILE, TILE));
  god.update(FLIGHT_MS);

  expect(world.map.getDepositAt(TILE, TILE)).toBe(deposit);
});

test("месторождение остаётся со своим остатком", function () {
  const world = makeWorld();
  const deposit = new Deposit("iron_ore", 300, [new Point(TILE, TILE)]);
  world.map.addDeposit(deposit);
  const god = new GodTools(world);

  god.strike(new Point(TILE, TILE));
  god.update(FLIGHT_MS);

  expect(deposit.getAmount()).toBe(300);
});

test("добавление на свободную клетку даёт запас 300", function () {
  const world = makeWorld();
  const god = new GodTools(world);

  expect(god.placeDeposit(new Point(TILE, TILE), "stone")).toBe(true);
  god.update(1);

  const deposit = world.map.getDepositAt(TILE, TILE)!;
  expect(deposit.getResourceType()).toBe("stone");
  expect(deposit.getAmount()).toBe(gameConfig.world.newDepositAmount);
});

test("добавление на занятую клетку отклонено", function () {
  const world = makeWorld();
  addBuilding(world, "warehouse", TILE, TILE);
  const god = new GodTools(world);

  expect(god.placeDeposit(new Point(TILE, TILE), "stone")).toBe(false);
  god.update(1);

  expect(world.map.getDepositAt(TILE, TILE)).toBeNull();
});

test("добавление вне карты отклонено", function () {
  const world = makeWorld();
  const god = new GodTools(world);

  expect(god.placeDeposit(new Point(-1, 0), "stone")).toBe(false);
  expect(god.placeDeposit(new Point(world.map.getWidthTiles(), 0), "stone")).toBe(false);
});

test("недобываемый тип отклонён", function () {
  const world = makeWorld();
  const god = new GodTools(world);

  expect(god.placeDeposit(new Point(TILE, TILE), "steel")).toBe(false);
  expect(god.placeDeposit(new Point(TILE, TILE), "wire")).toBe(false);
  expect(god.placeDeposit(new Point(TILE, TILE), "fuel")).toBe(false);
});

test("добавление не меняет мир до тика", function () {
  const world = makeWorld();
  const god = new GodTools(world);

  god.placeDeposit(new Point(TILE, TILE), "stone");

  expect(world.map.getDepositAt(TILE, TILE)).toBeNull();
});

test("причина отказа добавления: занятая клетка", function () {
  const world = makeWorld();
  addBuilding(world, "warehouse", TILE, TILE);
  const god = new GodTools(world);

  expect(god.placeDeposit(new Point(TILE, TILE), "stone")).toBe(false);
  expect(god.getMessage()).toBe("occupied");
});

test("причина отказа добавления: вне карты", function () {
  const world = makeWorld();
  const god = new GodTools(world);

  expect(god.placeDeposit(new Point(-1, 0), "stone")).toBe(false);
  expect(god.getMessage()).toBe("out_of_bounds");
});

test("причина отказа добавления: недобываемый тип", function () {
  const world = makeWorld();
  const god = new GodTools(world);

  expect(god.placeDeposit(new Point(TILE, TILE), "steel")).toBe(false);
  expect(god.getMessage()).toBe("not_minable");
});

test("причина отказа удара: вне карты", function () {
  const world = makeWorld();
  const god = new GodTools(world);

  expect(god.strike(new Point(-1, 0))).toBe(false);
  expect(god.getMessage()).toBe("out_of_bounds");
});

test("принятый приказ на паузе помечается", function () {
  const world = makeWorld();
  const god = new GodTools(world);

  god.strike(new Point(TILE, TILE));
  expect(god.getMessage()).toBe("ok");

  god.markPaused();
  expect(god.getMessage()).toBe("paused");
});

test("пометка паузы не трогает отказ", function () {
  const world = makeWorld();
  const god = new GodTools(world);

  god.demolish(new Point(TILE, TILE));
  god.markPaused();

  expect(god.getMessage()).toBe("empty");
});

test("инструмент спрашивает мир о клетке", function () {
  const world = makeWorld();
  const warehouse = addBuilding(world, "warehouse", TILE, TILE);
  const buildingAt = jest.fn(() => warehouse);
  const depositAt = jest.fn(() => null);
  const inBounds = jest.fn(() => true);
  world.buildingAt = buildingAt;
  world.depositAt = depositAt;
  world.inBounds = inBounds;
  const god = new GodTools(world);

  god.demolish(new Point(TILE, TILE));
  god.canStrike(new Point(TILE, TILE));

  expect(buildingAt).toHaveBeenCalled();
  expect(depositAt).toHaveBeenCalled();
  expect(inBounds).toHaveBeenCalled();
  expect(god.getMessage()).toBe("ok");
});
