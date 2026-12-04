import GameClock from "@app/core/GameClock";

test("скорость по умолчанию и смена скорости", function () {
  const clock = new GameClock();

  expect(clock.getSpeed()).toBe(1);

  clock.setSpeed(2);
  expect(clock.getSpeed()).toBe(2);

  clock.setSpeed(4);
  expect(clock.getSpeed()).toBe(4);
});

test("ускорение вдвое масштабирует delta", function () {
  const clock = new GameClock();
  clock.setSpeed(2);

  expect(clock.tick(100)).toBe(200);
});

test("ускорение вчетверо масштабирует delta", function () {
  const clock = new GameClock();
  clock.setSpeed(4);

  expect(clock.tick(100)).toBe(400);
});

test("пауза даёт нулевой тик", function () {
  const clock = new GameClock();
  clock.pause();

  expect(clock.isPaused()).toBe(true);
  expect(clock.tick(100)).toBe(0);
  expect(clock.getTime()).toBe(0);
});

test("возобновление сохраняет скорость", function () {
  const clock = new GameClock();
  clock.setSpeed(2);
  clock.pause();
  clock.resume();

  expect(clock.isPaused()).toBe(false);
  expect(clock.getSpeed()).toBe(2);
  expect(clock.tick(100)).toBe(200);
});

test("недопустимая скорость игнорируется", function () {
  const clock = new GameClock();
  clock.setSpeed(3);

  expect(clock.getSpeed()).toBe(1);
  expect(clock.tick(100)).toBe(100);
});

test("нулевая скорость останавливает время", function () {
  const clock = new GameClock();
  clock.setSpeed(0);

  expect(clock.tick(100)).toBe(0);
  expect(clock.getTime()).toBe(0);
});

test("накопление за несколько тиков", function () {
  const clock = new GameClock();
  clock.tick(100);
  clock.tick(50);

  expect(clock.getTime()).toBe(150);
});

test("пауза не увеличивает накопление", function () {
  const clock = new GameClock();
  clock.tick(100);
  clock.pause();
  clock.tick(100);

  expect(clock.getTime()).toBe(100);
});

test("отрицательный delta игнорируется", function () {
  const clock = new GameClock();
  clock.tick(100);

  expect(clock.tick(-10)).toBe(0);
  expect(clock.getTime()).toBe(100);
});

test("нулевой delta игнорируется", function () {
  const clock = new GameClock();

  expect(clock.tick(0)).toBe(0);
  expect(clock.getTime()).toBe(0);
});
