import PowerAllocator from "@app/energy/PowerAllocator";
import type { PowerConsumer } from "@app/energy/PowerInfo";
import { makeBuilding } from "../../helpers/buildings";
import type Building from "@app/buildings/Building";

function consumer(
  priority: number,
  consumption: number,
  connectedAt: number,
  type: "mine" | "factory" | "warehouse" = "mine"
): PowerConsumer {
  return {
    building: makeBuilding(type, 10 + connectedAt, 10),
    consumption,
    priority,
    connectedAt,
  };
}

test("слабый приоритет отключается первым", function () {
  const allocator = new PowerAllocator();
  const mine = consumer(5, 20, 1, "mine");
  const factory = consumer(7, 50, 2, "factory");
  const warehouse = consumer(10, 5, 3, "warehouse");

  const powered = allocator.allocate([mine, factory, warehouse], 55);

  expect(powered.has(factory.building)).toBe(true);
  expect(powered.has(warehouse.building)).toBe(true);
  expect(powered.has(mine.building)).toBe(false);
});

test("равный приоритет — раньше подключённый", function () {
  const allocator = new PowerAllocator();
  const earlier = consumer(5, 20, 1);
  const later = consumer(5, 20, 2);

  const powered = allocator.allocate([later, earlier], 20);

  expect(powered.has(earlier.building)).toBe(true);
  expect(powered.has(later.building)).toBe(false);
});

test("мощности хватает — никто не отключён", function () {
  const allocator = new PowerAllocator();
  const consumers = [consumer(5, 20, 1), consumer(7, 50, 2), consumer(10, 5, 3)];

  const powered = allocator.allocate(consumers, 75);

  expect(powered.size).toBe(3);
});

test("нулевая мощность — никого не питает", function () {
  const allocator = new PowerAllocator();

  const powered = allocator.allocate([consumer(5, 20, 1)], 0);

  expect(powered.size).toBe(0);
});

test("питаемое множество содержит внешние здания", function () {
  const allocator = new PowerAllocator();
  const building = makeBuilding("mine", 20, 20);
  const consumers: PowerConsumer[] = [
    { building, consumption: 20, priority: 5, connectedAt: 1 },
  ];

  const powered = allocator.allocate(consumers, 100);

  expect(powered.has(building)).toBe(true);
  expect([...powered][0]).toBe(building as Building);
});
