import type { ResourceStoreSnapshot } from "@app/economy/ResourceStore";
import type { UnitType } from "@app/units/Unit";

export type ProductionOrderKey = "steel" | "wire" | "fuel" | "builder" | "truck";

export interface RecipeOrder {
  key: ProductionOrderKey;
  kind: "recipe";
  inputs: ResourceStoreSnapshot;
  output: ResourceStoreSnapshot;
  seconds: number;
  label: string;
}

export interface UnitOrder {
  key: ProductionOrderKey;
  kind: "unit";
  inputs: ResourceStoreSnapshot;
  output: ResourceStoreSnapshot;
  unitType: UnitType;
  seconds: number;
  label: string;
}

export type ProductionOrder = RecipeOrder | UnitOrder;

export function isUnitOrder(order: ProductionOrder): order is UnitOrder {
  return order.kind === "unit";
}

export interface ProductionInfo {
  current: string;
  progress: number;
  queue: string[];
}
