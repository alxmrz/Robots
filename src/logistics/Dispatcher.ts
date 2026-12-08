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

  public constructor(requests: RequestQueue, warehouses: WarehouseNetwork) {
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

  public update(world: LogisticsWorld, trucks: Truck[]): void {
    trucks.forEach((truck) => this.advance(truck, world));
    trucks.filter((truck) => this.isFree(truck)).forEach((truck) => this.assign(truck, world));
  }

  public advance(truck: Truck, world: LogisticsWorld): void {
    this.handlers[truck.getState()](truck, world);
  }

  private isFree(truck: Truck): boolean {
    return truck.getState() === "idle" && truck.getJob() === null;
  }

  private assign(truck: Truck, world: LogisticsWorld): boolean {
    return this.assignDemand(truck, world) || this.assignSupply(truck, world);
  }

  private assignDemand(truck: Truck, world: LogisticsWorld): boolean {
    const plan = this.nextDemand(world, truck.getCapacity());

    return plan ? this.startDemand(truck, plan, world) : false;
  }

  private assignSupply(truck: Truck, world: LogisticsWorld): boolean {
    const plan = this.nextSupply(world, truck.getCapacity());

    return plan ? this.startSupply(truck, plan, world) : false;
  }

  private nextDemand(world: LogisticsWorld, capacity: number): DemandPlan | null {
    return this.firstDemand(this.requests.sortedRequests(), world, capacity);
  }

  private firstDemand(
    requests: LogisticsRequest[],
    world: LogisticsWorld,
    capacity: number
  ): DemandPlan | null {
    const [request, ...rest] = requests;

    return request ? this.demandOrRest(request, rest, world, capacity) : null;
  }

  private demandOrRest(
    request: LogisticsRequest,
    rest: LogisticsRequest[],
    world: LogisticsWorld,
    capacity: number
  ): DemandPlan | null {
    return this.planDemand(request, world, capacity) ?? this.firstDemand(rest, world, capacity);
  }

  private planDemand(
    request: LogisticsRequest,
    world: LogisticsWorld,
    capacity: number
  ): DemandPlan | null {
    const type = request.getResourceType();
    const source = this.nearestSource(world, request.getRequester(), type);

    return source ? this.demandFrom(request, source, capacity) : null;
  }

  private demandFrom(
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

  private nearestSource(world: LogisticsWorld, requester: Building, type: ResourceType): SourceCandidate | null {
    return this.nearest(
      world,
      this.warehouseSources().filter((source) => this.available(source, type) > 0),
      requester
    );
  }

  private warehouseSources(): SourceCandidate[] {
    return this.warehouses
      .getWarehouseEntries()
      .map(([building, store]) => ({ building, store }));
  }

  private nextSupply(world: LogisticsWorld, capacity: number): SupplyPlan | null {
    return this.firstSupply(world.getSupplies(), world, capacity);
  }

  private firstSupply(
    supplies: SupplySource[],
    world: LogisticsWorld,
    capacity: number
  ): SupplyPlan | null {
    const [supply, ...rest] = supplies;

    return supply ? this.supplyOrRest(supply, rest, world, capacity) : null;
  }

  private supplyOrRest(
    supply: SupplySource,
    rest: SupplySource[],
    world: LogisticsWorld,
    capacity: number
  ): SupplyPlan | null {
    return this.planSupply(supply, world, capacity) ?? this.firstSupply(rest, world, capacity);
  }

  private planSupply(
    supply: SupplySource,
    world: LogisticsWorld,
    capacity: number
  ): SupplyPlan | null {
    const source = { building: supply.getBuilding(), store: supply.getBuffer() };

    return this.firstSupplyType(supply.getSupplyTypes(), source, world, capacity);
  }

  private firstSupplyType(
    types: ResourceType[],
    source: SourceCandidate,
    world: LogisticsWorld,
    capacity: number
  ): SupplyPlan | null {
    const [type, ...rest] = types;

    return type ? this.typeOrRest(type, rest, source, world, capacity) : null;
  }

  private typeOrRest(
    type: ResourceType,
    rest: ResourceType[],
    source: SourceCandidate,
    world: LogisticsWorld,
    capacity: number
  ): SupplyPlan | null {
    return (
      this.planSupplyType(source, type, world, capacity) ??
      this.firstSupplyType(rest, source, world, capacity)
    );
  }

  private planSupplyType(
    source: SourceCandidate,
    type: ResourceType,
    world: LogisticsWorld,
    capacity: number
  ): SupplyPlan | null {
    const available = this.available(source, type);

    return available > 0 ? this.supplyFrom(source, type, available, capacity, world) : null;
  }

  private supplyFrom(
    source: SourceCandidate,
    type: ResourceType,
    available: number,
    capacity: number,
    world: LogisticsWorld
  ): SupplyPlan | null {
    const amount = Math.min(available, capacity);
    const request = this.pendingRequest(type);
    const target = request ? request.getRequester() : this.receiverFor(world, source, amount);

    return this.supplyPlan(source, type, amount, request, target);
  }

  private supplyPlan(
    source: SourceCandidate,
    type: ResourceType,
    amount: number,
    request: LogisticsRequest | null,
    target: Building | null
  ): SupplyPlan | null {
    return target ? { request, source, target, type, amount } : null;
  }

  private pendingRequest(type: ResourceType): LogisticsRequest | null {
    return this.requests
      .sortedRequests()
      .find((request) => request.getResourceType() === type && request.getRemaining() > 0) ?? null;
  }

  private receiverFor(world: LogisticsWorld, source: SourceCandidate, amount: number): Building | null {
    const candidates = this.warehouseSources().filter((candidate) =>
      candidate.store.canAdd(amount)
    );

    return this.bestReceiver(world, source.building, candidates);
  }

  private bestReceiver(
    world: LogisticsWorld,
    source: Building,
    candidates: SourceCandidate[]
  ): Building | null {
    const ranked = candidates
      .map((candidate) => ({
        candidate,
        free: candidate.store.getFree(),
        cost: this.travelCost(world, source, candidate.building),
      }))
      .sort((first, second) => this.compareReceivers(first, second));

    return this.firstBuilding(ranked);
  }

  private firstBuilding(ranked: { candidate: SourceCandidate }[]): Building | null {
    const [best] = ranked;

    return best ? best.candidate.building : null;
  }

  private compareReceivers(
    first: { free: number; cost: number },
    second: { free: number; cost: number }
  ): number {
    return first.free !== second.free ? second.free - first.free : first.cost - second.cost;
  }

  private nearest(
    world: LogisticsWorld,
    sources: SourceCandidate[],
    target: Building
  ): SourceCandidate | null {
    const ranked = sources
      .map((source) => ({ source, cost: this.travelCost(world, source.building, target) }))
      .sort((first, second) => first.cost - second.cost);

    return this.firstSource(ranked);
  }

  private firstSource(ranked: { source: SourceCandidate }[]): SourceCandidate | null {
    const [best] = ranked;

    return best ? best.source : null;
  }

  private travelCost(world: LogisticsWorld, from: Building, to: Building): number {
    const start = world.findApproach(from);
    const goal = world.findApproach(to);

    return this.costBetween(world, start, goal);
  }

  private costBetween(world: LogisticsWorld, start: Point | null, goal: Point | null): number {
    return this.hasBoth(start, goal) ? this.pathCost(world, start as Point, goal as Point) : Number.POSITIVE_INFINITY;
  }

  private hasBoth(start: Point | null, goal: Point | null): boolean {
    return start !== null && goal !== null;
  }

  private pathCost(world: LogisticsWorld, start: Point, goal: Point): number {
    const result = world.getPathFinder().findPath(start, goal);

    return result ? result.cost : Number.POSITIVE_INFINITY;
  }

  private available(source: SourceCandidate, type: ResourceType): number {
    return Math.max(0, source.store.getAmount(type) - this.reservedAmount(source.building, type));
  }

  private startDemand(truck: Truck, plan: DemandPlan, world: LogisticsWorld): boolean {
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

  private startSupply(truck: Truck, plan: SupplyPlan, world: LogisticsWorld): boolean {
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

  private startRoute(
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

  private pathTo(world: LogisticsWorld, from: Point, building: Building): Point[] | null {
    const approach = world.findApproach(building);

    return approach ? this.findPath(world, from, approach) : null;
  }

  private findPath(world: LogisticsWorld, from: Point, to: Point): Point[] | null {
    const result = world.getPathFinder().findPath(from, to);

    return result ? result.path : null;
  }

  private reserve(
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

  private reserveSource(source: Building, type: ResourceType, amount: number): void {
    this.setReserved(source, type, this.reservedAmount(source, type) + amount);
  }

  private releaseSource(source: Building, type: ResourceType, amount: number): void {
    this.setReserved(source, type, Math.max(0, this.reservedAmount(source, type) - amount));
  }

  private setReserved(source: Building, type: ResourceType, amount: number): void {
    const byType = this.reserved.get(source) ?? new Map<ResourceType, number>();

    byType.set(type, amount);
    this.reserved.set(source, byType);
  }

  private reservedAmount(source: Building, type: ResourceType): number {
    const byType = this.reserved.get(source);

    return byType ? this.amountFor(byType, type) : 0;
  }

  private amountFor(byType: ReservedByType, type: ResourceType): number {
    return byType.get(type) ?? 0;
  }

  private arriveAtPickup(truck: Truck): void {
    if (truck.hasArrived()) {
      truck.arriveAtPickup();
    }
  }

  private arriveAtDelivery(truck: Truck): void {
    if (truck.hasArrived()) {
      truck.arriveAtDelivery();
    }
  }

  private finishPickup(truck: Truck, world: LogisticsWorld): void {
    const job = truck.getJob();

    if (this.canFinishPickup(truck, job)) {
      this.pickupCargo(truck, job as TruckJob, world);
    }
  }

  private canFinishPickup(truck: Truck, job: TruckJob | null): boolean {
    return truck.isLoadingDone() && job !== null;
  }

  private pickupCargo(truck: Truck, job: TruckJob, world: LogisticsWorld): void {
    const taken = this.takeFromSource(job);

    this.loadCargo(truck, job, taken);
    this.routeToTarget(truck, job, world);
  }

  private takeFromSource(job: TruckJob): number {
    const store = this.sourceStore(job.source);
    const taken = Math.min(store.getAmount(job.type), job.amount);

    store.remove(job.type, taken);

    return taken;
  }

  /**
   * Запас источника, закреплённого за рейсом грузовика в `startRoute`;
   * к моменту разгрузки он всегда уже зарегистрирован.
   */
  private sourceStore(source: Building): ResourceStore {
    return this.sources.get(source) as ResourceStore;
  }

  private loadCargo(truck: Truck, job: TruckJob, taken: number): void {
    this.releaseSource(job.source, job.type, job.amount);

    if (job.request) {
      this.requests.release(job.request, job.amount - taken);
    }

    truck.takeCargo(job.type, taken);
  }

  private routeToTarget(truck: Truck, job: TruckJob, world: LogisticsWorld): void {
    const path = this.pathTo(world, truck.getPosition(), job.target);

    if (!path) {
      this.abort(truck, job, world);
      return;
    }

    world.recordPath(path);
    truck.setDeliveryPath(path);
  }

  public abort(truck: Truck, job: TruckJob, _world: LogisticsWorld): void {
    const cargo = truck.getCargo();

    if (cargo) {
      this.restoreCargo(job, cargo);
    }

    truck.clearJob();
  }

  private restoreCargo(job: TruckJob, cargo: TruckCargo): void {
    this.returnCargo(job, cargo);
    this.releaseRequest(job, cargo);
  }

  /**
   * Снимает рейс погибшего грузовика: заявка освобождается от его резерва, но
   * перевозимый груз не возвращается — он теряется вместе с юнитом.
   */
  public discard(truck: Truck): void {
    const job = truck.getJob();

    this.releaseReserved(truck, job);
    truck.clearJob();
  }

  private releaseReserved(truck: Truck, job: TruckJob | null): void {
    if (job) {
      this.releaseForJob(truck, job);
    }
  }

  private releaseForJob(truck: Truck, job: TruckJob): void {
    if (job.request) {
      this.requests.release(job.request, this.reservedFor(truck, job));
    }
  }

  private reservedFor(truck: Truck, job: TruckJob): number {
    const cargo = truck.getCargo();

    return cargo ? cargo.amount : job.amount;
  }

  private returnCargo(job: TruckJob, cargo: TruckCargo): void {
    this.sourceStore(job.source).add(cargo.type, cargo.amount);
  }

  private releaseRequest(job: TruckJob, cargo: TruckCargo): void {
    if (job.request) {
      this.requests.release(job.request, cargo.amount);
    }
  }

  private finishDelivery(truck: Truck, world: LogisticsWorld): void {
    if (this.delivered(truck, world)) {
      this.completeDelivery(truck);
    }
  }

  private delivered(truck: Truck, world: LogisticsWorld): boolean {
    return truck.isUnloadingDone() && world.settleDelivery(truck);
  }

  private completeDelivery(truck: Truck): void {
    truck.finishUnloading();
    truck.clearJob();
  }
}
