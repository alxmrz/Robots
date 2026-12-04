import PriorityQueue from "@app/libs/PriorityQueue";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";

const NEIGHBOR_OFFSETS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export default class PathFinder {
  constructor(map) {
    this.map = map;
  }

  findPath(from, to) {
    if (!this.areWalkable(from, to)) {
      return null;
    }

    return this.search(from, to);
  }

  search(from, to) {
    if (from.equals(to)) {
      return { path: [from], cost: 0 };
    }

    const state = this.createState(from, to);

    this.processQueue(state);

    return this.buildResult(state.found, state);
  }

  areWalkable(from, to) {
    return this.isWalkable(from) && this.isWalkable(to);
  }

  createState(from, to) {
    const state = {
      queue: new PriorityQueue(),
      parents: new Map(),
      costs: new Map(),
      closed: new Set(),
      goal: to,
      found: null,
    };

    state.costs.set(this.key(from), 0);
    state.queue.add(from, this.heuristic(from, to));

    return state;
  }

  processQueue(state) {
    while (this.hasWork(state)) {
      this.step(state);
    }
  }

  hasWork(state) {
    return !state.queue.isEmpty() && !state.found;
  }

  step(state) {
    const current = state.queue.shift();

    this.markClosed(state, current);
    state.found = this.foundGoal(current, state.goal);
    this.expandIfSearching(current, state);
  }

  expandIfSearching(current, state) {
    if (state.found) {
      return;
    }

    this.expand(current, state);
  }

  foundGoal(current, goal) {
    if (current.equals(goal)) {
      return current;
    }

    return null;
  }

  markClosed(state, point) {
    state.closed.add(this.key(point));
  }

  expand(current, state) {
    this.neighbors(current).forEach((neighbor) => {
      this.visit(current, neighbor, state);
    });
  }

  visit(current, neighbor, state) {
    const cost = this.costFrom(current, neighbor, state);

    if (!this.isRevisitable(this.key(neighbor), cost, state)) {
      return;
    }

    this.relax(neighbor, current, cost, state);
  }

  relax(neighbor, current, cost, state) {
    const neighborKey = this.key(neighbor);

    state.costs.set(neighborKey, cost);
    state.parents.set(neighborKey, current);
    state.queue.add(neighbor, cost + this.heuristic(neighbor, state.goal));
  }

  costFrom(current, neighbor, state) {
    return state.costs.get(this.key(current)) + this.stepCost(neighbor);
  }

  isRevisitable(key, cost, state) {
    return !state.closed.has(key) && this.isCheaper(key, cost, state);
  }

  isCheaper(key, cost, state) {
    return !state.costs.has(key) || cost < state.costs.get(key);
  }

  isWalkable(point) {
    if (!this.map.isInBounds(point.getX(), point.getY())) {
      return false;
    }

    return this.map.isFree(point.getX(), point.getY());
  }

  neighbors(point) {
    return NEIGHBOR_OFFSETS.map(([dx, dy]) => this.neighborPoint(point, dx, dy)).filter(
      (neighbor) => this.isWalkable(neighbor)
    );
  }

  neighborPoint(point, dx, dy) {
    return new Point(point.getX() + dx, point.getY() + dy);
  }

  stepCost(point) {
    return this.map.getTile(point.getX(), point.getY()).getCost();
  }

  heuristic(point, goal) {
    const distance = Math.abs(point.getX() - goal.getX()) + Math.abs(point.getY() - goal.getY());

    return distance * gameConfig.world.roadTileCost;
  }

  key(point) {
    return `${point.getX()},${point.getY()}`;
  }

  buildResult(found, state) {
    if (!found) {
      return null;
    }

    return this.reconstruct(state.parents, state.costs, found);
  }

  reconstruct(parents, costs, current) {
    const path = [current];
    let node = current;

    while (parents.has(this.key(node))) {
      node = parents.get(this.key(node));
      path.unshift(node);
    }

    return { path, cost: costs.get(this.key(current)) };
  }
}
