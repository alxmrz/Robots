import gameConfig from "@app/config/gameConfig";
import Point from "@app/core/Point";
import Building from "@app/buildings/Building";
import ConstructionTask from "@app/construction/ConstructionTask";
import type ConstructionQueue from "@app/construction/ConstructionQueue";
import type BuildingRegistry from "@app/buildings/BuildingRegistry";

const POWER_LINE_TYPE = "powerLine";

export interface PowerLineMap {
  isInBounds(x: number, y: number): boolean;
  isFree(x: number, y: number): boolean;
  getBuildingAt(x: number, y: number): Building | null;
  addBuilding(building: Building): void;
}

interface PoleCandidate {
  cell: Point;
  distance: number;
}

type SnapStep = (raw: Point, current: Point) => Point | null;

/**
 * Планирует линию ЛЭП из опор от узла сети до потребителя.
 *
 * Трасса жадная: от текущей опоры к центру цели шагом не больше дальности связи
 * (10 клеток). Точка шага округляется до ближайшей свободной клетки в
 * детерминированном порядке, поэтому одинаковый мир даёт одинаковую трассу.
 * Опора, которая накрывает цель радиусом действия, ставится последней; если
 * свободной клетки рядом с шагом нет, план обрывается и достраивается на
 * следующих тактах.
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
    poles: number
  ): Point[] {
    const range = gameConfig.energy.powerLinkRangeTiles;
    const trace = this.trace(
      from,
      this.targetCenter(target),
      this.snapToFreeCell(map, range),
      range,
      this.needsFirstPole(map, from)
    );
    const cells = this.limitedNew(trace, map, poles);

    this.enqueuePoles(map, queue, cells);

    return cells;
  }

  private needsFirstPole(map: PowerLineMap, from: Point): boolean {
    return map.getBuildingAt(from.getX(), from.getY())?.getType() !== POWER_LINE_TYPE;
  }

  private limitedNew(cells: Point[], map: PowerLineMap, poles: number): Point[] {
    const limited: Point[] = [];
    let newCount = 0;

    for (const cell of cells) {
      const free = this.isOpen(map, cell);

      if (this.withinBudget(free, newCount, poles)) {
        limited.push(cell);
      }

      newCount += this.newPoleCount(free);
    }

    return limited;
  }

  private withinBudget(isNew: boolean, placed: number, poles: number): boolean {
    return !isNew || placed < Math.max(poles, 0);
  }

  private newPoleCount(isNew: boolean): number {
    return isNew ? 1 : 0;
  }

  public stepCells(from: Point, target: Building, range: number): Point[] {
    return this.trace(from, this.targetCenter(target), (raw) => raw, range, false);
  }

  private snapToFreeCell(map: PowerLineMap, range: number): SnapStep {
    return (raw, current) => this.nearestFreeCell(map, raw, current, range);
  }

  private trace(
    from: Point,
    target: Point,
    snap: SnapStep,
    range: number,
    firstPole: boolean
  ): Point[] {
    const steps = firstPole ? this.firstStep(from, target, snap, range) : [];
    const current = steps[steps.length - 1] ?? from;

    return steps.concat(this.extendUntilCovered(current, target, snap, range));
  }

  private firstStep(from: Point, target: Point, snap: SnapStep, range: number): Point[] {
    const first = snap(this.pointTowards(from, target, range), from);

    return first ? [first] : [];
  }

  private extendUntilCovered(
    from: Point,
    target: Point,
    snap: SnapStep,
    range: number
  ): Point[] {
    const steps: Point[] = [];
    let current = from;

    while (!this.covers(current, target)) {
      const next = this.advance(current, target, snap, range);

      if (!next) {
        return steps;
      }

      steps.push(next);
      current = next;
    }

    return steps;
  }

  private advance(current: Point, target: Point, snap: SnapStep, range: number): Point | null {
    const next = snap(this.pointTowards(current, target, range), current);

    return next && this.progresses(current, next, target) ? next : null;
  }

  private progresses(current: Point, next: Point, target: Point): boolean {
    return this.distance(next, target) < this.distance(current, target);
  }

  private covers(pole: Point, target: Point): boolean {
    return this.distance(pole, target) <= gameConfig.energy.powerLineRadius;
  }

  private pointTowards(current: Point, target: Point, range: number): Point {
    const distance = this.distance(current, target);
    const ratio = Math.min(range, distance) / distance;

    return new Point(
      Math.round(current.getX() + (target.getX() - current.getX()) * ratio),
      Math.round(current.getY() + (target.getY() - current.getY()) * ratio)
    );
  }

  private nearestFreeCell(
    map: PowerLineMap,
    raw: Point,
    current: Point,
    range: number
  ): Point | null {
    const candidate = this.candidatesInRange(raw, range).find(
      (entry) =>
        this.isUsable(map, entry.cell) &&
        !entry.cell.equals(current) &&
        this.reaches(current, entry.cell, range)
    );

    return candidate ? candidate.cell : null;
  }

  private reaches(from: Point, to: Point, range: number): boolean {
    return this.distance(from, to) <= range;
  }

  private isUsable(map: PowerLineMap, cell: Point): boolean {
    return this.isOpen(map, cell) || this.isPole(map, cell);
  }

  private isPole(map: PowerLineMap, cell: Point): boolean {
    return map.getBuildingAt(cell.getX(), cell.getY())?.getType() === POWER_LINE_TYPE;
  }

  private candidatesInRange(center: Point, radius: number): PoleCandidate[] {
    const candidates: PoleCandidate[] = [];

    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        this.pushCandidate(candidates, center, dx, dy, radius);
      }
    }

    return candidates.sort((first, second) => this.compareCandidates(first, second));
  }

  private pushCandidate(
    candidates: PoleCandidate[],
    center: Point,
    dx: number,
    dy: number,
    radius: number
  ): void {
    const distance = Math.hypot(dx, dy);

    if (distance <= radius) {
      candidates.push({ cell: new Point(center.getX() + dx, center.getY() + dy), distance });
    }
  }

  private compareCandidates(first: PoleCandidate, second: PoleCandidate): number {
    return first.distance - second.distance || this.compareAxis(first.cell, second.cell);
  }

  private compareAxis(first: Point, second: Point): number {
    const yDiff = first.getY() - second.getY();

    return yDiff !== 0 ? yDiff : first.getX() - second.getX();
  }

  private targetCenter(target: Building): Point {
    return new Point(target.getX(), target.getY());
  }

  private distance(first: Point, second: Point): number {
    return Math.hypot(first.getX() - second.getX(), first.getY() - second.getY());
  }

  private enqueuePoles(map: PowerLineMap, queue: ConstructionQueue, cells: Point[]): void {
    cells
      .filter((cell) => this.isOpen(map, cell))
      .forEach((cell) => this.placePole(map, queue, cell));
  }

  private placePole(map: PowerLineMap, queue: ConstructionQueue, cell: Point): void {
    const definition = this.registry.get(POWER_LINE_TYPE);
    const building = new Building(definition, cell.getX(), cell.getY(), "planned");

    map.addBuilding(building);
    queue.add(ConstructionTask.forBuild(definition, building));
  }

  private isOpen(map: PowerLineMap, cell: Point): boolean {
    return map.isInBounds(cell.getX(), cell.getY()) && map.isFree(cell.getX(), cell.getY());
  }
}
