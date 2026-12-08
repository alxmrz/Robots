import gameConfig from "@app/config/gameConfig";
import FactoryProgram from "@app/production/FactoryProgram";
import Producer, { type ProductionWorld } from "@app/production/Producer";
import type { ProductionOrder, ProductionOrderKey } from "@app/production/ProductionOrder";
import type Building from "@app/buildings/Building";

/**
 * Завод: выполняет программу заказов по очереди и складывает выход в локальный буфер.
 *
 * Заказ снимается с программы только по завершении цикла, поэтому при нехватке
 * ресурсов первый заказ сохраняет место и не теряет прогресс между стартами.
 */
export default class FactoryProduction extends Producer {
  private program: FactoryProgram;

  public constructor(
    building: Building,
    world: ProductionWorld,
    program?: FactoryProgram,
    bufferCapacity?: number
  ) {
    super(building, world, bufferSize(bufferCapacity));
    this.program = program ?? new FactoryProgram();
  }

  public addOrder(key: ProductionOrderKey): boolean {
    this.program.add(key);

    return true;
  }

  public getProgram(): FactoryProgram {
    return this.program;
  }

  public getProgramKeys(): ProductionOrderKey[] {
    const current = this.getCurrentKey();
    const queued = this.queueOrders().map((order) => order.key);

    return this.withCurrent(current, queued);
  }

  private withCurrent(
    current: ProductionOrderKey | null,
    queued: ProductionOrderKey[]
  ): ProductionOrderKey[] {
    return current ? [current, ...queued] : queued;
  }

  protected nextOrder(): ProductionOrder | null {
    return this.program.peek();
  }

  protected onOrderFinished(): void {
    this.program.shift();
  }

  /** Очередь карточки: ожидающие заказы без текущего — его показывает поле `current`. */
  protected override queueOrders(): ProductionOrder[] {
    return this.program.list().filter((order) => order !== this.current);
  }
}

function bufferSize(capacity: number | undefined): number {
  return capacity ?? gameConfig.production.factory.bufferCapacity;
}
