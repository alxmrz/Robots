import ConstructionQueue from "@app/construction/ConstructionQueue";
import ConstructionTask from "@app/construction/ConstructionTask";
import { definition, makeBuilding } from "../../helpers/buildings";

function buildTask(priorityType: "warehouse" | "factory" | "mine" = "warehouse"): ConstructionTask {
  const building = makeBuilding(priorityType, 10, 10, "planned");

  return ConstructionTask.forBuild(definition(priorityType), building);
}

function repairTask(): ConstructionTask {
  const building = makeBuilding("warehouse", 10, 10, "active");
  building.damage(100);

  return ConstructionTask.forRepair(building);
}

test("стройка раньше ремонта", function () {
  const queue = new ConstructionQueue();
  const repair = repairTask();
  const build = buildTask();

  queue.add(repair);
  queue.add(build);

  expect(queue.next()).toBe(build);
  expect(queue.next()).toBe(repair);
});

test("приоритет здания", function () {
  const queue = new ConstructionQueue();
  const warehouse = buildTask("warehouse");
  const factory = buildTask("factory");

  queue.add(factory);
  queue.add(warehouse);

  expect(queue.next()).toBe(warehouse);
});

test("равный приоритет FIFO", function () {
  const queue = new ConstructionQueue();
  const first = buildTask("warehouse");
  const second = buildTask("warehouse");

  queue.add(first);
  queue.add(second);

  expect(queue.next()).toBe(first);
  expect(queue.next()).toBe(second);
});

test("пустая очередь", function () {
  const queue = new ConstructionQueue();

  expect(queue.isEmpty()).toBe(true);
  expect(queue.size()).toBe(0);
  expect(queue.next()).toBeNull();
});

test("remove", function () {
  const queue = new ConstructionQueue();
  const build = buildTask();
  const repair = repairTask();

  queue.add(build);
  queue.add(repair);
  queue.remove(build);

  expect(queue.size()).toBe(1);
  expect(queue.has(build)).toBe(false);
  expect(queue.has(repair)).toBe(true);
  expect(queue.next()).toBe(repair);
});

test("remove отсутствующей задачи не падает", function () {
  const queue = new ConstructionQueue();

  expect(() => queue.remove(buildTask())).not.toThrow();
});
