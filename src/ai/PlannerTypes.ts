import type Point from "@app/core/Point";
import type { BuildingType } from "@app/buildings/BuildingType";

/** Решение планировщика: какое здание поставить и на какую площадку. */
export interface PlannedSolution {
  type: BuildingType;
  spot: Point;
}
