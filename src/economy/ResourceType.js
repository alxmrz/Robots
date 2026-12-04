export const ResourceType = Object.freeze({
  STONE: "stone",
  IRON_ORE: "iron_ore",
  COPPER_ORE: "copper_ore",
  URANIUM_ORE: "uranium_ore",
  STEEL: "steel",
  WIRE: "wire",
  FUEL: "fuel",
});

export const RESOURCE_TYPES = Object.freeze(Object.values(ResourceType));

export function isResourceType(value) {
  return RESOURCE_TYPES.includes(value);
}
