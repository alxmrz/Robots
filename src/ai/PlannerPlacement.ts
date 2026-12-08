import Point from "@app/core/Point";
import Building from "@app/buildings/Building";
import ConstructionTask from "@app/construction/ConstructionTask";
import type BuildingPlacement from "@app/buildings/BuildingPlacement";
import type BuildingRegistry from "@app/buildings/BuildingRegistry";
import type { BuildingDefinition } from "@app/buildings/BuildingDefinition";
import type { ResourceType } from "@app/economy/ResourceType";
import type WorldMap from "@app/world/WorldMap";
import type Deposit from "@app/world/Deposit";
import type { PlanningWorld } from "@app/ai/PlanningWorld";
import type { PlannedSolution } from "@app/ai/PlannerTypes";

const NEIGHBOR_OFFSETS: [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const ROAD_TYPE = "road";
const ACTIVE_STATE = "active";

/**
 * Детерминированный поиск площадки под новое здание и постановка задачи стройки.
 *
 * Рудник ищется только на месторождение нужного типа с запасом, прочие здания —
 * на свободные клетки рядом с дорогой или активным зданием; если рядом с сетью
 * места нет, берётся первая свободная клетка по тому же порядку, а подъезд
 * проложит `RoadPlanner`. Обход всегда идёт по расстоянию до центра стартовой
 * зоны, затем по `y`, затем по `x`, поэтому одинаковый мир даёт одинаковую
 * площадку. Если места нет вовсе, возвращается `null`, и решение откладывается
 * до следующего такта.
 */
export default class PlannerPlacement {
  private map: WorldMap;

  private placement: BuildingPlacement;

  private registry: BuildingRegistry;

  public constructor(
    map: WorldMap,
    placement: BuildingPlacement,
    registry: BuildingRegistry
  ) {
    this.map = map;
    this.placement = placement;
    this.registry = registry;
  }

  public depositSpot(resource: ResourceType, definition: BuildingDefinition): Point | null {
    const cells = this.depositsOf(resource).flatMap((deposit) => deposit.getCells());

    return this.firstSpot(cells.filter((cell) => this.depositCellFits(definition, cell)));
  }

  public freeSpot(definition: BuildingDefinition): Point | null {
    const cells = this.orderedCells(this.allCells()).filter((cell) =>
      this.placement.canPlace(definition, cell.getX(), cell.getY())
    );
    const networked = cells.filter((cell) => this.touchesNetwork(cell));

    return this.firstSpot(networked.length > 0 ? networked : cells);
  }

  public place(world: PlanningWorld, solution: PlannedSolution): Building {
    const definition = this.registry.get(solution.type);
    const spot = solution.spot;
    const building = new Building(definition, spot.getX(), spot.getY(), "planned");

    this.map.addBuilding(building);
    world.getQueue().add(ConstructionTask.forBuild(definition, building));
    world.planRoadTo(building);

    return building;
  }

  private depositsOf(resource: ResourceType): Deposit[] {
    return this.map
      .getDeposits()
      .filter((deposit) => deposit.getResourceType() === resource)
      .filter((deposit) => deposit.getAmount() > 0);
  }

  private depositCellFits(definition: BuildingDefinition, cell: Point): boolean {
    return this.placement.canPlace(definition, cell.getX(), cell.getY()) && this.isOpenForMine(cell);
  }

  private isOpenForMine(cell: Point): boolean {
    return this.hasNoBuilding(cell) && this.hasFreeNeighbor(cell);
  }

  private hasNoBuilding(cell: Point): boolean {
    return this.map.getBuildingAt(cell.getX(), cell.getY()) === null;
  }

  private hasFreeNeighbor(cell: Point): boolean {
    return NEIGHBOR_OFFSETS.some(([dx, dy]) =>
      this.map.isFree(cell.getX() + dx, cell.getY() + dy)
    );
  }

  private touchesNetwork(cell: Point): boolean {
    return NEIGHBOR_OFFSETS.some(([dx, dy]) =>
      this.isNetworkBuilding(cell.getX() + dx, cell.getY() + dy)
    );
  }

  private isNetworkBuilding(x: number, y: number): boolean {
    const building = this.map.getBuildingAt(x, y);

    return building !== null && this.isConnected(building);
  }

  private isConnected(building: Building): boolean {
    return building.getState() === ACTIVE_STATE || building.getType() === ROAD_TYPE;
  }

  private firstSpot(spots: Point[]): Point | null {
    const [first] = this.orderedCells(spots);

    return first ? new Point(first.getX(), first.getY()) : null;
  }

  private orderedCells(cells: Point[]): Point[] {
    return cells.slice().sort((first, second) => this.compareCells(first, second));
  }

  private compareCells(first: Point, second: Point): number {
    const distanceDiff = this.distanceKey(first) - this.distanceKey(second);

    return distanceDiff !== 0 ? distanceDiff : this.compareAxis(first, second);
  }

  private compareAxis(first: Point, second: Point): number {
    const yDiff = first.getY() - second.getY();

    return yDiff !== 0 ? yDiff : first.getX() - second.getX();
  }

  private distanceKey(cell: Point): number {
    const center = this.startCenter();

    return Math.hypot(cell.getX() - center.getX(), cell.getY() - center.getY());
  }

  private startCenter(): Point {
    const zone = this.map.getStartZoneBounds();

    return new Point(zone.x + zone.width / 2, zone.y + zone.height / 2);
  }

  private allCells(): Point[] {
    return Array.from({ length: this.map.getHeightTiles() }, (_, y) => this.rowCells(y)).flat();
  }

  private rowCells(y: number): Point[] {
    return Array.from({ length: this.map.getWidthTiles() }, (_, x) => new Point(x, y));
  }
}
