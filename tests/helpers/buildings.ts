import BuildingRegistry from "@app/buildings/BuildingRegistry";
import Building from "@app/buildings/Building";
import type { BuildingDefinition } from "@app/buildings/BuildingDefinition";
import type { BuildingType } from "@app/buildings/BuildingType";
import type { BuildingState } from "@app/buildings/Building";

export const registry = new BuildingRegistry();

export function definition(type: BuildingType): BuildingDefinition {
  return registry.get(type);
}

export function makeBuilding(
  type: BuildingType,
  x = 10,
  y = 10,
  state: BuildingState = "active"
): Building {
  return new Building(definition(type), x, y, state);
}
