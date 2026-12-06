import PriorityQueue from "@app/libs/PriorityQueue";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import type Tile from "@app/world/Tile";

export interface PathMap {
  isInBounds(x: number, y: number): boolean;
  isPassable(x: number, y: number): boolean;
  getTile(x: number, y: number): Tile | null;
}

export interface PathResult {
  path: Point[];
  cost: number;
}

interface SearchState {
  queue: PriorityQueue<Point>;
  parents: Map<string, Point>;
  costs: Map<string, number>;
  closed: Set<string>;
  goal: Point;
  found: Point | null;
}

const NEIGHBOR_OFFSETS: [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export default class PathFinder {
  map: PathMap;

  constructor(map: PathMap) {
    this.map = map;
  }

  findPath(from: Point, to: Point): PathResult | null {
    if (!this.areWalkable(from, to)) {
      return null;
    }

    return this.search(from, to);
  }

  search(from: Point, to: Point): PathResult | null {
    if (from.equals(to)) {
      return { path: [from], cost: 0 };
    }

    const state = this.createState(from, to);

    this.processQueue(state);

    return this.buildResult(state.found, state);
  }

  areWalkable(from: Point, to: Point): boolean {
    return this.isWalkable(from) && this.isWalkable(to);
  }

  createState(from: Point, to: Point): SearchState {
    const state: SearchState = {
      queue: new PriorityQueue<Point>(),
      parents: new Map<string, Point>(),
      costs: new Map<string, number>(),
      closed: new Set<string>(),
      goal: to,
      found: null,
    };

    state.costs.set(this.key(from), 0);
    state.queue.add(from, this.heuristic(from, to));

    return state;
  }

  processQueue(state: SearchState): void {
    while (this.hasWork(state)) {
      this.step(state);
    }
  }

  hasWork(state: SearchState): boolean {
    return !state.queue.isEmpty() && !state.found;
  }

  step(state: SearchState): void {
    const current = state.queue.shift()!;

    this.markClosed(state, current);
    state.found = this.foundGoal(current, state.goal);
    this.expandIfSearching(current, state);
  }

  expandIfSearching(current: Point, state: SearchState): void {
    if (state.found) {
      return;
    }

    this.expand(current, state);
  }

  foundGoal(current: Point, goal: Point): Point | null {
    if (current.equals(goal)) {
      return current;
    }

    return null;
  }

  markClosed(state: SearchState, point: Point): void {
    state.closed.add(this.key(point));
  }

  expand(current: Point, state: SearchState): void {
    this.neighbors(current).forEach((neighbor) => {
      this.visit(current, neighbor, state);
    });
  }

  visit(current: Point, neighbor: Point, state: SearchState): void {
    const cost = this.costFrom(current, neighbor, state);

    if (!this.isRevisitable(this.key(neighbor), cost, state)) {
      return;
    }

    this.relax(neighbor, current, cost, state);
  }

  relax(neighbor: Point, current: Point, cost: number, state: SearchState): void {
    const neighborKey = this.key(neighbor);

    state.costs.set(neighborKey, cost);
    state.parents.set(neighborKey, current);
    state.queue.add(neighbor, cost + this.heuristic(neighbor, state.goal));
  }

  costFrom(current: Point, neighbor: Point, state: SearchState): number {
    return state.costs.get(this.key(current))! + this.stepCost(neighbor);
  }

  isRevisitable(key: string, cost: number, state: SearchState): boolean {
    return !state.closed.has(key) && this.isCheaper(key, cost, state);
  }

  isCheaper(key: string, cost: number, state: SearchState): boolean {
    return !state.costs.has(key) || cost < state.costs.get(key)!;
  }

  isWalkable(point: Point): boolean {
    if (!this.map.isInBounds(point.getX(), point.getY())) {
      return false;
    }

    return this.map.isPassable(point.getX(), point.getY());
  }

  neighbors(point: Point): Point[] {
    return NEIGHBOR_OFFSETS.map(([dx, dy]) => this.neighborPoint(point, dx, dy)).filter(
      (neighbor) => this.isWalkable(neighbor)
    );
  }

  neighborPoint(point: Point, dx: number, dy: number): Point {
    return new Point(point.getX() + dx, point.getY() + dy);
  }

  stepCost(point: Point): number {
    return this.map.getTile(point.getX(), point.getY())!.getCost();
  }

  heuristic(point: Point, goal: Point): number {
    const distance = Math.abs(point.getX() - goal.getX()) + Math.abs(point.getY() - goal.getY());

    return distance * gameConfig.world.roadTileCost;
  }

  key(point: Point): string {
    return `${point.getX()},${point.getY()}`;
  }

  buildResult(found: Point | null, state: SearchState): PathResult | null {
    if (!found) {
      return null;
    }

    return this.reconstruct(state.parents, state.costs, found);
  }

  reconstruct(
    parents: Map<string, Point>,
    costs: Map<string, number>,
    current: Point
  ): PathResult {
    const path = [current];
    let node = current;

    while (parents.has(this.key(node))) {
      node = parents.get(this.key(node))!;
      path.unshift(node);
    }

    return { path, cost: costs.get(this.key(current))! };
  }
}
