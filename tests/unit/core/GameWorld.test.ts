import GameWorld from "@app/core/GameWorld";
import WorldMap from "@app/world/WorldMap";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import Building from "@app/buildings/Building";
import ConstructionTask from "@app/construction/ConstructionTask";
import gameConfig from "@app/config/gameConfig";

const STEP_MS = 1000;
const MAX_STEPS = 120;

function makeWorld(): GameWorld {
  return new GameWorld(new WorldMap());
}

function findBuilding(world: GameWorld, type: string): Building {
  const building = world.getBuildings().find((candidate) => candidate.getType() === type);

  if (!building) {
    throw new Error(`нет здания ${type}`);
  }

  return building;
}

function isAreaFree(world: GameWorld, x: number, y: number, width: number, height: number): boolean {
  for (let dy = 0; dy < height; dy += 1) {
    for (let dx = 0; dx < width; dx += 1) {
      if (!world.getMap().isFree(x + dx, y + dy)) {
        return false;
      }
    }
  }

  return true;
}

function findFreeSpot(world: GameWorld, width: number, height: number): Point {
  const zone = world.getMap().getStartZoneBounds();

  for (let y = zone.y; y < zone.y + zone.height - height + 1; y += 1) {
    for (let x = zone.x; x < zone.x + zone.width - width + 1; x += 1) {
      if (isAreaFree(world, x, y, width, height)) {
        return new Point(x, y);
      }
    }
  }

  throw new Error("нет свободного места");
}

function plannedWarehouse(world: GameWorld): ConstructionTask {
  const definition = world.getRegistry().get("warehouse");
  const spot = findFreeSpot(world, definition.getWidth(), definition.getHeight());
  const building = new Building(definition, spot.getX(), spot.getY(), "planned");
  world.getMap().addBuilding(building);

  return ConstructionTask.forBuild(definition, building);
}

function advanceBuilders(world: GameWorld, predicate: () => boolean): boolean {
  for (let step = 0; step < MAX_STEPS && !predicate(); step += 1) {
    world.tickBuilders(STEP_MS);
  }

  return predicate();
}

test("стартовая сцена", function () {
  const world = makeWorld();
  const hq = findBuilding(world, "hq");
  const warehouse = findBuilding(world, "warehouse");

  expect(hq.getWidth()).toBe(3);
  expect(hq.getHeight()).toBe(3);
  expect(hq.getState()).toBe("active");
  expect(hq.getHp()).toBe(gameConfig.buildings.hp.hq);

  expect(warehouse.getX()).toBe(hq.getX() + hq.getWidth());
  expect(warehouse.getY()).toBe(hq.getY());
  expect(warehouse.getState()).toBe("active");

  expect(world.getStore().getTotal("stone")).toBe(250);
  expect(world.getStore().getTotal("steel")).toBe(80);
  expect(world.getUnits()).toHaveLength(6);
  expect(world.getBuilders()).toHaveLength(4);
});

test("штаб в центре стартовой зоны", function () {
  const map = new WorldMap();
  const world = new GameWorld(map);
  const zone = map.getStartZoneBounds();
  const hq = findBuilding(world, "hq");

  expect(world.getMap()).toBe(map);
  expect(hq.getX()).toBe(zone.x + Math.floor((zone.width - 3) / 2));
  expect(hq.getY()).toBe(zone.y + Math.floor((zone.height - 3) / 2));
  expect(world.getRegistry().get("hq").getWidth()).toBe(3);
});

test("клетки стартовых зданий заняты", function () {
  const world = makeWorld();
  const hq = findBuilding(world, "hq");
  const warehouse = findBuilding(world, "warehouse");
  const lastCell = hq.getCells()[hq.getCells().length - 1]!;

  expect(world.getMap().isFree(hq.getX(), hq.getY())).toBe(false);
  expect(world.getMap().getBuildingAt(lastCell.getX(), lastCell.getY())).toBe(hq);
  expect(world.getMap().getBuildingAt(warehouse.getX(), warehouse.getY())).toBe(warehouse);
});

test("тик идёт на паузе только по elapsed", function () {
  const world = makeWorld();
  const initial = world.getBuildings().length;

  world.update(0);
  expect(world.getBuildings()).toHaveLength(initial);

  world.update(gameConfig.director.intervalMs);
  expect(world.getBuildings().length).toBeGreaterThan(initial);
});

test("выдача задачи свободному строителю", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  world.getQueue().add(task);

  world.dispatchTasks();

  expect(world.getQueue().isEmpty()).toBe(true);
  expect(world.getBuilders().some((builder) => builder.isBusy())).toBe(true);
});

test("нет ресурсов — задача ждёт", function () {
  const world = makeWorld();
  world.getStore().take("stone", 250);
  const task = plannedWarehouse(world);
  world.getQueue().add(task);

  world.dispatchTasks();

  expect(world.getQueue().size()).toBe(1);
  expect(world.getBuilders().every((builder) => !builder.isBusy())).toBe(true);
});

test("стройка завершается", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  world.getQueue().add(task);

  world.dispatchTasks();
  const builder = world.getBuilders().find((candidate) => candidate.isBusy())!;

  const arrived = advanceBuilders(world, () => builder.hasArrived());
  expect(arrived).toBe(true);

  world.tickBuilders(STEP_MS);
  expect(task.getBuilding().getState()).toBe("under_construction");

  const done = advanceBuilders(world, () => task.isComplete());
  expect(done).toBe(true);

  world.tickBuilders(STEP_MS);
  expect(task.getBuilding().getState()).toBe("active");
  expect(builder.isBusy()).toBe(false);
});

test("ремонт не переводит здание в стройку", function () {
  const world = makeWorld();
  const hq = findBuilding(world, "hq");
  hq.damage(500);
  const task = ConstructionTask.forRepair(hq);
  const builder = world.getBuilders()[0]!;

  world.workOnTask(builder, task, task.getRequiredMs());

  expect(hq.getHp()).toBe(hq.getMaxHp());
  expect(task.isComplete()).toBe(true);
});

test("строитель не может дойти — задача возвращается", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  world.getQueue().add(task);
  jest.spyOn(world, "findApproach").mockReturnValue(null);

  world.dispatchTasks();

  expect(world.getQueue().has(task)).toBe(true);
  expect(world.getBuilders().every((builder) => !builder.isBusy())).toBe(true);
});

test("все строители заняты — задача ждёт", function () {
  const world = makeWorld();
  const builders = world.getBuilders();

  builders.forEach((builder) => builder.assignTask(plannedWarehouse(world)));
  const waiting = plannedWarehouse(world);
  world.getQueue().add(waiting);

  world.dispatchTasks();

  expect(world.getQueue().has(waiting)).toBe(true);
  expect(world.getQueue().size()).toBe(1);
});

test("рудник добывает после активации", function () {
  const world = makeWorld();
  world.getMap().addDeposit(new Deposit("stone", 600, [new Point(40, 40)]));
  world.addActiveBuilding("mine", new Point(40, 40));

  world.syncMines();
  world.tickMines(gameConfig.production.mine.seconds * 1000);

  expect(world.getStore().getTotal("stone")).toBe(
    gameConfig.resources.starting.stone + gameConfig.production.mine.amount
  );
});

test("getUnitAt находит юнита по клетке", function () {
  const world = makeWorld();
  const builder = world.getBuilders()[0]!;
  const cell = builder.getPosition();

  expect(world.getUnitAt(cell.getX(), cell.getY())).toBe(builder);
});

test("getUnitAt на пустой клетке возвращает null", function () {
  const world = makeWorld();

  expect(world.getUnitAt(0, 0)).toBeNull();
});

test("неактивный рудник не добывает", function () {
  const world = makeWorld();
  world.getMap().addDeposit(new Deposit("stone", 600, [new Point(41, 41)]));
  world.getMap().addBuilding(new Building(world.getRegistry().get("mine"), 41, 41, "planned"));

  world.syncMines();
  world.tickMines(gameConfig.production.mine.seconds * 1000);

  expect(world.getStore().getTotal("stone")).toBe(gameConfig.resources.starting.stone);
});

test("найденный подход свободен", function () {
  const world = makeWorld();
  const hq = findBuilding(world, "hq");
  const approach = world.findApproach(hq)!;

  expect(world.getMap().isFree(approach.getX(), approach.getY())).toBe(true);
});

test("подход не найден у полностью занятого здания", function () {
  const world = makeWorld();
  world.getMap().addBuilding(new Building(world.getRegistry().get("mine"), 0, 0, "active"));
  world.getMap().occupy(1, 0);
  world.getMap().occupy(0, 1);

  expect(world.findApproach(findBuilding(world, "mine"))).toBeNull();
});

test("путь не найден — задача возвращается", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  world.getQueue().add(task);
  jest.spyOn(world, "findApproach").mockReturnValue(new Point(3, 3));
  jest.spyOn((world as unknown as { pathFinder: { findPath: () => null } }).pathFinder, "findPath")
    .mockReturnValue(null);

  world.dispatchTasks();

  expect(world.getQueue().has(task)).toBe(true);
  expect(world.getBuilders().every((builder) => !builder.isBusy())).toBe(true);
});

test("активный рудник без месторождения не отслеживается", function () {
  const world = makeWorld();
  world.addActiveBuilding("mine", new Point(40, 40));

  world.syncMines();

  expect(() => world.tickMines(1000)).not.toThrow();
});

test("стартовый склад зарегистрирован в сети", function () {
  const world = makeWorld();
  const warehouse = findBuilding(world, "warehouse");

  expect(world.getStore().hasStore(warehouse)).toBe(true);
  expect(world.getStoreInfo(warehouse)).not.toBeNull();
  expect(world.getStoreInfo(findBuilding(world, "hq"))).toBeNull();
});

test("построенный склад появляется в сети", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  world.getQueue().add(task);

  world.dispatchTasks();
  const builder = world.getBuilders().find((candidate) => candidate.isBusy())!;
  expect(advanceBuilders(world, () => task.isComplete())).toBe(true);
  world.tickBuilders(STEP_MS);

  const built = task.getBuilding();
  expect(world.getStore().hasStore(built)).toBe(true);
  expect(world.getStoreInfo(built)).toMatchObject({
    used: 0,
    free: gameConfig.economy.storageCapacity,
    capacity: gameConfig.economy.storageCapacity,
  });
});
