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

test("добавление кладёт в первый склад со свободным местом", function () {
  const { network, first, second } = makeNetwork();
  first.add("stone", first.getCapacity() - 5);

  expect(network.add("steel", 10)).toBe(true);
  expect(first.getAmount("steel")).toBe(0);
  expect(second.getAmount("steel")).toBe(10);
});

test("без свободного места добавление отклоняется", function () {
  const { network, first, second } = makeNetwork();
  first.add("stone", first.getCapacity());
  second.add("stone", second.getCapacity());

  expect(network.add("steel", 1)).toBe(false);
  expect(network.findStoreWithRoom(1)).toBeNull();
});

test("оплата списывает из складов по порядку", function () {
  const { network, first, second } = makeNetwork();
  first.add("stone", 3);
  second.add("stone", 10);

  expect(network.canAfford({ stone: 8 })).toBe(true);
  network.pay({ stone: 8 });

  expect(first.getAmount("stone")).toBe(0);
  expect(second.getAmount("stone")).toBe(5);
});

test("нехватка хотя бы одного ресурса не даёт оплатить", function () {
  const { network, first } = makeNetwork();
  first.add("stone", 10);

  expect(network.canAfford({ stone: 10, steel: 1 })).toBe(false);
  expect(network.canAfford({ stone: 10 })).toBe(true);
});

test("не заданный в смете ресурс считается нулевым", function () {
  const { network, first } = makeNetwork();
  first.add("stone", 10);

  expect(network.canAfford({ stone: 10, steel: undefined })).toBe(true);
  network.pay({ stone: 6, steel: undefined });

  expect(network.getTotal("stone")).toBe(4);
});

test("списание возвращает недобранное количество", function () {
  const { network, first } = makeNetwork();
  first.add("stone", 4);

  expect(network.take("stone", 10)).toBe(6);
  expect(network.getTotal("stone")).toBe(0);
});
