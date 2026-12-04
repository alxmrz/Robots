export const ResourceType = Object.freeze({
  STONE: "stone",
  IRON_ORE: "iron_ore",
  COPPER_ORE: "copper_ore",
  URANIUM_ORE: "uranium_ore",
  STEEL: "steel",
  WIRE: "wire",
  FUEL: "fuel",
} as const);

export type ResourceType = (typeof ResourceType)[keyof typeof ResourceType];

export const RESOURCE_TYPES: readonly ResourceType[] = Object.freeze(
  Object.values(ResourceType) as ResourceType[]
);

export function isResourceType(value: unknown): value is ResourceType {
  return RESOURCE_TYPES.includes(value as ResourceType);
}
