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

/**
 * Прокладывает подъезд от ближайшей дороги или активного здания до площадки.
 *
 * Подъезд — это кратчайшая цепочка свободных клеток: BFS стартует от свободных
 * соседей цели и останавливается на первой клетке, у которой есть сосед с
 * активным зданием. Оптимизация сети сюда не входит — это задача этапа 7.
 */
export default class RoadPlanner {
  private registry: BuildingRegistry;

  constructor(registry: BuildingRegistry) {
    this.registry = registry;
  }

  plan(map: RoadPlannerMap, queue: ConstructionQueue, building: Building): void {
    if (this.isSkipped(map, building)) {
      return;
    }

    this.enqueueCells(map, queue, this.findRoadCells(map, this.originOf(building)));
  }

  isSkipped(map: RoadPlannerMap, building: Building): boolean {
    return building.getDefinition().isPassable() || !this.hasFreeNeighbor(map, building);
  }

  originOf(building: Building): Point {
    return new Point(building.getX(), building.getY());
  }

  hasFreeNeighbor(map: RoadPlannerMap, building: Building): boolean {
    return building.getCells().some((cell) => this.freeNeighbors(map, cell).length > 0);
  }

  freeNeighbors(map: RoadPlannerMap, cell: Point): Point[] {
    return this.neighborsOf(cell).filter((neighbor) => this.isOpenCell(map, neighbor));
  }

  findRoadCells(map: RoadPlannerMap, target: Point): Point[] {
    const starts = this.freeNeighbors(map, target);
    const parents = new Map<string, string>();

    starts.forEach((cell) => parents.set(this.key(cell), NO_PARENT));

    const goal = this.search(map, starts, parents);

    return goal ? this.traceBack(parents, goal) : [];
  }

  search(map: RoadPlannerMap, starts: Point[], parents: Map<string, string>): Point | null {
    const queue = starts.slice();

    while (queue.length > 0) {
      const current = queue.shift()!;

      if (this.isNetworkCell(map, current)) {
        return current;
      }

      queue.push(...this.enqueueOpenNeighbors(map, parents, current));
    }

    return null;
  }

  enqueueOpenNeighbors(
    map: RoadPlannerMap,
    parents: Map<string, string>,
    cell: Point
  ): Point[] {
    return this.neighborsOf(cell).filter((neighbor) =>
      this.isUnvisitedOpenCell(map, parents, neighbor, cell)
    );
  }

  isUnvisitedOpenCell(
    map: RoadPlannerMap,
    parents: Map<string, string>,
    neighbor: Point,
    parent: Point
  ): boolean {
    if (!this.isOpenCell(map, neighbor) || parents.has(this.key(neighbor))) {
      return false;
    }

    parents.set(this.key(neighbor), this.key(parent));

    return true;
  }

  traceBack(parents: Map<string, string>, goal: Point): Point[] {
    const cells: Point[] = [];
    let current: string | undefined = this.key(goal);

    while (current && current !== NO_PARENT) {
      cells.unshift(this.pointOf(current));
      current = parents.get(current);
    }

    return cells;
  }

  isNetworkCell(map: RoadPlannerMap, point: Point): boolean {
    return this.neighborsOf(point).some((neighbor) => {
      const building = map.getBuildingAt(neighbor.getX(), neighbor.getY());

      return building !== null && building.getState() === ACTIVE_STATE;
    });
  }

  enqueueCells(map: RoadPlannerMap, queue: ConstructionQueue, cells: Point[]): void {
    cells.forEach((cell) => this.placeRoad(map, queue, cell));
  }

  placeRoad(map: RoadPlannerMap, queue: ConstructionQueue, cell: Point): void {
    if (!this.isOpenCell(map, cell)) {
      return;
    }

    const definition = this.registry.get(ROAD_TYPE);
    const building = new Building(definition, cell.getX(), cell.getY(), "planned");

    map.addBuilding(building);
    queue.add(ConstructionTask.forBuild(definition, building));
  }

  isOpenCell(map: RoadPlannerMap, cell: Point): boolean {
    return map.isInBounds(cell.getX(), cell.getY()) && map.isFree(cell.getX(), cell.getY());
  }

  neighborsOf(cell: Point): Point[] {
    return NEIGHBOR_OFFSETS.map(
      ([dx, dy]) => new Point(cell.getX() + dx, cell.getY() + dy)
    );
  }

  key(point: Point): string {
    return `${point.getX()},${point.getY()}`;
  }

  pointOf(key: string): Point {
    const [x, y] = key.split(",").map(Number);

    return new Point(x!, y!);
  }
}
