import MineProduction from "@app/buildings/MineProduction";
import ResourceStore from "@app/economy/ResourceStore";
import WarehouseNetwork from "@app/economy/WarehouseNetwork";
import WorldMap from "@app/world/WorldMap";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";

const INTERVAL_MS = gameConfig.production.mine.seconds * 1000;
const MINE_AMOUNT = gameConfig.production.mine.amount;

function makeMine(amount = 600, storeCapacity = 1000): {
  mine: MineProduction;
  deposit: Deposit;
  store: ResourceStore;
  warehouse: WarehouseNetwork;
} {
  const map = new WorldMap();
  const deposit = new Deposit("stone", amount, [new Point(20, 20)]);
  map.addDeposit(deposit);
  const building = makeBuilding("mine", 20, 20, "active");
  const warehouse = new WarehouseNetwork();
  const store = warehouse.addWarehouse(makeBuilding("warehouse"), new ResourceStore(storeCapacity));

  return { mine: new MineProduction(building, deposit, warehouse), deposit, store, warehouse };
}

test("добыча за интервал", function () {
  const { mine, deposit, store } = makeMine();

  mine.update(INTERVAL_MS);

  expect(deposit.getAmount()).toBe(600 - MINE_AMOUNT);
  expect(store.getAmount("stone")).toBe(MINE_AMOUNT);
});

test("несколько интервалов", function () {
  const { mine, deposit, store } = makeMine();

  mine.update(INTERVAL_MS * 3);

  expect(deposit.getAmount()).toBe(600 - MINE_AMOUNT * 3);
  expect(store.getAmount("stone")).toBe(MINE_AMOUNT * 3);
});

test("неполный интервал не добывает", function () {
  const { mine, deposit } = makeMine();

  mine.update(INTERVAL_MS - 1);

  expect(deposit.getAmount()).toBe(600);
});

test("исчерпание останавливает добычу", function () {
  const { mine, deposit, store } = makeMine(MINE_AMOUNT);

  mine.update(INTERVAL_MS);
  mine.update(INTERVAL_MS);

  expect(deposit.getAmount()).toBe(0);
  expect(store.getAmount("stone")).toBe(MINE_AMOUNT);
});

test("добыча идёт по одной единице за интервал", function () {
  const remaining = 3;
  const { mine, deposit, store } = makeMine(remaining);

  mine.update(INTERVAL_MS);

  expect(deposit.getAmount()).toBe(remaining - MINE_AMOUNT);
  expect(store.getAmount("stone")).toBe(MINE_AMOUNT);

  mine.update(INTERVAL_MS * (remaining - MINE_AMOUNT));

  expect(deposit.getAmount()).toBe(0);
  expect(store.getAmount("stone")).toBe(remaining);
});

test("неактивный рудник не добывает", function () {
  const map = new WorldMap();
  const deposit = new Deposit("stone", 600, [new Point(20, 20)]);
  map.addDeposit(deposit);
  const building = makeBuilding("mine", 20, 20, "planned");
  const warehouse = new WarehouseNetwork();
  const store = warehouse.addWarehouse(makeBuilding("warehouse"), new ResourceStore());
  const mine = new MineProduction(building, deposit, warehouse);

  mine.update(INTERVAL_MS);

  expect(store.getAmount("stone")).toBe(0);
  expect(deposit.getAmount()).toBe(600);
});

test("полный склад пропускает добычу", function () {
  const { mine, deposit, store } = makeMine(600, MINE_AMOUNT);
  store.add("steel", MINE_AMOUNT);

  mine.update(INTERVAL_MS);

  expect(deposit.getAmount()).toBe(600);
  expect(store.getAmount("stone")).toBe(0);
});

test("добыча уходит в первый склад со свободным местом", function () {
  const map = new WorldMap();
  const deposit = new Deposit("stone", 600, [new Point(20, 20)]);
  map.addDeposit(deposit);
  const mine = makeBuilding("mine", 20, 20, "active");
  const warehouse = new WarehouseNetwork();
  const full = warehouse.addWarehouse(makeBuilding("warehouse", 1, 1), new ResourceStore(MINE_AMOUNT));
  full.add("steel", MINE_AMOUNT);
  const free = warehouse.addWarehouse(makeBuilding("warehouse", 5, 5), new ResourceStore(1000));
  const production = new MineProduction(mine, deposit, warehouse);

  production.update(INTERVAL_MS);

  expect(full.getAmount("stone")).toBe(0);
  expect(free.getAmount("stone")).toBe(MINE_AMOUNT);
  expect(deposit.getAmount()).toBe(600 - MINE_AMOUNT);
});

test("без склада добыча не теряется", function () {
  const map = new WorldMap();
  const deposit = new Deposit("stone", 600, [new Point(20, 20)]);
  map.addDeposit(deposit);
  const mine = makeBuilding("mine", 20, 20, "active");
  const production = new MineProduction(mine, deposit, new WarehouseNetwork());

  production.update(INTERVAL_MS);

  expect(deposit.getAmount()).toBe(600);
});

test("нулевая добыча не ищет склад", function () {
  const { mine, deposit } = makeMine(0);

  mine.update(INTERVAL_MS);

  expect(deposit.getAmount()).toBe(0);
});

test("нулевое время не тикает", function () {
  const { mine, deposit } = makeMine();

  mine.update(0);

  expect(deposit.getAmount()).toBe(600);
});
