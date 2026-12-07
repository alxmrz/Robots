import WarehouseNetwork from "@app/economy/WarehouseNetwork";
import ResourceStore from "@app/economy/ResourceStore";
import { makeBuilding } from "../../helpers/buildings";

function makeNetwork(): {
  network: WarehouseNetwork;
  first: ResourceStore;
  second: ResourceStore;
} {
  const network = new WarehouseNetwork();
  const first = network.addWarehouse(makeBuilding("warehouse", 1, 1));
  const second = network.addWarehouse(makeBuilding("warehouse", 5, 5));

  return { network, first, second };
}

test("склад находится по своему зданию", function () {
  const network = new WarehouseNetwork();
  const building = makeBuilding("warehouse", 1, 1);
  const store = network.addWarehouse(building, new ResourceStore(50));

  expect(network.getStore(building)).toBe(store);
  expect(network.getStoreInfo(building)).toStrictEqual({
    amounts: store.getInfo().amounts,
    used: 0,
    free: 50,
    capacity: 50,
  });
  expect(network.hasStore(building)).toBe(true);
});

test("чужое здание склада не имеет", function () {
  const network = new WarehouseNetwork();
  network.addWarehouse(makeBuilding("warehouse", 1, 1));

  expect(network.getStore(makeBuilding("hq", 5, 5))).toBeNull();
  expect(network.getStoreInfo(makeBuilding("hq", 5, 5))).toBeNull();
  expect(network.hasStore(makeBuilding("hq", 5, 5))).toBe(false);
});

test("запасы складов не смешиваются", function () {
  const { network, first, second } = makeNetwork();
  first.add("stone", 10);
  second.add("steel", 20);

  expect(network.getTotal("stone")).toBe(10);
  expect(network.getTotal("steel")).toBe(20);
  expect(first.getAmount("steel")).toBe(0);
  expect(second.getAmount("stone")).toBe(0);
});

test("getWarehouses отдаёт здания-склады в порядке добавления", function () {
  const network = new WarehouseNetwork();
  const first = makeBuilding("warehouse", 1, 1);
  const second = makeBuilding("warehouse", 5, 5);

  network.addWarehouse(first);
  network.addWarehouse(second);

  expect(network.getWarehouses()).toEqual([first, second]);
});

test("getWarehouses возвращает копию", function () {
  const { network } = makeNetwork();

  const copy = network.getWarehouses();
  copy.pop();

  expect(network.getWarehouses()).toHaveLength(2);
});

test("getTotal суммирует по всем складам", function () {
  const { network, first, second } = makeNetwork();
  first.add("stone", 10);
  second.add("stone", 15);

  expect(network.getTotal("stone")).toBe(25);
});

test("canTake по сумме", function () {
  const { network, first, second } = makeNetwork();
  first.add("stone", 10);
  second.add("stone", 15);

  expect(network.canTake({ stone: 25 })).toBe(true);
  expect(network.canTake({ stone: 26 })).toBe(false);
  expect(network.canTake({})).toBe(true);
});

test("склад разрушен — убран из сети", function () {
  const network = new WarehouseNetwork();
  const building = makeBuilding("warehouse", 1, 1);
  network.addWarehouse(building);
  network.getStore(building)!.add("stone", 10);

  network.removeWarehouse(building);

  expect(network.hasStore(building)).toBe(false);
  expect(network.getTotal("stone")).toBe(0);
});


