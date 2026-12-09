import gameConfig from "@app/config/gameConfig";
import Point from "@app/core/Point";
import PathFinder from "@app/pathfinding/PathFinder";
import Building from "@app/buildings/Building";
import BuildingRegistry from "@app/buildings/BuildingRegistry";
import BuildingPlacement from "@app/buildings/BuildingPlacement";
import MineProduction from "@app/buildings/MineProduction";
import ConstructionQueue from "@app/construction/ConstructionQueue";
import type ConstructionTask from "@app/construction/ConstructionTask";
import RoadPlanner from "@app/construction/RoadPlanner";
import PowerLinePlanner from "@app/construction/PowerLinePlanner";
import Planner from "@app/ai/Planner";
import PlannerPlacement from "@app/ai/PlannerPlacement";
import MiningNeed from "@app/ai/MiningNeed";
import EnergyNeed from "@app/ai/EnergyNeed";
import RefiningNeed from "@app/ai/RefiningNeed";
import StorageNeed from "@app/ai/StorageNeed";
import WorkforceNeed from "@app/ai/WorkforceNeed";
import RestorationNeed from "@app/ai/RestorationNeed";
import type { PlanningWorld } from "@app/ai/PlanningWorld";
import WarehouseNetwork from "@app/economy/WarehouseNetwork";
import type ResourceStore from "@app/economy/ResourceStore";
import { costTypes } from "@app/buildings/BuildingDefinition";
import type { BuildingCost } from "@app/buildings/BuildingDefinition";
import type { ResourceStoreInfo } from "@app/economy/ResourceStore";
import { RESOURCE_TYPES, type ResourceType } from "@app/economy/ResourceType";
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
import Deposit from "@app/world/Deposit";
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
import PowerLink from "@app/energy/PowerLink";
import type { PowerInfo, PowerLineZone, PowerLinkInfo } from "@app/energy/PowerInfo";
import type { PowerWorld } from "@app/energy/PowerNetwork";
import GodTools from "@app/god/GodTools";
import type { GodWorld } from "@app/god/GodWorld";
import type { GodInfo } from "@app/god/GodTool";

const UNIT_SPAWN_OFFSET = 3;
const ROAD_BUILDING_TYPE = "road";
const HEADQUARTERS_TYPE: BuildingType = "hq";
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

/** Итог команды «соединить»: успех или причина отказа. */
export type ConnectResult = "ok" | "not_node" | "too_far" | "linked" | "no_wire";

export default class GameWorld
  implements LogisticsWorld, ProductionWorld, PlanningWorld, GodWorld
{
  private map: WorldMap;

  private store: WarehouseNetwork;

  private registry: BuildingRegistry;

  private placement: BuildingPlacement;

  private queue: ConstructionQueue;

  private planner: Planner;

  private plannerPlacement: PlannerPlacement;

  private powerLinePlanner: PowerLinePlanner;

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

  private powerLinks: PowerLink[];

  private pendingRebuilds: BuildingType[];

  private god: GodTools;

  private defeat: boolean;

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
    this.powerLinks = [];
    this.pendingRebuilds = [];
    this.production = new ProductionManager(this);
    this.plannerPlacement = new PlannerPlacement(map, this.placement, this.registry);
    this.powerLinePlanner = new PowerLinePlanner(this.registry);
    this.planner = new Planner(this, [
      new RestorationNeed(this, this.plannerPlacement),
      new EnergyNeed(this, this.plannerPlacement),
      new MiningNeed(this, this.plannerPlacement),
      new RefiningNeed(this, this.plannerPlacement),
      new StorageNeed(this, this.plannerPlacement),
      new WorkforceNeed(this),
    ]);
    this.roadPlanner = new RoadPlanner(this.registry);
    this.god = new GodTools(this);
    this.defeat = false;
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

    this.god.update(elapsedMs);
    this.cleanupDestroyed();
    this.cleanupDestroyedUnits();
    this.detectDefeat();
    this.updatePlanner(elapsedMs);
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

  private updatePlanner(elapsedMs: number): void {
    if (!this.defeat) {
      this.planner.update(elapsedMs);
    }
  }

  /**
   * Поражение — терминальный флаг мира: он выставляется, как только в карте не
   * осталось штаба, и больше не снимается. Новые задачи после него не ставятся,
   * но существующие рейсы и производство продолжаются.
   */
  private detectDefeat(): void {
    if (this.canBeDefeated()) {
      this.defeat = true;
    }
  }

  private canBeDefeated(): boolean {
    return !this.defeat && !this.hasHeadquarters();
  }

  private hasHeadquarters(): boolean {
    return this.getBuildings().some((building) => building.getType() === HEADQUARTERS_TYPE);
  }

  public isDefeated(): boolean {
    return this.defeat;
  }

  /**
   * Убирает разрушенные здания из мира: снимает задачи и заявки, освобождает
   * клетки, забывает склад и производителя и запоминает тип для восстановления.
   * Штаб не отстраивается — режим поражения появится на этапе 8.
   */
  public cleanupDestroyed(): void {
    this.destroyedBuildings().forEach((building) => this.removeDestroyed(building));
  }

  private destroyedBuildings(): Building[] {
    return this.getBuildings().filter((building) => building.getState() === "destroyed");
  }

  private removeDestroyed(building: Building): void {
    this.removeBuildingEverywhere(building);
    this.rememberRebuild(building);
  }

  /**
   * Убирает здание из мира целиком: задачи и заявки, рейсы, связи питания,
   * клетки карты, склад, производитель и запись рудника. Тип здания здесь не
   * запоминается — решение об отстройке принимает вызывающий.
   */
  private removeBuildingEverywhere(building: Building): void {
    this.removeBuildingTasks(building);
    this.abortTrucksFor(building);
    this.removePowerLinksFor(building);
    this.map.removeBuilding(building);
    this.store.removeWarehouse(building);
    this.production.forget(building);
    this.removeMinesFor(building);
  }

  private removeMinesFor(building: Building): void {
    this.mines = this.mines.filter((mine) => mine.getBuilding() !== building);
  }

  private removePowerLinksFor(building: Building): void {
    this.powerLinks = this.powerLinks.filter((link) => !link.connects(building));
  }

  private abortTrucksFor(building: Building): void {
    this.trucks.forEach((truck) => this.abortTruckFor(truck, building));
  }

  private abortTruckFor(truck: Truck, building: Building): void {
    const job = truck.getJob();

    if (job) {
      this.abortTruckJob(truck, job, building);
    }
  }

  private abortTruckJob(truck: Truck, job: TruckJob, building: Building): void {
    if (job.target === building) {
      this.dispatcher.abort(truck, job, this);
    }
  }

  private removeBuildingTasks(building: Building): void {
    this.queue
      .list()
      .filter((task) => task.getBuilding() === building)
      .forEach((task) => this.removeTask(task));
    this.builders
      .filter((builder) => builder.getTask()?.getBuilding() === building)
      .forEach((builder) => builder.clearTask());
  }

  private removeTask(task: ConstructionTask): void {
    this.queue.remove(task);
    this.requests.removeFor(task);
  }

  private rememberRebuild(building: Building): void {
    if (building.getType() !== HEADQUARTERS_TYPE) {
      this.pendingRebuilds.push(building.getType());
    }
  }

  public takePendingRebuild(): BuildingType | null {
    return this.pendingRebuilds.shift() ?? null;
  }

  /**
   * Убирает погибших юнитов из мира: строитель возвращает задачу в очередь,
   * грузовик теряет рейс и груз, юнит исчезает из всех списков и рендера.
   */
  public cleanupDestroyedUnits(): void {
    this.units
      .filter((unit) => unit.isDestroyed())
      .forEach((unit) => this.removeDestroyedUnit(unit));
  }

  private removeDestroyedUnit(unit: Unit): void {
    this.releaseUnitWork(unit);
    this.units = this.units.filter((candidate) => candidate !== unit);
    this.builders = this.builders.filter((candidate) => candidate !== unit);
    this.trucks = this.trucks.filter((candidate) => candidate !== unit);
  }

  private releaseUnitWork(unit: Unit): void {
    if (unit instanceof Builder) {
      this.releaseBuilderTask(unit);
      return;
    }

    this.discardTruckJob(unit as Truck);
  }

  private releaseBuilderTask(builder: Builder): void {
    const task = builder.getTask();

    if (task) {
      this.queue.add(task);
      builder.clearTask();
    }
  }

  private discardTruckJob(truck: Truck): void {
    this.dispatcher.discard(truck);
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
    if (task.getKind() === "demolish") {
      this.completeDemolition(builder, task);
      return;
    }

    task.complete();
    this.map.applyBuildingPassage(task.getBuilding());
    this.requests.removeFor(task);
    this.trackWarehouse(task.getBuilding());
    builder.clearTask();
  }

  private completeDemolition(builder: Builder, task: ConstructionTask): void {
    this.demolishBuilding(task.getBuilding());
    builder.clearTask();
  }

  private demolishBuilding(building: Building): void {
    this.removeBuildingEverywhere(building);
  }

  private tickTrucks(elapsedMs: number): void {
    this.trucks.forEach((truck) => truck.update(elapsedMs));
  }

  public settleDelivery(truck: Truck): boolean {
    const job = truck.getJob();
    const cargo = truck.getCargo();

    return this.canSettle(job, cargo) ? this.settleJob(job as TruckJob, cargo as TruckCargo) : false;
  }

  private canSettle(job: TruckJob | null, cargo: TruckCargo | null): boolean {
    return job !== null && cargo !== null;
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
    const store = this.store.getStore(building);

    return store !== null && store.add(cargo.type, cargo.amount);
  }

  private addToAny(cargo: TruckCargo): boolean {
    return this.store
      .getWarehouses()
      .some((building) => this.addTo(building, cargo));
  }

  private resolveTaskFor(building: Building): ConstructionTask | null {
    return this.assignedTaskFor(building) ?? this.queuedTaskFor(building);
  }

  private assignedTaskFor(building: Building): ConstructionTask | null {
    return (
      this.builders
        .map((builder) => builder.getTask())
        .find((task) => task?.getBuilding() === building) ?? null
    );
  }

  private queuedTaskFor(building: Building): ConstructionTask | null {
    return this.queue.list().find((task) => task.getBuilding() === building) ?? null;
  }

  private trackWarehouse(building: Building): void {
    if (this.shouldTrack(building)) {
      this.store.addWarehouse(building);
    }
  }

  private shouldTrack(building: Building): boolean {
    return this.isWarehouse(building) && !this.store.hasStore(building);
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
    this.power.update(elapsedMs, this.powerWorld());
  }

  /**
   * Адаптер `PowerWorld`: сеть получает сырые связи для топологии, а мир и
   * сцена работают со снимком `PowerLinkInfo`.
   */
  private powerWorld(): PowerWorld {
    return {
      getBuildings: () => this.getBuildings(),
      takeFuel: (building) => this.takeFuel(building),
      getPowerLinks: () => this.powerLinks.slice(),
    };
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

  public getPowerLinks(): PowerLinkInfo[] {
    return this.power.getPowerLinks();
  }

  /**
   * Мгновенная команда «соединить»: проверяет узлы, дальность и повтор, затем
   * атомарно списывает провод со складов и добавляет связь. Задачи строителю не
   * создаются: связь не занимает клеток и не тикает.
   */
  public connectPower(first: Building, second: Building): ConnectResult {
    const rejection = this.linkRejection(first, second);

    return rejection ?? this.buyLink(first, second);
  }

  private buyLink(first: Building, second: Building): ConnectResult {
    if (!this.spendWire(second)) {
      return "no_wire";
    }

    this.powerLinks.push(new PowerLink(first, second));

    return "ok";
  }

  private linkRejection(first: Building, second: Building): ConnectResult | null {
    if (!this.areGridNodes(first, second)) {
      return "not_node";
    }

    return this.linkLengthRejection(new PowerLink(first, second));
  }

  private linkLengthRejection(link: PowerLink): ConnectResult | null {
    return this.isTooFar(link) ? "too_far" : this.existingLink(link);
  }

  private existingLink(link: PowerLink): ConnectResult | null {
    return this.powerLinkExists(link) ? "linked" : null;
  }

  private isTooFar(link: PowerLink): boolean {
    return link.getLengthTiles() > gameConfig.energy.powerLinkRangeTiles;
  }

  private areGridNodes(first: Building, second: Building): boolean {
    return first !== second && this.bothGridNodes(first, second);
  }

  private bothGridNodes(first: Building, second: Building): boolean {
    return this.isGridNode(first) && this.isGridNode(second);
  }

  private isGridNode(building: Building): boolean {
    return building.getState() !== "destroyed" && this.isGridPart(building);
  }

  private powerLinkExists(candidate: PowerLink): boolean {
    return this.powerLinks.some(
      (link) =>
        link.getFirst() === candidate.getFirst() && link.getSecond() === candidate.getSecond()
    );
  }

  private spendWire(near: Building): boolean {
    return this.takeInputs(near, gameConfig.energy.powerLinkCost);
  }

  public takeFuel(building: Building): boolean {
    return this.takeInputs(building, { fuel: gameConfig.energy.powerPlantFuelAmount });
  }

  public findApproach(building: Building): Point | null {
    return building.getCells().map((cell) => this.approachFor(cell)).find(isPoint) ?? null;
  }

  private approachFor(cell: Point): Point | null {
    return NEIGHBOR_OFFSETS.map(([dx, dy]) => new Point(cell.getX() + dx, cell.getY() + dy)).find(
      (point) => this.map.isPassable(point.getX(), point.getY())
    ) ?? null;
  }

  public getMap(): WorldMap {
    return this.map;
  }

  public depositUnder(building: Building): Deposit | null {
    return this.map.getDepositAt(building.getX(), building.getY());
  }

  public isCellFree(x: number, y: number): boolean {
    return this.map.isFree(x, y);
  }

  public buildingAt(x: number, y: number): Building | null {
    return this.map.getBuildingAt(x, y);
  }

  public depositAt(x: number, y: number): Deposit | null {
    return this.map.getDepositAt(x, y);
  }

  public inBounds(x: number, y: number): boolean {
    return this.map.isInBounds(x, y);
  }

  public planRoadTo(building: Building): void {
    this.roadPlanner.plan(this.map, this.queue, building);
  }

  public planPowerLinesTo(target: Building): boolean {
    return this.gridOrigins().some((from) => this.planLineFrom(from, target));
  }

  private planLineFrom(from: Building, target: Building): boolean {
    const before = this.queue.size();
    const cells = this.lineCellsFrom(from, target);

    this.connectChain(from, cells);

    return this.queue.size() > before;
  }

  private lineCellsFrom(from: Building, target: Building): Point[] {
    const origin = new Point(from.getX(), from.getY());

    return this.powerLinePlanner.plan(
      this.map,
      this.queue,
      origin,
      target,
      gameConfig.planner.powerPolesPerPlan
    );
  }

  /**
   * Связывает подряд идущие опоры: планировщик уже поставил здание на каждую
   * клетку трассы, поэтому здание под клеткой существует.
   */
  private connectChain(from: Building, cells: Point[]): void {
    cells.reduce<Building>((previous, cell) => {
      const pole = this.map.getBuildingAt(cell.getX(), cell.getY()) as Building;

      return this.linkPrevious(previous, pole);
    }, from);
  }

  private linkPrevious(previous: Building, pole: Building): Building {
    this.connectPower(previous, pole);

    return pole;
  }

  private gridOrigins(): Building[] {
    return this.map
      .getBuildings()
      .filter((building) => this.isGridSource(building) && this.hasFreeNeighbor(building));
  }

  private isGridSource(building: Building): boolean {
    return building.getState() === "active" && building.getDefinition().isEnergySource();
  }

  private isGridPart(building: Building): boolean {
    return building.getDefinition().isEnergySource() || building.getType() === "powerLine";
  }

  private hasFreeNeighbor(building: Building): boolean {
    return building
      .getCells()
      .some((cell) => NEIGHBOR_OFFSETS.some(([dx, dy]) => this.map.isFree(cell.getX() + dx, cell.getY() + dy)));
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

  public getDeposits(): Deposit[] {
    return this.map.getDeposits();
  }

  public getStorageTotal(type: ResourceType): number {
    return this.store.getTotal(type);
  }

  public getStorageFree(): number {
    return this.store.getStores().reduce((total, store) => total + store.getFree(), 0);
  }

  public getStorageCapacity(): number {
    return this.store.getStores().reduce((total, store) => total + store.getCapacity(), 0);
  }

  public getSettlementResources(): ResourceStoreSnapshot {
    const snapshot: ResourceStoreSnapshot = {};

    RESOURCE_TYPES.forEach((type) => {
      snapshot[type] = this.getStorageTotal(type);
    });

    return snapshot;
  }

  public getPopulation(): number {
    return this.getUnits().length;
  }

  public canAfford(cost: BuildingCost): boolean {
    return (Object.entries(cost) as [ResourceType, number][]).every(
      ([type, amount]) => this.getStorageTotal(type) >= amount
    );
  }

  public getPlacement(): BuildingPlacement {
    return this.placement;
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
    return this.aliveUnits();
  }

  public getUnitAt(x: number, y: number): Unit | null {
    return this.aliveUnits().find((unit) => unit.getPosition().equals(new Point(x, y))) ?? null;
  }

  private aliveUnits(): Unit[] {
    return this.units.filter((unit) => !unit.isDestroyed());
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

  public getFactoryProgram(building: Building): ProductionOrderKey[] {
    return this.production.getProgramKeys(building);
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
    return this.hasBothPoints(start, goal)
      ? this.routeCostFrom(start as Point, goal as Point)
      : Number.POSITIVE_INFINITY;
  }

  private hasBothPoints(start: Point | null, goal: Point | null): boolean {
    return start !== null && goal !== null;
  }

  private routeCostFrom(start: Point, goal: Point): number {
    const result = this.pathFinder.findPath(start, goal);

    return result ? result.cost : Number.POSITIVE_INFINITY;
  }

  public canSpawnUnit(): boolean {
    return this.aliveUnits().length < gameConfig.units.limit;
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

  public getPendingRequests(): number {
    return this.requests.list().filter((request) => request.getRemaining() > 0).length;
  }

  public getDispatcher(): Dispatcher {
    return this.dispatcher;
  }

  public getPower(): PowerNetwork {
    return this.power;
  }

  public damageBuilding(building: Building, amount: number): number {
    return building.damage(amount);
  }

  public damageUnit(unit: Unit, amount: number): number {
    return unit.damage(amount);
  }

  /**
   * Удаляет здание целиком через общий путь разрушения: клетки освобождаются,
   * задачи и заявки снимаются, тип ждёт восстановления, как при обычной гибели.
   */
  public applyDemolish(building: Building): void {
    building.damage(building.getHp());
    this.cleanupDestroyed();
    this.detectDefeat();
  }

  public addDeposit(target: Point, type: ResourceType): void {
    const deposit = new Deposit(type, gameConfig.world.newDepositAmount, [
      new Point(target.getX(), target.getY()),
    ]);

    this.map.addDeposit(deposit);
  }

  public getGodInfo(): GodInfo {
    return {
      meteorTargets: this.god.getMeteorTargets(),
      message: this.god.getMessage(),
      defeated: this.defeat,
    };
  }

  public getGodTools(): GodTools {
    return this.god;
  }
}

function isPoint(point: Point | null): point is Point {
  return point !== null;
}
