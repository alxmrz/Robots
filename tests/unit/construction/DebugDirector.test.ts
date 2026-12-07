import DebugDirector from "@app/construction/DebugDirector";
import ConstructionQueue from "@app/construction/ConstructionQueue";
import BuildingRegistry from "@app/buildings/BuildingRegistry";
import BuildingPlacement from "@app/buildings/BuildingPlacement";
import WorldMap from "@app/world/WorldMap";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";
function makeDirector(): { director: DebugDirector; queue: ConstructionQueue; map: WorldMap } {
  const map = new WorldMap();
  const queue = new ConstructionQueue();
  const registry = new BuildingRegistry();
  const placement = new BuildingPlacement(map);
  const director = new DebugDirector(queue, map, placement, registry);

  return { director, queue, map };
}

test("до интервала — тишина", function () {
  const { director, queue } = makeDirector();

  director.update(gameConfig.director.intervalMs - 1);

  expect(queue.isEmpty()).toBe(true);
});

test("интервал ставит задачи", function () {
  const { director, queue, map } = makeDirector();
  map.addDeposit(new Deposit("stone", 600, [new Point(20, 20)]));

  director.update(gameConfig.director.intervalMs);

  expect(queue.size()).toBe(4);
  expect(map.getBuildings().map((building) => building.getType()).sort()).toEqual([
    "converter",
    "factory",
    "powerPlant",
    "warehouse",
  ]);
});

test("директор планирует подъезд", function () {
  const { director, queue, map } = makeDirector();
  map.addBuilding(makeBuilding("hq", 0, 0));

  director.update(gameConfig.director.intervalMs);

  const roads = map.getBuildings().filter((building) => building.getType() === "road");
  expect(roads.length).toBeGreaterThan(0);
  expect(queue.size()).toBeGreaterThan(2);
});

test("нет дублей", function () {
  const { director, queue, map } = makeDirector();
  map.addDeposit(new Deposit("stone", 600, [new Point(20, 20)]));

  director.update(gameConfig.director.intervalMs);
  const sizeAfterFirst = queue.size();
  const buildingsAfterFirst = map.getBuildings().length;
  director.update(gameConfig.director.intervalMs);

  expect(queue.size()).toBe(sizeAfterFirst);
  expect(map.getBuildings()).toHaveLength(buildingsAfterFirst);
});

test("нулевой интервал игнорируется", function () {
  const { director, queue } = makeDirector();

  director.update(0);

  expect(queue.isEmpty()).toBe(true);
});

test("рудник без месторождения не ставится", function () {
  const { director, queue, map } = makeDirector();

  director.update(gameConfig.director.intervalMs);

  const types = map.getBuildings().map((building) => building.getType());
  expect(types).toEqual(["warehouse", "factory", "converter", "powerPlant"]);
  expect(queue.size()).toBe(4);
});

test("месторождение без свободного подхода пропускается", function () {
  const { director, queue, map } = makeDirector();
  map.addDeposit(new Deposit("stone", 600, [new Point(20, 20)]));
  occupyNeighbors(map, 20, 20);

  director.update(gameConfig.director.intervalMs);

  const types = map.getBuildings().map((building) => building.getType());
  expect(types).toEqual(["warehouse", "factory", "converter", "powerPlant"]);
  expect(queue.size()).toBe(4);
});

function occupyNeighbors(map: WorldMap, x: number, y: number): void {
  [
    [x - 1, y],
    [x + 1, y],
    [x, y - 1],
    [x, y + 1],
  ].forEach(([neighborX, neighborY]) => map.occupy(neighborX!, neighborY!));
}

test("склад ищется вне стартовой зоны, если она занята", function () {
  const map = new WorldMap();
  const zone = map.getStartZoneBounds();
  const registry = new BuildingRegistry();
  const placement = new BuildingPlacement(map);
  const queue = new ConstructionQueue();
  const director = new DebugDirector(queue, map, placement, registry);
  fillRect(map, zone);

  director.update(gameConfig.director.intervalMs);

  const warehouse = map.getBuildings().find((building) => building.getType() === "warehouse");
  expect(warehouse).toBeDefined();
  expect(map.isStartZone(warehouse!.getX(), warehouse!.getY())).toBe(false);
});

test("нет места для склада — задача не ставится", function () {
  const map = new WorldMap();
  fillRect(map, {
    x: 0,
    y: 0,
    width: map.getWidthTiles(),
    height: map.getHeightTiles(),
  });
  const registry = new BuildingRegistry();
  const placement = new BuildingPlacement(map);
  const queue = new ConstructionQueue();
  const director = new DebugDirector(queue, map, placement, registry);

  director.update(gameConfig.director.intervalMs);

  expect(queue.isEmpty()).toBe(true);
});

function fillRect(
  map: WorldMap,
  rect: { x: number; y: number; width: number; height: number }
): void {
  for (let y = rect.y; y < rect.y + rect.height; y += 1) {
    for (let x = rect.x; x < rect.x + rect.width; x += 1) {
      map.occupy(x, y);
    }
  }
}

interface RecordingWorld {
  addProductionOrder: jest.Mock;
}

function makeProgramDirector(): {
  director: DebugDirector;
  map: WorldMap;
  world: RecordingWorld;
} {
  const map = new WorldMap();
  const queue = new ConstructionQueue();
  const registry = new BuildingRegistry();
  const placement = new BuildingPlacement(map);
  const world: RecordingWorld = { addProductionOrder: jest.fn(() => true) };
  const director = new DebugDirector(queue, map, placement, registry, world);

  return { director, map, world };
}

test("директор ставит завод и программу", function () {
  const { director, map, world } = makeProgramDirector();

  director.update(gameConfig.director.intervalMs);
  const placed = map.getBuildings().find((building) => building.getType() === "factory")!;
  placed.setState("active");
  director.update(gameConfig.director.intervalMs);

  expect(world.addProductionOrder).toHaveBeenCalledWith(placed, "steel");
  expect(world.addProductionOrder).toHaveBeenCalledWith(placed, "wire");
  expect(world.addProductionOrder).toHaveBeenCalledWith(placed, "builder");
  expect(world.addProductionOrder).toHaveBeenCalledWith(placed, "truck");
});

test("программа с юнитами", function () {
  const { director, map, world } = makeProgramDirector();

  director.update(gameConfig.director.intervalMs);
  const placed = map.getBuildings().find((building) => building.getType() === "factory")!;
  placed.setState("active");
  director.update(gameConfig.director.intervalMs);

  const keys = world.addProductionOrder.mock.calls.map(([, key]) => key);
  expect(keys).toEqual(["steel", "wire", "builder", "truck"]);
});

test("программа не добавляется дважды", function () {
  const { director, map, world } = makeProgramDirector();
  director.update(gameConfig.director.intervalMs);
  const placed = map.getBuildings().find((building) => building.getType() === "factory")!;
  placed.setState("active");

  director.update(gameConfig.director.intervalMs);
  const calls = world.addProductionOrder.mock.calls.length;
  director.update(gameConfig.director.intervalMs);

  expect(world.addProductionOrder.mock.calls.length).toBe(calls);
});

test("без мира программа не ставится", function () {
  const { director, map } = makeDirector();

  expect(() => director.update(gameConfig.director.intervalMs)).not.toThrow();
  expect(map.getBuildings().some((building) => building.getType() === "factory")).toBe(true);
});

test("активный завод без мира остаётся без программы", function () {
  const { director, map, queue } = makeDirector();
  director.update(gameConfig.director.intervalMs);
  const placed = map.getBuildings().find((building) => building.getType() === "factory")!;
  placed.setState("active");
  const pending = queue.size();

  director.update(gameConfig.director.intervalMs);

  expect(queue.size()).toBe(pending);
  expect(queue.isEmpty()).toBe(false);
});

test("занятые клетки месторождения пропускаются", function () {
  const { director, map } = makeDirector();
  map.addDeposit(new Deposit("iron_ore", 600, [new Point(20, 20)]));
  occupyNeighbors(map, 20, 20);

  director.update(gameConfig.director.intervalMs);

  const mines = map.getBuildings().filter((building) => building.getType() === "mine");
  expect(mines).toHaveLength(0);
});

test("месторождение другого ресурса не занимает рудник", function () {
  const { director, map } = makeDirector();
  map.addDeposit(new Deposit("stone", 600, [new Point(20, 20)]));

  director.update(gameConfig.director.intervalMs);

  const mines = map.getBuildings().filter((building) => building.getType() === "mine");
  expect(mines).toHaveLength(0);
});

test("рудники по ресурсам демо", function () {
  const { director, map } = makeDirector();
  map.addDeposit(new Deposit("iron_ore", 600, [new Point(20, 20)]));
  map.addDeposit(new Deposit("copper_ore", 600, [new Point(24, 24)]));
  map.addDeposit(new Deposit("uranium_ore", 600, [new Point(28, 28)]));

  director.update(gameConfig.director.intervalMs);

  const mines = map.getBuildings().filter((building) => building.getType() === "mine");
  expect(mines).toHaveLength(3);
});

test("директор ставит АЭС и линию", function () {
  const { director, map } = makeDirector();
  map.addDeposit(new Deposit("iron_ore", 600, [new Point(20, 20)]));
  map.addBuilding(makeBuilding("hq", 48, 48));

  director.update(gameConfig.director.intervalMs);

  const types = map.getBuildings().map((building) => building.getType());
  expect(types).toContain("powerPlant");
  expect(types.filter((type) => type === "powerLine").length).toBeGreaterThan(0);
});

test("директор тянет линию до рудника", function () {
  const { director, map } = makeDirector();
  map.addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));
  map.addBuilding(makeBuilding("hq", 30, 40));

  director.update(gameConfig.director.intervalMs);

  const lines = map.getBuildings().filter((building) => building.getType() === "powerLine");
  const mine = map.getBuildings().find((building) => building.getType() === "mine")!;
  const near = lines.some((line) =>
    line
      .getCells()
      .some((cell) =>
        mine
          .getCells()
          .some(
            (mineCell) =>
              Math.hypot(cell.getX() - mineCell.getX(), cell.getY() - mineCell.getY()) <=
              gameConfig.energy.powerLineRadius
          )
      )
  );

  expect(lines.length).toBeGreaterThan(0);
  expect(near).toBe(true);
});

test("выключенные линии директор не тянет", function () {
  const config = gameConfig.director as { powerLines: boolean };
  const original = config.powerLines;
  config.powerLines = false;

  try {
    const { director, map } = makeDirector();
    map.addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));
    director.update(gameConfig.director.intervalMs);

    expect(
      map.getBuildings().filter((building) => building.getType() === "powerLine")
    ).toHaveLength(0);
  } finally {
    config.powerLines = original;
  }
});

test("линия до рудника не планируется дважды", function () {
  const { director, map } = makeDirector();
  map.addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));
  map.addBuilding(makeBuilding("hq", 30, 40));

  director.update(gameConfig.director.intervalMs);
  const linesAfterFirst = map
    .getBuildings()
    .filter((building) => building.getType() === "powerLine").length;
  director.update(gameConfig.director.intervalMs);

  expect(
    map.getBuildings().filter((building) => building.getType() === "powerLine")
  ).toHaveLength(linesAfterFirst);
});
