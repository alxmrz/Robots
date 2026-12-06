import gameConfig from "@app/config/gameConfig";
import Point from "@app/core/Point";
import Building from "@app/buildings/Building";
import ConstructionTask from "@app/construction/ConstructionTask";
import RoadPlanner from "@app/construction/RoadPlanner";
import type ConstructionQueue from "@app/construction/ConstructionQueue";
import type BuildingRegistry from "@app/buildings/BuildingRegistry";
import type BuildingPlacement from "@app/buildings/BuildingPlacement";
import type { BuildingDefinition } from "@app/buildings/BuildingDefinition";
import type { BuildingType } from "@app/buildings/BuildingType";
import type WorldMap from "@app/world/WorldMap";

const NEIGHBOR_OFFSETS: [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export default class DebugDirector {
  private queue: ConstructionQueue;

  private map: WorldMap;

  private placement: BuildingPlacement;

  private registry: BuildingRegistry;

  private roadPlanner: RoadPlanner;

  private elapsedMs: number;

  private placed: Set<BuildingType>;

  constructor(
    queue: ConstructionQueue,
    map: WorldMap,
    placement: BuildingPlacement,
    registry: BuildingRegistry
  ) {
    this.queue = queue;
    this.map = map;
    this.placement = placement;
    this.registry = registry;
    this.roadPlanner = new RoadPlanner(registry);
    this.elapsedMs = 0;
    this.placed = new Set<BuildingType>();
  }

  update(elapsedMs: number): void {
    if (elapsedMs <= 0) {
      return;
    }

    this.elapsedMs += elapsedMs;
    this.fireIfDue();
  }

  fireIfDue(): void {
    if (this.elapsedMs < gameConfig.director.intervalMs) {
      return;
    }

    this.elapsedMs = 0;
    this.enqueueNext();
  }

  enqueueNext(): void {
    this.directorBuildings().forEach((type) => this.enqueue(type));
  }

  directorBuildings(): BuildingType[] {
    return gameConfig.director.buildings as BuildingType[];
  }

  enqueue(type: BuildingType): void {
    if (this.placed.has(type)) {
      return;
    }

    this.place(type);
  }

  place(type: BuildingType): void {
    const definition = this.registry.get(type);
    const spot = this.findSpot(definition);
    if (!spot) {
      return;
    }

    const building = new Building(definition, spot.getX(), spot.getY(), "planned");
    this.map.addBuilding(building);
    this.queue.add(ConstructionTask.forBuild(definition, building));
    this.roadPlanner.plan(this.map, this.queue, building);
    this.placed.add(type);
  }

  findSpot(definition: BuildingDefinition): Point | null {
    return definition.requiresDeposit()
      ? this.findDepositSpot(definition)
      : this.findFreeSpot(definition);
  }

  findDepositSpot(definition: BuildingDefinition): Point | null {
    const deposits = this.map.getDeposits();

    for (const deposit of deposits) {
      const spot = deposit.getCells().find((cell) => this.cellFits(definition, cell));

      if (spot) {
        return new Point(spot.getX(), spot.getY());
      }
    }

    return null;
  }

  cellFits(definition: BuildingDefinition, cell: Point): boolean {
    return (
      this.placement.canPlace(definition, cell.getX(), cell.getY()) &&
      this.hasFreeNeighbor(cell)
    );
  }

  hasFreeNeighbor(cell: Point): boolean {
    return NEIGHBOR_OFFSETS.some(([dx, dy]) =>
      this.map.isFree(cell.getX() + dx, cell.getY() + dy)
    );
  }

  findFreeSpot(definition: BuildingDefinition): Point | null {
    const zone = this.map.getStartZoneBounds();

    return this.scanRect(definition, zone) ?? this.scanWholeMap(definition);
  }

  scanRect(
    definition: BuildingDefinition,
    rect: { x: number; y: number; width: number; height: number }
  ): Point | null {
    for (let y = rect.y; y < rect.y + rect.height; y += 1) {
      for (let x = rect.x; x < rect.x + rect.width; x += 1) {
        if (this.placement.canPlace(definition, x, y)) {
          return new Point(x, y);
        }
      }
    }

    return null;
  }

  scanWholeMap(definition: BuildingDefinition): Point | null {
    return this.scanRect(definition, {
      x: 0,
      y: 0,
      width: this.map.getWidthTiles(),
      height: this.map.getHeightTiles(),
    });
  }
}
