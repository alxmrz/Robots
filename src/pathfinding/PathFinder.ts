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
  private map: PathMap;

  public constructor(map: PathMap) {
    this.map = map;
  }

  public findPath(from: Point, to: Point): PathResult | null {
    if (!this.areWalkable(from, to)) {
      return null;
    }

    return this.search(from, to);
  }

  private search(from: Point, to: Point): PathResult | null {
    if (from.equals(to)) {
      return { path: [from], cost: 0 };
    }

    const state = this.createState(from, to);

    this.processQueue(state);

    return this.buildResult(state.found, state);
  }

  private areWalkable(from: Point, to: Point): boolean {
    return this.isWalkable(from) && this.isWalkable(to);
  }

  private createState(from: Point, to: Point): SearchState {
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

  private processQueue(state: SearchState): void {
    while (this.hasWork(state)) {
      this.step(state);
    }
  }

  private hasWork(state: SearchState): boolean {
    return !state.queue.isEmpty() && !state.found;
  }

  private step(state: SearchState): void {
    const current = state.queue.shift();

    if (!current) {
      return;
    }

    this.markClosed(state, current);
    state.found = this.foundGoal(current, state.goal);
    this.expandIfSearching(current, state);
  }

  private expandIfSearching(current: Point, state: SearchState): void {
    if (state.found) {
      return;
    }

    this.expand(current, state);
  }

  private foundGoal(current: Point, goal: Point): Point | null {
    if (current.equals(goal)) {
      return current;
    }

    return null;
  }

  private markClosed(state: SearchState, point: Point): void {
    state.closed.add(this.key(point));
  }

  private expand(current: Point, state: SearchState): void {
    this.neighbors(current).forEach((neighbor) => {
      this.visit(current, neighbor, state);
    });
  }

  private visit(current: Point, neighbor: Point, state: SearchState): void {
    const cost = this.costFrom(current, neighbor, state);

    if (!this.isRevisitable(this.key(neighbor), cost, state)) {
      return;
    }

    this.relax(neighbor, current, cost, state);
  }

  private relax(neighbor: Point, current: Point, cost: number, state: SearchState): void {
    const neighborKey = this.key(neighbor);

    state.costs.set(neighborKey, cost);
    state.parents.set(neighborKey, current);
    state.queue.add(neighbor, cost + this.heuristic(neighbor, state.goal));
  }

  private costFrom(current: Point, neighbor: Point, state: SearchState): number {
    return this.costOf(this.key(current), state) + this.stepCost(neighbor);
  }

  private costOf(key: string, state: SearchState): number {
    return state.costs.get(key) ?? 0;
  }

  private isRevisitable(key: string, cost: number, state: SearchState): boolean {
    return !state.closed.has(key) && this.isCheaper(key, cost, state);
  }

  private isCheaper(key: string, cost: number, state: SearchState): boolean {
    return !state.costs.has(key) || cost < this.costOf(key, state);
  }

  private isWalkable(point: Point): boolean {
    if (!this.map.isInBounds(point.getX(), point.getY())) {
      return false;
    }

    return this.map.isPassable(point.getX(), point.getY());
  }

  private neighbors(point: Point): Point[] {
    return NEIGHBOR_OFFSETS.map(([dx, dy]) => this.neighborPoint(point, dx, dy)).filter(
      (neighbor) => this.isWalkable(neighbor)
    );
  }

  private neighborPoint(point: Point, dx: number, dy: number): Point {
    return new Point(point.getX() + dx, point.getY() + dy);
  }

  private stepCost(point: Point): number {
    const tile = this.map.getTile(point.getX(), point.getY());

    return tile ? tile.getCost() : gameConfig.world.defaultTileCost;
  }

  private heuristic(point: Point, goal: Point): number {
    const distance = Math.abs(point.getX() - goal.getX()) + Math.abs(point.getY() - goal.getY());

    return distance * gameConfig.world.roadTileCost;
  }

  private key(point: Point): string {
    return `${point.getX()},${point.getY()}`;
  }

  private buildResult(found: Point | null, state: SearchState): PathResult | null {
    if (!found) {
      return null;
    }

    return this.reconstruct(state.parents, state.costs, found);
  }

  private reconstruct(
    parents: Map<string, Point>,
    costs: Map<string, number>,
    current: Point
  ): PathResult {
    const path = this.collectPath(parents, current);

    return { path, cost: costs.get(this.key(current)) ?? 0 };
  }

  private collectPath(parents: Map<string, Point>, from: Point): Point[] {
    const path = [from];
    let node = from;
    let parent = parents.get(this.key(node));

    while (parent) {
      path.unshift(parent);
      node = parent;
      parent = parents.get(this.key(node));
    }

    return path;
  }
}
