import Point from "@app/core/Point";
import Building from "@app/buildings/Building";
import ConstructionTask from "@app/construction/ConstructionTask";
import type ConstructionQueue from "@app/construction/ConstructionQueue";
import type BuildingRegistry from "@app/buildings/BuildingRegistry";

const NEIGHBOR_OFFSETS: [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const ROAD_TYPE = "road";
const ACTIVE_STATE = "active";
const NO_PARENT = "";

export interface RoadPlannerMap {
  isInBounds(x: number, y: number): boolean;
  isFree(x: number, y: number): boolean;
  getBuildingAt(x: number, y: number): Building | null;
  addBuilding(building: Building): void;
}

interface SearchProgress {
  queue: Point[];
  goal: Point | null;
}

/**
 * Прокладывает подъезд от ближайшей дороги или активного здания до площадки.
 *
 * Подъезд — это кратчайшая цепочка свободных клеток: BFS стартует от свободных
 * соседей цели и останавливается на первой клетке, у которой есть сосед с
 * активным зданием. Оптимизация сети сюда не входит — это задача этапа 7.
 */
export default class RoadPlanner {
  private registry: BuildingRegistry;

  public constructor(registry: BuildingRegistry) {
    this.registry = registry;
  }

  public plan(map: RoadPlannerMap, queue: ConstructionQueue, building: Building): void {
    if (this.isSkipped(map, building)) {
      return;
    }

    this.enqueueCells(map, queue, this.findRoadCells(map, this.originOf(building)));
  }

  private isSkipped(map: RoadPlannerMap, building: Building): boolean {
    return building.getDefinition().isPassable() || !this.hasFreeNeighbor(map, building);
  }

  private originOf(building: Building): Point {
    return new Point(building.getX(), building.getY());
  }

  private hasFreeNeighbor(map: RoadPlannerMap, building: Building): boolean {
    return building.getCells().some((cell) => this.freeNeighbors(map, cell).length > 0);
  }

  private freeNeighbors(map: RoadPlannerMap, cell: Point): Point[] {
    return this.neighborsOf(cell).filter((neighbor) => this.isOpenCell(map, neighbor));
  }

  public findRoadCells(map: RoadPlannerMap, target: Point): Point[] {
    const starts = this.freeNeighbors(map, target);
    const parents = new Map<string, string>();

    starts.forEach((cell) => parents.set(this.key(cell), NO_PARENT));

    const goal = this.search(map, starts, parents);

    return goal ? this.traceBack(parents, goal) : [];
  }

  private search(map: RoadPlannerMap, starts: Point[], parents: Map<string, string>): Point | null {
    const state: SearchProgress = { queue: starts.slice(), goal: null };

    this.runSearch(map, parents, state);

    return state.goal;
  }

  private runSearch(map: RoadPlannerMap, parents: Map<string, string>, state: SearchProgress): void {
    let advanced = true;

    while (advanced) {
      advanced = this.advanceSearch(map, parents, state);
    }
  }

  private advanceSearch(
    map: RoadPlannerMap,
    parents: Map<string, string>,
    state: SearchProgress
  ): boolean {
    const current = state.queue.shift();

    return current !== undefined && this.visitCell(map, parents, state, current);
  }

  private visitCell(
    map: RoadPlannerMap,
    parents: Map<string, string>,
    state: SearchProgress,
    current: Point
  ): boolean {
    if (this.isNetworkCell(map, current)) {
      state.goal = current;
      return false;
    }

    state.queue.push(...this.enqueueOpenNeighbors(map, parents, current));

    return true;
  }

  private enqueueOpenNeighbors(
    map: RoadPlannerMap,
    parents: Map<string, string>,
    cell: Point
  ): Point[] {
    return this.neighborsOf(cell).filter((neighbor) =>
      this.isUnvisitedOpenCell(map, parents, neighbor, cell)
    );
  }

  private isUnvisitedOpenCell(
    map: RoadPlannerMap,
    parents: Map<string, string>,
    neighbor: Point,
    parent: Point
  ): boolean {
    if (!this.isUnvisited(map, parents, neighbor)) {
      return false;
    }

    parents.set(this.key(neighbor), this.key(parent));

    return true;
  }

  private isUnvisited(
    map: RoadPlannerMap,
    parents: Map<string, string>,
    neighbor: Point
  ): boolean {
    return this.isOpenCell(map, neighbor) && !parents.has(this.key(neighbor));
  }

  private traceBack(parents: Map<string, string>, goal: Point): Point[] {
    const cells: Point[] = [];

    this.walkBack(parents, this.key(goal), cells);

    return cells;
  }

  private walkBack(parents: Map<string, string>, start: string, cells: Point[]): void {
    const current = this.nodeOf(parents, start);

    if (current) {
      cells.unshift(this.pointOf(current.key));
      this.walkBack(parents, current.next, cells);
    }
  }

  private nodeOf(parents: Map<string, string>, key: string): { key: string; next: string } | null {
    return this.hasNode(key) ? { key, next: parents.get(key) as string } : null;
  }

  private hasNode(key: string): boolean {
    return key !== NO_PARENT;
  }

  private isNetworkCell(map: RoadPlannerMap, point: Point): boolean {
    return this.neighborsOf(point).some((neighbor) => {
      const building = map.getBuildingAt(neighbor.getX(), neighbor.getY());

      return building !== null && building.getState() === ACTIVE_STATE;
    });
  }

  public enqueueCells(map: RoadPlannerMap, queue: ConstructionQueue, cells: Point[]): void {
    cells.forEach((cell) => this.placeRoad(map, queue, cell));
  }

  private placeRoad(map: RoadPlannerMap, queue: ConstructionQueue, cell: Point): void {
    if (!this.isOpenCell(map, cell)) {
      return;
    }

    const definition = this.registry.get(ROAD_TYPE);
    const building = new Building(definition, cell.getX(), cell.getY(), "planned");

    map.addBuilding(building);
    queue.add(ConstructionTask.forBuild(definition, building));
  }

  private isOpenCell(map: RoadPlannerMap, cell: Point): boolean {
    return map.isInBounds(cell.getX(), cell.getY()) && map.isFree(cell.getX(), cell.getY());
  }

  private neighborsOf(cell: Point): Point[] {
    return NEIGHBOR_OFFSETS.map(
      ([dx, dy]) => new Point(cell.getX() + dx, cell.getY() + dy)
    );
  }

  private key(point: Point): string {
    return `${point.getX()},${point.getY()}`;
  }

  private pointOf(key: string): Point {
    const parts = key.split(",");

    return new Point(Number(parts[0]), Number(parts[1]));
  }
}
