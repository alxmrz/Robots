import gameConfig from "@app/config/gameConfig";
import Point from "@app/core/Point";
import PathFinder from "@app/pathfinding/PathFinder";
import Building from "@app/buildings/Building";
import BuildingRegistry from "@app/buildings/BuildingRegistry";
import BuildingPlacement from "@app/buildings/BuildingPlacement";
import MineProduction from "@app/buildings/MineProduction";
import ConstructionQueue from "@app/construction/ConstructionQueue";
import DebugDirector from "@app/construction/DebugDirector";
import ConstructionTask from "@app/construction/ConstructionTask";
import WarehouseNetwork from "@app/economy/WarehouseNetwork";
import type { ResourceStoreInfo } from "@app/economy/ResourceStore";
import Unit from "@app/units/Unit";
import Builder from "@app/units/Builder";
import type { BuildingType } from "@app/buildings/BuildingType";
import type WorldMap from "@app/world/WorldMap";

const UNIT_SPAWN_OFFSET = 3;
const NEIGHBOR_OFFSETS: [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export default class GameWorld {
  private map: WorldMap;

  private store: WarehouseNetwork;

  private registry: BuildingRegistry;

  private placement: BuildingPlacement;

  private queue: ConstructionQueue;

  private director: DebugDirector;

  private pathFinder: PathFinder;

  private builders: Builder[];

  private units: Unit[];

  private mines: MineProduction[];

  constructor(map: WorldMap) {
    this.map = map;
    this.store = new WarehouseNetwork();
    this.registry = new BuildingRegistry();
    this.placement = new BuildingPlacement(map);
    this.queue = new ConstructionQueue();
    this.pathFinder = new PathFinder(map);
    this.builders = [];
    this.units = [];
    this.mines = [];
    this.director = new DebugDirector(this.queue, map, this.placement, this.registry);
    this.createStartScene();
  }

  createStartScene(): void {
    this.placeStartingBuildings();
    this.seedStore();
    this.spawnStartingUnits();
  }

  seedStore(): void {
    this.store.add("stone", gameConfig.resources.starting.stone);
    this.store.add("steel", gameConfig.resources.starting.steel);
  }

  placeStartingBuildings(): void {
    const hqOrigin = this.startOrigin("hq");

    this.addActiveBuilding("hq", hqOrigin);
    this.addActiveBuilding(
      "warehouse",
      new Point(hqOrigin.getX() + this.registry.get("hq").getWidth(), hqOrigin.getY())
    );
  }

  startOrigin(type: BuildingType): Point {
    const zone = this.map.getStartZoneBounds();
    const definition = this.registry.get(type);
    const x = zone.x + Math.floor((zone.width - definition.getWidth()) / 2);
    const y = zone.y + Math.floor((zone.height - definition.getHeight()) / 2);

    return new Point(x, y);
  }

  addActiveBuilding(type: BuildingType, origin: Point): Building {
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

  spawnStartingUnits(): void {
    const hqOrigin = this.startOrigin("hq");
    const spot = new Point(hqOrigin.getX(), hqOrigin.getY() + UNIT_SPAWN_OFFSET);

    this.spawnBuilders(spot);
    this.spawnTrucks(spot);
  }

  spawnBuilders(spot: Point): void {
    for (let index = 0; index < gameConfig.units.starting.builder; index += 1) {
      const builder = new Builder(this.map, spot);
      this.builders.push(builder);
      this.units.push(builder);
    }
  }

  spawnTrucks(spot: Point): void {
    for (let index = 0; index < gameConfig.units.starting.truck; index += 1) {
      this.units.push(new Unit("truck", this.map, spot));
    }
  }

  update(elapsedMs: number): void {
    if (elapsedMs <= 0) {
      return;
    }

    this.director.update(elapsedMs);
    this.dispatchTasks();
    this.tickBuilders(elapsedMs);
    this.syncMines();
    this.tickMines(elapsedMs);
  }

  dispatchTasks(): void {
    this.freeBuilders().forEach((builder) => this.dispatchTo(builder));
  }

  freeBuilders(): Builder[] {
    return this.builders.filter((builder) => !builder.isBusy());
  }

  dispatchTo(builder: Builder): void {
    const task = this.queue.next();

    if (task) {
      this.tryDispatch(builder, task);
    }
  }

  tryDispatch(builder: Builder, task: ConstructionTask): void {
    if (!this.canAfford(task)) {
      this.returnTask(task);
      return;
    }

    this.dispatchTask(builder, task);
  }

  dispatchTask(builder: Builder, task: ConstructionTask): void {
    const approach = this.findApproach(task.getBuilding());

    if (!approach) {
      this.returnTask(task);
      return;
    }

    this.dispatchPath(builder, task, approach);
  }

  dispatchPath(builder: Builder, task: ConstructionTask, approach: Point): void {
    const path = this.pathFinder.findPath(builder.getPosition(), approach);

    if (!path) {
      this.returnTask(task);
      return;
    }

    this.startTask(builder, task, path.path);
  }

  startTask(builder: Builder, task: ConstructionTask, path: Point[]): void {
    this.payForTask(task);
    task.deliver();
    builder.assignTask(task);
    builder.setPath(path);
  }

  returnTask(task: ConstructionTask): void {
    this.queue.add(task);
  }

  tickBuilders(elapsedMs: number): void {
    this.builders.forEach((builder) => this.tickBuilder(builder, elapsedMs));
  }

  tickBuilder(builder: Builder, elapsedMs: number): void {
    const task = builder.getTask();

    if (!task) {
      builder.update(elapsedMs);
      return;
    }

    this.advanceTask(builder, task, elapsedMs);
  }

  advanceTask(builder: Builder, task: ConstructionTask, elapsedMs: number): void {
    if (!builder.hasArrived()) {
      builder.update(elapsedMs);
      return;
    }

    this.workOnTask(builder, task, elapsedMs);
  }

  workOnTask(builder: Builder, task: ConstructionTask, elapsedMs: number): void {
    builder.startWork();
    this.markUnderConstruction(task);
    task.addProgress(elapsedMs);

    if (task.isComplete()) {
      this.completeTask(builder, task);
    }
  }

  markUnderConstruction(task: ConstructionTask): void {
    if (task.getKind() === "build") {
      task.getBuilding().setState("under_construction");
    }
  }

  completeTask(builder: Builder, task: ConstructionTask): void {
    task.complete();
    this.trackWarehouse(task.getBuilding());
    builder.clearTask();
  }

  trackWarehouse(building: Building): void {
    if (this.isWarehouse(building) && !this.store.hasStore(building)) {
      this.store.addWarehouse(building);
    }
  }

  isWarehouse(building: Building): boolean {
    return building.getType() === "warehouse";
  }

  syncMines(): void {
    this.map
      .getBuildings()
      .filter((building) => building.getType() === "mine")
      .filter((building) => building.getState() === "active")
      .forEach((building) => this.trackMine(building));
  }

  trackMine(building: Building): void {
    if (!this.isMineTracked(building)) {
      this.trackDeposit(building);
    }
  }

  trackDeposit(building: Building): void {
    const deposit = this.map.getDepositAt(building.getX(), building.getY());

    if (deposit) {
      this.mines.push(new MineProduction(building, deposit, this.store));
    }
  }

  isMineTracked(building: Building): boolean {
    return this.mines.some((mine) => mine.getBuilding() === building);
  }

  tickMines(elapsedMs: number): void {
    this.mines.forEach((mine) => mine.update(elapsedMs));
  }

  findApproach(building: Building): Point | null {
    const cells = building.getCells();

    for (const cell of cells) {
      const approach = this.approachFor(cell);
      if (approach) {
        return approach;
      }
    }

    return null;
  }

  approachFor(cell: Point): Point | null {
    for (const [dx, dy] of NEIGHBOR_OFFSETS) {
      const x = cell.getX() + dx;
      const y = cell.getY() + dy;
      if (this.map.isFree(x, y)) {
        return new Point(x, y);
      }
    }

    return null;
  }

  canAfford(task: ConstructionTask): boolean {
    return this.store.canAfford(task.getCost());
  }

  payForTask(task: ConstructionTask): void {
    this.store.pay(task.getCost());
  }

  getMap(): WorldMap {
    return this.map;
  }

  getStore(): WarehouseNetwork {
    return this.store;
  }

  getStoreInfo(building: Building): ResourceStoreInfo | null {
    return this.store.getStoreInfo(building);
  }

  getQueue(): ConstructionQueue {
    return this.queue;
  }

  getRegistry(): BuildingRegistry {
    return this.registry;
  }

  getBuildings(): Building[] {
    return this.map.getBuildings();
  }

  getUnits(): Unit[] {
    return this.units.slice();
  }

  getUnitAt(x: number, y: number): Unit | null {
    return this.units.find((unit) => unit.getPosition().equals(new Point(x, y))) ?? null;
  }

  getBuilders(): Builder[] {
    return this.builders.slice();
  }
}
