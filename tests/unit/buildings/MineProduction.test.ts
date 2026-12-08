import MineProduction from "@app/buildings/MineProduction";
import type ResourceStore from "@app/economy/ResourceStore";
import WorldMap from "@app/world/WorldMap";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";

const INTERVAL_MS = gameConfig.production.mine.seconds * 1000;
const MINE_AMOUNT = gameConfig.production.mine.amount;
const CAPACITY = gameConfig.production.mine.bufferCapacity;

function makeMine(amount?: number, capacity?: number): {
  mine: MineProduction;
  deposit: Deposit;
  buffer: ResourceStore;
} {
  const deposit = depositOf(orAmount(amount));
  const mine = new MineProduction(makeBuilding("mine", 20, 20, "active"), deposit, orCapacity(capacity));

  return { mine, deposit, buffer: mine.getBuffer() };
}

function orAmount(amount: number | undefined): number {
  return amount ?? 600;
}

function orCapacity(capacity: number | undefined): number {
  return capacity ?? CAPACITY;
}

function depositOf(amount: number): Deposit {
  const deposit = new Deposit("stone", amount, [new Point(20, 20)]);
  new WorldMap().addDeposit(deposit);

  return deposit;
}

test("добыча за интервал идёт в локальный буфер", function () {
  const { mine, deposit, buffer } = makeMine();

  mine.update(INTERVAL_MS);

  expect(deposit.getAmount()).toBe(600 - MINE_AMOUNT);
  expect(buffer.getAmount("stone")).toBe(MINE_AMOUNT);
});

test("несколько интервалов", function () {
  const { mine, deposit, buffer } = makeMine();

  mine.update(INTERVAL_MS * 3);

  expect(deposit.getAmount()).toBe(600 - MINE_AMOUNT * 3);
  expect(buffer.getAmount("stone")).toBe(MINE_AMOUNT * 3);
});

test("неполный интервал не добывает", function () {
  const { mine, deposit } = makeMine();

  mine.update(INTERVAL_MS - 1);

  expect(deposit.getAmount()).toBe(600);
});

test("исчерпание останавливает добычу", function () {
  const { mine, deposit, buffer } = makeMine(MINE_AMOUNT);

  mine.update(INTERVAL_MS);
  mine.update(INTERVAL_MS);

  expect(deposit.getAmount()).toBe(0);
  expect(buffer.getAmount("stone")).toBe(MINE_AMOUNT);
});

test("добыча идёт по одной единице за интервал", function () {
  const remaining = 3;
  const { mine, deposit, buffer } = makeMine(remaining);

  mine.update(INTERVAL_MS);

  expect(deposit.getAmount()).toBe(remaining - MINE_AMOUNT);
  expect(buffer.getAmount("stone")).toBe(MINE_AMOUNT);

  mine.update(INTERVAL_MS * (remaining - MINE_AMOUNT));

  expect(deposit.getAmount()).toBe(0);
  expect(buffer.getAmount("stone")).toBe(remaining);
});

test("неактивный рудник не добывает", function () {
  const map = new WorldMap();
  const deposit = new Deposit("stone", 600, [new Point(20, 20)]);
  map.addDeposit(deposit);
  const building = makeBuilding("mine", 20, 20, "planned");
  const mine = new MineProduction(building, deposit);

  mine.update(INTERVAL_MS);

  expect(mine.getBuffer().getAmount("stone")).toBe(0);
  expect(deposit.getAmount()).toBe(600);
});

test("полный буфер останавливает добычу", function () {
  const { mine, deposit, buffer } = makeMine(600, MINE_AMOUNT);

  mine.update(INTERVAL_MS);
  mine.update(INTERVAL_MS);

  expect(deposit.getAmount()).toBe(600 - MINE_AMOUNT);
  expect(buffer.getAmount("stone")).toBe(MINE_AMOUNT);
});

test("освободившийся буфер возобновляет добычу", function () {
  const { mine, deposit, buffer } = makeMine(600, MINE_AMOUNT);

  mine.update(INTERVAL_MS);
  expect(buffer.getAmount("stone")).toBe(MINE_AMOUNT);

  mine.take(MINE_AMOUNT);
  mine.update(INTERVAL_MS);

  expect(buffer.getAmount("stone")).toBe(MINE_AMOUNT);
  expect(deposit.getAmount()).toBe(600 - MINE_AMOUNT * 2);
});

test("take уменьшает буфер и возвращает фактически взятое", function () {
  const { mine, buffer } = makeMine();
  mine.update(INTERVAL_MS * 3);

  expect(mine.take(2)).toBe(2);
  expect(buffer.getAmount("stone")).toBe(1);
  expect(mine.take(10)).toBe(1);
  expect(buffer.getAmount("stone")).toBe(0);
});

test("getResourceType — тип месторождения", function () {
  const map = new WorldMap();
  const deposit = new Deposit("iron_ore", 600, [new Point(20, 20)]);
  map.addDeposit(deposit);
  const mine = new MineProduction(makeBuilding("mine", 20, 20, "active"), deposit);

  expect(mine.getResourceType()).toBe("iron_ore");
});

test("нулевое время не тикает", function () {
  const { mine, deposit } = makeMine();

  mine.update(0);

  expect(deposit.getAmount()).toBe(600);
});

test("рудник как источник предложения", function () {
  const deposit = new Deposit("copper_ore", 600, [new Point(20, 20)]);
  const mine = new MineProduction(makeBuilding("mine", 20, 20, "active"), deposit);

  expect(mine.getSupplyTypes()).toEqual([]);
  expect(mine.getBuffer().getCapacity()).toBe(gameConfig.production.mine.bufferCapacity);

  mine.getBuffer().add("copper_ore", 1);

  expect(mine.getSupplyTypes()).toEqual(["copper_ore"]);
  expect(mine.getBuilding().getType()).toBe("mine");
});

test("рудник без питания не добывает", function () {
  const { mine, deposit, buffer } = makeMine();

  mine.update(INTERVAL_MS, false);

  expect(deposit.getAmount()).toBe(600);
  expect(buffer.getAmount("stone")).toBe(0);
});

test("питание появилось — добыча идёт", function () {
  const { mine, deposit, buffer } = makeMine();

  mine.update(INTERVAL_MS, false);
  mine.update(INTERVAL_MS, true);

  expect(deposit.getAmount()).toBe(600 - MINE_AMOUNT);
  expect(buffer.getAmount("stone")).toBe(MINE_AMOUNT);
});
