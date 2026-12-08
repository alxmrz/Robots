import type { GameConfig, WorldSize } from "@app/config/gameConfig";
import type { BuildingType } from "@app/buildings/BuildingType";
import type { ResourceType } from "@app/economy/ResourceType";
export type BuildingCost = Partial<Record<ResourceType, number>>;

export function costTypes(cost: BuildingCost): ResourceType[] {
  return Object.keys(cost) as ResourceType[];
}

export interface BuildingDefinition {
  getType(): BuildingType;
  getWidth(): number;
  getHeight(): number;
  getMaxHp(): number;
  getCost(): BuildingCost;
  getBuildSeconds(): number;
  getConsumption(): number;
  getPriority(): number;
  requiresDeposit(): boolean;
  isEnergySource(): boolean;
  isPassable(): boolean;
}

export interface BuildingDefinitionParams {
  type: BuildingType;
  width: number;
  height: number;
  maxHp: number;
  cost: BuildingCost;
  buildSeconds: number;
  consumption: number;
  priority: number;
  requiresDeposit: boolean;
  isEnergySource: boolean;
  passable: boolean;
}

export function createDefinition(params: BuildingDefinitionParams): BuildingDefinition {
  const cost = { ...params.cost };

  return {
    getType: () => params.type,
    getWidth: () => params.width,
    getHeight: () => params.height,
    getMaxHp: () => params.maxHp,
    getCost: () => ({ ...cost }),
    getBuildSeconds: () => params.buildSeconds,
    getConsumption: () => params.consumption,
    getPriority: () => params.priority,
    requiresDeposit: () => params.requiresDeposit,
    isEnergySource: () => params.isEnergySource,
    isPassable: () => params.passable,
  };
}

export function definitionFor(type: BuildingType, config: GameConfig): BuildingDefinition {
  return createDefinition(paramsFor(type, config));
}

function paramsFor(type: BuildingType, config: GameConfig): BuildingDefinitionParams {
  const size = config.buildings.sizes[type];

  if (!size) {
    throw new Error(`нет определения здания ${type}`);
  }

  return paramsWithSize(type, config, size);
}

function paramsWithSize(
  type: BuildingType,
  config: GameConfig,
  size: WorldSize
): BuildingDefinitionParams {
  return {
    type,
    width: size.width,
    height: size.height,
    maxHp: requireEntry(config.buildings.hp, type),
    cost: requireEntry(config.buildings.costs, type),
    buildSeconds: requireEntry(config.buildings.buildSeconds, type),
    consumption: config.energy.consumption[type] ?? 0,
    priority: requireEntry(config.buildings.priorities, type),
    requiresDeposit: config.buildings.requiresDeposit.includes(type),
    isEnergySource: config.buildings.energySources.includes(type),
    passable: config.buildings.passable.includes(type),
  };
}

function requireEntry<T>(entries: Record<string, T>, key: string): T {
  const value = entries[key];

  if (value === undefined) {
    throw new Error(`нет настройки ${key}`);
  }

  return value;
}
