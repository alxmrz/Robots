import gameConfig, { type GameConfig } from "@app/config/gameConfig";
import { BUILDING_TYPES, type BuildingType } from "@app/buildings/BuildingType";
import {
  definitionFor,
  type BuildingDefinition,
} from "@app/buildings/BuildingDefinition";

export default class BuildingRegistry {
  private definitions: Map<BuildingType, BuildingDefinition>;

  constructor(config: GameConfig = gameConfig) {
    this.definitions = new Map<BuildingType, BuildingDefinition>();

    BUILDING_TYPES.forEach((type) => {
      this.definitions.set(type, definitionFor(type, config));
    });
  }

  get(type: BuildingType): BuildingDefinition {
    const definition = this.definitions.get(type);

    if (!definition) {
      throw new Error(`неизвестный тип здания: ${type}`);
    }

    return definition;
  }

  has(type: BuildingType): boolean {
    return this.definitions.has(type);
  }

  list(): BuildingDefinition[] {
    return BUILDING_TYPES.map((type) => this.get(type));
  }
}
