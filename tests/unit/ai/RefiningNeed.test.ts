import RefiningNeed from "@app/ai/RefiningNeed";
import PlannerPlacement from "@app/ai/PlannerPlacement";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";
import { makeStubPlannerWorld } from "../../helpers/planner";
import type { PlannerStubWorld } from "../../helpers/planner";
import type { BuildingType } from "@app/buildings/BuildingType";
import type { BuildingState } from "@app/buildings/Building";

function makeNeed(
  options: Parameters<typeof makeStubPlannerWorld>[0] = {}
): { need: RefiningNeed; world: PlannerStubWorld } {
  const world = makeStubPlannerWorld(options);
  const placement = new PlannerPlacement(world.map, world.placement, world.registry);

  return { need: new RefiningNeed(world, placement), world };
}

function addBuilding(
  world: PlannerStubWorld,
  type: BuildingType,
  x: number,
  y: number,
  state: BuildingState = "active"
): ReturnType<typeof makeBuilding> {
  const building = makeBuilding(type, x, y, state);

  world.map.addBuilding(building);

  return building;
}

function typesOf(world: PlannerStubWorld, type: BuildingType): ReturnType<typeof makeBuilding>[] {
  return world.map.getBuildings().filter((building) => building.getType() === type);
}

test("руда есть — завод ставится", function () {
  const { need, world } = makeNeed({ stock: { iron_ore: 10 } });

  const resolved = need.plan();

  expect(resolved).toBe(true);
  expect(typesOf(world, "factory")).toHaveLength(1);
});

test("руды нет — завода нет", function () {
  const { need, world } = makeNeed({ stock: { stone: 100 } });

  expect(need.plan()).toBe(false);
  expect(typesOf(world, "factory")).toHaveLength(0);
});

test("урана нет — преобразователя нет", function () {
  const { need, world } = makeNeed({ stock: { steel: 1000 } });
  addBuilding(world, "factory", 48, 48);

  expect(need.plan()).toBe(false);
  expect(typesOf(world, "converter")).toHaveLength(0);
});

test("уран есть — преобразователь ставится", function () {
  const { need, world } = makeNeed({ stock: { uranium_ore: 2, iron_ore: 10 } });
  addBuilding(world, "factory", 48, 48);

  expect(need.plan()).toBe(true);
  expect(typesOf(world, "converter")).toHaveLength(1);
});

test("мало стали — заказ в программу", function () {
  const { need, world } = makeNeed({ stock: { iron_ore: 10 } });
  const factory = addBuilding(world, "factory", 48, 48);

  const resolved = need.plan();

  expect(resolved).toBe(true);
  expect(world.getFactoryProgram(factory)).toEqual(["steel"]);
});

test("провод без меди не заказывается", function () {
  const { need, world } = makeNeed({ stock: { iron_ore: 10, steel: 1000 } });
  const factory = addBuilding(world, "factory", 48, 48);

  need.plan();

  expect(world.getFactoryProgram(factory)).toEqual([]);
});

test("заказ уже стоит — дубля нет", function () {
  const { need, world } = makeNeed({ stock: { iron_ore: 10 } });
  const factory = addBuilding(world, "factory", 48, 48);
  world.programs.set(factory, ["steel"]);

  const resolved = need.plan();

  expect(resolved).toBe(false);
  expect(world.getFactoryProgram(factory)).toEqual(["steel"]);
});

test("программа переполнена", function () {
  const { need, world } = makeNeed({ stock: { iron_ore: 10 } });
  const factory = addBuilding(world, "factory", 48, 48);
  world.programs.set(factory, ["steel", "wire", "truck"]);

  const resolved = need.plan();

  expect(resolved).toBe(false);
  expect(gameConfig.planner.programLimit).toBe(3);
});

test("нет сырья — заказа нет", function () {
  const { need, world } = makeNeed({ stock: { steel: 0 } });
  const factory = addBuilding(world, "factory", 48, 48);

  expect(need.plan()).toBe(false);
  expect(world.getFactoryProgram(factory)).toEqual([]);
});

test("провод при меди заказывается", function () {
  const { need, world } = makeNeed({ stock: { steel: 1000, copper_ore: 5 } });
  const factory = addBuilding(world, "factory", 48, 48);

  need.plan();

  expect(world.getFactoryProgram(factory)).toEqual(["wire"]);
});

test("без места завод не ставится", function () {
  const { need, world } = makeNeed({ stock: { iron_ore: 10 } });
  fillMap(world);

  expect(need.plan()).toBe(false);
});

function fillMap(world: PlannerStubWorld): void {
  for (let y = 0; y < world.map.getHeightTiles(); y += 1) {
    for (let x = 0; x < world.map.getWidthTiles(); x += 1) {
      world.map.occupy(x, y);
    }
  }
}
