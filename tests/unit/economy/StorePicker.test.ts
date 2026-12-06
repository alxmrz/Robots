import StorePicker from "@app/economy/StorePicker";
import WarehouseNetwork from "@app/economy/WarehouseNetwork";
import ResourceStore from "@app/economy/ResourceStore";
import { makeBuilding } from "../../helpers/buildings";

function makeNetwork(): {
  network: WarehouseNetwork;
  near: ReturnType<typeof makeBuilding>;
  far: ReturnType<typeof makeBuilding>;
  factory: ReturnType<typeof makeBuilding>;
} {
  const network = new WarehouseNetwork();
  const factory = makeBuilding("factory", 10, 10);
  const near = makeBuilding("warehouse", 12, 10);
  const far = makeBuilding("warehouse", 50, 50);

  return { network, near, far, factory };
}

const cost = (from: { getX(): number }, to: { getX(): number }) =>
  Math.abs(from.getX() - to.getX());

test("ближайший склад с остатком", function () {
  const { network, near, far, factory } = makeNetwork();
  network.addWarehouse(near, new ResourceStore());
  network.addWarehouse(far, new ResourceStore());
  network.getStore(far)!.add("iron_ore", 10);

  const plan = new StorePicker().plan(network, { iron_ore: 2 }, cost, factory);

  expect(plan).toEqual([{ warehouse: far, type: "iron_ore", amount: 2 }]);
});

test("равное расстояние — больший остаток", function () {
  const network = new WarehouseNetwork();
  const factory = makeBuilding("factory", 10, 10);
  const small = makeBuilding("warehouse", 5, 10);
  const big = makeBuilding("warehouse", 15, 10);
  network.addWarehouse(small, new ResourceStore());
  network.addWarehouse(big, new ResourceStore());
  network.getStore(small)!.add("iron_ore", 3);
  network.getStore(big)!.add("iron_ore", 9);

  const plan = new StorePicker().plan(network, { iron_ore: 2 }, cost, factory);

  expect(plan).toEqual([{ warehouse: big, type: "iron_ore", amount: 2 }]);
});

test("суммарно хватает, одного мало", function () {
  const { network, near, far, factory } = makeNetwork();
  network.addWarehouse(near, new ResourceStore());
  network.addWarehouse(far, new ResourceStore());
  network.getStore(near)!.add("iron_ore", 1);
  network.getStore(far)!.add("iron_ore", 1);

  const plan = new StorePicker().plan(network, { iron_ore: 2 }, cost, factory);

  expect(plan).toEqual([
    { warehouse: near, type: "iron_ore", amount: 1 },
    { warehouse: far, type: "iron_ore", amount: 1 },
  ]);
});

test("суммарно не хватает — ничего не списано", function () {
  const { network, near, factory } = makeNetwork();
  network.addWarehouse(near, new ResourceStore());
  network.getStore(near)!.add("iron_ore", 1);

  const plan = new StorePicker().plan(network, { iron_ore: 2 }, cost, factory);

  expect(plan).toBeNull();
  expect(network.getStore(near)!.getAmount("iron_ore")).toBe(1);
});

test("второй тип не хватает — план не строится", function () {
  const { network, near, factory } = makeNetwork();
  network.addWarehouse(near, new ResourceStore());
  network.getStore(near)!.add("iron_ore", 5);

  const plan = new StorePicker().plan(
    network,
    { iron_ore: 2, copper_ore: 2 },
    cost,
    factory
  );

  expect(plan).toBeNull();
  expect(network.getStore(near)!.getAmount("iron_ore")).toBe(5);
});

test("применение плана списывает ресурсы", function () {
  const { network, near, factory } = makeNetwork();
  network.addWarehouse(near, new ResourceStore());
  network.getStore(near)!.add("iron_ore", 5);
  const picker = new StorePicker();
  const plan = picker.plan(network, { iron_ore: 2 }, cost, factory)!;

  picker.apply(network, plan);

  expect(network.getStore(near)!.getAmount("iron_ore")).toBe(3);
});

test("план на пустой запрос пуст", function () {
  const { network, factory } = makeNetwork();

  expect(new StorePicker().plan(network, {}, cost, factory)).toEqual([]);
});
