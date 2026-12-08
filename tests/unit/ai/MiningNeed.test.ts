import MiningNeed from "@app/ai/MiningNeed";
import PlannerPlacement from "@app/ai/PlannerPlacement";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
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

test("рудник исчерпан — новый", function () {
  const world = makeStubPlannerWorld();
  world.map.addDeposit(new Deposit("iron_ore", 0, [new Point(30, 30)]));
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));
  world.map.addBuilding(makeBuilding("mine", 30, 30, "active"));

  const resolved = makeNeed(world).plan();

  expect(resolved).toBe(true);
  expect(minesOf(world).map((mine) => `${mine.getX()},${mine.getY()}`)).toEqual([
    "30,30",
    "40,40",
  ]);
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
