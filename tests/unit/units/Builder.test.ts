import Builder from "@app/units/Builder";
import ConstructionTask from "@app/construction/ConstructionTask";
import Point from "@app/core/Point";
import WorldMap from "@app/world/WorldMap";
import { definition, makeBuilding } from "../../helpers/buildings";

const map = new WorldMap();

function makeBuilder(): Builder {
  return new Builder(map, new Point(50, 50));
}

function makeTask(): ConstructionTask {
  const building = makeBuilding("warehouse", 10, 10, "planned");

  return ConstructionTask.forBuild(definition("warehouse"), building);
}

test("свободный строитель берёт задачу", function () {
  const builder = makeBuilder();
  const task = makeTask();

  expect(builder.isBusy()).toBe(false);
  expect(builder.assignTask(task)).toBe(true);
  expect(builder.isBusy()).toBe(true);
  expect(builder.getTask()).toBe(task);
  expect(builder.getState()).toBe("moving");
});

test("занятый не берёт вторую", function () {
  const builder = makeBuilder();
  builder.assignTask(makeTask());

  expect(builder.assignTask(makeTask())).toBe(false);
});

test("startWork и clearTask", function () {
  const builder = makeBuilder();
  builder.assignTask(makeTask());

  builder.startWork();
  expect(builder.getState()).toBe("working");
  expect(builder.isBusy()).toBe(true);

  builder.clearTask();
  expect(builder.getTask()).toBeNull();
  expect(builder.getState()).toBe("idle");
  expect(builder.isBusy()).toBe(false);
});

test("startWork без задачи ничего не меняет", function () {
  const builder = makeBuilder();

  builder.startWork();

  expect(builder.getState()).toBe("idle");
});

test("движущийся свободный строитель после прибытия становится свободным", function () {
  const builder = makeBuilder();
  builder.setPath([new Point(50, 50), new Point(51, 50)]);

  expect(builder.isBusy()).toBe(true);

  builder.update(1000);

  expect(builder.hasArrived()).toBe(true);
  expect(builder.getState()).toBe("idle");
  expect(builder.isBusy()).toBe(false);
});

test("без движения строитель остаётся свободным", function () {
  const builder = makeBuilder();

  builder.update(1000);

  expect(builder.getState()).toBe("idle");
  expect(builder.hasArrived()).toBe(true);
});

test("в пути с нулевым временем не прибывает", function () {
  const builder = makeBuilder();
  builder.setPath([new Point(50, 50), new Point(51, 50)]);

  builder.update(0);

  expect(builder.hasArrived()).toBe(false);
  expect(builder.getState()).toBe("moving");
  expect(builder.isBusy()).toBe(true);
});
