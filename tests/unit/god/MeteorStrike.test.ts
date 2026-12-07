import MeteorStrike from "@app/god/MeteorStrike";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";

const FLIGHT_MS = gameConfig.god.meteorFlightSeconds * 1000;

function makeStrike(): MeteorStrike {
  return new MeteorStrike(new Point(10, 20), FLIGHT_MS);
}

test("полёт длится пять игровых секунд", function () {
  const strike = makeStrike();

  expect(strike.getRemainingMs()).toBe(FLIGHT_MS);
  expect(strike.tick(FLIGHT_MS - 1)).toBe(false);
  expect(strike.getRemainingMs()).toBe(1);
  expect(strike.tick(1)).toBe(true);
  expect(strike.getRemainingMs()).toBe(0);
});

test("удар наступает один раз", function () {
  const strike = makeStrike();

  expect(strike.tick(FLIGHT_MS)).toBe(true);
  expect(strike.tick(FLIGHT_MS)).toBe(false);
});

test("ускорение сокращает остаток вдвое", function () {
  const strike = makeStrike();

  strike.tick(FLIGHT_MS / 2);

  expect(strike.getRemainingMs()).toBe(FLIGHT_MS / 2);
});

test("нулевое время не двигает полёт", function () {
  const strike = makeStrike();

  expect(strike.tick(0)).toBe(false);
  expect(strike.getRemainingMs()).toBe(FLIGHT_MS);
});

test("цель возвращается копией", function () {
  const strike = makeStrike();
  const target = strike.getTarget();

  expect(target.getX()).toBe(10);
  expect(target.getY()).toBe(20);
  expect(target).not.toBe(strike.getTarget());
});

test("мишень ещё не поражена до удара", function () {
  const strike = makeStrike();

  strike.tick(FLIGHT_MS - 1);

  expect(strike.hasStruck()).toBe(false);
});
