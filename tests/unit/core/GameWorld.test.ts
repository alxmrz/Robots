import GameWorld from "@app/core/GameWorld";
import WorldMap from "@app/world/WorldMap";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import Building from "@app/buildings/Building";
import ConstructionTask from "@app/construction/ConstructionTask";
import gameConfig from "@app/config/gameConfig";
import { findFreeSpot } from "../../helpers/world";
import { powerEveryBuilding } from "../../helpers/power";
import { runTicks } from "../../helpers/loop";

const STEP_MS = 1000;
const MAX_STEPS = 120;

function makeWorld(): GameWorld {
  return new GameWorld(new WorldMap());
}

function godTools(world: GameWorld): ReturnType<GameWorld["getGodTools"]> {
  return world.getGodTools();
}

function makePoweredWorld(): GameWorld {
  const world = makeWorld();

  powerEveryBuilding(world);

  return world;
}

function findBuilding(world: GameWorld, type: string): Building {
  const building = world.getBuildings().find((candidate) => candidate.getType() === type);

  if (!building) {
    throw new Error(`нет здания ${type}`);
  }

  return building;
}

function plannedWarehouse(world: GameWorld): ConstructionTask {
  const definition = world.getRegistry().get("warehouse");
  const spot = findFreeSpot(world, definition.getWidth(), definition.getHeight());
  const building = new Building(definition, spot.getX(), spot.getY(), "planned");
  world.getMap().addBuilding(building);

  return ConstructionTask.forBuild(definition, building);
}

function plannedRoad(world: GameWorld, x: number, y: number): ConstructionTask {
  const definition = world.getRegistry().get("road");
  const building = new Building(definition, x, y, "planned");
  world.getMap().addBuilding(building);

  return ConstructionTask.forBuild(definition, building);
}

function advanceBuilders(world: GameWorld, predicate: () => boolean): boolean {
  return runTicks(() => world.tickBuilders(STEP_MS), predicate, MAX_STEPS);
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

  expect(world.getStore().getTotal("stone")).toBe(350);
  expect(world.getStore().getTotal("steel")).toBe(250);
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
  const map = world.getMap();
  map.addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));
  const initial = world.getBuildings().length;

  world.update(0);
  expect(world.getBuildings()).toHaveLength(initial);

  world.update(gameConfig.planner.intervalMs);
  expect(world.getBuildings().length).toBeGreaterThan(initial);
});

test("планировщик вместо директора", function () {
  const world = makeWorld();
  world.getMap().addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));

  world.update(gameConfig.planner.intervalMs);
  world.update(gameConfig.planner.intervalMs);

  const mine = world.getBuildings().find((building) => building.getType() === "mine");
  expect(mine).toBeDefined();
  expect(world.getQueue().size()).toBeGreaterThan(0);
});

test("выдача задачи свободному строителю", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  task.deliver("stone", 50);
  task.deliver("steel", 20);
  world.getQueue().add(task);

  world.dispatchTasks();

  expect(world.getQueue().isEmpty()).toBe(true);
  expect(world.getBuilders().some((builder) => builder.isBusy())).toBe(true);
});

test("нет ресурсов — задача ждёт", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  world.getQueue().add(task);

  world.dispatchTasks();

  expect(world.getQueue().size()).toBe(1);
  expect(world.getBuilders().every((builder) => !builder.isBusy())).toBe(true);
});

test("стройка завершается", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  task.deliver("stone", 50);
  task.deliver("steel", 20);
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

test("активация дороги включает стоимость и скорость", function () {
  const world = makeWorld();
  const spot = findFreeSpot(world, 1, 1);
  const task = plannedRoad(world, spot.getX(), spot.getY());
  task.deliver("stone", 1);
  world.getQueue().add(task);

  expect(world.getMap().isFree(spot.getX(), spot.getY())).toBe(false);
  expect(world.getMap().getTravelMultiplier(spot.getX(), spot.getY())).toBe(1);

  world.dispatchTasks();
  const builder = world.getBuilders().find((candidate) => candidate.isBusy())!;
  expect(advanceBuilders(world, () => task.isComplete())).toBe(true);
  world.tickBuilders(STEP_MS);

  expect(world.getMap().isFree(spot.getX(), spot.getY())).toBe(false);
  expect(world.getMap().isPassable(spot.getX(), spot.getY())).toBe(true);
  expect(world.getMap().getTravelMultiplier(spot.getX(), spot.getY())).toBe(
    gameConfig.world.roadSpeedMultiplier
  );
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
  task.deliver("stone", 50);
  task.deliver("steel", 20);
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
  const world = makePoweredWorld();
  world.getMap().addDeposit(new Deposit("stone", 600, [new Point(40, 40)]));
  world.addActiveBuilding("mine", new Point(40, 40));

  world.syncMines();
  world.tickMines(gameConfig.production.mine.seconds * 1000);

  const mine = world.getMines()[0]!;
  expect(mine.getBuffer().getAmount("stone")).toBe(gameConfig.production.mine.amount);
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
  task.deliver("stone", 50);
  task.deliver("steel", 20);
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
  task.deliver("stone", 50);
  task.deliver("steel", 20);
  world.getQueue().add(task);

  world.dispatchTasks();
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

test("старт создаёт грузовики в общем списке", function () {
  const world = makeWorld();
  const trucks = world.getTrucks();

  expect(trucks).toHaveLength(gameConfig.units.starting.truck);
  trucks.forEach((truck) => {
    expect(truck.getState()).toBe("idle");
    expect(world.getUnits()).toContain(truck);
  });
});

test("стройка не стартует без доставки", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  world.getQueue().add(task);

  world.dispatchTasks();

  expect(world.getQueue().has(task)).toBe(true);
  expect(world.getBuilders().every((builder) => !builder.isBusy())).toBe(true);
});

test("стройка стартует после доставки сметы", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  task.deliver("stone", 50);
  task.deliver("steel", 20);
  world.getQueue().add(task);

  world.dispatchTasks();

  expect(world.getQueue().has(task)).toBe(false);
  expect(world.getBuilders().some((builder) => builder.isBusy())).toBe(true);
});

test("syncRequests создаёт заявку на каждый тип сметы", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  world.getQueue().add(task);

  world.syncRequests();

  expect(world.getRequests().size()).toBe(2);
  expect(world.getRequests().findFor(task, "stone")).not.toBeNull();
  expect(world.getRequests().findFor(task, "steel")).not.toBeNull();
});

test("рудник копит буфер, а не склад", function () {
  const world = makePoweredWorld();
  world.getMap().addDeposit(new Deposit("stone", 600, [new Point(40, 40)]));
  world.addActiveBuilding("mine", new Point(40, 40));

  world.syncMines();
  world.tickMines(gameConfig.production.mine.seconds * 1000);

  expect(world.getStore().getTotal("stone")).toBe(gameConfig.resources.starting.stone);
  expect(world.getMines()[0]!.getBuffer().getAmount("stone")).toBe(
    gameConfig.production.mine.amount
  );
});

test("settleDelivery кладёт груз заявки в смету", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  world.getQueue().add(task);
  world.syncRequests();

  const truck = world.getTrucks()[0]!;
  const request = world.getRequests().findFor(task, "stone")!;
  const warehouse = findBuilding(world, "warehouse");
  truck.assignJob({
    request,
    type: "stone",
    source: warehouse,
    target: task.getBuilding(),
    amount: 50,
  });
  truck.takeCargo("stone", 50);

  expect(world.settleDelivery(truck)).toBe(true);
  expect(task.getDelivered().stone).toBe(50);
});

test("settleDelivery без груза или работы — false", function () {
  const world = makeWorld();
  const truck = world.getTrucks()[0]!;

  expect(world.settleDelivery(truck)).toBe(false);
});

test("settleDelivery кладёт груз на склад без заявки", function () {
  const world = makeWorld();
  const truck = world.getTrucks()[0]!;
  const warehouse = findBuilding(world, "warehouse");
  truck.assignJob({
    request: null,
    type: "stone",
    source: warehouse,
    target: warehouse,
    amount: 5,
  });
  truck.takeCargo("stone", 5);

  expect(world.settleDelivery(truck)).toBe(true);
  expect(world.getStore().getTotal("stone")).toBe(gameConfig.resources.starting.stone + 5);
});

test("переполненный первый склад — груз уходит во второй", function () {
  const world = makeWorld();
  const first = findBuilding(world, "warehouse");
  const second = world.addActiveBuilding("warehouse", new Point(30, 30));
  const firstStore = world.getStore().getStore(first)!;
  firstStore.add("stone", firstStore.getFree());

  const truck = world.getTrucks()[0]!;
  truck.assignJob({
    request: null,
    type: "stone",
    source: first,
    target: first,
    amount: 5,
  });
  truck.takeCargo("stone", 5);

  expect(world.settleDelivery(truck)).toBe(true);
  expect(world.getStore().getStore(second)!.getAmount("stone")).toBe(5);
});

test("settleDelivery на полный склад — false, груз остаётся", function () {
  const world = makeWorld();
  const warehouse = findBuilding(world, "warehouse");
  const store = world.getStore().getStore(warehouse)!;
  store.add("stone", store.getFree());

  const truck = world.getTrucks()[0]!;
  truck.assignJob({
    request: null,
    type: "stone",
    source: warehouse,
    target: warehouse,
    amount: 5,
  });
  truck.takeCargo("stone", 5);

  expect(world.settleDelivery(truck)).toBe(false);
  expect(truck.getCargo()).not.toBeNull();
});

test("settleDelivery не находит задачу по зданию — false", function () {
  const world = makeWorld();
  const warehouse = findBuilding(world, "warehouse");
  const request = world.getRequests();
  const missing = {
    getBuilding: () => warehouse,
  } as unknown as ConstructionTask;
  request.ensure(missing, "stone", 5, 1);
  const truck = world.getTrucks()[0]!;
  truck.assignJob({
    request: request.next()!,
    type: "stone",
    source: warehouse,
    target: warehouse,
    amount: 5,
  });
  truck.takeCargo("stone", 5);

  expect(world.settleDelivery(truck)).toBe(false);
});

test("заявка снимается после полной доставки", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  world.getQueue().add(task);
  world.syncRequests();

  const truck = world.getTrucks()[0]!;
  const warehouse = findBuilding(world, "warehouse");
  const request = world.getRequests().findFor(task, "stone")!;
  const job = {
    request,
    type: "stone" as const,
    source: warehouse,
    target: task.getBuilding(),
    amount: 50,
  };
  truck.assignJob(job);
  truck.takeCargo("stone", 50);

  world.settleDelivery(truck);

  expect(world.getRequests().findFor(task, "stone")).toBeNull();
});

test("getWarehouses и getDispatcher отдают подсистемы", function () {
  const world = makeWorld();

  expect(world.getWarehouses()).toBe(world.getStore());
  expect(world.getDispatcher()).toBe(world.getDispatcher());
});

test("syncRequests не создаёт заявку на уже доставленный тип", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  task.deliver("stone", 50);
  task.deliver("steel", 20);
  world.getQueue().add(task);

  world.syncRequests();

  expect(world.getRequests().size()).toBe(0);
});

test("частичная доставка оставляет заявку в очереди", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  world.getQueue().add(task);
  world.syncRequests();

  const truck = world.getTrucks()[0]!;
  const warehouse = findBuilding(world, "warehouse");
  const request = world.getRequests().findFor(task, "stone")!;
  truck.assignJob({
    request,
    type: "stone",
    source: warehouse,
    target: task.getBuilding(),
    amount: 10,
  });
  truck.takeCargo("stone", 10);

  world.settleDelivery(truck);

  expect(world.getRequests().findFor(task, "stone")).toBe(request);
  expect(request.getDelivered()).toBe(10);
});

test("здание строится без подъезда, задача не теряется", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  task.deliver("stone", 50);
  task.deliver("steel", 20);
  world.getQueue().add(task);
  surroundBuilding(world, task.getBuilding());

  world.planRoadTo(task.getBuilding());

  const roads = world.getBuildings().filter((building) => building.getType() === "road");
  expect(roads).toHaveLength(0);
  expect(world.getQueue().has(task)).toBe(true);
});

function surroundBuilding(world: GameWorld, building: Building): void {
  const offsets: [number, number][] = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  building.getCells().forEach((cell) => {
    offsets.forEach(([dx, dy]) => world.getMap().occupy(cell.getX() + dx, cell.getY() + dy));
  });
}

test("последний путь запомнен", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  task.deliver("stone", 50);
  task.deliver("steel", 20);
  world.getQueue().add(task);

  world.recordPath([new Point(0, 0), new Point(1, 0)]);

  const trace = world.getLastPath()!;
  expect(trace.cells.map((cell) => `${cell.getX()},${cell.getY()}`)).toEqual(["0,0", "1,0"]);
  expect(trace.roadFlags).toEqual([false, false]);
});

test("последний путь отмечает клетки дороги", function () {
  const world = makeWorld();
  world.addActiveBuilding("road", new Point(3, 3));

  world.recordPath([new Point(3, 3), new Point(4, 3)]);

  expect(world.getLastPath()!.roadFlags).toEqual([true, false]);
});

test("getLastPath до пути — null", function () {
  const world = makeWorld();

  expect(world.getLastPath()).toBeNull();
});

test("доставка не на склад уходит на любой склад с местом", function () {
  const world = makeWorld();
  const warehouse = findBuilding(world, "warehouse");
  const hq = findBuilding(world, "hq");
  const truck = world.getTrucks()[0]!;
  truck.assignJob({
    request: null,
    type: "stone",
    source: warehouse,
    target: hq,
    amount: 5,
  });
  truck.takeCargo("stone", 5);

  expect(world.settleDelivery(truck)).toBe(true);
  expect(world.getStore().getStore(warehouse)!.getAmount("stone")).toBe(
    gameConfig.resources.starting.stone + 5
  );
});

test("тик производства после рудников", function () {
  const world = makePoweredWorld();
  world.getMap().addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));
  world.getMap().addDeposit(new Deposit("stone", 600, [new Point(42, 42)]));
  world.addActiveBuilding("mine", new Point(40, 40));
  world.addActiveBuilding("factory", new Point(30, 30));
  const factory = findBuilding(world, "factory");
  const store = world.getStore().getStore(findBuilding(world, "warehouse"))!;
  store.add("iron_ore", 2);
  world.syncProduction();
  world.addProductionOrder(factory, "steel");

  world.update(1);

  expect(store.getAmount("iron_ore")).toBe(0);
  expect(world.getProductionInfo(factory)!.current).toBe("сталь");
  expect(world.getMines()[0]!.getBuffer().getAmount("iron_ore")).toBe(0);
});

test("списание входов атомарно", function () {
  const world = makeWorld();
  const factory = world.addActiveBuilding("factory", new Point(30, 30));
  const store = world.getStore().getStore(findBuilding(world, "warehouse"))!;
  store.add("iron_ore", 5);

  const taken = world.takeInputs(factory, { iron_ore: 2, copper_ore: 2 });

  expect(taken).toBe(false);
  expect(store.getAmount("iron_ore")).toBe(5);
});

test("hasInputs проверяет сумму складов", function () {
  const world = makeWorld();
  const store = world.getStore().getStore(findBuilding(world, "warehouse"))!;
  store.add("iron_ore", 5);

  expect(world.hasInputs({ iron_ore: 5 })).toBe(true);
  expect(world.hasInputs({ iron_ore: 6 })).toBe(false);
});

test("takeInputs списывает со склада", function () {
  const world = makeWorld();
  const factory = world.addActiveBuilding("factory", new Point(30, 30));
  const store = world.getStore().getStore(findBuilding(world, "warehouse"))!;
  store.add("iron_ore", 5);

  expect(world.takeInputs(factory, { iron_ore: 2 })).toBe(true);
  expect(store.getAmount("iron_ore")).toBe(3);
});

test("синхронизация производства находит активный завод", function () {
  const world = makeWorld();
  const factory = world.addActiveBuilding("factory", new Point(30, 30));

  world.syncProduction();

  expect(world.getProductionInfo(factory)).not.toBeNull();
});

test("заказ производства на не-завод отклоняется", function () {
  const world = makeWorld();
  const warehouse = findBuilding(world, "warehouse");

  expect(world.addProductionOrder(warehouse, "steel")).toBe(false);
  expect(world.getProductionInfo(warehouse)).toBeNull();
});

test("спавн юнита добавляет в пул", function () {
  const world = makeWorld();
  const before = world.getBuilders().length;
  world.spawnUnit("builder", new Point(20, 20));
  world.spawnUnit("truck", new Point(21, 20));

  expect(world.getBuilders()).toHaveLength(before + 1);
  expect(world.getUnits()).toContain(world.getTrucks().at(-1));
});

test("предел не достигнут — юнит можно выпустить", function () {
  const world = makeWorld();

  while (world.getUnits().length < gameConfig.units.limit - 1) {
    world.spawnUnit("builder", new Point(20, 20));
  }

  expect(world.canSpawnUnit()).toBe(true);
});

test("предел юнитов", function () {
  const world = makeWorld();

  while (world.canSpawnUnit()) {
    world.spawnUnit("builder", new Point(20, 20));
  }

  expect(world.canSpawnUnit()).toBe(false);
  expect(world.getUnits()).toHaveLength(gameConfig.units.limit);
});

test("getSupplies включает буферы", function () {
  const world = makeWorld();
  world.getMap().addDeposit(new Deposit("stone", 600, [new Point(40, 40)]));
  world.addActiveBuilding("mine", new Point(40, 40));
  world.addActiveBuilding("factory", new Point(30, 30));
  world.addActiveBuilding("converter", new Point(34, 30));
  world.syncMines();
  world.syncProduction();

  expect(world.getSupplies()).toHaveLength(3);
});

test("клетка выхода у завода", function () {
  const world = makeWorld();
  const factory = world.addActiveBuilding("factory", new Point(30, 30));

  expect(world.spawnCellFor(factory)).not.toBeNull();
});

test("нет подхода к зданию — склад остаётся источником", function () {
  const world = makeWorld();
  const factory = world.addActiveBuilding("factory", new Point(30, 30));
  const store = world.getStore().getStore(findBuilding(world, "warehouse"))!;
  store.add("iron_ore", 5);
  jest.spyOn(world, "findApproach").mockReturnValue(null);

  expect(world.takeInputs(factory, { iron_ore: 2 })).toBe(true);
  expect(store.getAmount("iron_ore")).toBe(3);
});

test("стоимость пути без подхода — бесконечность", function () {
  const world = makeWorld();

  expect(world.routeCost(null, new Point(20, 20))).toBe(Number.POSITIVE_INFINITY);
  expect(world.routeCost(new Point(20, 20), null)).toBe(Number.POSITIVE_INFINITY);
});

test("нет пути между зданиями — склад остаётся источником", function () {
  const world = makeWorld();
  const factory = world.addActiveBuilding("factory", new Point(30, 30));
  const store = world.getStore().getStore(findBuilding(world, "warehouse"))!;
  store.add("iron_ore", 5);
  jest.spyOn(world.getPathFinder(), "findPath").mockReturnValue(null);

  expect(world.takeInputs(factory, { iron_ore: 2 })).toBe(true);
  expect(store.getAmount("iron_ore")).toBe(3);
});

test("уничтоженный юнит освобождает место в лимите", function () {
  const world = makeWorld();

  while (world.canSpawnUnit()) {
    world.spawnUnit("builder", new Point(20, 20));
  }

  const victim = world.getUnits()[0]!;
  victim.damage(victim.getInfo().maxHp);

  expect(world.canSpawnUnit()).toBe(true);
});

const POWER_SECOND_MS = 1000;

function makeGrid(world: GameWorld): { plant: Building; line: Building; consumer: Building } {
  const hq = findBuilding(world, "hq");
  const x = hq.getX() + hq.getWidth() + 1;
  const y = hq.getY();
  const plant = world.addActiveBuilding("powerPlant", new Point(x + 1, y));
  const line = world.addActiveBuilding("powerLine", new Point(x, y));
  world.connectPower(plant, line);
  const mine = world.addActiveBuilding("mine", new Point(x + 3, y));

  return { plant, line, consumer: mine };
}

test("tickPower до добычи", function () {
  const world = makeWorld();
  const { consumer } = makeGrid(world);

  world.tickPower(POWER_SECOND_MS);
  world.syncMines();

  expect(world.isPowered(consumer)).toBe(true);
  expect(world.getPowerInfo().output).toBe(gameConfig.energy.powerPlantOutput);
});

test("isPowered для потребителя", function () {
  const world = makePowerEveryBuildingWorld();
  const mine = world.addActiveBuilding("mine", new Point(30, 30));

  expect(world.isPowered(mine)).toBe(true);
});

function makePowerEveryBuildingWorld(): GameWorld {
  const world = makeWorld();

  powerEveryBuilding(world);

  return world;
}

test("takeFuel списывает топливо", function () {
  const world = makeWorld();
  const plant = world.addActiveBuilding("powerPlant", new Point(30, 30));
  const before = world.getStore().getTotal("fuel");

  expect(world.takeFuel(plant)).toBe(true);
  expect(world.getStore().getTotal("fuel")).toBe(
    before - gameConfig.energy.powerPlantFuelAmount
  );
});

test("takeFuel без топлива — false", function () {
  const world = makeWorld();
  const plant = world.addActiveBuilding("powerPlant", new Point(30, 30));
  const store = world.getStore().getStore(findBuilding(world, "warehouse"))!;
  store.remove("fuel", store.getAmount("fuel"));

  expect(world.takeFuel(plant)).toBe(false);
});

test("getPowerInfo — снимок", function () {
  const world = makeWorld();
  makeGrid(world);

  world.tickPower(POWER_SECOND_MS);

  const info = world.getPowerInfo();
  const poweredDemand = world
    .getBuildings()
    .filter((building) => world.isPowered(building))
    .reduce((total, building) => total + building.getDefinition().getConsumption(), 0);

  expect(info.output).toBe(gameConfig.energy.powerPlantOutput);
  expect(info.consumption).toBe(poweredDemand);
  expect(info.consumption).toBeGreaterThanOrEqual(gameConfig.energy.consumption.mine ?? 0);
  expect(info.batteryCapacity).toBe(gameConfig.energy.hqBatteryCapacity);
});

test("getLineZones отдаёт зоны активных ЛЭП", function () {
  const world = makeWorld();
  const { line } = makeGrid(world);

  world.tickPower(POWER_SECOND_MS);

  const zones = world.getLineZones();
  expect(zones).toHaveLength(1);
  expect(zones[0]!.cell.equals(new Point(line.getX(), line.getY()))).toBe(true);
  expect(zones[0]!.radius).toBe(gameConfig.energy.powerLineRadius);
});

test("connectPower списывает провод", function () {
  const world = makeWorld();
  const plant = world.addActiveBuilding("powerPlant", new Point(30, 30));
  const line = world.addActiveBuilding("powerLine", new Point(32, 30));
  const before = world.getStore().getTotal("wire");

  expect(world.connectPower(plant, line)).toBe("ok");
  expect(world.getStore().getTotal("wire")).toBe(
    before - (gameConfig.energy.powerLinkCost.wire ?? 0)
  );
  expect(world.getQueue().isEmpty()).toBe(true);
});

test("connectPower без провода отказывает", function () {
  const world = makeWorld();
  const plant = world.addActiveBuilding("powerPlant", new Point(30, 30));
  const line = world.addActiveBuilding("powerLine", new Point(32, 30));
  drainWire(world);

  expect(world.connectPower(plant, line)).toBe("no_wire");
  expect(world.getStore().getTotal("wire")).toBe(0);
});

test("connectPower отклоняет пролёт длиннее предела", function () {
  const world = makeWorld();
  const plant = world.addActiveBuilding("powerPlant", new Point(30, 30));
  const far = world.addActiveBuilding(
    "powerLine",
    new Point(30 + gameConfig.energy.powerLinkRangeTiles + 2, 30)
  );

  expect(world.connectPower(plant, far)).toBe("too_far");
});

test("connectPower отклоняет не-узел", function () {
  const world = makeWorld();
  const plant = world.addActiveBuilding("powerPlant", new Point(30, 30));
  const mine = world.addActiveBuilding("mine", new Point(32, 30));

  expect(world.connectPower(plant, mine)).toBe("not_node");
});

test("повторная связь не тратит провод", function () {
  const world = makeWorld();
  const plant = world.addActiveBuilding("powerPlant", new Point(30, 30));
  const line = world.addActiveBuilding("powerLine", new Point(32, 30));
  world.connectPower(plant, line);
  const after = world.getStore().getTotal("wire");

  expect(world.connectPower(plant, line)).toBe("linked");
  expect(world.getStore().getTotal("wire")).toBe(after);
});

test("снос опоры убирает её связи", function () {
  const world = makeWorld();
  const plant = world.addActiveBuilding("powerPlant", new Point(30, 30));
  const line = world.addActiveBuilding("powerLine", new Point(32, 30));
  world.connectPower(plant, line);

  world.damageBuilding(line, line.getMaxHp());
  world.cleanupDestroyed();

  world.tickPower(POWER_SECOND_MS);
  expect(world.getPowerLinks()).toHaveLength(0);
});

test("getPowerLinks отдаёт снимок связей", function () {
  const world = makeWorld();
  const plant = world.addActiveBuilding("powerPlant", new Point(30, 30));
  const line = world.addActiveBuilding("powerLine", new Point(32, 30));
  world.connectPower(plant, line);
  world.tickPower(POWER_SECOND_MS);

  expect(world.getPowerLinks()).toEqual([
    { first: { x: 30, y: 30 }, second: { x: 32, y: 30 } },
  ]);
});

function drainWire(world: GameWorld): void {
  world
    .getStore()
    .getStores()
    .forEach((store) => store.remove("wire", store.getAmount("wire")));
}

test("производство получает питание из сети", function () {
  const world = makeWorld();
  const hq = findBuilding(world, "hq");
  const x = hq.getX() + hq.getWidth() + 1;
  const y = hq.getY();
  const plant = world.addActiveBuilding("powerPlant", new Point(x + 1, y));
  const line = world.addActiveBuilding("powerLine", new Point(x, y));
  world.connectPower(plant, line);
  const factory = world.addActiveBuilding("factory", new Point(x + 3, y));
  const store = world.getStore().getStore(findBuilding(world, "warehouse"))!;
  store.add("iron_ore", 2);
  world.syncProduction();
  world.addProductionOrder(factory, "steel");

  world.update(POWER_SECOND_MS);

  expect(world.getProductionInfo(factory)!.current).toBe("сталь");
});

test("площадка ЛЭП через мир", function () {
  const world = makeWorld();
  const hq = findBuilding(world, "hq");
  const plant = world.addActiveBuilding("powerPlant", new Point(hq.getX() + hq.getWidth() + 2, hq.getY()));
  const mine = world.addActiveBuilding("mine", new Point(hq.getX(), hq.getY() + 8));

  const planned = world.planPowerLinesTo(mine);

  expect(planned).toBe(true);
  expect(world.getQueue().size()).toBeGreaterThan(0);
  expect(world.getBuildings().some((building) => building.getType() === "powerLine")).toBe(true);
  expect(plant.getState()).toBe("active");
});

test("planPowerLinesTo соединяет опоры связями", function () {
  const world = makeWorld();
  const hq = findBuilding(world, "hq");
  world.addActiveBuilding("powerPlant", new Point(hq.getX() + hq.getWidth() + 2, hq.getY()));
  const mine = world.addActiveBuilding("mine", new Point(hq.getX(), hq.getY() + 8));

  world.planPowerLinesTo(mine);
  world
    .getBuildings()
    .filter((building) => building.getType() === "powerLine")
    .forEach((pole) => pole.setState("active"));
  world.tickPower(POWER_SECOND_MS);

  const links = world.getPowerLinks();
  const gridCells = world
    .getBuildings()
    .filter(
      (building) =>
        building.getDefinition().isEnergySource() || building.getType() === "powerLine"
    )
    .map((building) => `${building.getX()},${building.getY()}`);

  expect(links.length).toBeGreaterThanOrEqual(1);
  links.forEach((link) => {
    expect(gridCells).toContain(`${link.first.x},${link.first.y}`);
    expect(gridCells).toContain(`${link.second.x},${link.second.y}`);
  });
});

test("без узла сети ЛЭП не планируется", function () {
  const world = makeWorld();
  world.getBuildings()
    .filter((building) => building.getDefinition().isEnergySource())
    .forEach((building) => building.setState("destroyed"));
  const mine = world.addActiveBuilding("mine", new Point(20, 20));

  expect(world.planPowerLinesTo(mine)).toBe(false);
});

test("невыполненные заявки", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  world.getQueue().add(task);
  world.syncRequests();

  expect(world.getPendingRequests()).toBe(2);

  const request = world.getRequests().findFor(task, "stone")!;
  world.getRequests().remove(request);
  world.getRequests().remove(world.getRequests().findFor(task, "steel")!);

  expect(world.getPendingRequests()).toBe(0);
});

test("ключи программы завода через мир", function () {
  const world = makeWorld();
  const factory = world.addActiveBuilding("factory", new Point(30, 30));
  world.syncProduction();
  world.addProductionOrder(factory, "steel");

  expect(world.getFactoryProgram(factory)).toEqual(["steel"]);
});

test("getDeposits отдаёт месторождения карты", function () {
  const world = makeWorld();
  world.getMap().addDeposit(new Deposit("stone", 600, [new Point(40, 40)]));

  expect(world.getDeposits()).toHaveLength(1);
});

test("склад и платежеспособность через мир", function () {
  const world = makeWorld();
  const warehouse = findBuilding(world, "warehouse");
  const store = world.getStore().getStore(warehouse)!;

  expect(world.getStorageTotal("stone")).toBe(gameConfig.resources.starting.stone);
  expect(world.getStorageCapacity()).toBe(gameConfig.economy.storageCapacity);
  expect(world.getStorageFree()).toBe(
    gameConfig.economy.storageCapacity - store.getUsed()
  );
  expect(world.canAfford({ stone: gameConfig.resources.starting.stone })).toBe(true);
  expect(world.canAfford({ stone: gameConfig.resources.starting.stone + 1 })).toBe(false);
  expect(world.getPlacement()).toBeDefined();
});

test("суммарные ресурсы по двум складам", function () {
  const world = makeWorld();
  const definition = world.getRegistry().get("warehouse");
  const spot = findFreeSpot(world, definition.getWidth(), definition.getHeight());
  const second = world.addActiveBuilding("warehouse", spot);
  const secondStore = world.getStore().getStore(second)!;
  secondStore.add("stone", 100);

  expect(world.getSettlementResources().stone).toBe(
    gameConfig.resources.starting.stone + 100
  );
});

test("население — число юнитов", function () {
  const world = makeWorld();
  const expected = gameConfig.units.starting.builder + gameConfig.units.starting.truck;

  expect(world.getPopulation()).toBe(expected);
});

test("очистка разрушенного", function () {
  const world = makeWorld();
  const warehouse = findBuilding(world, "warehouse");
  const task = plannedWarehouse(world);
  world.getQueue().add(task);
  world.syncRequests();
  warehouse.damage(warehouse.getMaxHp());

  world.cleanupDestroyed();

  expect(world.getBuildings()).not.toContain(warehouse);
  expect(world.getStore().hasStore(warehouse)).toBe(false);
  expect(world.getMap().isFree(warehouse.getX(), warehouse.getY())).toBe(true);
  expect(world.getRequests().size()).toBe(2);
});

test("очистка снимает задачи разрушенного", function () {
  const world = makeWorld();
  const factory = world.addActiveBuilding("factory", new Point(30, 30));
  const task = ConstructionTask.forRepair(factory);
  world.getQueue().add(task);
  world.syncRequests();
  const builder = world.getBuilders()[0]!;
  builder.assignTask(task);
  factory.damage(factory.getMaxHp());

  world.cleanupDestroyed();

  expect(world.getQueue().isEmpty()).toBe(true);
  expect(world.getRequests().isEmpty()).toBe(true);
  expect(builder.getTask()).toBeNull();
});

test("тип разрушенного ждёт восстановления", function () {
  const world = makeWorld();
  const warehouse = findBuilding(world, "warehouse");
  warehouse.damage(warehouse.getMaxHp());

  world.cleanupDestroyed();

  expect(world.takePendingRebuild()).toBe("warehouse");
  expect(world.takePendingRebuild()).toBeNull();
});

test("штаб не попадает в восстановление", function () {
  const world = makeWorld();
  const hq = findBuilding(world, "hq");
  hq.damage(hq.getMaxHp());

  world.cleanupDestroyed();

  expect(world.takePendingRebuild()).toBeNull();
});

test("уборка до планировщика", function () {
  const world = makeWorld();
  world.getMap().addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));
  const mine = world.addActiveBuilding("mine", new Point(40, 40));
  mine.damage(mine.getMaxHp());
  const planner = (world as unknown as { planner: { update: (elapsedMs: number) => void } }).planner;
  const cleanup = jest.spyOn(world, "cleanupDestroyed");
  const update = jest.spyOn(planner, "update");

  world.update(gameConfig.planner.intervalMs);

  expect(cleanup.mock.invocationCallOrder[0]).toBeLessThan(
    update.mock.invocationCallOrder[0]!
  );
});

test("getPower отдаёт сеть с батареей штаба", function () {
  const world = makeWorld();

  expect(world.getPower().getInfo()).toStrictEqual({
    output: 0,
    consumption: 0,
    battery: gameConfig.energy.hqBatteryStart,
    batteryCapacity: gameConfig.energy.hqBatteryCapacity,
  });
});

test("удар применяется до уборки разрушенного", function () {
  const world = makeWorld();
  const warehouse = findBuilding(world, "warehouse");
  const god = godTools(world);
  const cleanup = jest.spyOn(world, "cleanupDestroyed");
  const damage = jest.spyOn(world, "damageBuilding");

  god.strike(new Point(warehouse.getX(), warehouse.getY()));
  god.update(gameConfig.god.meteorFlightSeconds * 1000);

  expect(damage).toHaveBeenCalled();
  expect(damage.mock.invocationCallOrder[0]).toBeLessThan(
    cleanup.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY
  );
});

test("урон снижает прочность здания", function () {
  const world = makeWorld();
  const hq = findBuilding(world, "hq");

  const dealt = world.damageBuilding(hq, 4000);

  expect(dealt).toBe(4000);
  expect(hq.getHp()).toBe(hq.getMaxHp() - 4000);
  expect(hq.getState()).toBe("active");
});

test("урон юниту возвращает фактический урон", function () {
  const world = makeWorld();
  const unit = world.getUnits()[0]!;

  const dealt = world.damageUnit(unit, gameConfig.god.meteorDamage);

  expect(dealt).toBe(unit.getMaxHp());
  expect(unit.isDestroyed()).toBe(true);
});

test("снимок режима бога пуст без мишеней", function () {
  const world = makeWorld();

  expect(world.getGodInfo().meteorTargets).toHaveLength(0);
});

test("снимок режима бога показывает мишень", function () {
  const world = makeWorld();
  const god = godTools(world);

  god.strike(new Point(20, 20));

  expect(world.getGodInfo().meteorTargets).toHaveLength(1);
});

function kill(unit: { damage: (amount: number) => number; getMaxHp: () => number }): void {
  unit.damage(unit.getMaxHp());
}

test("погибший юнит исчезает из мира", function () {
  const world = makeWorld();
  const victim = world.getUnits()[0]!;
  kill(victim);

  world.cleanupDestroyedUnits();

  expect(world.getUnits()).not.toContain(victim);
  expect(world.getBuilders()).not.toContain(victim);
});

test("погибший юнит не входит в лимит", function () {
  const world = makeWorld();

  while (world.canSpawnUnit()) {
    world.spawnUnit("builder", new Point(20, 20));
  }

  const victim = world.getUnits()[0]!;
  kill(victim);
  world.cleanupDestroyedUnits();

  expect(world.canSpawnUnit()).toBe(true);
});

test("погибший грузовик снимает рейс", function () {
  const world = makeWorld();
  const truck = world.getTrucks()[0]!;
  const warehouse = findBuilding(world, "warehouse");
  truck.assignJob({
    request: null,
    type: "stone",
    source: warehouse,
    target: warehouse,
    amount: 5,
  });
  truck.takeCargo("stone", 5);
  kill(truck);

  world.cleanupDestroyedUnits();

  expect(world.getTrucks()).not.toContain(truck);
  expect(world.getUnits()).not.toContain(truck);
  expect(truck.getJob()).toBeNull();
  expect(truck.getCargo()).toBeNull();
});

test("погибший строитель возвращает задачу", function () {
  const world = makeWorld();
  const task = plannedWarehouse(world);
  task.deliver("stone", 50);
  task.deliver("steel", 20);
  world.getQueue().add(task);
  world.dispatchTasks();
  const builder = world.getBuilders().find((candidate) => candidate.isBusy())!;
  kill(builder);

  world.cleanupDestroyedUnits();

  expect(world.getQueue().has(task)).toBe(true);
  expect(world.getBuilders()).not.toContain(builder);
});

test("погибший строитель без задачи задачу не берёт", function () {
  const world = makeWorld();
  const builder = world.getBuilders().find((candidate) => !candidate.isBusy())!;
  kill(builder);

  world.cleanupDestroyedUnits();

  expect(world.getQueue().isEmpty()).toBe(true);
  expect(world.getBuilders()).not.toContain(builder);
});

test("getUnitAt не находит погибшего юнита", function () {
  const world = makeWorld();
  world.spawnUnit("builder", new Point(70, 70));
  const victim = world.getUnitAt(70, 70)!;
  kill(victim);

  expect(world.getUnitAt(70, 70)).toBeNull();
});

test("погибший юнит не рисуется", function () {
  const world = makeWorld();
  const victim = world.getUnits()[0]!;
  kill(victim);

  expect(world.getUnits()).not.toContain(victim);
});

test("метеорит убирает погибшего юнита из мира за тик", function () {
  const world = makeWorld();
  const victim = world.getUnits()[0]!;
  const cell = victim.getPosition();
  world.getGodTools().strike(new Point(cell.getX(), cell.getY()));

  world.update(gameConfig.god.meteorFlightSeconds * 1000);

  expect(world.getUnits()).not.toContain(victim);
  expect(world.getUnitAt(cell.getX(), cell.getY())).toBeNull();
});

test("метеорит убирает разрушенное здание из мира за тик", function () {
  const world = makeWorld();
  const warehouse = findBuilding(world, "warehouse");
  world.getGodTools().strike(new Point(warehouse.getX(), warehouse.getY()));

  world.update(gameConfig.god.meteorFlightSeconds * 1000);

  expect(world.getBuildings()).not.toContain(warehouse);
  expect(world.getMap().isFree(warehouse.getX(), warehouse.getY())).toBe(true);
});

test("снесённое здание освобождает клетки", function () {
  const world = makeWorld();
  const warehouse = findBuilding(world, "warehouse");

  world.applyDemolish(warehouse);

  expect(world.getBuildings()).not.toContain(warehouse);
  expect(world.getMap().isFree(warehouse.getX(), warehouse.getY())).toBe(true);
  expect(world.getStore().hasStore(warehouse)).toBe(false);
});

test("снос снимает задачи и заявки", function () {
  const world = makeWorld();
  const warehouse = findBuilding(world, "warehouse");
  const task = ConstructionTask.forRepair(warehouse);
  world.getQueue().add(task);
  world.syncRequests();
  const builder = world.getBuilders()[0]!;
  builder.assignTask(task);

  world.applyDemolish(warehouse);

  expect(world.getQueue().has(task)).toBe(false);
  expect(world.getRequests().isEmpty()).toBe(true);
  expect(builder.getTask()).toBeNull();
});

test("все клетки снесённого здания свободны", function () {
  const world = makeWorld();
  const warehouse = findBuilding(world, "warehouse");
  const cells = warehouse.getCells();

  world.applyDemolish(warehouse);

  expect(cells.every((cell) => world.getMap().isFree(cell.getX(), cell.getY()))).toBe(true);
});

test("снос ждёт тика: до update здание на месте", function () {
  const world = makeWorld();
  const warehouse = findBuilding(world, "warehouse");

  world.getGodTools().demolish(new Point(warehouse.getX(), warehouse.getY()));

  expect(world.getBuildings()).toContain(warehouse);

  world.update(1);

  expect(world.getBuildings()).not.toContain(warehouse);
});

test("снос через инструмент отдаёт снимок сообщения", function () {
  const world = makeWorld();
  const warehouse = findBuilding(world, "warehouse");

  world.getGodTools().demolish(new Point(warehouse.getX(), warehouse.getY()));

  expect(world.getGodInfo().message).toBe("ok");
});

test("снесённый склад восстанавливается планировщиком", function () {
  const world = makeWorld();
  const warehouse = findBuilding(world, "warehouse");

  world.applyDemolish(warehouse);

  expect(world.takePendingRebuild()).toBe("warehouse");
});

test("добавленное месторождение становится источником", function () {
  const world = makePoweredWorld();
  world.addDeposit(new Point(40, 40), "stone");
  world.addActiveBuilding("mine", new Point(40, 40));

  world.syncMines();
  world.tickMines(gameConfig.production.mine.seconds * 1000);

  expect(world.getMines()[0]!.getBuffer().getAmount("stone")).toBe(
    gameConfig.production.mine.amount
  );
});

test("новое месторождение появляется на тике", function () {
  const world = makeWorld();
  world.getGodTools().placeDeposit(new Point(40, 40), "iron_ore");

  expect(world.getDeposits()).toHaveLength(0);

  world.update(1);

  expect(world.getDeposits()).toHaveLength(1);
  expect(world.getMap().getDepositAt(40, 40)!.getResourceType()).toBe("iron_ore");
});

test("поражение при разрушенном штабе", function () {
  const world = makeWorld();
  const hq = findBuilding(world, "hq");
  hq.damage(hq.getMaxHp());

  world.update(1);

  expect(world.isDefeated()).toBe(true);
});

test("поражение после сноса штаба", function () {
  const world = makeWorld();
  const hq = findBuilding(world, "hq");

  world.applyDemolish(hq);

  expect(world.isDefeated()).toBe(true);
});

test("поражение не отменяется", function () {
  const world = makeWorld();
  const hq = findBuilding(world, "hq");
  hq.damage(hq.getMaxHp());
  world.update(1);

  world.addActiveBuilding("hq", new Point(20, 20));

  expect(world.isDefeated()).toBe(true);
});

test("до поражения флаг не выставлен", function () {
  const world = makeWorld();

  expect(world.isDefeated()).toBe(false);
});

test("после поражения планировщик молчит", function () {
  const world = makeWorld();
  const hq = findBuilding(world, "hq");
  hq.damage(hq.getMaxHp());
  world.update(1);
  const planner = (world as unknown as { planner: { update: (elapsedMs: number) => void } }).planner;
  const update = jest.spyOn(planner, "update");

  world.update(gameConfig.planner.intervalMs);

  expect(update).not.toHaveBeenCalled();
});

test("после поражения рейсы продолжаются", function () {
  const world = makeWorld();
  const hq = findBuilding(world, "hq");
  hq.damage(hq.getMaxHp());
  world.update(1);
  const truck = world.getTrucks()[0]!;
  const warehouse = findBuilding(world, "warehouse");
  truck.assignJob({
    request: null,
    type: "stone",
    source: warehouse,
    target: warehouse,
    amount: 5,
  });
  const update = jest.spyOn(truck, "update");

  world.update(1000);

  expect(update).toHaveBeenCalled();
});

test("canStrike, canDemolish и canPlace видны через мир", function () {
  const world = makeWorld();
  const tools = world.getGodTools();

  expect(tools.canStrike(new Point(0, 0))).toBe(true);
  expect(tools.canDemolish(new Point(0, 0))).toBe(false);
  expect(tools.canPlace(new Point(0, 0), "stone")).toBe(true);
});

test("повторные удары применяются оба", function () {
  const world = makeWorld();
  const hq = findBuilding(world, "hq");
  const tools = world.getGodTools();
  const flight = gameConfig.god.meteorFlightSeconds * 1000;

  tools.strike(new Point(hq.getX(), hq.getY()));
  tools.update(flight);
  const afterFirst = hq.getHp();
  tools.strike(new Point(hq.getX(), hq.getY()));
  tools.update(flight);

  expect(afterFirst).toBe(1000);
  expect(hq.getHp()).toBe(0);
  expect(hq.getState()).toBe("destroyed");
});

test("инструмент не трогает ресурсы поселения", function () {
  const world = makeWorld();
  const hq = findBuilding(world, "hq");
  const before = world.getStorageTotal("stone");

  world.getGodTools().strike(new Point(hq.getX(), hq.getY()));

  expect(world.getStorageTotal("stone")).toBe(before);
});

test("разрушенное здание снимает рейс грузовика на него", function () {
  const world = makeWorld();
  const truck = world.getTrucks()[0]!;
  const target = world.addActiveBuilding("warehouse", new Point(30, 30));
  truck.assignJob({
    request: null,
    type: "stone",
    source: target,
    target,
    amount: 5,
  });
  target.damage(target.getMaxHp());

  world.cleanupDestroyed();

  expect(truck.getJob()).toBeNull();
});

function trackedMine(world: GameWorld, type: "stone" | "iron_ore", x: number, y: number): Building {
  world.getMap().addDeposit(new Deposit(type, 600, [new Point(x, y)]));
  const mine = world.addActiveBuilding("mine", new Point(x, y));

  world.syncMines();

  return mine;
}

test("погибший рудник исчезает из источников предложения", function () {
  const world = makePoweredWorld();
  const mine = trackedMine(world, "stone", 40, 40);

  expect(world.getMines()).toHaveLength(1);
  expect(world.getSupplies()).toHaveLength(1);

  mine.damage(mine.getMaxHp());
  world.cleanupDestroyed();

  expect(world.getMines()).toHaveLength(0);
  expect(world.getSupplies()).toHaveLength(0);
});

test("рейс к разрушенному руднику не находит буфер", function () {
  const world = makePoweredWorld();
  const mine = trackedMine(world, "stone", 40, 40);
  world.tickMines(gameConfig.production.mine.seconds * 1000);
  const truck = world.getTrucks()[0]!;

  world.getDispatcher().update(world, [truck]);
  expect(truck.getJob()?.source).toBe(mine);

  truck.clearJob();
  mine.damage(mine.getMaxHp());
  world.cleanupDestroyed();
  world.getDispatcher().update(world, [truck]);

  expect(truck.getJob()).toBeNull();
});

test("уборка одного рудника не трогает остальные", function () {
  const world = makePoweredWorld();
  const destroyed = trackedMine(world, "stone", 40, 40);
  const alive = trackedMine(world, "iron_ore", 42, 42);

  destroyed.damage(destroyed.getMaxHp());
  world.cleanupDestroyed();

  expect(world.getMines().map((mine) => mine.getBuilding())).toEqual([alive]);
  expect(world.getSupplies().map((supply) => supply.getBuilding())).toEqual([alive]);
});

function demolishTask(world: GameWorld, building: Building): ConstructionTask {
  const task = ConstructionTask.forDemolish(building);
  const builder = world.getBuilders()[0]!;

  world.workOnTask(builder, task, gameConfig.buildings.demolishSeconds * 1000);

  return task;
}

test("демонтаж снимает здание с карты", function () {
  const world = makePoweredWorld();
  const mine = trackedMine(world, "stone", 40, 40);

  demolishTask(world, mine);

  expect(world.getBuildings()).not.toContain(mine);
  expect(world.getMap().getBuildingAt(40, 40)).toBeNull();
  expect(world.getMines()).toHaveLength(0);
});

test("демонтаж не кладёт тип в восстановление", function () {
  const world = makePoweredWorld();
  const mine = trackedMine(world, "stone", 40, 40);

  demolishTask(world, mine);

  expect(world.takePendingRebuild()).toBeNull();
});

test("демонтаж возвращает клетку месторождению", function () {
  const world = makePoweredWorld();
  const deposit = new Deposit("stone", 600, [new Point(40, 40)]);
  world.getMap().addDeposit(deposit);
  const mine = world.addActiveBuilding("mine", new Point(40, 40));

  demolishTask(world, mine);

  expect(world.getMap().isFree(40, 40)).toBe(false);
  expect(world.getMap().getDepositAt(40, 40)).toBe(deposit);
  expect(world.getMap().getBuildingAt(40, 40)).toBeNull();
});

