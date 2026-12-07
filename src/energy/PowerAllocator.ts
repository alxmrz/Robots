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
    const powered = new Set<Building>();
    let remaining = supply;

    for (const consumer of sortConsumers(consumers)) {
      if (remaining < consumer.consumption) {
        break;
      }

      powered.add(consumer.building);
      remaining -= consumer.consumption;
    }

    return powered;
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
