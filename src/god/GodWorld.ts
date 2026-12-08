import type Point from "@app/core/Point";
import type Building from "@app/buildings/Building";
import type Unit from "@app/units/Unit";
import type Deposit from "@app/world/Deposit";
import type { ResourceType } from "@app/economy/ResourceType";

/**
 * Узкий контракт мира для инструментов наблюдателя.
 *
 * Инструменты не знают про `GameWorld`, Phaser и Vue: они спрашивают мир, что стоит
 * в клетке, что лежит под зданием и свободна ли площадка, и наносят урон через эти
 * методы. Реализуется `GameWorld`, поэтому поведение инструментов проверяется на
 * стабе мира.
 */
export interface GodWorld {
  getBuildings(): Building[];
  getUnits(): Unit[];
  damageBuilding(building: Building, amount: number): number;
  damageUnit(unit: Unit, amount: number): number;
  applyDemolish(building: Building): void;
  addDeposit(target: Point, type: ResourceType): void;
  buildingAt(x: number, y: number): Building | null;
  depositAt(x: number, y: number): Deposit | null;
  inBounds(x: number, y: number): boolean;
  isCellFree(x: number, y: number): boolean;
}
