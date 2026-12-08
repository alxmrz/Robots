import Point from "@app/core/Point";
import ResourceStore from "@app/economy/ResourceStore";
import type { ResourceStoreSnapshot } from "@app/economy/ResourceStore";
import type { ResourceType } from "@app/economy/ResourceType";
import type Building from "@app/buildings/Building";
import type { UnitType } from "@app/units/Unit";
import type { ProductionWorld } from "@app/production/Producer";

export interface SpawnedUnit {
  type: UnitType;
  cell: Point;
}

export interface StubWorld extends ProductionWorld {
  stock: ResourceStore;
  spawned: SpawnedUnit[];
  limitReached: boolean;
  powered: boolean;
  exitCell: Point | null;
  takeCalls: ResourceStoreSnapshot[];
}

export function makeStubWorld(options: StubOptions): StubWorld {
  const stock = seedStock(options.stock);
  const stub: StubWorld = {
    stock,
    spawned: [],
    limitReached: isLimitReached(options.limitReached),
    powered: isPoweredOption(options.powered),
    exitCell: resolveExitCell(options.exitCell),
    takeCalls: [],
    hasInputs: (inputs: ResourceStoreSnapshot) => hasAmounts(stock, inputs),
    takeInputs: (_building: Building, inputs: ResourceStoreSnapshot) =>
      takeInputs(stub, inputs),
    canSpawnUnit: () => !stub.limitReached,
    spawnCellFor: () => stub.exitCell,
    spawnUnit: (type: UnitType, cell: Point) => addSpawned(stub, type, cell),
    isPowered: () => stub.powered,
  };

  return stub;
}

function isLimitReached(limitReached: boolean | undefined): boolean {
  return limitReached ?? false;
}

interface StubOptions {
  stock?: Partial<Record<ResourceType, number>>;
  limitReached?: boolean;
  powered?: boolean;
  exitCell?: Point | null;
}

function isPoweredOption(powered: boolean | undefined): boolean {
  return powered ?? true;
}

function addSpawned(stub: StubWorld, type: UnitType, cell: Point): void {
  stub.spawned.push({ type, cell });
}

function seedStock(stock: Partial<Record<ResourceType, number>> | undefined): ResourceStore {
  const store = new ResourceStore(1000);

  Object.entries(stock ?? {}).forEach(([type, amount]) =>
    store.add(type as ResourceType, amount as number)
  );

  return store;
}

function resolveExitCell(exitCell: Point | null | undefined): Point | null {
  return exitCell === undefined ? new Point(5, 5) : exitCell;
}

function takeInputs(stub: StubWorld, inputs: ResourceStoreSnapshot): boolean {
  if (!hasAmounts(stub.stock, inputs)) {
    return false;
  }

  stub.takeCalls.push({ ...inputs });
  Object.entries(inputs).forEach(([type, amount]) =>
    stub.stock.remove(type as ResourceType, amount as number)
  );

  return true;
}

function hasAmounts(store: ResourceStore, inputs: ResourceStoreSnapshot): boolean {
  return (Object.entries(inputs) as [ResourceType, number][]).every(
    ([type, amount]) => store.getAmount(type) >= amount
  );
}
