import Point from "@app/core/Point";
import type { BuildingDefinition } from "@app/buildings/BuildingDefinition";
import type Deposit from "@app/world/Deposit";

export interface PlacementMap {
  isInBounds(x: number, y: number): boolean;
  isFree(x: number, y: number): boolean;
  getDepositAt(x: number, y: number): Deposit | null;
}

export default class BuildingPlacement {
  private map: PlacementMap;

  public constructor(map: PlacementMap) {
    this.map = map;
  }

  public canPlace(definition: BuildingDefinition, x: number, y: number): boolean {
    return footprintCells(definition, x, y).every((cell) => this.cellAllows(definition, cell));
  }

  private cellAllows(definition: BuildingDefinition, cell: Point): boolean {
    return definition.requiresDeposit()
      ? this.map.getDepositAt(cell.getX(), cell.getY()) !== null
      : this.map.isFree(cell.getX(), cell.getY());
  }
}

function footprintCells(definition: BuildingDefinition, x: number, y: number): Point[] {
  const cells: Point[] = [];

  for (let dy = 0; dy < definition.getHeight(); dy += 1) {
    for (let dx = 0; dx < definition.getWidth(); dx += 1) {
      cells.push(new Point(x + dx, y + dy));
    }
  }

  return cells;
}
