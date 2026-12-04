import { BUILDING_TYPES, BuildingType, isBuildingType } from "@app/buildings/BuildingType";

test("все типы зданий перечислены", function () {
  expect(BUILDING_TYPES).toEqual([
    "hq",
    "warehouse",
    "mine",
    "factory",
    "converter",
    "powerPlant",
    "powerLine",
    "road",
  ]);
  expect(new Set(BUILDING_TYPES).size).toBe(BUILDING_TYPES.length);
});

test("проверка принадлежности", function () {
  expect(isBuildingType(BuildingType.WAREHOUSE)).toBe(true);
  expect(isBuildingType("warehouse")).toBe(true);
  expect(isBuildingType("castle")).toBe(false);
  expect(isBuildingType(42)).toBe(false);
});
