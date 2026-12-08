import type Building from "@app/buildings/Building";
import type BuildingPlacement from "@app/buildings/BuildingPlacement";
import type BuildingRegistry from "@app/buildings/BuildingRegistry";
import type { BuildingCost } from "@app/buildings/BuildingDefinition";
import type ConstructionQueue from "@app/construction/ConstructionQueue";
import type { ResourceType } from "@app/economy/ResourceType";
import type { PowerInfo } from "@app/energy/PowerInfo";
import type { PowerLineZone } from "@app/energy/PowerInfo";
import type Deposit from "@app/world/Deposit";
import type Builder from "@app/units/Builder";
import type Truck from "@app/units/Truck";
import type { ProductionOrderKey } from "@app/production/ProductionOrder";
import type { BuildingType } from "@app/buildings/BuildingType";

/**
 * Узкий контракт мира для планировщика.
 *
 * Планировщик не знает про `GameWorld`, Phaser и Vue: он читает состояние поселения
 * и ставит задачи через эти методы. Реализуется `GameWorld`, поэтому каждое правило
 * можно тестировать на стабе мира.
 */
export interface PlanningWorld {
  getBuildings(): Building[];
  getDeposits(): Deposit[];
  getStorageTotal(type: ResourceType): number;
  getStorageFree(): number;
  getStorageCapacity(): number;
  canAfford(cost: BuildingCost): boolean;
  isPowered(building: Building): boolean;
  getPowerInfo(): PowerInfo;
  getLineZones(): PowerLineZone[];
  getBuilders(): Builder[];
  getTrucks(): Truck[];
  getPendingRequests(): number;
  canSpawnUnit(): boolean;
  getQueue(): ConstructionQueue;
  getRegistry(): BuildingRegistry;
  getPlacement(): BuildingPlacement;
  depositUnder(building: Building): Deposit | null;
  isCellFree(x: number, y: number): boolean;
  planRoadTo(building: Building): void;
  planPowerLinesTo(target: Building): boolean;
  getFactoryProgram(building: Building): ProductionOrderKey[];
  addProductionOrder(building: Building, key: ProductionOrderKey): boolean;
  takePendingRebuild(): BuildingType | null;
}
