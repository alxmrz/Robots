import { emptyPowerInfo } from "@app/energy/PowerInfo";

test("снимок пустой сети нулевой", function () {
  expect(emptyPowerInfo()).toStrictEqual({
    output: 0,
    consumption: 0,
    battery: 0,
    batteryCapacity: 0,
  });
});

test("каждый вызов отдаёт новый объект", function () {
  const first = emptyPowerInfo();
  const second = emptyPowerInfo();

  expect(first).not.toBe(second);
  expect(first).toStrictEqual(second);
});
