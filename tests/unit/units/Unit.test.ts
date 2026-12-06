import Unit from "@app/units/Unit";
import Point from "@app/core/Point";
import WorldMap from "@app/world/WorldMap";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";

const map = new WorldMap();

function makeUnit(cell = new Point(50, 50)): Unit {
  return new Unit("builder", map, cell);
}

test("начальная позиция и HP", function () {
  const unit = makeUnit(new Point(50, 50));

  expect([unit.getPosition().getX(), unit.getPosition().getY()]).toEqual([50, 50]);
  expect(unit.getHp()).toBe(gameConfig.units.hp.builder);
  expect(unit.getMaxHp()).toBe(gameConfig.units.hp.builder);
  expect(unit.isDestroyed()).toBe(false);
  expect(unit.isBusy()).toBe(false);
});

test("движение по пути", function () {
  const unit = makeUnit(new Point(0, 0));
  unit.setPath([new Point(0, 0), new Point(1, 0)]);

  unit.update(100);

  expect(unit.isBusy()).toBe(true);
  expect(unit.getPixelPosition().getX()).toBeGreaterThan(25);
  expect(unit.getPixelPosition().getX()).toBeLessThan(75);
});

test("достижение конца пути", function () {
  const unit = makeUnit(new Point(0, 0));
  unit.setPath([new Point(0, 0), new Point(1, 0)]);

  unit.update(1000);

  const position = unit.getPosition();
  expect([position.getX(), position.getY()]).toEqual([1, 0]);
  expect(unit.hasArrived()).toBe(true);
  expect(unit.isBusy()).toBe(false);
});

test("без пути не двигается", function () {
  const unit = makeUnit(new Point(3, 4));

  unit.update(1000);

  expect([unit.getPosition().getX(), unit.getPosition().getY()]).toEqual([3, 4]);
});

test("урон и уничтожение", function () {
  const unit = makeUnit();

  expect(unit.damage(200)).toBe(200);
  expect(unit.getHp()).toBe(100);
  expect(unit.isDestroyed()).toBe(false);

  expect(unit.damage(-10)).toBe(0);
  unit.damage(1000);
  expect(unit.getHp()).toBe(0);
  expect(unit.isDestroyed()).toBe(true);
});

test("снимок getInfo", function () {
  const unit = makeUnit(new Point(50, 50));

  expect(unit.getInfo()).toStrictEqual({
    type: "builder",
    x: 50,
    y: 50,
    hp: 300,
    maxHp: 300,
    destroyed: false,
    busy: false,
  });
});

test("путь из одной точки сразу завершён", function () {
  const unit = makeUnit(new Point(2, 2));

  unit.setPath([new Point(2, 2)]);

  expect(unit.hasArrived()).toBe(true);
  expect(unit.isBusy()).toBe(false);
});

test("скорость на дороге", function () {
  const roadMap = new WorldMap();
  const road = makeBuilding("road", 0, 0);
  roadMap.addBuilding(road);
  roadMap.applyBuildingPassage(road);
  const unit = new Unit("builder", roadMap, new Point(0, 0));

  expect(unit.currentTravelMultiplier()).toBe(gameConfig.world.roadSpeedMultiplier);
  expect(unit.distanceFor(100)).toBe(
    (gameConfig.units.speedPxPerSecond * 100 * gameConfig.world.roadSpeedMultiplier) / 1000
  );
});

test("возврат к базовой скорости", function () {
  const roadMap = new WorldMap();
  const road = makeBuilding("road", 0, 0);
  roadMap.addBuilding(road);
  roadMap.applyBuildingPassage(road);
  const unit = new Unit("builder", roadMap, new Point(0, 0));

  unit.setPath([new Point(0, 0), new Point(1, 0)]);
  unit.update(100);

  expect(unit.getPosition().getX()).toBe(1);
  expect(unit.currentTravelMultiplier()).toBe(1);
  expect(unit.distanceFor(100)).toBe((gameConfig.units.speedPxPerSecond * 100) / 1000);
});
