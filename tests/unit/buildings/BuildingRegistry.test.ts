import BuildingRegistry from "@app/buildings/BuildingRegistry";
import { BUILDING_TYPES, BuildingType } from "@app/buildings/BuildingType";
import gameConfig from "@app/config/gameConfig";

const registry = new BuildingRegistry();

test("определения покрывают все типы", function () {
  const definitions = registry.list();

  expect(definitions).toHaveLength(BUILDING_TYPES.length);
  definitions.forEach((definition) => {
    expect(definition.getWidth()).toBe(gameConfig.buildings.sizes[definition.getType()]!.width);
    expect(definition.getHeight()).toBe(gameConfig.buildings.sizes[definition.getType()]!.height);
  });
  expect(registry.get("warehouse").getWidth()).toBe(2);
});

test("стоимость и время из конфига", function () {
  const warehouse = registry.get("warehouse");

  expect(warehouse.getCost()).toEqual({ stone: 50, steel: 20 });
  expect(warehouse.getBuildSeconds()).toBe(15);
  expect(warehouse.getMaxHp()).toBe(800);
  expect(warehouse.getConsumption()).toBe(5);
  expect(warehouse.getPriority()).toBe(10);
});

test("флаги зданий", function () {
  expect(registry.get("mine").requiresDeposit()).toBe(true);
  expect(registry.get("warehouse").requiresDeposit()).toBe(false);
  expect(registry.get("hq").isEnergySource()).toBe(true);
  expect(registry.get("powerPlant").isEnergySource()).toBe(true);
  expect(registry.get("mine").isEnergySource()).toBe(false);
  expect(registry.has(BuildingType.MINE)).toBe(true);
});

test("дорога проходима, склад — нет", function () {
  expect(registry.get("road").isPassable()).toBe(true);
  expect(registry.get("warehouse").isPassable()).toBe(false);
});

test("параметры дороги", function () {
  const road = registry.get("road");

  expect(road.getWidth()).toBe(1);
  expect(road.getHeight()).toBe(1);
  expect(road.getCost()).toEqual({ stone: 1 });
  expect(road.getMaxHp()).toBe(100);
  expect(road.getPriority()).toBe(4);
});

test("неизвестный тип", function () {
  expect(() => registry.get("castle" as BuildingType)).toThrow("неизвестный тип здания");
  expect(registry.has("castle" as BuildingType)).toBe(false);
});

test("стоимость отдаётся копией", function () {
  const warehouse = registry.get("warehouse");
  const first = warehouse.getCost();
  first.stone = 999999;

  expect(warehouse.getCost().stone).toBe(50);
});

test("смета ЛЭП с проводом", function () {
  const line = registry.get("powerLine");

  expect(line.getWidth()).toBe(1);
  expect(line.getHeight()).toBe(1);
  expect(line.getMaxHp()).toBe(200);
  expect(line.getCost()).toEqual({ stone: 5, steel: 1, wire: 1 });
  expect(line.getConsumption()).toBe(0);
});

test("ЛЭП проходима, чтобы не блокировать подходы", function () {
  expect(registry.get("powerLine").isPassable()).toBe(true);
});
