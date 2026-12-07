import gameConfig from "@app/config/gameConfig";
import Point from "@app/core/Point";
import PathFinder from "@app/pathfinding/PathFinder";
import Building from "@app/buildings/Building";
import BuildingRegistry from "@app/buildings/BuildingRegistry";
import BuildingPlacement from "@app/buildings/BuildingPlacement";
import MineProduction from "@app/buildings/MineProduction";
import ConstructionQueue from "@app/construction/ConstructionQueue";
import DebugDirector from "@app/construction/DebugDirector";
import type ConstructionTask from "@app/construction/ConstructionTask";
import RoadPlanner from "@app/construction/RoadPlanner";
import WarehouseNetwork from "@app/economy/WarehouseNetwork";
import type ResourceStore from "@app/economy/ResourceStore";
import { costTypes } from "@app/buildings/BuildingDefinition";
import type { ResourceStoreInfo } from "@app/economy/ResourceStore";
import type Unit from "@app/units/Unit";
import Builder from "@app/units/Builder";
import Truck from "@app/units/Truck";
import type { TruckCargo, TruckJob } from "@app/units/Truck";
import RequestQueue from "@app/logistics/RequestQueue";
import type { LogisticsRequest } from "@app/logistics/RequestQueue";
import Dispatcher from "@app/logistics/Dispatcher";
import type { LogisticsWorld } from "@app/logistics/Dispatcher";
import type { BuildingType } from "@app/buildings/BuildingType";
import type WorldMap from "@app/world/WorldMap";
import ProductionManager from "@app/production/ProductionManager";
import type { ProductionWorld } from "@app/production/Producer";
import type { ProductionOrderKey } from "@app/production/ProductionOrder";
import type { ProductionInfo } from "@app/production/ProductionOrder";
import StorePicker from "@app/economy/StorePicker";
import type { CostFn } from "@app/economy/StorePicker";
import type { ResourceStoreSnapshot } from "@app/economy/ResourceStore";
import type { UnitType } from "@app/units/Unit";
import type { SupplySource } from "@app/logistics/Dispatcher";
import PowerNetwork from "@app/energy/PowerNetwork";
import type { PowerInfo, PowerLineZone } from "@app/energy/PowerInfo";
import type { PowerWorld } from "@app/energy/PowerNetwork";

const UNIT_SPAWN_OFFSET = 3;
const ROAD_BUILDING_TYPE = "road";
const NEIGHBOR_OFFSETS: [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export interface PathTrace {
  cells: Point[];
  roadFlags: boolean[];
}

export default class GameWorld implements LogisticsWorld, ProductionWorld, PowerWorld {
  private map: WorldMap;

  private store: WarehouseNetwork;

  private registry: BuildingRegistry;

  private placement: BuildingPlacement;

  private queue: ConstructionQueue;

  private director: DebugDirector;

  private roadPlanner: RoadPlanner;

  private pathFinder: PathFinder;

  private builders: Builder[];

  private units: Unit[];

  private mines: MineProduction[];

  private requests: RequestQueue;

  private dispatcher: Dispatcher;

  private trucks: Truck[];

  private lastPath: PathTrace | null;

  private production: ProductionManager;

  private storePicker: StorePicker;

  private power: PowerNetwork;

  public constructor(map: WorldMap) {
    this.map = map;
    this.store = new WarehouseNetwork();
    this.registry = new BuildingRegistry();
    this.placement = new BuildingPlacement(map);
    this.queue = new ConstructionQueue();
    this.pathFinder = new PathFinder(map);
    this.builders = [];
    this.units = [];
    this.mines = [];
    this.trucks = [];
    this.lastPath = null;
    this.requests = new RequestQueue();
    this.dispatcher = new Dispatcher(this.requests, this.store);
    this.storePicker = new StorePicker();
    this.power = new PowerNetwork();
    this.production = new ProductionManager(this);
    this.director = new DebugDirector(this.queue, map, this.placement, this.registry, this);
    this.roadPlanner = new RoadPlanner(this.registry);
    this.createStartScene();
  }

  private createStartScene(): void {
    this.placeStartingBuildings();
    this.seedStore();
    this.spawnStartingUnits();
  }

  private seedStore(): void {
    this.store.getStores().forEach((store) => this.seedStoreWithStarting(store));
  }

  private seedStoreWithStarting(store: ResourceStore): void {
    store.add("stone", gameConfig.resources.starting.stone);
    store.add("steel", gameConfig.resources.starting.steel);
    store.add("wire", gameConfig.resources.starting.wire);
    store.add("fuel", gameConfig.resources.starting.fuel);
  }

  private placeStartingBuildings(): void {
    const hqOrigin = this.startOrigin("hq");

    this.addActiveBuilding("hq", hqOrigin);
    this.addActiveBuilding(
      "warehouse",
      new Point(hqOrigin.getX() + this.registry.get("hq").getWidth(), hqOrigin.getY())
    );
  }

  private startOrigin(type: BuildingType): Point {
    const zone = this.map.getStartZoneBounds();
    const definition = this.registry.get(type);
    const x = zone.x + Math.floor((zone.width - definition.getWidth()) / 2);
    const y = zone.y + Math.floor((zone.height - definition.getHeight()) / 2);

    return new Point(x, y);
  }

  public addActiveBuilding(type: BuildingType, origin: Point): Building {
    const building = new Building(
      this.registry.get(type),
      origin.getX(),
      origin.getY(),
      "active"
    );
    this.map.addBuilding(building);
    this.trackWarehouse(building);

    return building;
  }

  private spawnStartingUnits(): void {
    const hqOrigin = this.startOrigin("hq");
    const spot = new Point(hqOrigin.getX(), hqOrigin.getY() + UNIT_SPAWN_OFFSET);

    this.spawnBuilders(spot);
    this.spawnTrucks(spot);
  }

  private spawnBuilders(spot: Point): void {
    for (let index = 0; index < gameConfig.units.starting.builder; index += 1) {
      const builder = new Builder(this.map, spot);
      this.builders.push(builder);
      this.units.push(builder);
    }
  }

  private spawnTrucks(spot: Point): void {
    for (let index = 0; index < gameConfig.units.starting.truck; index += 1) {
      const truck = new Truck(this.map, spot);
      this.trucks.push(truck);
      this.units.push(truck);
    }
  }

  public update(elapsedMs: number): void {
    if (elapsedMs <= 0) {
      return;
    }

    this.director.update(elapsedMs);
    this.syncRequests();
    this.dispatcher.update(this, this.trucks);
    this.tickTrucks(elapsedMs);
    this.dispatchTasks();
    this.tickBuilders(elapsedMs);
    this.tickPower(elapsedMs);
    this.syncMines();
    this.tickMines(elapsedMs);
    this.tickProduction(elapsedMs);
  }

  public syncRequests(): void {
    this.queue.list().forEach((task) => this.ensureTaskRequests(task));
  }

  private ensureTaskRequests(task: ConstructionTask): void {
    costTypes(task.getCost()).forEach((type) => {
      const remaining = task.getRemaining(type);

      if (remaining > 0) {
        this.requests.ensure(task, type, remaining, task.getPriority());
      }
    });
  }

  public dispatchTasks(): void {
    this.freeBuilders().forEach((builder) => this.dispatchTo(builder));
  }

  private freeBuilders(): Builder[] {
    return this.builders.filter((builder) => !builder.isBusy());
  }

  private dispatchTo(builder: Builder): void {
    const task = this.queue.nextReady();

    if (task) {
      this.tryDispatch(builder, task);
    }
  }

  private tryDispatch(builder: Builder, task: ConstructionTask): void {
    const approach = this.findApproach(task.getBuilding());

    if (!approach) {
      this.returnTask(task);
      return;
    }

    this.dispatchPath(builder, task, approach);
  }

  private dispatchPath(builder: Builder, task: ConstructionTask, approach: Point): void {
    const path = this.pathFinder.findPath(builder.getPosition(), approach);

    if (!path) {
      this.returnTask(task);
      return;
    }

    this.recordPath(path.path);
    this.startTask(builder, task, path.path);
  }

  private startTask(builder: Builder, task: ConstructionTask, path: Point[]): void {
    builder.assignTask(task);
    builder.setPath(path);
  }

  private returnTask(task: ConstructionTask): void {
    this.queue.add(task);
  }

  public tickBuilders(elapsedMs: number): void {
    this.builders.forEach((builder) => this.tickBuilder(builder, elapsedMs));
  }

  private tickBuilder(builder: Builder, elapsedMs: number): void {
    const task = builder.getTask();

    if (!task) {
      builder.update(elapsedMs);
      return;
    }

    this.advanceTask(builder, task, elapsedMs);
  }

  private advanceTask(builder: Builder, task: ConstructionTask, elapsedMs: number): void {
    if (!builder.hasArrived()) {
      builder.update(elapsedMs);
      return;
    }

    this.workOnTask(builder, task, elapsedMs);
  }

  public workOnTask(builder: Builder, task: ConstructionTask, elapsedMs: number): void {
    builder.startWork();
    this.markUnderConstruction(task);
    task.addProgress(elapsedMs);

    if (task.isComplete()) {
      this.completeTask(builder, task);
    }
  }

  private markUnderConstruction(task: ConstructionTask): void {
    if (task.getKind() === "build") {
      task.getBuilding().setState("under_construction");
    }
  }

  private completeTask(builder: Builder, task: ConstructionTask): void {
    task.complete();
    this.map.applyBuildingPassage(task.getBuilding());
    this.requests.removeFor(task);
    this.trackWarehouse(task.getBuilding());
    builder.clearTask();
  }

  private tickTrucks(elapsedMs: number): void {
    this.trucks.forEach((truck) => truck.update(elapsedMs));
  }

  public settleDelivery(truck: Truck): boolean {
    const job = truck.getJob();
    const cargo = truck.getCargo();

    return job && cargo ? this.settleJob(job, cargo) : false;
  }

  private settleJob(job: TruckJob, cargo: TruckCargo): boolean {
    return job.request ? this.deliverToTask(job, cargo, job.request) : this.deliverToStore(job, cargo);
  }

  private deliverToTask(job: TruckJob, cargo: TruckCargo, request: LogisticsRequest): boolean {
    const task = this.resolveTaskFor(job.target);

    if (!task) {
      return false;
    }

    const accepted = task.deliver(cargo.type, cargo.amount);

    this.settleRequest(request, accepted);

    return accepted > 0;
  }

  private settleRequest(request: LogisticsRequest, accepted: number): void {
    request.deliver(accepted);

    if (request.getRemaining() === 0) {
      this.requests.remove(request);
    }
  }

  private deliverToStore(job: TruckJob, cargo: TruckCargo): boolean {
    return this.addTo(job.target, cargo) || this.addToAny(cargo);
  }

  private addTo(building: Building, cargo: TruckCargo): boolean {
    return this.store.getStore(building)?.add(cargo.type, cargo.amount) ?? false;
  }

  private addToAny(cargo: TruckCargo): boolean {
    return this.store
      .getWarehouses()
      .some((building) => this.addTo(building, cargo));
  }

  private resolveTaskFor(building: Building): ConstructionTask | null {
    const assigned = this.builders
      .map((builder) => builder.getTask())
      .find((task) => task?.getBuilding() === building);

    return assigned ?? this.queue.list().find((task) => task.getBuilding() === building) ?? null;
  }

  private trackWarehouse(building: Building): void {
    if (this.isWarehouse(building) && !this.store.hasStore(building)) {
      this.store.addWarehouse(building);
    }
  }

  private isWarehouse(building: Building): boolean {
    return building.getType() === "warehouse";
  }

  public syncMines(): void {
    this.map
      .getBuildings()
      .filter((building) => building.getType() === "mine")
      .filter((building) => building.getState() === "active")
      .forEach((building) => this.trackMine(building));
  }

  private trackMine(building: Building): void {
    if (!this.isMineTracked(building)) {
      this.trackDeposit(building);
    }
  }

  private trackDeposit(building: Building): void {
    const deposit = this.map.getDepositAt(building.getX(), building.getY());

    if (deposit) {
      this.mines.push(new MineProduction(building, deposit));
    }
  }

  private isMineTracked(building: Building): boolean {
    return this.mines.some((mine) => mine.getBuilding() === building);
  }

  public tickMines(elapsedMs: number): void {
    this.mines.forEach((mine) => mine.update(elapsedMs, this.isPowered(mine.getBuilding())));
  }

  public tickPower(elapsedMs: number): void {
    this.power.update(elapsedMs, this);
  }

  public isPowered(building: Building): boolean {
    return this.power.isPowered(building);
  }

  public getPowerInfo(): PowerInfo {
    return this.power.getInfo();
  }

  public getLineZones(): PowerLineZone[] {
    return this.power.getLineZones();
  }

  public takeFuel(building: Building): boolean {
    return this.takeInputs(building, { fuel: gameConfig.energy.powerPlantFuelAmount });
  }

  public findApproach(building: Building): Point | null {
    const cells = building.getCells();

    for (const cell of cells) {
      const approach = this.approachFor(cell);
      if (approach) {
        return approach;
      }
    }

    return null;
  }

  private approachFor(cell: Point): Point | null {
    for (const [dx, dy] of NEIGHBOR_OFFSETS) {
      const x = cell.getX() + dx;
      const y = cell.getY() + dy;
      if (this.map.isPassable(x, y)) {
        return new Point(x, y);
      }
    }

    return null;
  }

  public getMap(): WorldMap {
    return this.map;
  }

  public planRoadTo(building: Building): void {
    this.roadPlanner.plan(this.map, this.queue, building);
  }

  public recordPath(path: Point[]): void {
    this.lastPath = {
      cells: path.map((cell) => new Point(cell.getX(), cell.getY())),
      roadFlags: path.map((cell) => this.isRoadCell(cell)),
    };
  }

  private isRoadCell(cell: Point): boolean {
    const building = this.map.getBuildingAt(cell.getX(), cell.getY());

    return building !== null && building.getType() === ROAD_BUILDING_TYPE;
  }

  public getLastPath(): PathTrace | null {
    return this.lastPath;
  }

  public getPathFinder(): PathFinder {
    return this.pathFinder;
  }

  public getStore(): WarehouseNetwork {
    return this.store;
  }

  public getWarehouses(): WarehouseNetwork {
    return this.store;
  }

  public getStoreInfo(building: Building): ResourceStoreInfo | null {
    return this.store.getStoreInfo(building);
  }

  public getQueue(): ConstructionQueue {
    return this.queue;
  }

  public getRegistry(): BuildingRegistry {
    return this.registry;
  }

  public getBuildings(): Building[] {
    return this.map.getBuildings();
  }

  public getUnits(): Unit[] {
    return this.units.slice();
  }

  public getUnitAt(x: number, y: number): Unit | null {
    return this.units.find((unit) => unit.getPosition().equals(new Point(x, y))) ?? null;
  }

  public getBuilders(): Builder[] {
    return this.builders.slice();
  }

  public syncProduction(): void {
    this.production.syncActive(this.map.getBuildings());
  }

  private tickProduction(elapsedMs: number): void {
    this.syncProduction();
    this.production.update(elapsedMs);
  }

  public addProductionOrder(building: Building, key: ProductionOrderKey): boolean {
    return this.production.addOrder(building, key);
  }

  public getProductionInfo(building: Building): ProductionInfo | null {
    return this.production.getInfo(building);
  }

  public getSupplies(): SupplySource[] {
    return [...this.mines, ...this.production.getSupplies()];
  }

  public hasInputs(inputs: ResourceStoreSnapshot): boolean {
    return this.store.canTake(inputs);
  }

  public takeInputs(building: Building, inputs: ResourceStoreSnapshot): boolean {
    const plan = this.storePicker.plan(this.store, inputs, this.travelCost(), building);

    if (!plan) {
      return false;
    }

    this.storePicker.apply(this.store, plan);

    return true;
  }

  private travelCost(): CostFn {
    return (from, to) => this.pathCostBetween(from, to);
  }

  private pathCostBetween(from: Building, to: Building): number {
    return this.routeCost(this.findApproach(from), this.findApproach(to));
  }

  public routeCost(start: Point | null, goal: Point | null): number {
    return start && goal ? this.routeCostFrom(start, goal) : Number.POSITIVE_INFINITY;
  }

  private routeCostFrom(start: Point, goal: Point): number {
    return this.pathFinder.findPath(start, goal)?.cost ?? Number.POSITIVE_INFINITY;
  }

  public canSpawnUnit(): boolean {
    return this.aliveUnits().length < gameConfig.units.limit;
  }

  private aliveUnits(): Unit[] {
    return this.units.filter((unit) => !unit.isDestroyed());
  }

  public spawnCellFor(building: Building): Point | null {
    return this.findApproach(building);
  }

  public spawnUnit(type: UnitType, cell: Point): void {
    if (type === "truck") {
      this.addTruck(cell);
      return;
    }

    this.addBuilder(cell);
  }

  private addBuilder(cell: Point): void {
    const builder = new Builder(this.map, cell);
    this.builders.push(builder);
    this.units.push(builder);
  }

  private addTruck(cell: Point): void {
    const truck = new Truck(this.map, cell);
    this.trucks.push(truck);
    this.units.push(truck);
  }

  public getMines(): MineProduction[] {
    return this.mines.slice();
  }

  public getTrucks(): Truck[] {
    return this.trucks.slice();
  }

  public getRequests(): RequestQueue {
    return this.requests;
  }

  public getDispatcher(): Dispatcher {
    return this.dispatcher;
  }

  public getPower(): PowerNetwork {
    return this.power;
  }
}
