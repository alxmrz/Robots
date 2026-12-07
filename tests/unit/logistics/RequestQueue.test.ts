import RequestQueue from "@app/logistics/RequestQueue";
import ConstructionTask from "@app/construction/ConstructionTask";
import { definition, makeBuilding } from "../../helpers/buildings";
import type { BuildingType } from "@app/buildings/BuildingType";

function makeTask(
  type: BuildingType = "warehouse",
  x?: number,
  y?: number
): ConstructionTask {
  const building = makeBuilding(type, pick(x), pick(y), "planned");

  return ConstructionTask.forBuild(definition(type), building);
}

function pick(value: number | undefined): number {
  return value === undefined ? DEFAULT_COORDINATE : value;
}

const DEFAULT_COORDINATE = 10;

test("приоритет получателя", function () {
  const queue = new RequestQueue();
  const low = makeTask("mine", 1, 1);
  const high = makeTask("warehouse", 5, 5);

  queue.ensure(low, "stone", 10, 3);
  queue.ensure(high, "stone", 10, 10);

  expect(queue.next()!.getRequester()).toBe(high.getBuilding());
});

test("равный приоритет — FIFO", function () {
  const queue = new RequestQueue();
  const first = makeTask("warehouse", 1, 1);
  const second = makeTask("warehouse", 2, 2);

  queue.ensure(first, "stone", 10, 5);
  queue.ensure(second, "stone", 10, 5);

  const [head, tail] = queue.list();

  expect(head!.getRequester()).toBe(first.getBuilding());
  expect(tail!.getRequester()).toBe(second.getBuilding());
});

test("доставка уменьшает остаток", function () {
  const queue = new RequestQueue();
  queue.ensure(makeTask(), "stone", 10, 1);
  const request = queue.next()!;

  expect(queue.deliver(request, 4)).toBe(4);
  expect(request.getRemaining()).toBe(6);
  expect(queue.deliver(request, 20)).toBe(6);
  expect(request.getRemaining()).toBe(0);
});

test("резерв не даёт взять дважды", function () {
  const queue = new RequestQueue();
  queue.ensure(makeTask(), "stone", 10, 1);
  const request = queue.next()!;

  queue.reserve(request, 6);

  expect(request.getReserved()).toBe(6);
  expect(request.getRemaining()).toBe(4);
  queue.reserve(request, 10);
  expect(request.getReserved()).toBe(10);
  expect(request.getRemaining()).toBe(0);
});

test("освобождение резерва", function () {
  const queue = new RequestQueue();
  queue.ensure(makeTask(), "stone", 10, 1);
  const request = queue.next()!;
  queue.reserve(request, 10);

  queue.release(request, 4);

  expect(request.getReserved()).toBe(6);
  expect(request.getRemaining()).toBe(4);
});

test("доставка снимает резерв", function () {
  const queue = new RequestQueue();
  queue.ensure(makeTask(), "stone", 10, 1);
  const request = queue.next()!;
  queue.reserve(request, 10);

  queue.deliver(request, 3);

  expect(request.getDelivered()).toBe(3);
  expect(request.getReserved()).toBe(7);
  expect(request.getRemaining()).toBe(0);
});

test("ensure создаёт одну заявку и не дублирует пару", function () {
  const queue = new RequestQueue();
  const task = makeTask();

  queue.ensure(task, "stone", 50, 10);
  queue.ensure(task, "stone", 50, 10);

  expect(queue.size()).toBe(1);
  expect(queue.findFor(task, "stone")).not.toBeNull();
});

test("ensure создаёт отдельные заявки на разные типы", function () {
  const queue = new RequestQueue();
  const task = makeTask();

  queue.ensure(task, "stone", 50, 10);
  queue.ensure(task, "steel", 20, 10);

  expect(queue.size()).toBe(2);
});

test("removeFor убирает заявки задачи", function () {
  const queue = new RequestQueue();
  const task = makeTask();
  const other = makeTask("factory", 20, 20);

  queue.ensure(task, "stone", 50, 10);
  queue.ensure(task, "steel", 20, 10);
  queue.ensure(other, "stone", 10, 7);
  queue.removeFor(task);

  expect(queue.size()).toBe(1);
  expect(queue.next()!.getPriority()).toBe(7);
});

test("remove убирает одну заявку", function () {
  const queue = new RequestQueue();
  queue.ensure(makeTask(), "stone", 50, 10);
  const request = queue.next()!;

  queue.remove(request);

  expect(queue.isEmpty()).toBe(true);
});

test("пустая очередь", function () {
  const queue = new RequestQueue();

  expect(queue.isEmpty()).toBe(true);
  expect(queue.size()).toBe(0);
  expect(queue.next()).toBeNull();
});

test("getAmount отдаёт исходный объём", function () {
  const queue = new RequestQueue();
  queue.ensure(makeTask(), "stone", 30, 1);

  expect(queue.next()!.getAmount()).toBe(30);
});
