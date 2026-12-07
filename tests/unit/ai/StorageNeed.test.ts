import StorageNeed from "@app/ai/StorageNeed";
import PlannerPlacement from "@app/ai/PlannerPlacement";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";
import { makeStubPlannerWorld } from "../../helpers/planner";
import type { PlannerStubWorld } from "../../helpers/planner";
import type { BuildingType } from "@app/buildings/BuildingType";
import type { BuildingState } from "@app/buildings/Building";

function makeNeed(
  options: Parameters<typeof makeStubPlannerWorld>[0] = {}
): { need: StorageNeed; world: PlannerStubWorld } {
  const world = makeStubPlannerWorld(options);
  const placement = new PlannerPlacement(world.map, world.placement, world.registry);

  return { need: new StorageNeed(world, placement), world };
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

function warehouses(world: PlannerStubWorld): ReturnType<typeof makeBuilding>[] {
  return world.map.getBuildings().filter((building) => building.getType() === "warehouse");
}

test("склады почти полны — новый склад", function () {
  const { need, world } = makeNeed({
    capacity: 100,
    stock: { stone: 90, steel: 100 },
  });

  const resolved = need.plan();

  expect(resolved).toBe(true);
  expect(warehouses(world)).toHaveLength(1);
});

test("ёмкости хватает — тишина", function () {
  const { need, world } = makeNeed({ capacity: 100, stock: { stone: 50 } });

  expect(need.plan()).toBe(false);
  expect(warehouses(world)).toHaveLength(0);
});

test("нечем платить — задача не ставится", function () {
  const { need, world } = makeNeed({ capacity: 100, stock: { stone: 90 } });

  expect(gameConfig.planner.freeCapacityRatio).toBe(0.2);
  expect(need.plan()).toBe(false);
  expect(warehouses(world)).toHaveLength(0);
});

test("склад строится — дубля нет", function () {
  const { need, world } = makeNeed({ capacity: 100, stock: { stone: 90, steel: 100 } });
  addBuilding(world, "warehouse", 48, 48, "planned");

  expect(need.plan()).toBe(false);
  expect(warehouses(world)).toHaveLength(1);
});

test("ресурсов на смету хватает — склад ставится", function () {
  const { need, world } = makeNeed({ capacity: 100, stock: { stone: 90, steel: 100 } });

  expect(need.plan()).toBe(true);
  expect(warehouses(world)).toHaveLength(1);
});

test("без места склад не ставится", function () {
  const { need, world } = makeNeed({ capacity: 100, stock: { stone: 90, steel: 100 } });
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
