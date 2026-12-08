import Dispatcher from "@app/logistics/Dispatcher";
import type { LogisticsWorld } from "@app/logistics/Dispatcher";
import RequestQueue from "@app/logistics/RequestQueue";
import WarehouseNetwork from "@app/economy/WarehouseNetwork";
import ResourceStore from "@app/economy/ResourceStore";
import PathFinder from "@app/pathfinding/PathFinder";
import WorldMap from "@app/world/WorldMap";
import Point from "@app/core/Point";
import Truck from "@app/units/Truck";
import type { TruckCargo, TruckJob } from "@app/units/Truck";
import ConstructionTask from "@app/construction/ConstructionTask";
import MineProduction from "@app/buildings/MineProduction";
import FactoryProduction from "@app/production/FactoryProduction";
import FactoryProgram from "@app/production/FactoryProgram";
import Deposit from "@app/world/Deposit";
import { definition, makeBuilding } from "../../helpers/buildings";
import type Building from "@app/buildings/Building";
import type { LogisticsRequest } from "@app/logistics/RequestQueue";
import { runTicks } from "../../helpers/loop";

const STEP_MS = 1000;
const NEIGHBOR_OFFSETS: [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

interface Setup {
  map: WorldMap;
  requests: RequestQueue;
  network: WarehouseNetwork;
  source: ResourceStore;
  requester: Building;
  world: LogisticsWorld;
  dispatcher: Dispatcher;
  deliveries: number;
}

function approachFor(map: WorldMap, building: Building): Point | null {
  return building.getCells().map((cell) => freeNeighbor(map, cell)).find(isPoint) ?? null;
}

function isPoint(point: Point | null): point is Point {
  return point !== null;
}

function freeNeighbor(map: WorldMap, cell: Point): Point | null {
  const offset = NEIGHBOR_OFFSETS.find(([dx, dy]) => map.isFree(cell.getX() + dx, cell.getY() + dy));

  return offset ? new Point(cell.getX() + offset[0], cell.getY() + offset[1]) : null;
}

function makeSetup(stock?: number, amount?: number): Setup {
  return buildSetup(stockOr(stock, 100), amountOr(amount, 10));
}

function stockOr(stock: number | undefined, fallback: number): number {
  return stock ?? fallback;
}

function amountOr(amount: number | undefined, fallback: number): number {
  return amount ?? fallback;
}

function buildSetup(stock: number, amount: number): Setup {
  const map = new WorldMap();
  const network = new WarehouseNetwork();
  const warehouse = makeBuilding("warehouse", 10, 10);
  map.addBuilding(warehouse);
  const source = network.addWarehouse(warehouse, new ResourceStore(1000));
  source.add("stone", stock);

  const requester = makeBuilding("mine", 20, 20, "planned");
  map.addBuilding(requester);
  const task = ConstructionTask.forBuild(definition("mine"), requester);
  const requests = new RequestQueue();
  requests.ensure(task, "stone", amount, 5);

  const pathFinder = new PathFinder(map);
  const setup = {
    map,
    requests,
    network,
    source,
    requester,
    deliveries: 0,
  } as unknown as Setup;

  setup.world = {
    getPathFinder: () => pathFinder,
    getWarehouses: () => network,
    getSupplies: () => [],
    findApproach: (building: Building) => approachFor(map, building),
    recordPath: () => undefined,
    settleDelivery: (truck: Truck) => settleDelivery(truck),
  };
  setup.dispatcher = new Dispatcher(requests, network);

  function settleDelivery(truck: Truck): boolean {
    const cargo = truck.getCargo();

    return cargo ? completeDelivery(truck.getJob(), cargo) : false;
  }

  function completeDelivery(job: TruckJob | null, cargo: TruckCargo): boolean {
    return hasRequest(job) ? recordDelivery(job.request, cargo) : false;
  }

  function hasRequest(job: TruckJob | null): job is TruckJob & { request: LogisticsRequest } {
    return job !== null && job.request !== null;
  }

  function recordDelivery(request: LogisticsRequest, cargo: TruckCargo): boolean {
    task.deliver(cargo.type, cargo.amount);
    setup.requests.deliver(request, cargo.amount);
    setup.deliveries += 1;

    return true;
  }

  return setup;
}

interface MapSetup {
  map: WorldMap;
}

function makeTruck(setup: MapSetup, x?: number, y?: number): Truck {
  return new Truck(setup.map, new Point(coord(x, 15), coord(y, 15)));
}

function coord(value: number | undefined, fallback: number): number {
  return value ?? fallback;
}

interface Tickable {
  world: LogisticsWorld;
  dispatcher: Dispatcher;
}

function tick(setup: Tickable, trucks: Truck[], elapsedMs = STEP_MS): void {
  setup.dispatcher.update(setup.world, trucks);
  trucks.forEach((truck) => truck.update(elapsedMs));
}

function runUntil(setup: Tickable, trucks: Truck[], predicate: () => boolean): boolean {
  return runTicks(() => tick(setup, trucks), predicate, 100);
}

test("свободный грузовик берёт заявку и едет к источнику", function () {
  const setup = makeSetup();
  const truck = makeTruck(setup);

  setup.dispatcher.update(setup.world, [truck]);

  expect(truck.getState()).toBe("to_pickup");
  expect(truck.getJob()).not.toBeNull();
  expect(truck.getJob()!.target).toBe(setup.requester);
});

test("нет ресурса — заявка ждёт", function () {
  const setup = makeSetup(0);
  const truck = makeTruck(setup);

  setup.dispatcher.update(setup.world, [truck]);

  expect(truck.getState()).toBe("idle");
  expect(truck.getJob()).toBeNull();
  expect(setup.requests.size()).toBe(1);
});

test("полный рейс меняет состояния и освобождает грузовик", function () {
  const setup = makeSetup();
  const truck = makeTruck(setup);

  const done = runUntil(
    setup,
    [truck],
    () => deliveredAndIdle(setup, truck)
  );

  expect(done).toBe(true);
  expect(setup.source.getAmount("stone")).toBe(100 - 10);
});

test("занятый ресурс не уходит второму грузовику", function () {
  const setup = makeSetup(100, 5);
  const first = makeTruck(setup, 15, 15);
  const second = makeTruck(setup, 16, 16);

  setup.dispatcher.update(setup.world, [first, second]);

  expect(first.getJob()).not.toBeNull();
  expect(second.getJob()).toBeNull();
});

test("источник — ближайший склад с ресурсом", function () {
  const setup = makeSetup();
  const near = makeBuilding("warehouse", 24, 24);
  const far = makeBuilding("warehouse", 5, 5);
  setup.map.addBuilding(near);
  setup.map.addBuilding(far);
  setup.network.addWarehouse(near, new ResourceStore()).add("stone", 100);
  setup.network.addWarehouse(far, new ResourceStore()).add("stone", 100);

  const truck = makeTruck(setup, 22, 22);
  setup.dispatcher.update(setup.world, [truck]);

  expect(truck.getJob()).not.toBeNull();
  expect(truck.getJob()!.source).toBe(near);
});

test("путь к источнику не найден — работа не выдаётся", function () {
  const setup = makeSetup();
  const truck = makeTruck(setup);
  jest.spyOn(setup.map, "isFree").mockReturnValue(false);

  setup.dispatcher.update(setup.world, [truck]);

  expect(truck.getJob()).toBeNull();
  expect(setup.requests.next()!.getReserved()).toBe(0);
});

interface SupplySetup {
  map: WorldMap;
  network: WarehouseNetwork;
  requests: RequestQueue;
  mine: MineProduction;
  world: LogisticsWorld;
  dispatcher: Dispatcher;
  deliveries: number;
}

function makeSupplySetup(stock?: number, capacity?: number): SupplySetup {
  return buildSupplySetup(stockOr(stock, 10), amountOr(capacity, 50));
}

function buildSupplySetup(stock: number, capacity: number): SupplySetup {
  const map = new WorldMap();
  const network = new WarehouseNetwork();
  const receiver = makeBuilding("warehouse", 10, 10);
  map.addBuilding(receiver);
  network.addWarehouse(receiver, new ResourceStore(1000));

  const mineBuilding = makeBuilding("mine", 20, 20, "active");
  map.addBuilding(mineBuilding);
  const deposit = new Deposit("stone", 600, [new Point(20, 20)]);
  const mine = new MineProduction(mineBuilding, deposit, capacity);
  mine.getBuffer().add("stone", stock);

  const requests = new RequestQueue();
  const pathFinder = new PathFinder(map);
  const setup = {
    map,
    network,
    requests,
    mine,
    deliveries: 0,
  } as unknown as SupplySetup;

  setup.world = {
    getPathFinder: () => pathFinder,
    getWarehouses: () => network,
    getSupplies: () => [mine],
    findApproach: (building: Building) => approachFor(map, building),
    recordPath: () => undefined,
    settleDelivery: (truck: Truck) => {
      const cargo = truck.getCargo();

      if (!cargo) {
        return false;
      }

      setup.deliveries += 1;

      return network.getStore(receiver)!.add(cargo.type, cargo.amount);
    },
  };
  setup.dispatcher = new Dispatcher(requests, network);

  return setup;
}

test("произведённое без заявок едет на склад", function () {
  const setup = makeSupplySetup();
  const truck = makeTruck(setup, 15, 15);

  setup.dispatcher.update(setup.world, [truck]);

  expect(truck.getJob()).not.toBeNull();
  expect(truck.getJob()!.request).toBeNull();
  expect(truck.getJob()!.source).toBe(setup.mine.getBuilding());
  expect(truck.getJob()!.target).toBe(setup.network.getWarehouses()[0]);
});

test("произведённое под заявку едет получателю", function () {
  const setup = makeSupplySetup();
  const requester = makeBuilding("factory", 40, 40, "planned");
  setup.map.addBuilding(requester);
  const task = ConstructionTask.forBuild(definition("factory"), requester);
  setup.requests.ensure(task, "stone", 5, 5);

  const truck = makeTruck(setup, 15, 15);
  setup.dispatcher.update(setup.world, [truck]);

  expect(truck.getJob()!.request).not.toBeNull();
  expect(truck.getJob()!.target).toBe(requester);
});

test("все склады полны — ресурс ждёт", function () {
  const setup = makeSupplySetup(10, 50);
  const receiver = setup.network.getWarehouses()[0]!;
  setup.network.getStore(receiver)!.add("stone", 1000);

  const truck = makeTruck(setup, 15, 15);
  setup.dispatcher.update(setup.world, [truck]);

  expect(truck.getJob()).toBeNull();
  expect(truck.getState()).toBe("idle");
});

test("переполненный первый склад вытесняется вторым", function () {
  const setup = makeSupplySetup(10, 50);
  const first = setup.network.getWarehouses()[0]!;
  setup.network.getStore(first)!.add("stone", 1000);
  const second = makeBuilding("warehouse", 5, 5);
  setup.map.addBuilding(second);
  setup.network.addWarehouse(second, new ResourceStore(1000));

  const truck = makeTruck(setup, 15, 15);
  setup.dispatcher.update(setup.world, [truck]);

  expect(truck.getJob()!.target).toBe(second);
});

test("при равной ёмкости выбирается ближайший склад", function () {
  const setup = makeSupplySetup(10, 50);
  setup.network.getStore(setup.network.getWarehouses()[0]!)!.add("stone", 1000);
  const near = makeBuilding("warehouse", 24, 24);
  const far = makeBuilding("warehouse", 5, 5);
  setup.map.addBuilding(near);
  setup.map.addBuilding(far);
  setup.network.addWarehouse(near, new ResourceStore(1000));
  setup.network.addWarehouse(far, new ResourceStore(1000));

  const truck = makeTruck(setup, 22, 22);
  setup.dispatcher.update(setup.world, [truck]);

  expect(truck.getJob()!.target).toBe(near);
});

test("полный рейс из рудника довозит груз на склад", function () {
  const setup = makeSupplySetup();
  const truck = makeTruck(setup, 15, 15);

  const done = runUntil(setup, [truck], () => setup.deliveries === 1 && truck.getState() === "idle");

  expect(done).toBe(true);
  expect(setup.mine.getBuffer().getAmount("stone")).toBe(0);
});

test("путь к цели не найден — рейс прерывается, груз возвращается", function () {
  const setup = makeSupplySetup();
  const truck = makeTruck(setup, 15, 15);
  setup.dispatcher.update(setup.world, [truck]);
  const job = truck.getJob()!;
  truck.arriveAtPickup();
  truck.update(truck.loadMillis());
  truck.takeCargo("stone", 10);

  const approach = jest.spyOn(setup.world, "findApproach");
  approach.mockImplementation((building: Building) =>
    building === job.target ? null : approachFor(setup.map, building)
  );
  const dispatched = jest.spyOn(truck, "setDeliveryPath");

  setup.dispatcher.advance(truck, setup.world);

  expect(dispatched).not.toHaveBeenCalled();
  expect(truck.getJob()).toBeNull();
  expect(truck.getCargo()).toBeNull();
  expect(setup.mine.getBuffer().getAmount("stone")).toBe(10);
});

test("срыв рейса возвращает груз на источник", function () {
  const setup = makeSetup();
  const truck = makeTruck(setup);
  setup.dispatcher.update(setup.world, [truck]);
  const job = truck.getJob()!;
  setup.source.remove("stone", 5);
  truck.takeCargo("stone", 5);

  setup.dispatcher.abort(truck, job, setup.world);

  expect(truck.getJob()).toBeNull();
  expect(truck.getCargo()).toBeNull();
  expect(setup.source.getAmount("stone")).toBe(100);
});

test("из двух приёмников выбирается более свободный", function () {
  const setup = makeSupplySetup(10, 50);
  setup.network.getStore(setup.network.getWarehouses()[0]!)!.add("stone", 1000);
  const roomy = makeBuilding("warehouse", 5, 5);
  const cramped = makeBuilding("warehouse", 6, 6);
  setup.map.addBuilding(roomy);
  setup.map.addBuilding(cramped);
  setup.network.addWarehouse(roomy, new ResourceStore(2000));
  setup.network.addWarehouse(cramped, new ResourceStore(1001));

  const truck = makeTruck(setup, 15, 15);
  setup.dispatcher.update(setup.world, [truck]);

  expect(truck.getJob()!.target).toBe(roomy);
});

test("недостижимый склад не выбирается источником", function () {
  const setup = makeSetup();
  const island = makeBuilding("warehouse", 60, 60);
  setup.map.addBuilding(island);
  setup.network.addWarehouse(island, new ResourceStore(1000)).add("stone", 100);
  jest.spyOn(setup.world, "findApproach").mockReturnValue(null);

  const truck = makeTruck(setup);
  setup.dispatcher.update(setup.world, [truck]);

  expect(truck.getJob()).toBeNull();
});

test("путь к источнику не строится — резерв не ставится", function () {
  const setup = makeSetup();
  jest.spyOn(setup.world.getPathFinder(), "findPath").mockReturnValue(null);

  const truck = makeTruck(setup);
  setup.dispatcher.update(setup.world, [truck]);

  expect(truck.getJob()).toBeNull();
  expect(setup.requests.next()!.getReserved()).toBe(0);
});

test("заявка больше ёмкости закрывается несколькими рейсами", function () {
  const capacity = new Truck(new WorldMap(), new Point(1, 1)).getCapacity();
  const setup = makeSetup(capacity * 3, capacity * 2 + 5);
  const truck = makeTruck(setup);
  const target = setup.requests.next()!;

  const done = runUntil(
    setup,
    [truck],
    () => target.getDelivered() >= capacity * 2 + 5
  );

  expect(done).toBe(true);
  expect(target.getRemaining()).toBe(0);
  expect(setup.deliveries).toBeGreaterThanOrEqual(3);
});

test("за рейс уезжает не больше ёмкости, остаток остаётся в заявке", function () {
  const capacity = new Truck(new WorldMap(), new Point(1, 1)).getCapacity();
  const setup = makeSetup(capacity * 3, capacity + 10);
  const truck = makeTruck(setup);

  setup.dispatcher.update(setup.world, [truck]);

  expect(truck.getJob()!.amount).toBe(capacity);
  expect(setup.requests.next()!.getRemaining()).toBe(10);
});

function deliveredAndIdle(setup: Setup, truck: Truck): boolean {
  return setup.deliveries === 1 && truckIsIdle(truck);
}

function truckIsIdle(truck: Truck): boolean {
  return truck.getState() === "idle" && truck.getJob() === null;
}

function makeProducerSetup(stock?: number, capacity?: number): SupplySetup {
  return buildProducerSetup(stockOr(stock, 10), amountOr(capacity, 50));
}

function buildProducerSetup(stock: number, capacity: number): SupplySetup {
  const map = new WorldMap();
  const network = new WarehouseNetwork();
  const receiver = makeBuilding("warehouse", 10, 10);
  map.addBuilding(receiver);
  network.addWarehouse(receiver, new ResourceStore(1000));

  const factoryBuilding = makeBuilding("factory", 20, 20, "active");
  map.addBuilding(factoryBuilding);
  const factory = new FactoryProduction(factoryBuilding, {
    hasInputs: () => true,
    takeInputs: () => true,
    canSpawnUnit: () => true,
    spawnCellFor: () => null,
    spawnUnit: () => undefined,
    isPowered: () => true,
  }, new FactoryProgram(), capacity);
  factory.getBuffer().add("steel", stock);

  const requests = new RequestQueue();
  const pathFinder = new PathFinder(map);
  const setup = {
    map,
    network,
    requests,
    mine: factory,
    deliveries: 0,
  } as unknown as SupplySetup;

  setup.world = {
    getPathFinder: () => pathFinder,
    getWarehouses: () => network,
    getSupplies: () => [factory],
    findApproach: (building: Building) => approachFor(map, building),
    recordPath: () => undefined,
    settleDelivery: (truck: Truck) => {
      const cargo = truck.getCargo();

      if (!cargo) {
        return false;
      }

      setup.deliveries += 1;

      return network.getStore(receiver)!.add(cargo.type, cargo.amount);
    },
  };
  setup.dispatcher = new Dispatcher(requests, network);

  return setup;
}

test("предложение из буфера завода", function () {
  const setup = makeProducerSetup();
  const requester = makeBuilding("factory", 40, 40, "planned");
  setup.map.addBuilding(requester);
  const task = ConstructionTask.forBuild(definition("factory"), requester);
  setup.requests.ensure(task, "steel", 5, 5);

  const truck = makeTruck(setup, 15, 15);
  setup.dispatcher.update(setup.world, [truck]);

  expect(truck.getJob()).not.toBeNull();
  expect(truck.getJob()!.type).toBe("steel");
  expect(truck.getJob()!.target).toBe(requester);
});

test("заявок нет — выход завода на склад", function () {
  const setup = makeProducerSetup();
  const truck = makeTruck(setup, 15, 15);

  setup.dispatcher.update(setup.world, [truck]);

  expect(truck.getJob()).not.toBeNull();
  expect(truck.getJob()!.request).toBeNull();
  expect(truck.getJob()!.source).toBe(setup.mine.getBuilding());
});

test("буфер завода полон — не выдано", function () {
  const setup = makeProducerSetup(0, 50);
  setup.mine.getBuffer().add("steel", 50);
  setup.network.getStore(setup.network.getWarehouses()[0]!)!.add("stone", 1000);

  const truck = makeTruck(setup, 15, 15);
  setup.dispatcher.update(setup.world, [truck]);

  expect(truck.getJob()).toBeNull();
});

test("discard отменяет рейс без возврата груза", function () {
  const setup = makeSetup();
  const truck = makeTruck(setup);
  setup.dispatcher.update(setup.world, [truck]);
  setup.source.remove("stone", 5);
  truck.takeCargo("stone", 5);

  setup.dispatcher.discard(truck);

  expect(truck.getJob()).toBeNull();
  expect(truck.getCargo()).toBeNull();
  expect(setup.source.getAmount("stone")).toBe(100 - 5);
});

test("discard освобождает резерв заявки", function () {
  const setup = makeSetup(100, 10);
  const truck = makeTruck(setup);
  setup.dispatcher.update(setup.world, [truck]);

  const request = setup.requests.next()!;
  expect(request.getReserved()).toBe(10);

  setup.dispatcher.discard(truck);

  expect(request.getReserved()).toBe(0);
});

test("discard без рейса не падает", function () {
  const setup = makeSetup();
  const truck = makeTruck(setup);

  expect(() => setup.dispatcher.discard(truck)).not.toThrow();
  expect(truck.getJob()).toBeNull();
});

test("срыв рейса без груза просто освобождает грузовик", function () {
  const setup = makeSetup();
  const truck = makeTruck(setup);
  setup.dispatcher.update(setup.world, [truck]);
  const job = truck.getJob()!;

  setup.dispatcher.abort(truck, job, setup.world);

  expect(truck.getJob()).toBeNull();
  expect(setup.source.getAmount("stone")).toBe(100);
});
