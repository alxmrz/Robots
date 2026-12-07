import gameConfig from "@app/config/gameConfig";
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

const POWER_LINE_TYPE = "powerLine";
const NO_PARENT = "";

export interface PowerLineMap {
  isInBounds(x: number, y: number): boolean;
  isFree(x: number, y: number): boolean;
  getBuildingAt(x: number, y: number): Building | null;
  addBuilding(building: Building): void;
}

/**
 * Планирует ортогональную цепочку ЛЭП от узла сети до потребителя.
 *
 * Цепочка — кратчайший путь свободных клеток от соседа исходного узла до
 * клетки, которая уже покрывает цель радиусом ЛЭП. Занятые клетки и
 * месторождения обходятся, каждая клетка цепочки становится задачей стройки со
 * своей сметой. Если бюджет клеток исчерпан, остаток линии не планируется.
 */
export default class PowerLinePlanner {
  private registry: BuildingRegistry;

  public constructor(registry: BuildingRegistry) {
    this.registry = registry;
  }

  public plan(
    map: PowerLineMap,
    queue: ConstructionQueue,
    from: Point,
    target: Building,
    budget: number
  ): Point[] {
    const cells = this.findCells(map, from, target, budget);

    this.enqueueCells(map, queue, cells);

    return cells;
  }

  public findCells(
    map: PowerLineMap,
    from: Point,
    target: Building,
    budget: number
  ): Point[] {
    return this.search(map, this.startsOf(map, from), target, budget);
  }

  private startsOf(map: PowerLineMap, from: Point): Point[] {
    return this.neighborsOf(from).filter((cell) => this.isOpenCell(map, cell));
  }

  private search(
    map: PowerLineMap,
    starts: Point[],
    target: Building,
    budget: number
  ): Point[] {
    const parents = new Map<string, string>();
    const queue: Point[] = [];

    starts.forEach((cell) => this.seed(parents, queue, cell));

    let current = queue.shift();

    while (current) {
      if (this.reachesTarget(current, target)) {
        return this.limited(this.traceBack(parents, current), budget);
      }

      this.expand(map, parents, queue, current);
      current = queue.shift();
    }

    return [];
  }

  private seed(parents: Map<string, string>, queue: Point[], cell: Point): void {
    parents.set(this.key(cell), NO_PARENT);
    queue.push(cell);
  }

  private expand(
    map: PowerLineMap,
    parents: Map<string, string>,
    queue: Point[],
    current: Point
  ): void {
    this.neighborsOf(current).forEach((neighbor) =>
      this.visit(map, parents, queue, current, neighbor)
    );
  }

  private visit(
    map: PowerLineMap,
    parents: Map<string, string>,
    queue: Point[],
    current: Point,
    neighbor: Point
  ): void {
    if (this.isNewOpenCell(map, parents, neighbor)) {
      this.discover(parents, queue, current, neighbor);
    }
  }

  private isNewOpenCell(
    map: PowerLineMap,
    parents: Map<string, string>,
    neighbor: Point
  ): boolean {
    return this.isOpenCell(map, neighbor) && !parents.has(this.key(neighbor));
  }

  private discover(
    parents: Map<string, string>,
    queue: Point[],
    current: Point,
    neighbor: Point
  ): void {
    parents.set(this.key(neighbor), this.key(current));
    queue.push(neighbor);
  }

  private reachesTarget(cell: Point, target: Building): boolean {
    const radius = gameConfig.energy.powerLineRadius;

    return target.getCells().some((targetCell) => this.distance(cell, targetCell) <= radius);
  }

  private distance(first: Point, second: Point): number {
    return Math.hypot(first.getX() - second.getX(), first.getY() - second.getY());
  }

  private limited(cells: Point[], budget: number): Point[] {
    return cells.slice(0, Math.max(budget, 0));
  }

  private traceBack(parents: Map<string, string>, goal: Point): Point[] {
    const cells: Point[] = [];
    let current: string | undefined = this.key(goal);

    while (current && current !== NO_PARENT) {
      cells.unshift(this.pointOf(current));
      current = parents.get(current);
    }

    return cells;
  }

  public enqueueCells(map: PowerLineMap, queue: ConstructionQueue, cells: Point[]): void {
    cells.filter((cell) => this.isOpenCell(map, cell)).forEach((cell) => this.placeLine(map, queue, cell));
  }

  private placeLine(map: PowerLineMap, queue: ConstructionQueue, cell: Point): void {
    const definition = this.registry.get(POWER_LINE_TYPE);
    const building = new Building(definition, cell.getX(), cell.getY(), "planned");

    map.addBuilding(building);
    queue.add(ConstructionTask.forBuild(definition, building));
  }

  private isOpenCell(map: PowerLineMap, cell: Point): boolean {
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
    const [x, y] = key.split(",");

    return new Point(Number(x), Number(y));
  }
}
