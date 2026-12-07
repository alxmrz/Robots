import WorkforceNeed from "@app/ai/WorkforceNeed";
import { makeBuilding } from "../../helpers/buildings";
import { makeStubPlannerWorld } from "../../helpers/planner";
import type { PlannerStubWorld } from "../../helpers/planner";
import type Builder from "@app/units/Builder";
import type Truck from "@app/units/Truck";
import type Building from "@app/buildings/Building";

function makeNeed(
  options: Parameters<typeof makeStubPlannerWorld>[0] = {}
): { need: WorkforceNeed; world: PlannerStubWorld } {
  const world = makeStubPlannerWorld(options);

  return { need: new WorkforceNeed(world), world };
}

function activeFactory(world: PlannerStubWorld): Building {
  const factory = makeBuilding("factory", 48, 48, "active");

  world.map.addBuilding(factory);

  return factory;
}

function makeBuilder(busy: boolean): Builder {
  return { isBusy: () => busy } as unknown as Builder;
}

function makeTruck(busy: boolean): Truck {
  return { isBusy: () => busy } as unknown as Truck;
}

test("строителей мало — заказ строителя", function () {
  const { need, world } = makeNeed({ builders: [makeBuilder(false)] });
  const factory = activeFactory(world);

  const resolved = need.plan();

  expect(resolved).toBe(true);
  expect(world.getFactoryProgram(factory)).toEqual(["builder"]);
});

test("заявок больше грузовиков — заказ грузовика", function () {
  const { need, world } = makeNeed({
    builders: [makeBuilder(false), makeBuilder(false)],
    trucks: [makeTruck(false)],
    pendingRequests: 3,
  });
  const factory = activeFactory(world);

  const resolved = need.plan();

  expect(resolved).toBe(true);
  expect(world.getFactoryProgram(factory)).toEqual(["truck"]);
});

test("лимит юнитов", function () {
  const { need, world } = makeNeed({ builders: [], canSpawn: false });
  const factory = activeFactory(world);

  expect(need.plan()).toBe(false);
  expect(world.getFactoryProgram(factory)).toEqual([]);
});

test("заказ уже стоит — дубля нет", function () {
  const { need, world } = makeNeed({ builders: [] });
  const factory = activeFactory(world);
  world.programs.set(factory, ["builder"]);

  expect(need.plan()).toBe(false);
});

test("нет завода — тишина", function () {
  const { need } = makeNeed({ builders: [] });

  expect(need.plan()).toBe(false);
});

test("грузовиков хватает — тишина", function () {
  const { need, world } = makeNeed({
    builders: [makeBuilder(false), makeBuilder(false)],
    trucks: [makeTruck(false), makeTruck(false)],
    pendingRequests: 1,
  });
  activeFactory(world);

  expect(need.plan()).toBe(false);
});
