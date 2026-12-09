import RestorationNeed from "@app/ai/RestorationNeed";
import PlannerPlacement from "@app/ai/PlannerPlacement";
import ConstructionTask from "@app/construction/ConstructionTask";
import GameWorld from "@app/core/GameWorld";
import WorldMap from "@app/world/WorldMap";
import gameConfig from "@app/config/gameConfig";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import { makeBuilding } from "../../helpers/buildings";
import { makeStubPlannerWorld } from "../../helpers/planner";
import type { PlannerStubWorld } from "../../helpers/planner";
import type { BuildingType } from "@app/buildings/BuildingType";

function makeNeed(
  options: Parameters<typeof makeStubPlannerWorld>[0] = {}
): { need: RestorationNeed; world: PlannerStubWorld } {
  const world = makeStubPlannerWorld(options);
  const placement = new PlannerPlacement(world.map, world.placement, world.registry);

  return { need: new RestorationNeed(world, placement), world };
}

function mines(world: PlannerStubWorld): ReturnType<typeof makeBuilding>[] {
  return world.map.getBuildings().filter((building) => building.getType() === "mine");
}

function buildingsOf(world: PlannerStubWorld, type: BuildingType): ReturnType<typeof makeBuilding>[] {
  return world.map.getBuildings().filter((building) => building.getType() === type);
}

test("повреждённое здание — ремонт", function () {
  const { need, world } = makeNeed();
  const plant = makeBuilding("powerPlant", 48, 48, "active");
  plant.damage(100);
  world.map.addBuilding(plant);

  const resolved = need.plan();

  expect(resolved).toBe(true);
  expect(world.queue.list()[0]!.getKind()).toBe("repair");
  expect(world.queue.list()[0]!.getBuilding()).toBe(plant);
});

test("ремонт не дублируется", function () {
  const { need, world } = makeNeed();
  const plant = makeBuilding("powerPlant", 48, 48, "active");
  plant.damage(100);
  world.map.addBuilding(plant);
  world.queue.add(ConstructionTask.forRepair(plant));

  expect(need.plan()).toBe(false);
  expect(world.queue.size()).toBe(1);
});

test("разрушенный склад — новый склад", function () {
  const { need, world } = makeNeed({ rebuilds: ["warehouse"] });

  const resolved = need.plan();

  expect(resolved).toBe(true);
  expect(buildingsOf(world, "warehouse")).toHaveLength(1);
});

test("разрушенный рудник — на другое месторождение", function () {
  const { need, world } = makeNeed({ rebuilds: ["mine"] });
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));

  const resolved = need.plan();

  expect(resolved).toBe(true);
  expect(mines(world)).toHaveLength(1);
  expect(mines(world)[0]!.getX()).toBe(40);
});

test("разрушенный рудник без месторождения ждёт", function () {
  const { need, world } = makeNeed({ rebuilds: ["mine"] });

  expect(need.plan()).toBe(false);
  expect(mines(world)).toHaveLength(0);
});

test("штаб не отстраивается", function () {
  const { need, world } = makeNeed({ rebuilds: [] });
  const hq = makeBuilding("hq", 48, 48, "active");
  hq.damage(hq.getMaxHp());
  world.map.addBuilding(hq);

  expect(need.plan()).toBe(false);
  expect(world.queue.isEmpty()).toBe(true);
  expect(world.map.getBuildings().some((building) => building.getType() === "hq")).toBe(true);
});

test("нет повреждений и восстановления — тишина", function () {
  const { need } = makeNeed();

  expect(need.plan()).toBe(false);
});

test("демонтаж исчерпанного рудника не заказывает восстановление", function () {
  const world = new GameWorld(new WorldMap());
  const map = world.getMap();
  map.addDeposit(new Deposit("iron_ore", 0, [new Point(40, 40)]));
  const mine = world.addActiveBuilding("mine", new Point(40, 40));
  const need = new RestorationNeed(world, new PlannerPlacement(map, world.getPlacement(), world.getRegistry()));
  const builder = world.getBuilders()[0]!;

  world.workOnTask(
    builder,
    ConstructionTask.forDemolish(mine),
    gameConfig.buildings.demolishSeconds * 1000
  );

  expect(world.getBuildings()).not.toContain(mine);
  expect(world.takePendingRebuild()).toBeNull();
  expect(need.plan()).toBe(false);
});
