import gameConfig from "@app/config/gameConfig";
import type { PlanningWorld } from "@app/ai/PlanningWorld";
import type { PlannerNeed } from "@app/ai/PlannerNeed";

/**
 * Такт планировщика: копит игровое время и раз в `planner.intervalMs` разбирает
 * потребности в фиксированном порядке.
 *
 * За такт принимается не больше одного решения — первая потребность, вернувшая
 * `true`, останавливает разбор. Переполненная очередь задач тоже останавливает
 * такт: новые задачи не ставятся, пока старые не рассосутся.
 */
export default class Planner {
  private world: PlanningWorld;

  private needs: PlannerNeed[];

  private elapsedMs: number;

  public constructor(world: PlanningWorld, needs: PlannerNeed[]) {
    this.world = world;
    this.needs = needs;
    this.elapsedMs = 0;
  }

  public update(elapsedMs: number): void {
    if (elapsedMs <= 0) {
      return;
    }

    this.elapsedMs += elapsedMs;
    this.evaluateIfDue();
  }

  private evaluateIfDue(): void {
    if (this.elapsedMs < gameConfig.planner.intervalMs) {
      return;
    }

    this.elapsedMs = 0;
    this.evaluate();
  }

  public evaluate(): void {
    if (this.world.getQueue().size() >= gameConfig.planner.queueLimit) {
      return;
    }

    this.needs.some((need) => need.plan());
  }
}
