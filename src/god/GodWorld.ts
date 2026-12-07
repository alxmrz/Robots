import type Point from "@app/core/Point";
import type Building from "@app/buildings/Building";
import type Unit from "@app/units/Unit";
import type { ResourceType } from "@app/economy/ResourceType";
import type WorldMap from "@app/world/WorldMap";

/**
 * Узкий контракт мира для инструментов наблюдателя.
 *
 * Инструменты не знают про `GameWorld`, Phaser и Vue: они читают карту, здания и
 * юнитов и наносят урон через эти методы. Реализуется `GameWorld`, поэтому
 * поведение инструментов проверяется на стабе мира.
 */
export interface GodWorld {
  getMap(): WorldMap;
  getBuildings(): Building[];
  getUnits(): Unit[];
  damageBuilding(building: Building, amount: number): number;
  damageUnit(unit: Unit, amount: number): number;
  applyDemolish(building: Building): void;
  addDeposit(target: Point, type: ResourceType): void;
}
