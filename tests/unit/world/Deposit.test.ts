import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import { ResourceType } from "@app/economy/ResourceType";

function makeDeposit(amount = 600): Deposit {
  return new Deposit(ResourceType.STONE, amount, [new Point(1, 1), new Point(2, 1)]);
}

test("начальный и текущий запас", function () {
  const deposit = makeDeposit();

  expect(deposit.getResourceType()).toBe("stone");
  expect(deposit.getAmount()).toBe(600);
  expect(deposit.getInitialAmount()).toBe(600);
});

test("нулевой запас сразу исчерпан", function () {
  const deposit = makeDeposit(0);

  expect(deposit.getAmount()).toBe(0);
  expect(deposit.isEmpty()).toBe(true);
});

test("частичная добыча уменьшает запас", function () {
  const deposit = makeDeposit();

  expect(deposit.take(250)).toBe(250);
  expect(deposit.getAmount()).toBe(350);
});

test("добыча ровно остатка исчерпывает", function () {
  const deposit = makeDeposit();

  expect(deposit.take(600)).toBe(600);
  expect(deposit.getAmount()).toBe(0);
  expect(deposit.isEmpty()).toBe(true);
});

test("добыча больше остатка не уходит в минус", function () {
  const deposit = makeDeposit(100);

  expect(deposit.take(250)).toBe(100);
  expect(deposit.getAmount()).toBe(0);
  expect(deposit.isEmpty()).toBe(true);
});

test("добыча из исчерпанного месторождения", function () {
  const deposit = makeDeposit(0);

  expect(deposit.take(10)).toBe(0);
  expect(deposit.getAmount()).toBe(0);
});

test("нулевая и отрицательная добыча", function () {
  const deposit = makeDeposit();

  expect(deposit.take(0)).toBe(0);
  expect(deposit.take(-5)).toBe(0);
  expect(deposit.getAmount()).toBe(600);
});

test("неисчерпанное месторождение не исчерпано", function () {
  const deposit = makeDeposit(1);

  expect(deposit.isEmpty()).toBe(false);
});

test("containsCell по клеткам", function () {
  const deposit = makeDeposit();

  expect(deposit.containsCell(new Point(1, 1))).toBe(true);
  expect(deposit.containsCell(new Point(2, 1))).toBe(true);
  expect(deposit.containsCell(new Point(9, 9))).toBe(false);
  expect(deposit.containsCell(null)).toBe(false);
});

test("getCells возвращает копию", function () {
  const deposit = makeDeposit();
  const cells = deposit.getCells();

  cells.push(new Point(9, 9));

  expect(deposit.containsCell(new Point(9, 9))).toBe(false);
});

test("getInfo — плоский снимок нового месторождения", function () {
  const deposit = makeDeposit();

  expect(deposit.getInfo()).toStrictEqual({
    resourceType: "stone",
    amount: 600,
    initialAmount: 600,
    depleted: false,
  });
});

test("getInfo после добычи", function () {
  const deposit = makeDeposit();

  deposit.take(600);

  expect(deposit.getInfo()).toStrictEqual({
    resourceType: "stone",
    amount: 0,
    initialAmount: 600,
    depleted: true,
  });
});

test("неизвестный ресурс сохраняется как есть (симуляция некорректных данных)", function () {
  const unknown = "gold" as ResourceType;
  const deposit = new Deposit(unknown, 600, [new Point(1, 1)]);

  expect(deposit.getResourceType()).toBe("gold");
});
