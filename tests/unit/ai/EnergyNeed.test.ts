import EnergyNeed from "@app/ai/EnergyNeed";
import PlannerPlacement from "@app/ai/PlannerPlacement";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";
import { makeStubPlannerWorld } from "../../helpers/planner";
import type { PlannerStubWorld } from "../../helpers/planner";
import type { PowerInfo } from "@app/energy/PowerInfo";
import { fillMap } from "../../helpers/grid";

function makeNeed(): { need: EnergyNeed; world: PlannerStubWorld } {
  const world = makeStubPlannerWorld();
  const placement = new PlannerPlacement(world.map, world.placement, world.registry);

  return { need: new EnergyNeed(world, placement), world };
}

function consumer(world: PlannerStubWorld): ReturnType<typeof makeBuilding> {
  return addBuilding(world, "mine", 40, 40, "active");
}

function addBuilding(
  world: PlannerStubWorld,
  type: Parameters<PlannerStubWorld["registry"]["get"]>[0],
  x: number,
  y: number,
  state: Parameters<typeof makeBuilding>[3] = "active"
): ReturnType<typeof makeBuilding> {
  const building = makeBuilding(type, x, y, state);

  world.map.addBuilding(building);

  return building;
}

function setPowerInfo(world: PlannerStubWorld, consumption: number, output: number): void {
  const info: PowerInfo = { output, consumption, battery: 0, batteryCapacity: 0 };

  world.getPowerInfo = () => info;
}

function coverWithLine(world: PlannerStubWorld, covered: boolean): void {
  world.getLineZones = () =>
    covered ? [{ cell: new Point(0, 0), radius: 1000 }] : [];
}

function plants(world: PlannerStubWorld): ReturnType<typeof makeBuilding>[] {
  return world.map.getBuildings().filter((building) => building.getType() === "powerPlant");
}

test("без АЭС ставится АЭС", function () {
  const { need, world } = makeNeed();
  consumer(world);
  coverWithLine(world, false);

  const resolved = need.plan();

  expect(resolved).toBe(true);
  expect(plants(world)).toHaveLength(1);
});

test("АЭС есть — тянется линия", function () {
  const { need, world } = makeNeed();
  const mine = consumer(world);
  addBuilding(world, "powerPlant", 44, 40);
  coverWithLine(world, false);
  const planPowerLinesTo = jest.fn(() => true);
  world.planPowerLinesTo = planPowerLinesTo;

  const resolved = need.plan();

  expect(resolved).toBe(true);
  expect(planPowerLinesTo).toHaveBeenCalledWith(mine);
});

test("энергии хватает — тишина", function () {
  const { need, world } = makeNeed();
  consumer(world);
  coverWithLine(world, true);
  const planPowerLinesTo = jest.fn(() => true);
  world.planPowerLinesTo = planPowerLinesTo;

  expect(need.plan()).toBe(false);
  expect(planPowerLinesTo).not.toHaveBeenCalled();
});

test("незавершённая линия не блокирует новые шаги", function () {
  const { need, world } = makeNeed();
  const mine = consumer(world);
  addBuilding(world, "powerPlant", 44, 40);
  addBuilding(world, "powerLine", 41, 40, "planned");
  coverWithLine(world, false);
  const planPowerLinesTo = jest.fn(() => true);
  world.planPowerLinesTo = planPowerLinesTo;

  expect(need.plan()).toBe(true);
  expect(planPowerLinesTo).toHaveBeenCalledWith(mine);
});

test("дальний потребитель получает цепочку опор", function () {
  const { need, world } = makeNeed();
  const mine = addBuilding(world, "mine", 70, 40, "active");
  addBuilding(world, "powerPlant", 44, 40);
  coverWithLine(world, false);
  const planPowerLinesTo = jest.fn(() => true);
  world.planPowerLinesTo = planPowerLinesTo;

  expect(need.plan()).toBe(true);
  expect(planPowerLinesTo).toHaveBeenCalledWith(mine);
});

test("мощности мало — вторая АЭС", function () {
  const { need, world } = makeNeed();
  consumer(world);
  addBuilding(world, "powerPlant", 44, 40);
  coverWithLine(world, false);
  setPowerInfo(world, gameConfig.energy.powerPlantOutput + 1, gameConfig.energy.powerPlantOutput);

  const resolved = need.plan();

  expect(resolved).toBe(true);
  expect(plants(world)).toHaveLength(2);
});

test("АЭС строится — тишина до активации", function () {
  const { need, world } = makeNeed();
  consumer(world);
  addBuilding(world, "powerPlant", 44, 40, "under_construction");
  coverWithLine(world, false);
  const planPowerLinesTo = jest.fn(() => true);
  world.planPowerLinesTo = planPowerLinesTo;

  expect(need.plan()).toBe(false);
  expect(planPowerLinesTo).not.toHaveBeenCalled();
});

test("без места АЭС не ставится", function () {
  const { need, world } = makeNeed();
  consumer(world);
  coverWithLine(world, false);
  fillMap(world.map);

  expect(need.plan()).toBe(false);
});

test("нет потребителей — тишина", function () {
  const { need } = makeNeed();

  expect(need.plan()).toBe(false);
});

test("мощности хватает — линия планируется", function () {
  const { need, world } = makeNeed();
  const mine = consumer(world);
  addBuilding(world, "powerPlant", 44, 40);
  coverWithLine(world, false);
  setPowerInfo(world, 1, gameConfig.energy.powerPlantOutput);
  const planPowerLinesTo = jest.fn(() => false);
  world.planPowerLinesTo = planPowerLinesTo;

  expect(need.plan()).toBe(false);
  expect(planPowerLinesTo).toHaveBeenCalledWith(mine);
});


test("равный y — порядок по x", function () {
  const { need, world } = makeNeed();
  const right = addBuilding(world, "mine", 60, 40, "active");
  addBuilding(world, "mine", 50, 40, "active");
  addBuilding(world, "powerPlant", 44, 40);
  coverWithLine(world, false);
  const planPowerLinesTo = jest.fn(() => true);
  world.planPowerLinesTo = planPowerLinesTo;

  expect(need.plan()).toBe(true);
  expect(planPowerLinesTo).toHaveBeenCalledTimes(1);
  expect(targetX(planPowerLinesTo)).toBe(50);
  expect(right.getX()).toBe(60);
});

function targetX(plan: jest.Mock): number | undefined {
  const [target] = plan.mock.calls[0] as [ReturnType<typeof makeBuilding>];

  return target.getX();
}
