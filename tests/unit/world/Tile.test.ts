import Tile from "@app/world/Tile";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import { ResourceType } from "@app/economy/ResourceType";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";

function fakeDeposit(): Deposit {
  return new Deposit(ResourceType.STONE, 10, [new Point(0, 0)]);
}

test("новая клетка свободна и стоит из конфига", function () {
  const tile = new Tile(3, 4);

  expect(tile.getX()).toBe(3);
  expect(tile.getY()).toBe(4);
  expect(tile.isOccupied()).toBe(false);
  expect(tile.isPassable()).toBe(true);
  expect(tile.getCost()).toBe(gameConfig.world.defaultTileCost);
  expect(tile.getDeposit()).toBeNull();
  expect(tile.hasDeposit()).toBe(false);
});

test("occupy делает клетку занятой", function () {
  const tile = new Tile(0, 0);

  tile.occupy();

  expect(tile.isOccupied()).toBe(true);
});

test("новая клетка проходима", function () {
  const tile = new Tile(0, 0);

  expect(tile.isPassable()).toBe(true);
  expect(tile.getSpeedMultiplier()).toBe(1);
});

test("occupy делает клетку непроходимой", function () {
  const tile = new Tile(0, 0);

  tile.occupy();

  expect(tile.isPassable()).toBe(false);

  tile.setPassable(true);

  expect(tile.isPassable()).toBe(true);
});

test("setPassable не снимает занятость", function () {
  const tile = new Tile(0, 0);

  tile.occupy();
  tile.setPassable(true);

  expect(tile.isOccupied()).toBe(true);
  expect(tile.isPassable()).toBe(true);
});

test("setSpeedMultiplier меняет множитель скорости", function () {
  const tile = new Tile(0, 0);

  tile.setSpeedMultiplier(gameConfig.world.roadSpeedMultiplier);

  expect(tile.getSpeedMultiplier()).toBe(gameConfig.world.roadSpeedMultiplier);
});

test("множитель скорости по умолчанию 1", function () {
  const tile = new Tile(4, 5);

  expect(tile.getSpeedMultiplier()).toBe(1);
});

test("повторный occupy идемпотентен", function () {
  const tile = new Tile(0, 0);

  tile.occupy();
  expect(() => tile.occupy()).not.toThrow();
  expect(tile.isOccupied()).toBe(true);
});

test("setCost меняет стоимость", function () {
  const tile = new Tile(0, 0);

  tile.setCost(gameConfig.world.roadTileCost);

  expect(tile.getCost()).toBe(gameConfig.world.roadTileCost);
});

test("месторождение привязывается к клетке", function () {
  const deposit = fakeDeposit();
  const tile = new Tile(1, 1);

  tile.setDeposit(deposit);

  expect(tile.getDeposit()).toBe(deposit);
  expect(tile.hasDeposit()).toBe(true);
});

test("setDeposit(null) снимает привязку", function () {
  const tile = new Tile(1, 1);

  tile.setDeposit(fakeDeposit());
  tile.setDeposit(null);

  expect(tile.getDeposit()).toBeNull();
  expect(tile.hasDeposit()).toBe(false);
});

test("новая клетка не содержит здания", function () {
  const tile = new Tile(2, 3);

  expect(tile.getBuilding()).toBeNull();
  expect(tile.hasBuilding()).toBe(false);
});

test("привязка здания к клетке", function () {
  const tile = new Tile(5, 5);
  const building = makeBuilding("warehouse", 5, 5);

  tile.setBuilding(building);

  expect(tile.getBuilding()).toBe(building);
  expect(tile.hasBuilding()).toBe(true);

  tile.setBuilding(null);

  expect(tile.getBuilding()).toBeNull();
  expect(tile.hasBuilding()).toBe(false);
});

