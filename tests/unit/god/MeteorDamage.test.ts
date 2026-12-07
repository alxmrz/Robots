import { meteorDamage } from "@app/god/MeteorDamage";

test("прочность 1000 получает 1000", function () {
  expect(meteorDamage(1000)).toBe(1000);
});

test("прочность 800 получает 1000", function () {
  expect(meteorDamage(800)).toBe(1000);
});

test("АЭС 1100 получает 1000", function () {
  expect(meteorDamage(1100)).toBe(1000);
});

test("штаб 5000 получает 4000", function () {
  expect(meteorDamage(5000)).toBe(4000);
});

test("доля округляется вверх", function () {
  expect(meteorDamage(2001)).toBe(1601);
});
