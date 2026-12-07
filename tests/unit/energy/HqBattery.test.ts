import HqBattery from "@app/energy/HqBattery";
import gameConfig from "@app/config/gameConfig";

const SECOND_MS = 1000;
const START = gameConfig.energy.hqBatteryStart;
const CAPACITY = gameConfig.energy.hqBatteryCapacity;
const CHARGE_RATE = gameConfig.energy.hqBatteryChargeRate;

test("заряд излишком до предела", function () {
  const battery = new HqBattery(500, 0);

  const accepted = battery.charge(5000, CHARGE_RATE, SECOND_MS * 10);

  expect(accepted).toBe(CAPACITY);
  expect(battery.getCharge()).toBe(CAPACITY);
});

test("заряд ограничен скоростью", function () {
  const battery = new HqBattery(500, 0);

  const accepted = battery.charge(500, CHARGE_RATE, SECOND_MS);

  expect(accepted).toBe(CHARGE_RATE);
  expect(battery.getCharge()).toBe(CHARGE_RATE);
});

test("разряд закрывает недостачу", function () {
  const battery = new HqBattery(500, 500);

  const delivered = battery.discharge(50, CHARGE_RATE, SECOND_MS);

  expect(delivered).toBe(50);
  expect(battery.getCharge()).toBe(450);
});

test("разряд ограничен скоростью", function () {
  const battery = new HqBattery(500, 500);

  const delivered = battery.discharge(500, CHARGE_RATE, SECOND_MS / 2);

  expect(delivered).toBe(CHARGE_RATE / 2);
  expect(battery.getCharge()).toBe(450);
});

test("пустая батарея", function () {
  const battery = new HqBattery(500, 0);

  const delivered = battery.discharge(100, CHARGE_RATE, SECOND_MS);

  expect(delivered).toBe(0);
  expect(battery.getCharge()).toBe(0);
});

test("стартовый заряд и ёмкость из конфига", function () {
  const battery = new HqBattery();

  expect(battery.getCharge()).toBe(START);
  expect(battery.getCapacity()).toBe(CAPACITY);
});

test("старт выше ёмкости обрезается", function () {
  const battery = new HqBattery(100, 500);

  expect(battery.getCharge()).toBe(100);
});

test("старт ниже нуля обрезается", function () {
  const battery = new HqBattery(500, -10);

  expect(battery.getCharge()).toBe(0);
});
