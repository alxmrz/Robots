import gameConfig from "@app/config/gameConfig";
import OrderCatalog from "@app/production/OrderCatalog";
import Producer, { type ProductionWorld } from "@app/production/Producer";
import type { ProductionOrder } from "@app/production/ProductionOrder";
import type Building from "@app/buildings/Building";

/**
 * Преобразователь урана: непрерывный цикл топлива без программы заказов.
 *
 * Пока есть вход и место в буфере, следующий цикл стартует сам. Отдельная
 * очередь не нужна: у преобразователя всего один рецепт.
 */
export default class ConverterProduction extends Producer {
  private catalog: OrderCatalog;

  public constructor(
    building: Building,
    world: ProductionWorld,
    catalog?: OrderCatalog,
    bufferCapacity?: number
  ) {
    super(building, world, bufferSize(bufferCapacity));
    this.catalog = catalog ?? new OrderCatalog();
  }

  protected nextOrder(): ProductionOrder | null {
    return this.catalog.orderFor("fuel");
  }

  protected onOrderFinished(): void {
    // Цикл повторяется сам: следующего заказа в программе нет.
  }
}

function bufferSize(capacity: number | undefined): number {
  return capacity ?? gameConfig.production.converter.bufferCapacity;
}
