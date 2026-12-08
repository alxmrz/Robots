import type Building from "@app/buildings/Building";
import type { PowerConsumer } from "@app/energy/PowerInfo";

/**
 * Раздаёт доступную мощность потребителям по приоритету.
 *
 * Чем больше число приоритета, тем важнее здание; при равенстве приоритета
 * питание сохраняет раньше подключённый. Раздача идёт от сильного приоритета к
 * слабому и останавливается на первом потребителе, которому мощности уже не
 * хватило: этот и все следующие остаются без питания, то есть отключение идёт
 * от слабого приоритета к сильному.
 */
export default class PowerAllocator {
  public allocate(consumers: PowerConsumer[], supply: number): Set<Building> {
    const sorted = sortConsumers(consumers);

    return new Set(this.affordable(sorted, supply).map((consumer) => consumer.building));
  }

  private affordable(consumers: PowerConsumer[], supply: number): PowerConsumer[] {
    const first = consumers[0];

    return first === undefined ? [] : this.affordableFrom(first, consumers.slice(1), supply);
  }

  private affordableFrom(
    first: PowerConsumer,
    rest: PowerConsumer[],
    supply: number
  ): PowerConsumer[] {
    return supply < first.consumption
      ? []
      : [first, ...this.affordable(rest, supply - first.consumption)];
  }
}

function sortConsumers(consumers: PowerConsumer[]): PowerConsumer[] {
  return consumers
    .slice()
    .sort(
      (first, second) =>
        second.priority - first.priority || first.connectedAt - second.connectedAt
    );
}
