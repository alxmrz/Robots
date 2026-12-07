import gameConfig from "@app/config/gameConfig";
import Point from "@app/core/Point";
import Building from "@app/buildings/Building";
import ConstructionTask from "@app/construction/ConstructionTask";
import RoadPlanner from "@app/construction/RoadPlanner";
import PowerLinePlanner from "@app/construction/PowerLinePlanner";
import type ConstructionQueue from "@app/construction/ConstructionQueue";
import type BuildingRegistry from "@app/buildings/BuildingRegistry";
import type BuildingPlacement from "@app/buildings/BuildingPlacement";
import type { BuildingDefinition } from "@app/buildings/BuildingDefinition";
import type { BuildingType } from "@app/buildings/BuildingType";
import type WorldMap from "@app/world/WorldMap";
import type { ResourceType } from "@app/economy/ResourceType";
import type Deposit from "@app/world/Deposit";
import type { ProductionOrderKey } from "@app/production/ProductionOrder";

const NEIGHBOR_OFFSETS: [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const MINE_TYPE: BuildingType = "mine";
const FACTORY_TYPE: BuildingType = "factory";
const POWER_LINE_TYPE: BuildingType = "powerLine";

/**
 * Узкий контракт мира для демо-программы завода: директор не знает про производство,
 * ему достаточно уметь поставить заказ.
 */
interface ProgramWorld {
  addProductionOrder(building: Building, key: ProductionOrderKey): boolean;
}

/**
 * Сценарный директор этапа 5: ставит здания демо и заполняет программу завода.
 *
 * Заменяет будущий планировщик: рудник на каждый ресурс из `director.mining`,
 * завод и преобразователь из `director.buildings`, а активному заводу — заказы
 * из `director.program.factory`. Повторно одно и то же не ставит.
 */
export default class DebugDirector {
  private queue: ConstructionQueue;

  private map: WorldMap;

  private placement: BuildingPlacement;

  private registry: BuildingRegistry;

  private roadPlanner: RoadPlanner;

  private powerLinePlanner: PowerLinePlanner;

  private world: ProgramWorld | null;

  private elapsedMs: number;

  private placed: Set<string>;

  private programmed: Set<Building>;

  private roadPending: Building[];

  public constructor(
    queue: ConstructionQueue,
    map: WorldMap,
    placement: BuildingPlacement,
    registry: BuildingRegistry,
    world: ProgramWorld | null = null
  ) {
    this.queue = queue;
    this.map = map;
    this.placement = placement;
    this.registry = registry;
    this.roadPlanner = new RoadPlanner(registry);
    this.powerLinePlanner = new PowerLinePlanner(registry);
    this.world = world;
    this.elapsedMs = 0;
    this.placed = new Set<string>();
    this.programmed = new Set<Building>();
    this.roadPending = [];
  }

  public update(elapsedMs: number): void {
    if (elapsedMs <= 0) {
      return;
    }

    this.elapsedMs += elapsedMs;
    this.fireIfDue();
  }

  private fireIfDue(): void {
    if (this.elapsedMs < gameConfig.director.intervalMs) {
      return;
    }

    this.elapsedMs = 0;
    this.enqueueNext();
  }

  private enqueueNext(): void {
    this.directorBuildings().forEach((type) => this.enqueue(type));
    this.directorMining().forEach((resource) => this.enqueueMine(resource));
    this.planPowerLines();
    this.drainRoads();
    this.applyPrograms();
  }

  private drainRoads(): void {
    this.roadPending.forEach((building) => this.planRoadTo(building));
    this.roadPending = [];
  }

  private directorBuildings(): BuildingType[] {
    return (gameConfig.director.buildings as BuildingType[]).filter(
      (type) => type !== MINE_TYPE
    );
  }

  private directorMining(): ResourceType[] {
    return gameConfig.director.mining as ResourceType[];
  }

  private enqueue(type: BuildingType): void {
    if (this.placed.has(type)) {
      return;
    }

    this.place(type);
  }

  private enqueueMine(resource: ResourceType): void {
    const key = this.mineKey(resource);

    if (this.placed.has(key)) {
      return;
    }

    this.placeMine(resource);
  }

  private mineKey(resource: ResourceType): string {
    return `${MINE_TYPE}:${resource}`;
  }

  private place(type: BuildingType): void {
    this.placeAt(type, this.findFreeSpot(this.registry.get(type)), type);
  }

  private placeMine(resource: ResourceType): void {
    const definition = this.registry.get(MINE_TYPE);
    const spot = this.findDepositSpot(definition, resource);

    this.placeAt(MINE_TYPE, spot, this.mineKey(resource));
  }

  private placeAt(type: BuildingType, spot: Point | null, key: string): void {
    if (!spot) {
      return;
    }

    const definition = this.registry.get(type);
    const building = new Building(definition, spot.getX(), spot.getY(), "planned");

    this.map.addBuilding(building);
    this.queue.add(ConstructionTask.forBuild(definition, building));
    this.roadPending.push(building);
    this.placed.add(key);
  }

  private planRoadTo(building: Building): void {
    this.roadPlanner.plan(this.map, this.queue, building);
  }

  private planPowerLines(): void {
    if (!gameConfig.director.powerLines) {
      return;
    }

    const from = this.networkOrigin();

    if (from) {
      this.mineTargets().forEach((target) => this.planLineTo(from, target));
    }
  }

  private networkOrigin(): Point | null {
    const node = this.map
      .getBuildings()
      .find((building) => this.isNetworkNode(building));

    return node ? new Point(node.getX(), node.getY()) : null;
  }

  private isNetworkNode(building: Building): boolean {
    return building.getState() === "active" && building.getDefinition().isEnergySource();
  }

  private mineTargets(): Building[] {
    return this.map
      .getBuildings()
      .filter((building) => building.getType() === MINE_TYPE)
      .filter((building) => !this.hasLineNear(building));
  }

  private hasLineNear(building: Building): boolean {
    return building.getCells().some((cell) => this.findLineAround(cell, gameConfig.energy.powerLineRadius));
  }

  private findLineAround(cell: Point, radius: number): Building | null {
    return this.map
      .getBuildings()
      .filter((building) => building.getType() === POWER_LINE_TYPE)
      .find((line) =>
        line.getCells().some(
          (lineCell) => Math.hypot(lineCell.getX() - cell.getX(), lineCell.getY() - cell.getY()) <= radius
        )
      ) ?? null;
  }

  private planLineTo(from: Point, target: Building): void {
    this.powerLinePlanner.plan(
      this.map,
      this.queue,
      from,
      target,
      gameConfig.director.powerLineBudget
    );
  }

  private applyPrograms(): void {
    this.activeFactories().forEach((factory) => this.applyProgram(factory));
  }

  private activeFactories(): Building[] {
    return this.map
      .getBuildings()
      .filter((building) => building.getType() === FACTORY_TYPE)
      .filter((building) => building.getState() === "active");
  }

  private applyProgram(factory: Building): void {
    const world = this.world;

    if (world) {
      this.programFactory(world, factory);
    }
  }

  private programFactory(world: ProgramWorld, factory: Building): void {
    if (!this.programmed.has(factory)) {
      this.programOrders().forEach((key) => world.addProductionOrder(factory, key));
      this.programmed.add(factory);
    }
  }

  private programOrders(): ProductionOrderKey[] {
    return gameConfig.director.program.factory as ProductionOrderKey[];
  }

  private findDepositSpot(definition: BuildingDefinition, resource: ResourceType): Point | null {
    for (const deposit of this.depositsFor(resource)) {
      const spot = deposit.getCells().find((cell) => this.cellFits(definition, cell));

      if (spot) {
        return new Point(spot.getX(), spot.getY());
      }
    }

    return null;
  }

  private depositsFor(resource: ResourceType): Deposit[] {
    return this.map
      .getDeposits()
      .filter((deposit) => deposit.getResourceType() === resource);
  }

  private cellFits(definition: BuildingDefinition, cell: Point): boolean {
    return (
      this.placement.canPlace(definition, cell.getX(), cell.getY()) &&
      this.hasFreeNeighbor(cell)
    );
  }

  private hasFreeNeighbor(cell: Point): boolean {
    return NEIGHBOR_OFFSETS.some(([dx, dy]) =>
      this.map.isFree(cell.getX() + dx, cell.getY() + dy)
    );
  }

  private findFreeSpot(definition: BuildingDefinition): Point | null {
    const zone = this.map.getStartZoneBounds();

    return this.scanRect(definition, zone) ?? this.scanWholeMap(definition);
  }

  private scanRect(
    definition: BuildingDefinition,
    rect: { x: number; y: number; width: number; height: number }
  ): Point | null {
    for (let y = rect.y; y < rect.y + rect.height; y += 1) {
      const found = this.scanRow(definition, y, rect);

      if (found) {
        return found;
      }
    }

    return null;
  }

  private scanRow(
    definition: BuildingDefinition,
    y: number,
    rect: { x: number; width: number }
  ): Point | null {
    for (let x = rect.x; x < rect.x + rect.width; x += 1) {
      if (this.placement.canPlace(definition, x, y)) {
        return new Point(x, y);
      }
    }

    return null;
  }

  private scanWholeMap(definition: BuildingDefinition): Point | null {
    return this.scanRect(definition, {
      x: 0,
      y: 0,
      width: this.map.getWidthTiles(),
      height: this.map.getHeightTiles(),
    });
  }
}
