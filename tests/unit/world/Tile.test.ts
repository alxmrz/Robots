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
  expect(tile.getCost()).toBe(gameConfig.world.defaultTileCost);
  expect(tile.getDeposit()).toBeNull();
  expect(tile.hasDeposit()).toBe(false);
});

test("occupy делает клетку занятой", function () {
  const tile = new Tile(0, 0);

  tile.occupy();

  expect(tile.isOccupied()).toBe(true);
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

