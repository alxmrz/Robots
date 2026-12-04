import BuildingPlacement from "@app/buildings/BuildingPlacement";
import WorldMap from "@app/world/WorldMap";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import { definition, makeBuilding } from "../../helpers/buildings";

function makePlacement(): { placement: BuildingPlacement; map: WorldMap } {
  const map = new WorldMap();

  return { placement: new BuildingPlacement(map), map };
}

test("свободное место разрешено", function () {
  const { placement } = makePlacement();

  expect(placement.canPlace(definition("warehouse"), 10, 10)).toBe(true);
});

test("выход за границу", function () {
  const { placement } = makePlacement();

  expect(placement.canPlace(definition("warehouse"), 99, 10)).toBe(false);
  expect(placement.canPlace(definition("warehouse"), 10, 99)).toBe(false);
  expect(placement.canPlace(definition("warehouse"), -1, 10)).toBe(false);
});

test("наложение на здание", function () {
  const { placement, map } = makePlacement();
  map.addBuilding(makeBuilding("warehouse", 10, 10));

  expect(placement.canPlace(definition("warehouse"), 11, 11)).toBe(false);
  expect(placement.canPlace(definition("warehouse"), 12, 12)).toBe(true);
});

test("наложение на месторождение", function () {
  const { placement, map } = makePlacement();
  map.addDeposit(new Deposit("stone", 600, [new Point(20, 20)]));

  expect(placement.canPlace(definition("warehouse"), 20, 20)).toBe(false);
});

test("рудник вне месторождения", function () {
  const { placement } = makePlacement();

  expect(placement.canPlace(definition("mine"), 30, 30)).toBe(false);
});

test("рудник на месторождении", function () {
  const { placement, map } = makePlacement();
  map.addDeposit(new Deposit("iron_ore", 600, [new Point(30, 30)]));

  expect(placement.canPlace(definition("mine"), 30, 30)).toBe(true);
});
