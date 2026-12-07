import Point from "@app/core/Point";
import Building from "@app/buildings/Building";
import PowerNetwork from "@app/energy/PowerNetwork";
import gameConfig from "@app/config/gameConfig";
import { definition } from "../../helpers/buildings";
import type { PowerWorld } from "@app/energy/PowerNetwork";
import type { BuildingType } from "@app/buildings/BuildingType";

const SECOND_MS = 1000;

/**
 * Мир-стаб энергосети: здания карты и запас топлива в массиве из одного числа.
 */
function makeWorld(fuel = 10): {
  world: PowerWorld & { add: (building: Building) => Building };
  buildings: Building[];
  fuel: number[];
} {
  const buildings: Building[] = [];
  const fuelStash = [fuel];

  const world = {
    buildings,
    fuel: fuelStash,
    add: (building: Building) => add(buildings, building),
    getBuildings: () => buildings.slice(),
    takeFuel: () => take(fuelStash),
  };

  return { world, buildings, fuel: fuelStash };
}

function add(buildings: Building[], building: Building): Building {
  buildings.push(building);

  return building;
}

function take(fuel: number[]): boolean {
  const current = fuel[0] ?? 0;

  if (current <= 0) {
    return false;
  }

  fuel[0] = current - 1;

  return true;
}

function place(
  world: { add: (building: Building) => Building },
  type: BuildingType,
  x: number,
  y: number,
  state: "active" | "planned" | "under_construction" | "destroyed" = "active"
): Building {
  return world.add(new Building(definition(type), x, y, state));
}

test("снимок сети без зданий", function () {
  const { world } = makeWorld();
  const network = new PowerNetwork();

  network.update(SECOND_MS, world);

  expect(network.getInfo()).toStrictEqual({
    output: 0,
    consumption: 0,
    battery: 0,
    batteryCapacity: 0,
  });
});

test("две линии по стороне связаны", function () {
  const { world } = makeWorld();
  place(world, "hq", 10, 10);
  place(world, "powerPlant", 14, 10);
  const first = place(world, "powerLine", 13, 10);
  const second = place(world, "powerLine", 12, 10);
  const mine = place(world, "mine", 12, 13);

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);

  expect(network.isPowered(mine)).toBe(true);
  expect(network.getLineZones()).toHaveLength(2);
  expect(network.isPowered(first)).toBe(false);
  expect(network.isPowered(second)).toBe(false);
});

test("диагональ не связывает", function () {
  const { world } = makeWorld();
  place(world, "powerPlant", 10, 10);
  place(world, "powerLine", 12, 12);
  const mine = place(world, "mine", 12, 15);

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);

  expect(network.isPowered(mine)).toBe(false);
  expect(network.getLineZones()).toHaveLength(0);
});

test("строящаяся линия не связывает", function () {
  const { world } = makeWorld();
  place(world, "powerPlant", 10, 10);
  place(world, "powerLine", 11, 10);
  place(world, "powerLine", 12, 10, "planned");
  const mine = place(world, "mine", 12, 15);

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);

  expect(network.isPowered(mine)).toBe(false);
});

test("разрушение линии рвёт сеть", function () {
  const { world } = makeWorld();
  place(world, "powerPlant", 10, 10);
  place(world, "powerLine", 11, 10);
  const bridge = place(world, "powerLine", 12, 10);
  const mine = place(world, "mine", 12, 15);

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);
  expect(network.isPowered(mine)).toBe(true);

  bridge.damage(bridge.getMaxHp());
  network.update(SECOND_MS, world);

  expect(network.isPowered(mine)).toBe(false);
});

test("потребитель в радиусе получает питание", function () {
  const { world } = makeWorld();
  place(world, "powerPlant", 10, 10);
  place(world, "powerLine", 11, 10);
  const mine = place(world, "mine", 16, 10);

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);

  expect(network.isPowered(mine)).toBe(true);
});

test("потребитель за радиусом", function () {
  const { world } = makeWorld();
  place(world, "powerPlant", 10, 10);
  place(world, "powerLine", 11, 10);
  const mine = place(world, "mine", 17, 10);

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);

  expect(network.isPowered(mine)).toBe(false);
});

test("линия без источника не питает", function () {
  const { world } = makeWorld();
  place(world, "powerLine", 20, 20);
  const mine = place(world, "mine", 21, 20);

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);

  expect(network.isPowered(mine)).toBe(false);
  expect(network.getLineZones()).toHaveLength(0);
});

test("зона только у ЛЭП", function () {
  const { world } = makeWorld();
  place(world, "powerPlant", 10, 10);
  const mine = place(world, "mine", 11, 10);

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);

  expect(network.isPowered(mine)).toBe(false);
  expect(network.getLineZones()).toHaveLength(0);
});

test("выработка и спрос сети", function () {
  const { world } = makeWorld();
  place(world, "powerPlant", 10, 10);
  place(world, "powerLine", 11, 10);
  place(world, "mine", 12, 10);

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);

  expect(network.getInfo().output).toBe(gameConfig.energy.powerPlantOutput);
  expect(network.getInfo().consumption).toBe(gameConfig.energy.consumption.mine);
});

test("ЛЭП и дорога не потребляют", function () {
  const { world } = makeWorld();
  place(world, "powerPlant", 10, 10);
  place(world, "powerLine", 11, 10);
  place(world, "road", 12, 10);
  place(world, "road", 13, 10);

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);

  expect(network.getInfo().consumption).toBe(0);
});

test("строка в состоянии стройки не в спросе", function () {
  const { world } = makeWorld();
  place(world, "powerPlant", 10, 10);
  place(world, "powerLine", 11, 10);
  place(world, "mine", 12, 10, "under_construction");

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);

  expect(network.getInfo().consumption).toBe(0);
});

test("излишек заряжает батарею", function () {
  const { world } = makeWorld();
  place(world, "hq", 10, 10);
  place(world, "powerPlant", 14, 10);
  place(world, "powerLine", 13, 10);

  const network = new PowerNetwork();
  network.getBattery().discharge(500, 1000, SECOND_MS);
  network.update(SECOND_MS, world);

  expect(network.getInfo().battery).toBe(gameConfig.energy.hqBatteryChargeRate);
});

test("дефицит разряжает батарею", function () {
  const { world } = makeWorld(0);
  place(world, "hq", 10, 10);
  place(world, "powerLine", 13, 10);
  place(world, "factory", 13, 12);

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);

  expect(network.getInfo().battery).toBe(
    gameConfig.energy.hqBatteryStart - (gameConfig.energy.consumption.factory ?? 0)
  );
});

test("питание вернулось", function () {
  const { world, fuel } = makeWorld(0);
  place(world, "hq", 10, 10);
  place(world, "powerLine", 13, 10);
  const factory = place(world, "factory", 13, 12);

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);
  expect(network.isPowered(factory)).toBe(true);

  fuel[0] = 10;
  place(world, "powerPlant", 14, 10);
  network.update(SECOND_MS, world);

  expect(network.isPowered(factory)).toBe(true);
});

test("пустая батарея отключает потребителей", function () {
  const { world } = makeWorld(0);
  place(world, "hq", 10, 10);
  place(world, "powerLine", 13, 10);
  const factory = place(world, "factory", 13, 12);

  const network = new PowerNetwork();
  network.getBattery().discharge(gameConfig.energy.hqBatteryCapacity, 10000, SECOND_MS);
  network.update(SECOND_MS, world);

  expect(network.isPowered(factory)).toBe(false);
  expect(network.getInfo().battery).toBe(0);
});

test("штаб разрушен — батареи нет", function () {
  const { world } = makeWorld();
  const hq = place(world, "hq", 10, 10);
  hq.damage(hq.getMaxHp());

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);

  expect(network.getInfo().battery).toBe(0);
  expect(network.getInfo().batteryCapacity).toBe(0);
});

test("пауза не меняет заряд и топливо", function () {
  const { world, fuel } = makeWorld();
  place(world, "hq", 10, 10);
  place(world, "powerPlant", 14, 10);
  place(world, "powerLine", 13, 10);

  const network = new PowerNetwork();
  network.getBattery().discharge(500, 1000, SECOND_MS);
  network.update(0, world);

  expect(network.getInfo().battery).toBe(0);
  expect(fuel[0]).toBe(10);
});

test("ускорение ускоряет расход", function () {
  const { world, fuel } = makeWorld(2);
  place(world, "powerPlant", 14, 10);
  place(world, "powerLine", 13, 10);

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);
  expect(fuel[0]).toBe(1);

  network.update(gameConfig.energy.powerPlantFuelIntervalSeconds * SECOND_MS, world);
  network.update(SECOND_MS, world);

  expect(fuel[0]).toBe(0);
});

test("зоны отдаются копией", function () {
  const { world } = makeWorld();
  place(world, "powerPlant", 10, 10);
  place(world, "powerLine", 11, 10);

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);

  const zones = network.getLineZones();
  expect(zones).toHaveLength(1);
  expect(zones[0]!.cell).not.toBe(network.getLineZones()[0]!.cell);
  expect(zones[0]!.radius).toBe(gameConfig.energy.powerLineRadius);
  expect(new Point(11, 10).equals(zones[0]!.cell)).toBe(true);
});

test("снимок баланса отдаётся копией", function () {
  const { world } = makeWorld();
  const network = new PowerNetwork();
  network.update(SECOND_MS, world);

  const first = network.getInfo();
  first.output = 999;

  expect(network.getInfo().output).toBe(0);
});

test("повторный тик не теряет топливо АЭС", function () {
  const { world, fuel } = makeWorld(10);
  place(world, "powerPlant", 10, 10);
  place(world, "powerLine", 11, 10);

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);
  network.update(SECOND_MS, world);

  expect(fuel[0]).toBe(9);
});

test("потребитель на углу площадки в радиусе", function () {
  const { world } = makeWorld();
  place(world, "powerPlant", 10, 10);
  place(world, "powerLine", 11, 10);
  const factory = place(world, "factory", 15, 12);

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);

  expect(network.isPowered(factory)).toBe(true);
});

test("потребитель чуть за радиусом по диагонали", function () {
  const { world } = makeWorld();
  place(world, "powerPlant", 10, 10);
  place(world, "powerLine", 11, 10);
  const factory = place(world, "factory", 16, 14);

  const network = new PowerNetwork();
  network.update(SECOND_MS, world);

  expect(network.isPowered(factory)).toBe(false);
});
