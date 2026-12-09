import MiningNeed from "@app/ai/MiningNeed";
import PlannerPlacement from "@app/ai/PlannerPlacement";
import ConstructionTask from "@app/construction/ConstructionTask";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import type Builder from "@app/units/Builder";
import { makeBuilding } from "../../helpers/buildings";
import { makeStubPlannerWorld } from "../../helpers/planner";
import type { PlannerStubWorld } from "../../helpers/planner";

function makeNeed(world: PlannerStubWorld): MiningNeed {
  return new MiningNeed(world, new PlannerPlacement(world.map, world.placement, world.registry));
}

function minesOf(world: PlannerStubWorld): ReturnType<typeof makeBuilding>[] {
  return world.map.getBuildings().filter((building) => building.getType() === "mine");
}

test("нет руды — рудник ставится", function () {
  const world = makeStubPlannerWorld();
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(30, 30)]));

  const resolved = makeNeed(world).plan();

  expect(resolved).toBe(true);
  expect(minesOf(world)).toHaveLength(1);
});

test("запас выше порога — тишина", function () {
  const world = makeStubPlannerWorld({ stock: { iron_ore: 100 } });
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(30, 30)]));

  const resolved = makeNeed(world).plan();

  expect(resolved).toBe(false);
  expect(minesOf(world)).toHaveLength(0);
});

test("рудник исчерпан — сначала демонтаж", function () {
  const world = makeStubPlannerWorld();
  world.map.addDeposit(new Deposit("iron_ore", 0, [new Point(30, 30)]));
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));
  world.map.addBuilding(makeBuilding("mine", 30, 30, "active"));

  const resolved = makeNeed(world).plan();

  expect(resolved).toBe(true);
  expect(demolishTasks(world)).toHaveLength(1);
  expect(minesOf(world)).toHaveLength(1);
});

test("месторождений нет — решение отложено", function () {
  const world = makeStubPlannerWorld();

  const resolved = makeNeed(world).plan();

  expect(resolved).toBe(false);
  expect(minesOf(world)).toHaveLength(0);
});

test("дубль рудника не ставится", function () {
  const world = makeStubPlannerWorld();
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(30, 30)]));
  world.map.addBuilding(makeBuilding("mine", 30, 30, "active"));

  const resolved = makeNeed(world).plan();

  expect(resolved).toBe(false);
  expect(minesOf(world)).toHaveLength(1);
});

test("месторождение под зданием через запрос мира", function () {
  const world = makeStubPlannerWorld();
  const mine = makeBuilding("mine", 30, 30, "active");
  world.map.addBuilding(mine);
  world.depositUnder = () => new Deposit("iron_ore", 600, [new Point(30, 30)]);
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));

  const resolved = makeNeed(world).plan();

  expect(resolved).toBe(false);
  expect(minesOf(world)).toHaveLength(1);
});

function demolishTasks(world: PlannerStubWorld): ConstructionTask[] {
  return world.queue.list().filter((task) => task.getKind() === "demolish");
}

test("исчерпанный рудник получает демонтаж, новый ставится на другое месторождение", function () {
  const world = makeStubPlannerWorld();
  world.map.addDeposit(new Deposit("iron_ore", 0, [new Point(30, 30)]));
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));
  const empty = makeBuilding("mine", 30, 30, "active");
  world.map.addBuilding(empty);
  const need = makeNeed(world);

  expect(need.plan()).toBe(true);
  expect(demolishTasks(world).map((task) => task.getBuilding())).toEqual([empty]);

  world.map.removeBuilding(empty);
  expect(need.plan()).toBe(true);
  expect(minesOf(world).map((mine) => `${mine.getX()},${mine.getY()}`)).toEqual(["40,40"]);
});

test("повторный демонтаж не ставится", function () {
  const world = makeStubPlannerWorld();
  world.map.addDeposit(new Deposit("iron_ore", 0, [new Point(30, 30)]));
  const mine = makeBuilding("mine", 30, 30, "active");
  world.map.addBuilding(mine);
  world.queue.add(ConstructionTask.forDemolish(mine));

  expect(makeNeed(world).plan()).toBe(false);
  expect(demolishTasks(world)).toHaveLength(1);
});

test("демонтаж у строителя не дублируется", function () {
  const world = makeStubPlannerWorld();
  world.map.addDeposit(new Deposit("iron_ore", 0, [new Point(30, 30)]));
  const mine = makeBuilding("mine", 30, 30, "active");
  world.map.addBuilding(mine);
  const builder = { getTask: () => ConstructionTask.forDemolish(mine) } as unknown as Builder;
  world.getBuilders = () => [builder];

  expect(makeNeed(world).plan()).toBe(false);
  expect(demolishTasks(world)).toHaveLength(0);
});

test("работающий рудник не демонтируется", function () {
  const world = makeStubPlannerWorld();
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(30, 30)]));
  world.map.addBuilding(makeBuilding("mine", 30, 30, "active"));

  makeNeed(world).plan();

  expect(demolishTasks(world)).toHaveLength(0);
});

