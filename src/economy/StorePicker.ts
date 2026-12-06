import { RESOURCE_TYPES, type ResourceType } from "@app/economy/ResourceType";
import type { ResourceStoreSnapshot } from "@app/economy/ResourceStore";
import type WarehouseNetwork from "@app/economy/WarehouseNetwork";
import type Building from "@app/buildings/Building";

export type CostFn = (from: Building, to: Building) => number;

export interface TakeEntry {
  warehouse: Building;
  type: ResourceType;
  amount: number;
}

export type TakePlan = TakeEntry[];

interface RankedSource {
  warehouse: Building;
  amount: number;
  distance: number;
}

/**
 * Выбирает склады под смету и списывает её атомарно.
 *
 * План строится целиком до применения: если суммарно ресурса не хватает хотя бы
 * по одному типу, возвращается `null` и ни один склад не меняется. При выборе
 * склада ближайший к потребителю идёт первым, при равной стоимости — склад с
 * большим остатком этого ресурса; недостающее добирается со следующих складов.
 */
export default class StorePicker {
  public plan(
    network: WarehouseNetwork,
    inputs: ResourceStoreSnapshot,
    cost: CostFn,
    from: Building
  ): TakePlan | null {
    return RESOURCE_TYPES.reduce<TakePlan | null>(
      (plan, type) => this.extend(plan, network, type, inputs[type] ?? 0, cost, from),
      []
    );
  }

  private extend(
    plan: TakePlan | null,
    network: WarehouseNetwork,
    type: ResourceType,
    needed: number,
    cost: CostFn,
    from: Building
  ): TakePlan | null {
    return plan ? this.extendWithType(plan, network, type, needed, cost, from) : null;
  }

  private extendWithType(
    plan: TakePlan,
    network: WarehouseNetwork,
    type: ResourceType,
    needed: number,
    cost: CostFn,
    from: Building
  ): TakePlan | null {
    return needed > 0 ? this.extendWithEntries(plan, network, type, needed, cost, from) : plan;
  }

  private extendWithEntries(
    plan: TakePlan,
    network: WarehouseNetwork,
    type: ResourceType,
    needed: number,
    cost: CostFn,
    from: Building
  ): TakePlan | null {
    const entries = this.entriesFor(network, type, needed, cost, from);

    return entries.length > 0 ? [...plan, ...entries] : null;
  }

  private entriesFor(
    network: WarehouseNetwork,
    type: ResourceType,
    needed: number,
    cost: CostFn,
    from: Building
  ): TakeEntry[] {
    return this.takeEntries(this.rankedSources(network, type, cost, from), type, needed);
  }

  private rankedSources(
    network: WarehouseNetwork,
    type: ResourceType,
    cost: CostFn,
    from: Building
  ): RankedSource[] {
    return network
      .getWarehouseEntries()
      .filter(([, store]) => store.getAmount(type) > 0)
      .map(([warehouse, store]) => ({
        warehouse,
        amount: store.getAmount(type),
        distance: cost(from, warehouse),
      }))
      .sort((first, second) => this.compareSources(first, second));
  }

  private compareSources(first: RankedSource, second: RankedSource): number {
    return first.distance !== second.distance
      ? first.distance - second.distance
      : second.amount - first.amount;
  }

  private takeEntries(sources: RankedSource[], type: ResourceType, needed: number): TakeEntry[] {
    const entries = sources.reduce<TakeEntry[]>(
      (acc, source) => this.appendEntry(acc, source, type, needed),
      []
    );

    return this.plannedTotal(entries) >= needed ? entries : [];
  }

  private appendEntry(
    entries: TakeEntry[],
    source: RankedSource,
    type: ResourceType,
    needed: number
  ): TakeEntry[] {
    const remaining = needed - this.plannedTotal(entries);

    return remaining > 0 ? [...entries, this.entryFor(source, type, remaining)] : entries;
  }

  private entryFor(source: RankedSource, type: ResourceType, remaining: number): TakeEntry {
    return { warehouse: source.warehouse, type, amount: Math.min(source.amount, remaining) };
  }

  private plannedTotal(entries: TakeEntry[]): number {
    return entries.reduce((total, entry) => total + entry.amount, 0);
  }

  public apply(network: WarehouseNetwork, plan: TakePlan): void {
    plan.forEach((entry) => this.applyEntry(network, entry));
  }

  private applyEntry(network: WarehouseNetwork, entry: TakeEntry): void {
    network.getStore(entry.warehouse)?.remove(entry.type, entry.amount);
  }
}
