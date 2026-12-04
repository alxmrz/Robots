export const BuildingType = Object.freeze({
  HQ: "hq",
  WAREHOUSE: "warehouse",
  MINE: "mine",
  FACTORY: "factory",
  CONVERTER: "converter",
  POWER_PLANT: "powerPlant",
  POWER_LINE: "powerLine",
  ROAD: "road",
} as const);

export type BuildingType = (typeof BuildingType)[keyof typeof BuildingType];

export const BUILDING_TYPES: readonly BuildingType[] = Object.freeze(
  Object.values(BuildingType) as BuildingType[]
);

export function isBuildingType(value: unknown): value is BuildingType {
  return BUILDING_TYPES.includes(value as BuildingType);
}
