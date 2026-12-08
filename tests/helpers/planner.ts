import WorldMap from "@app/world/WorldMap";
import BuildingRegistry from "@app/buildings/BuildingRegistry";
import BuildingPlacement from "@app/buildings/BuildingPlacement";
import ConstructionQueue from "@app/construction/ConstructionQueue";
import ResourceStore from "@app/economy/ResourceStore";
import type Deposit from "@app/world/Deposit";
import type { ResourceType } from "@app/economy/ResourceType";
import type Building from "@app/buildings/Building";
import type { BuildingCost } from "@app/buildings/BuildingDefinition";
import type Builder from "@app/units/Builder";
import type Truck from "@app/units/Truck";
import type { PowerInfo } from "@app/energy/PowerInfo";
import type { PowerLineZone } from "@app/energy/PowerInfo";
import type { ProductionOrderKey } from "@app/production/ProductionOrder";
import type { PlanningWorld } from "@app/ai/PlanningWorld";
import type { BuildingType } from "@app/buildings/BuildingType";

export interface PlannerStubOptions {
  deposits?: Deposit[];
  stock?: Partial<Record<ResourceType, number>>;
  capacity?: number;
  powered?: boolean;
  powerInfo?: PowerInfo;
  lineZones?: PowerLineZone[];
  builders?: Builder[];
  trucks?: Truck[];
  canSpawn?: boolean;
  pendingRequests?: number;
  programs?: Map<Building, ProductionOrderKey[]>;
  rebuilds?: BuildingType[];
}

export interface PlannerStubWorld extends PlanningWorld {
  map: WorldMap;
  queue: ConstructionQueue;
  registry: BuildingRegistry;
  placement: BuildingPlacement;
  routes: Building[];
  orders: { building: Building; key: ProductionOrderKey }[];
  programs: Map<Building, ProductionOrderKey[]>;
  rebuilds: BuildingType[];
  stock: ResourceStore;
}

const DEFAULT_CAPACITY = 10000;

interface ResolvedOptions {
  deposits: Deposit[] | null;
  stock: Partial<Record<ResourceType, number>>;
  capacity: number;
  powered: boolean;
  powerInfo: PowerInfo;
  lineZones: PowerLineZone[];
  builders: Builder[];
  trucks: Truck[];
  canSpawn: boolean;
  pendingRequests: number;
  programs: Map<Building, ProductionOrderKey[]>;
  rebuilds: BuildingType[];
}

/**
 * Стаб `PlanningWorld` для тестов потребностей планировщика: карта, очередь и
 * склад настоящие, а всё, что потребности только читают, задаётся опциями.
 */
export function makeStubPlannerWorld(options: PlannerStubOptions = {}): PlannerStubWorld {
  const resolved = resolveOptions(options);
  const map = new WorldMap();
  const registry = new BuildingRegistry();
  const stock = new ResourceStore(resolvedCapacity(resolved, options));
  const queue = new ConstructionQueue();
  const stub = buildStub({ resolved, map, registry, stock, queue });

  seedStock(stub, resolved.stock);

  return stub;
}

function resolveOptions(options: PlannerStubOptions): ResolvedOptions {
  return {
    ...defaults(),
    ...definedOptions(options),
  };
}

function defaults(): ResolvedOptions {
  return {
    deposits: null,
    stock: {},
    capacity: DEFAULT_CAPACITY,
    powered: true,
    powerInfo: emptyPowerInfo(),
    lineZones: [],
    builders: [],
    trucks: [],
    canSpawn: true,
    pendingRequests: 0,
    programs: new Map<Building, ProductionOrderKey[]>(),
    rebuilds: [],
  };
}

function definedOptions(options: PlannerStubOptions): Partial<ResolvedOptions> {
  return Object.fromEntries(
    Object.entries(options).filter(([, value]) => value !== undefined)
  ) as Partial<ResolvedOptions>;
}

interface StubParts {
  resolved: ResolvedOptions;
  map: WorldMap;
  registry: BuildingRegistry;
  stock: ResourceStore;
  queue: ConstructionQueue;
}

function buildStub(parts: StubParts): PlannerStubWorld {
  const { resolved, map, registry, stock, queue } = parts;
  const stub: PlannerStubWorld = {
    map,
    queue,
    registry,
    placement: new BuildingPlacement(map),
    routes: [],
    orders: [],
    programs: resolved.programs,
    rebuilds: resolved.rebuilds,
    stock,
    getBuildings: () => map.getBuildings(),
    getDeposits: () => resolved.deposits ?? map.getDeposits(),
    getStorageTotal: (type) => stock.getAmount(type),
    getStorageFree: () => stock.getFree(),
    getStorageCapacity: () => stock.getCapacity(),
    canAfford: (cost: BuildingCost) => canAfford(stub, cost),
    isPowered: () => resolved.powered,
    getPowerInfo: () => resolved.powerInfo,
    getLineZones: () => resolved.lineZones,
    getBuilders: () => resolved.builders,
    getTrucks: () => resolved.trucks,
    getPendingRequests: () => resolved.pendingRequests,
    canSpawnUnit: () => resolved.canSpawn,
    getQueue: () => queue,
    getRegistry: () => registry,
    getPlacement: () => stub.placement,
    depositUnder: (building: Building) => map.getDepositAt(building.getX(), building.getY()),
    isCellFree: (x: number, y: number) => map.isFree(x, y),
    planRoadTo: (building: Building) => stub.routes.push(building),
    planPowerLinesTo: () => false,
    addProductionOrder: (building: Building, key: ProductionOrderKey) => addOrder(stub, building, key),
    getFactoryProgram: (building: Building) => resolved.programs.get(building) ?? [],
    takePendingRebuild: () => resolved.rebuilds.shift() ?? null,
  };

  return stub;
}

function addOrder(stub: PlannerStubWorld, building: Building, key: ProductionOrderKey): boolean {
  const current = stub.programs.get(building) ?? [];

  stub.orders.push({ building, key });
  stub.programs.set(building, [...current, key]);

  return true;
}

function seedStock(
  stub: PlannerStubWorld,
  stock: Partial<Record<ResourceType, number>>
): void {
  Object.entries(stock).forEach(([type, amount]) =>
    stub.stock.add(type as ResourceType, amount as number)
  );
}

function resolvedCapacity(resolved: ResolvedOptions, options: PlannerStubOptions): number {
  const seeded = Object.values(resolved.stock).reduce((total, amount) => total + amount, 0);
  const capacity = options.capacity ?? resolved.capacity;

  return Math.max(capacity, seeded);
}

function canAfford(world: PlanningWorld, cost: BuildingCost): boolean {
  return Object.entries(cost).every(
    ([type, amount]) => world.getStorageTotal(type as ResourceType) >= (amount ?? 0)
  );
}

function emptyPowerInfo(): PowerInfo {
  return { output: 0, consumption: 0, battery: 0, batteryCapacity: 0 };
}
