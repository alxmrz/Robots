import { RESOURCE_TYPES, ResourceType, isResourceType } from "@app/economy/ResourceType";

test("список содержит все ресурсы MVP", function () {
  expect(RESOURCE_TYPES).toHaveLength(7);
  expect(RESOURCE_TYPES).toEqual(
    expect.arrayContaining([
      "stone",
      "iron_ore",
      "copper_ore",
      "uranium_ore",
      "steel",
      "wire",
      "fuel",
    ])
  );
});

test("идентификаторы ресурсов уникальны", function () {
  expect(new Set(RESOURCE_TYPES).size).toBe(RESOURCE_TYPES.length);
});

test("ResourceType содержит те же значения, что и список", function () {
  expect(Object.values(ResourceType).sort()).toEqual([...RESOURCE_TYPES].sort());
});

test("ResourceType заморожен", function () {
  expect(Object.isFrozen(ResourceType)).toBe(true);
});

test("isResourceType различает значения", function () {
  expect(isResourceType(ResourceType.STONE)).toBe(true);
  expect(isResourceType(ResourceType.FUEL)).toBe(true);
  expect(isResourceType("gold")).toBe(false);
  expect(isResourceType(undefined)).toBe(false);
});

test("электричества в списке нет", function () {
  expect(isResourceType("electricity")).toBe(false);
});
