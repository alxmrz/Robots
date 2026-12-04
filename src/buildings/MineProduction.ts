import gameConfig from "@app/config/gameConfig";
import type Deposit from "@app/world/Deposit";
import type Building from "@app/buildings/Building";
import type WarehouseNetwork from "@app/economy/WarehouseNetwork";
import type ResourceStore from "@app/economy/ResourceStore";

const MS_PER_SECOND = 1000;

export default class MineProduction {
  private building: Building;

  private deposit: Deposit;

  private warehouse: WarehouseNetwork;

  private elapsedMs: number;

  constructor(building: Building, deposit: Deposit, warehouse: WarehouseNetwork) {
    this.building = building;
    this.deposit = deposit;
    this.warehouse = warehouse;
    this.elapsedMs = 0;
  }

  getBuilding(): Building {
    return this.building;
  }

  update(elapsedMs: number): void {
    if (this.isActive() && elapsedMs > 0) {
      this.elapsedMs += elapsedMs;
      this.produceIntervals();
    }
  }

  produceIntervals(): void {
    while (this.isIntervalReady()) {
      this.elapsedMs -= this.intervalMs();
      this.produceOnce();
    }
  }

  isActive(): boolean {
    return this.building.getState() === "active";
  }

  isIntervalReady(): boolean {
    return this.elapsedMs >= this.intervalMs();
  }

  intervalMs(): number {
    return gameConfig.production.mine.seconds * MS_PER_SECOND;
  }

  produceOnce(): void {
    const amount = this.nextTakeAmount();
    const store = this.targetStore(amount);

    if (!store) {
      return;
    }

    store.add(this.deposit.getResourceType(), this.deposit.take(amount));
  }

  targetStore(amount: number): ResourceStore | null {
    if (amount <= 0) {
      return null;
    }

    return this.warehouse.findStoreWithRoom(amount);
  }

  nextTakeAmount(): number {
    return Math.min(gameConfig.production.mine.amount, this.deposit.getAmount());
  }
}
