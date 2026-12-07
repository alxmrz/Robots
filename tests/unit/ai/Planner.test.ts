import Planner from "@app/ai/Planner";
import PlannerPlacement from "@app/ai/PlannerPlacement";
import MiningNeed from "@app/ai/MiningNeed";
import Point from "@app/core/Point";
import Deposit from "@app/world/Deposit";
import ConstructionTask from "@app/construction/ConstructionTask";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";
import { makeStubPlannerWorld } from "../../helpers/planner";
import type { PlannerNeed } from "@app/ai/PlannerNeed";
import type { PlannerStubWorld } from "../../helpers/planner";

function makePlanner(needs: PlannerNeed[] = []): {
  planner: Planner;
  world: PlannerStubWorld;
} {
  const world = makeStubPlannerWorld();

  return { planner: new Planner(world, needs), world };
}

function makeRecordingNeed(result: boolean): { need: PlannerNeed; calls: () => number } {
  let calls = 0;
  const need: PlannerNeed = {
    plan: () => {
      calls += 1;
      return result;
    },
  };

  return { need, calls: () => calls };
}

test("до интервала — тишина", function () {
  const recording = makeRecordingNeed(true);
  const { planner } = makePlanner([recording.need]);

  planner.update(gameConfig.planner.intervalMs - 1);

  expect(recording.calls()).toBe(0);
});

test("нулевое время ничего не делает", function () {
  const recording = makeRecordingNeed(true);
  const { planner } = makePlanner([recording.need]);

  planner.update(0);

  expect(recording.calls()).toBe(0);
});

test("мир в порядке — решений нет", function () {
  const recording = makeRecordingNeed(false);
  const { planner, world } = makePlanner([recording.need]);

  planner.update(gameConfig.planner.intervalMs);

  expect(recording.calls()).toBe(1);
  expect(world.queue.isEmpty()).toBe(true);
});

test("одно решение за такт", function () {
  const first = makeRecordingNeed(true);
  const second = makeRecordingNeed(true);
  const { planner } = makePlanner([first.need, second.need]);

  planner.update(gameConfig.planner.intervalMs);

  expect(first.calls()).toBe(1);
  expect(second.calls()).toBe(0);
});

test("очередь переполнена — тишина", function () {
  const recording = makeRecordingNeed(true);
  const { planner, world } = makePlanner([recording.need]);

  fillQueue(world, gameConfig.planner.queueLimit);
  planner.evaluate();

  expect(recording.calls()).toBe(0);
});

test("одинаковый мир — одинаковые решения", function () {
  expect(placeMineSpot()).toEqual(placeMineSpot());
});

function placeMineSpot(): Point | null {
  const world = makeStubPlannerWorld();
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(30, 30)]));
  const placement = new PlannerPlacement(world.map, world.placement, world.registry);
  const planner = new Planner(world, [new MiningNeed(world, placement)]);

  planner.evaluate();

  const mine = world.map.getBuildings().find((building) => building.getType() === "mine");

  return mine ? new Point(mine.getX(), mine.getY()) : null;
}

function fillQueue(world: PlannerStubWorld, limit: number): void {
  const definition = world.registry.get("warehouse");
  const building = makeBuilding("warehouse", 10, 10);
  const task = ConstructionTask.forBuild(definition, building);

  for (let index = 0; index < limit; index += 1) {
    world.queue.add(task);
  }
}
