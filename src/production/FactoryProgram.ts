import OrderCatalog from "@app/production/OrderCatalog";
import type { ProductionOrder, ProductionOrderKey } from "@app/production/ProductionOrder";

/**
 * FIFO-программа завода: упорядоченная очередь заказов.
 *
 * Программа не решает, что производить, — она хранит порядок, заданный владельцем
 * программы. Заказ снимается только по завершении, поэтому при нехватке ресурсов
 * первый заказ сохраняет своё место.
 */
export default class FactoryProgram {
  private orders: ProductionOrder[];

  private catalog: OrderCatalog;

  public constructor(catalog: OrderCatalog = new OrderCatalog()) {
    this.orders = [];
    this.catalog = catalog;
  }

  public add(key: ProductionOrderKey): void {
    this.orders.push(this.catalog.orderFor(key));
  }

  public peek(): ProductionOrder | null {
    return this.orders[0] ?? null;
  }

  public shift(): ProductionOrder | null {
    return this.orders.shift() ?? null;
  }

  public list(): ProductionOrder[] {
    return this.orders.slice();
  }

  public size(): number {
    return this.orders.length;
  }

  public isEmpty(): boolean {
    return this.orders.length === 0;
  }
}
