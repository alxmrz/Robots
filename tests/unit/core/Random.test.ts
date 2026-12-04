import Random from "@app/core/Random";

test("одинаковый seed — одинаковая последовательность", function () {
  const first = new Random(12345);
  const second = new Random(12345);

  for (let index = 0; index < 20; index += 1) {
    expect(first.nextFloat()).toBe(second.nextFloat());
  }
});

test("разные seed — разные значения", function () {
  const first = new Random(1);
  const second = new Random(2);

  expect(first.nextFloat()).not.toBe(second.nextFloat());
});

test("nextInt в замкнутом диапазоне", function () {
  const random = new Random(42);

  for (let index = 0; index < 1000; index += 1) {
    const value = random.nextInt(0, 99);
    expect(Number.isInteger(value)).toBe(true);
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThanOrEqual(99);
  }
});

test("nextInt при min === max", function () {
  const random = new Random(7);

  expect(random.nextInt(7, 7)).toBe(7);
});

test("nextFloat в [0, 1)", function () {
  const random = new Random(99);

  for (let index = 0; index < 1000; index += 1) {
    const value = random.nextFloat();
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThan(1);
  }
});

test("seed нормализуется к 32-битному значению", function () {
  const positive = new Random(5);
  const wrapped = new Random(5 + 2 ** 32);

  expect(positive.nextFloat()).toBe(wrapped.nextFloat());
});
