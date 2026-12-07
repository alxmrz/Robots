import BuildingRegistry from "@app/buildings/BuildingRegistry";
import Building from "@app/buildings/Building";
import type { BuildingDefinition } from "@app/buildings/BuildingDefinition";
import type { BuildingType } from "@app/buildings/BuildingType";
import type { BuildingState } from "@app/buildings/Building";

export const registry = new BuildingRegistry();

const DEFAULT_POSITION = 10;

export function definition(type: BuildingType): BuildingDefinition {
  return registry.get(type);
}

export function makeBuilding(
  type: BuildingType,
  x: number = DEFAULT_POSITION,
  y: number = DEFAULT_POSITION,
  state?: BuildingState
): Building {
  return new Building(definition(type), x, y, resolveState(state));
}

function resolveState(state: BuildingState | undefined): BuildingState {
  return state ?? "active";
}
