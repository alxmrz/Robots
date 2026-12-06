import type Point from "@app/core/Point";
import type PathFinder from "@app/pathfinding/PathFinder";
import type Building from "@app/buildings/Building";
import type { ResourceType } from "@app/economy/ResourceType";
import type ResourceStore from "@app/economy/ResourceStore";
import type WarehouseNetwork from "@app/economy/WarehouseNetwork";
import type RequestQueue from "@app/logistics/RequestQueue";
import type { LogisticsRequest } from "@app/logistics/RequestQueue";
import type Truck from "@app/units/Truck";
import type { TruckCargo, TruckJob, TruckState } from "@app/units/Truck";

/**
 * Буфер, который отдаёт ресурсы логистике: рудник, завод или преобразователь.
 *
 * У рудника один тип ресурса, у производителя — все, что реально лежат в буфере.
 */
export interface SupplySource {
  getBuilding(): Building;
  getBuffer(): ResourceStore;
  getSupplyTypes(): ResourceType[];
}

export interface LogisticsWorld {
  getPathFinder(): PathFinder;
  getWarehouses(): WarehouseNetwork;
  getSupplies(): SupplySource[];
  findApproach(building: Building): Point | null;
  settleDelivery(truck: Truck): boolean;
  recordPath(path: Point[]): void;
}

interface SourceCandidate {
  building: Building;
  store: ResourceStore;
}

interface DemandPlan {
  request: LogisticsRequest;
  source: SourceCandidate;
  amount: number;
}

interface SupplyPlan {
  request: LogisticsRequest | null;
  source: SourceCandidate;
  target: Building;
  type: ResourceType;
  amount: number;
}

type StateHandler = (truck: Truck, world: LogisticsWorld) => void;
type ReservedByType = Map<ResourceType, number>;

/**
 * Раздаёт рейсы свободным грузовикам и ведёт их по состояниям.
 *
 * Диспетчер знает только узкий контракт `LogisticsWorld`, поэтому не зависит
 * от `core/GameWorld` и тестируется на стабе. Резерв держится по источнику,
 * чтобы две заявки не утащили один и тот же ресурс. Сначала раздаётся спрос
 * (заявки со склада), затем предложение (буферы рудников и производителей).
 */
export default class Dispatcher {
  private requests: RequestQueue;

  private warehouses: WarehouseNetwork;

  private reserved: Map<Building, ReservedByType>;

  private sources: Map<Building, ResourceStore>;

  private handlers: Record<TruckState, StateHandler>;

  constructor(requests: RequestQueue, warehouses: WarehouseNetwork) {
    this.requests = requests;
    this.warehouses = warehouses;
    this.reserved = new Map<Building, ReservedByType>();
    this.sources = new Map<Building, ResourceStore>();
    this.handlers = {
      idle: () => undefined,
      to_pickup: (truck) => this.arriveAtPickup(truck),
      loading: (truck, world) => this.finishPickup(truck, world),
      to_delivery: (truck) => this.arriveAtDelivery(truck),
      unloading: (truck, world) => this.finishDelivery(truck, world),
    };
  }

  update(world: LogisticsWorld, trucks: Truck[]): void {
    trucks.forEach((truck) => this.advance(truck, world));
    trucks.filter((truck) => this.isFree(truck)).forEach((truck) => this.assign(truck, world));
  }

  advance(truck: Truck, world: LogisticsWorld): void {
    this.handlers[truck.getState()](truck, world);
  }

  isFree(truck: Truck): boolean {
    return truck.getState() === "idle" && truck.getJob() === null;
  }

  assign(truck: Truck, world: LogisticsWorld): boolean {
    return this.assignDemand(truck, world) || this.assignSupply(truck, world);
  }

  assignDemand(truck: Truck, world: LogisticsWorld): boolean {
    const plan = this.nextDemand(world, truck.getCapacity());

    return plan ? this.startDemand(truck, plan, world) : false;
  }

  assignSupply(truck: Truck, world: LogisticsWorld): boolean {
    const plan = this.nextSupply(world, truck.getCapacity());

    return plan ? this.startSupply(truck, plan, world) : false;
  }

  nextDemand(world: LogisticsWorld, capacity: number): DemandPlan | null {
    for (const request of this.requests.sortedRequests()) {
      const plan = this.planDemand(request, world, capacity);

      if (plan) {
        return plan;
      }
    }

    return null;
  }

  planDemand(
    request: LogisticsRequest,
    world: LogisticsWorld,
    capacity: number
  ): DemandPlan | null {
    const type = request.getResourceType();
    const source = this.nearestSource(world, request.getRequester(), type);

    return source ? this.demandFrom(request, source, capacity) : null;
  }

  demandFrom(
    request: LogisticsRequest,
    source: SourceCandidate,
    capacity: number
  ): DemandPlan | null {
    const amount = Math.min(
      request.getRemaining(),
      capacity,
      this.available(source, request.getResourceType())
    );

    return amount > 0 ? { request, source, amount } : null;
  }

  nearestSource(world: LogisticsWorld, requester: Building, type: ResourceType): SourceCandidate | null {
    return this.nearest(
      world,
      this.warehouseSources().filter((source) => this.available(source, type) > 0),
      requester
    );
  }

  warehouseSources(): SourceCandidate[] {
    return this.warehouses
      .getWarehouseEntries()
      .map(([building, store]) => ({ building, store }));
  }

  nextSupply(world: LogisticsWorld, capacity: number): SupplyPlan | null {
    for (const source of world.getSupplies()) {
      const plan = this.planSupply(source, world, capacity);

      if (plan) {
        return plan;
      }
    }

    return null;
  }

  planSupply(
    supply: SupplySource,
    world: LogisticsWorld,
    capacity: number
  ): SupplyPlan | null {
    const source = { building: supply.getBuilding(), store: supply.getBuffer() };

    for (const type of supply.getSupplyTypes()) {
      const plan = this.planSupplyType(source, type, world, capacity);

      if (plan) {
        return plan;
      }
    }

    return null;
  }

  planSupplyType(
    source: SourceCandidate,
    type: ResourceType,
    world: LogisticsWorld,
    capacity: number
  ): SupplyPlan | null {
    const available = this.available(source, type);

    return available > 0 ? this.supplyFrom(source, type, available, capacity, world) : null;
  }

  supplyFrom(
    source: SourceCandidate,
    type: ResourceType,
    available: number,
    capacity: number,
    world: LogisticsWorld
  ): SupplyPlan | null {
    const amount = Math.min(available, capacity);
    const request = this.pendingRequest(type);
    const target = request ? request.getRequester() : this.receiverFor(world, source, amount);

    return target ? { request, source, target, type, amount } : null;
  }

  pendingRequest(type: ResourceType): LogisticsRequest | null {
    return this.requests
      .sortedRequests()
      .find((request) => request.getResourceType() === type && request.getRemaining() > 0) ?? null;
  }

  receiverFor(world: LogisticsWorld, source: SourceCandidate, amount: number): Building | null {
    const candidates = this.warehouseSources().filter((candidate) =>
      candidate.store.canAdd(amount)
    );

    return this.bestReceiver(world, source.building, candidates);
  }

  bestReceiver(
    world: LogisticsWorld,
    source: Building,
    candidates: SourceCandidate[]
  ): Building | null {
    return (
      candidates
        .map((candidate) => ({
          candidate,
          free: candidate.store.getFree(),
          cost: this.travelCost(world, source, candidate.building),
        }))
        .sort((first, second) => this.compareReceivers(first, second))[0]?.candidate.building ??
      null
    );
  }

  compareReceivers(
    first: { free: number; cost: number },
    second: { free: number; cost: number }
  ): number {
    return first.free !== second.free ? second.free - first.free : first.cost - second.cost;
  }

  nearest(
    world: LogisticsWorld,
    sources: SourceCandidate[],
    target: Building
  ): SourceCandidate | null {
    return (
      sources
        .map((source) => ({ source, cost: this.travelCost(world, source.building, target) }))
        .sort((first, second) => first.cost - second.cost)[0]?.source ?? null
    );
  }

  travelCost(world: LogisticsWorld, from: Building, to: Building): number {
    const start = world.findApproach(from);
    const goal = world.findApproach(to);

    return start && goal ? this.pathCost(world, start, goal) : Number.POSITIVE_INFINITY;
  }

  pathCost(world: LogisticsWorld, start: Point, goal: Point): number {
    return world.getPathFinder().findPath(start, goal)?.cost ?? Number.POSITIVE_INFINITY;
  }

  available(source: SourceCandidate, type: ResourceType): number {
    return Math.max(0, source.store.getAmount(type) - this.reservedAmount(source.building, type));
  }

  startDemand(truck: Truck, plan: DemandPlan, world: LogisticsWorld): boolean {
    return this.startRoute(
      truck,
      {
        request: plan.request,
        type: plan.request.getResourceType(),
        source: plan.source.building,
        target: plan.request.getRequester(),
        amount: plan.amount,
      },
      plan.source,
      world
    );
  }

  startSupply(truck: Truck, plan: SupplyPlan, world: LogisticsWorld): boolean {
    return this.startRoute(
      truck,
      {
        request: plan.request,
        type: plan.type,
        source: plan.source.building,
        target: plan.target,
        amount: plan.amount,
      },
      plan.source,
      world
    );
  }

  startRoute(
    truck: Truck,
    job: TruckJob,
    source: SourceCandidate,
    world: LogisticsWorld
  ): boolean {
    const path = this.pathTo(world, truck.getPosition(), job.source);

    if (!path) {
      return false;
    }

    this.sources.set(job.source, source.store);
    this.reserve(job.request, job.source, job.type, job.amount);
    truck.assignJob(job);
    truck.setPickupPath(path);
    world.recordPath(path);

    return true;
  }

  pathTo(world: LogisticsWorld, from: Point, building: Building): Point[] | null {
    const approach = world.findApproach(building);

    return approach ? this.findPath(world, from, approach) : null;
  }

  findPath(world: LogisticsWorld, from: Point, to: Point): Point[] | null {
    return world.getPathFinder().findPath(from, to)?.path ?? null;
  }

  reserve(
    request: LogisticsRequest | null,
    source: Building,
    type: ResourceType,
    amount: number
  ): void {
    this.reserveSource(source, type, amount);

    if (request) {
      this.requests.reserve(request, amount);
    }
  }

  reserveSource(source: Building, type: ResourceType, amount: number): void {
    this.setReserved(source, type, this.reservedAmount(source, type) + amount);
  }

  releaseSource(source: Building, type: ResourceType, amount: number): void {
    this.setReserved(source, type, Math.max(0, this.reservedAmount(source, type) - amount));
  }

  setReserved(source: Building, type: ResourceType, amount: number): void {
    const byType = this.reserved.get(source) ?? new Map<ResourceType, number>();

    byType.set(type, amount);
    this.reserved.set(source, byType);
  }

  reservedAmount(source: Building, type: ResourceType): number {
    return this.reserved.get(source)?.get(type) ?? 0;
  }

  arriveAtPickup(truck: Truck): void {
    if (truck.hasArrived()) {
      truck.arriveAtPickup();
    }
  }

  arriveAtDelivery(truck: Truck): void {
    if (truck.hasArrived()) {
      truck.arriveAtDelivery();
    }
  }

  finishPickup(truck: Truck, world: LogisticsWorld): void {
    if (!truck.isLoadingDone()) {
      return;
    }

    const job = truck.getJob()!;
    const taken = this.takeFromSource(job);

    this.loadCargo(truck, job, taken);
    this.routeToTarget(truck, job, world);
  }

  takeFromSource(job: TruckJob): number {
    const store = this.sourceStore(job.source);
    const taken = Math.min(store.getAmount(job.type), job.amount);

    store.remove(job.type, taken);

    return taken;
  }

  sourceStore(source: Building): ResourceStore {
    return this.sources.get(source)!;
  }

  loadCargo(truck: Truck, job: TruckJob, taken: number): void {
    this.releaseSource(job.source, job.type, job.amount);

    if (job.request) {
      this.requests.release(job.request, job.amount - taken);
    }

    truck.takeCargo(job.type, taken);
  }

  routeToTarget(truck: Truck, job: TruckJob, world: LogisticsWorld): void {
    const path = this.pathTo(world, truck.getPosition(), job.target);

    if (!path) {
      this.abort(truck, job, world);
      return;
    }

    world.recordPath(path);
    truck.setDeliveryPath(path);
  }

  abort(truck: Truck, job: TruckJob, world: LogisticsWorld): void {
    const cargo = truck.getCargo()!;

    this.returnCargo(job, cargo);
    this.releaseRequest(job, cargo);
    truck.clearJob();
  }

  returnCargo(job: TruckJob, cargo: TruckCargo): void {
    this.sourceStore(job.source).add(cargo.type, cargo.amount);
  }

  releaseRequest(job: TruckJob, cargo: TruckCargo): void {
    if (job.request) {
      this.requests.release(job.request, cargo.amount);
    }
  }

  finishDelivery(truck: Truck, world: LogisticsWorld): void {
    if (!truck.isUnloadingDone() || !world.settleDelivery(truck)) {
      return;
    }

    truck.finishUnloading();
    truck.clearJob();
  }
}
