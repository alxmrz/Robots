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
  exitCell: Point | null;
  takeCalls: ResourceStoreSnapshot[];
}

export function makeStubWorld(options: {
  stock?: Partial<Record<ResourceType, number>>;
  limitReached?: boolean;
  exitCell?: Point | null;
} = {}): StubWorld {
  const stock = new ResourceStore(1000);

  Object.entries(options.stock ?? {}).forEach(([type, amount]) =>
    stock.add(type as ResourceType, amount as number)
  );

  const stub: StubWorld = {
    stock,
    spawned: [],
    limitReached: options.limitReached ?? false,
    exitCell: options.exitCell === undefined ? new Point(5, 5) : options.exitCell,
    takeCalls: [],
    hasInputs: (inputs: ResourceStoreSnapshot) => hasAmounts(stock, inputs),
    takeInputs: (_building: Building, inputs: ResourceStoreSnapshot) => {
      if (!hasAmounts(stock, inputs)) {
        return false;
      }

      stub.takeCalls.push({ ...inputs });
      Object.entries(inputs).forEach(([type, amount]) =>
        stock.remove(type as ResourceType, amount as number)
      );

      return true;
    },
    canSpawnUnit: () => !stub.limitReached,
    spawnCellFor: () => stub.exitCell,
    spawnUnit: (type: UnitType, cell: Point) => {
      stub.spawned.push({ type, cell });
    },
  };

  return stub;
}

function hasAmounts(store: ResourceStore, inputs: ResourceStoreSnapshot): boolean {
  return (Object.entries(inputs) as [ResourceType, number][]).every(
    ([type, amount]) => store.getAmount(type) >= amount
  );
}
