import PowerPlant from "@app/energy/PowerPlant";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";
import type Building from "@app/buildings/Building";

const SECOND_MS = 1000;
const FUEL_MS = gameConfig.energy.powerPlantFuelIntervalSeconds * SECOND_MS;

interface PlantHarness {
  plant: PowerPlant;
  building: Building;
  fuel: number[];
  world: { takeFuel: (building: Building) => boolean };
}

function makePlant(fuel?: number, state?: "active" | "planned"): PlantHarness {
  const building = makeBuilding("powerPlant", 10, 10, stateOrActive(state));
  const stash = [fuelOrOne(fuel)];

  const world = {
    takeFuel: () => take(stash),
  };

  return { plant: new PowerPlant(building), building, fuel: stash, world };
}

function stateOrActive(state: "active" | "planned" | undefined): "active" | "planned" {
  return state ?? "active";
}

function fuelOrOne(fuel: number | undefined): number {
  return fuel ?? 1;
}

function take(stash: number[]): boolean {
  return burnFuel(stash, stash[0] ?? 0);
}

function burnFuel(stash: number[], current: number): boolean {
  if (current <= 0) {
    return false;
  }

  stash[0] = current - 1;

  return true;
}

test("АЭС с топливом даёт 1000", function () {
  const { plant, world } = makePlant();

  plant.update(SECOND_MS, world);

  expect(plant.getOutput()).toBe(gameConfig.energy.powerPlantOutput);
});

test("1 топливо за 60 с", function () {
  const { plant, fuel, world } = makePlant(2);

  plant.update(SECOND_MS, world);
  expect(fuel[0]).toBe(1);

  plant.update(FUEL_MS - SECOND_MS, world);
  expect(fuel[0]).toBe(1);

  plant.update(SECOND_MS, world);
  expect(fuel[0]).toBe(0);
});

test("АЭС без топлива — 0", function () {
  const { plant, world } = makePlant(0);

  plant.update(SECOND_MS, world);

  expect(plant.getOutput()).toBe(0);
});

test("топливо закончилось по ходу", function () {
  const { plant, world } = makePlant(1);

  plant.update(SECOND_MS, world);
  expect(plant.getOutput()).toBe(gameConfig.energy.powerPlantOutput);

  plant.update(FUEL_MS, world);
  expect(plant.getOutput()).toBe(0);
});

test("не построенная АЭС не вырабатывает", function () {
  const { plant, fuel, world } = makePlant(1, "planned");

  plant.update(SECOND_MS, world);

  expect(plant.getOutput()).toBe(0);
  expect(fuel[0]).toBe(1);
});

test("нулевое время не тратит топливо", function () {
  const { plant, fuel, world } = makePlant(1);

  plant.update(0, world);

  expect(fuel[0]).toBe(1);
  expect(plant.getOutput()).toBe(0);
});

test("пауза и ускорение — расход от elapsedMs", function () {
  const { plant, fuel, world } = makePlant(2);

  plant.update(SECOND_MS, world);
  plant.update(FUEL_MS / 2, world);
  expect(fuel[0]).toBe(1);

  plant.update(FUEL_MS / 2, world);
  expect(fuel[0]).toBe(1);

  plant.update(SECOND_MS, world);
  expect(fuel[0]).toBe(0);
});

test("здание АЭС доступно снаружи", function () {
  const { plant, building } = makePlant();

  expect(plant.getBuilding()).toBe(building);
  expect(plant.isActive()).toBe(true);
});
