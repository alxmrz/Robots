import WorldMap from "@app/world/WorldMap";
import MapGenerator from "@app/world/MapGenerator";
import Random from "@app/core/Random";
import Point from "@app/core/Point";
import type Deposit from "@app/world/Deposit";
import gameConfig from "@app/config/gameConfig";
import type { IntSource, MapLike } from "@app/world/MapGenerator";

const MINABLE = gameConfig.economy.minableResources;

interface DepositSnapshot {
  type: string;
  amount: number;
  cells: string[];
}

function generate(seed: number = gameConfig.world.seed): WorldMap {
  return new MapGenerator(new WorldMap(), new Random(seed)).generate() as WorldMap;
}

function depositSnapshot(map: WorldMap): DepositSnapshot[] {
  return map.getDeposits().map((deposit) => ({
    type: deposit.getResourceType(),
    amount: deposit.getAmount(),
    cells: deposit.getCells().map((cell) => `${cell.getX()},${cell.getY()}`).sort(),
  }));
}

test("по 5 месторождений каждого ресурса", function () {
  const map = generate();

  MINABLE.forEach((resource) => {
    const deposits = map.getDeposits().filter((deposit) => deposit.getResourceType() === resource);
    expect(deposits).toHaveLength(gameConfig.world.depositsPerResource);
  });
  expect(map.getDeposits()).toHaveLength(MINABLE.length * gameConfig.world.depositsPerResource);
});

test("запас одного месторождения 600", function () {
  const map = generate();

  map.getDeposits().forEach((deposit) => {
    expect(deposit.getAmount()).toBe(gameConfig.world.depositAmount);
  });
});

test("суммарный запас одного ресурса равен 3000", function () {
  const map = generate();

  MINABLE.forEach((resource) => {
    const total = map
      .getDeposits()
      .filter((deposit) => deposit.getResourceType() === resource)
      .reduce((sum, deposit) => sum + deposit.getAmount(), 0);
    expect(total).toBe(gameConfig.world.resourcesPerTypeTotal);
  });
});

test("клетки — ромб из 5", function () {
  const map = generate();

  map.getDeposits().forEach((deposit) => {
    expect(deposit.getCells()).toHaveLength(5);
  });
});

test("стартовая зона свободна", function () {
  const map = generate();
  const bounds = map.getStartZoneBounds();

  zoneCells(bounds).forEach(([x, y]) => expect(map.isFree(x, y)).toBe(true));
});

test("месторождения не пересекаются", function () {
  const map = generate();
  const seen = new Set<string>();

  map.getDeposits().forEach((deposit) => {
    deposit.getCells().forEach((cell) => {
      const key = `${cell.getX()},${cell.getY()}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    });
  });
});

test("все клетки в границах", function () {
  const map = generate();

  map.getDeposits().forEach((deposit) => {
    deposit.getCells().forEach((cell) => {
      expect(map.isInBounds(cell.getX(), cell.getY())).toBe(true);
    });
  });
});

test("клетки месторождений заняты", function () {
  const map = generate();

  map.getDeposits().forEach((deposit) => {
    deposit.getCells().forEach((cell) => {
      expect(map.getTile(cell.getX(), cell.getY())?.isOccupied()).toBe(true);
    });
  });
});

test("клетки вне месторождений свободны", function () {
  const map = generate();
  const occupiedCount = map
    .getDeposits()
    .reduce((sum, deposit) => sum + deposit.getCells().length, 0);
  const freeCell = findFreeCell(map);

  expect(freeCell).not.toBeNull();
  expect(map.isFree(freeCell!.getX(), freeCell!.getY())).toBe(true);
  expect(occupiedCount).toBeGreaterThan(0);
});

function findFreeCell(map: WorldMap): Point | null {
  const row = rows(map.getHeightTiles()).find((y) => findFreeCellInRow(map, y) !== null);

  return row === undefined ? null : findFreeCellInRow(map, row);
}

function findFreeCellInRow(map: WorldMap, y: number): Point | null {
  const x = rows(map.getWidthTiles()).find((column) => map.getDepositAt(column, y) === null);

  return x === undefined ? null : new Point(x, y);
}

function zoneCells(bounds: { x: number; y: number; width: number; height: number }): [number, number][] {
  return rows(bounds.height).flatMap((dy) =>
    rows(bounds.width).map((dx): [number, number] => [bounds.x + dx, bounds.y + dy])
  );
}

function rows(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index);
}

test("один seed — одна карта", function () {
  const first = generate(12345);
  const second = generate(12345);

  expect(depositSnapshot(first)).toEqual(depositSnapshot(second));
});

test("разные seed — разные карты", function () {
  const first = generate(1);
  const second = generate(2);

  expect(depositSnapshot(first)).not.toEqual(depositSnapshot(second));
});

test("fallback при плотной карте завершается детерминированно", function () {
  const random: IntSource = { nextInt: () => 45 };
  const first = new MapGenerator(blockedMap(), random).generate() as WorldMap;
  const second = new MapGenerator(blockedMap(), random).generate() as WorldMap;

  expect(first.getDeposits()).toHaveLength(MINABLE.length * gameConfig.world.depositsPerResource);
  expect(depositSnapshot(first)).toEqual(depositSnapshot(second));
});

test("карта без места возвращает карту без месторождений", function () {
  const tiny = createTinyMap();
  const map = new MapGenerator(tiny, { nextInt: () => 0 }).generate();

  expect(map).toBe(tiny);
  expect(tiny.getDeposits()).toHaveLength(0);
});

function blockedMap(): WorldMap {
  const map = new WorldMap();
  const cells: [number, number][] = [
    [45, 45],
    [44, 45],
    [46, 45],
    [45, 44],
    [45, 46],
  ];

  cells.forEach(([x, y]) => map.occupy(x, y));

  return map;
}

interface TinyMap extends MapLike {
  deposits: Deposit[];
  getDeposits(): Deposit[];
}

function axisInBounds(value: number, limit: number): boolean {
  return value >= 0 && value < limit;
}

function createTinyMap(): TinyMap {
  return {
    deposits: [],
    getWidthTiles: () => 2,
    getHeightTiles: () => 3,
    isInBounds: (x: number, y: number) => axisInBounds(x, 2) && axisInBounds(y, 3),
    isFree: () => true,
    isStartZone: () => false,
    addDeposit: function (deposit: Deposit) {
      this.deposits.push(deposit);
    },
    getDeposits: function () {
      return this.deposits;
    },
  };
}
