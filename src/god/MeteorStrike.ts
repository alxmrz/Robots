import Point from "@app/core/Point";

/**
 * Полёт метеорита к точке падения по игровому времени.
 *
 * Пока остаток времени больше нуля, удар не применяется; `tick` возвращает
 * `true` ровно в том тике, когда полёт закончился. Остаток не уходит в минус,
 * поэтому мишень видна до удара и не «перелетает» цель при крупном шаге.
 */
export default class MeteorStrike {
  private target: Point;

  private remainingMs: number;

  private struck: boolean;

  public constructor(target: Point, flightMs: number) {
    this.target = new Point(target.getX(), target.getY());
    this.remainingMs = Math.max(0, flightMs);
    this.struck = false;
  }

  public tick(elapsedMs: number): boolean {
    if (this.isIdle(elapsedMs)) {
      return false;
    }

    this.remainingMs = Math.max(0, this.remainingMs - elapsedMs);

    return this.finishIfLanded();
  }

  private isIdle(elapsedMs: number): boolean {
    return this.struck || elapsedMs <= 0;
  }

  private finishIfLanded(): boolean {
    if (this.remainingMs > 0) {
      return false;
    }

    this.struck = true;

    return true;
  }

  public getTarget(): Point {
    return new Point(this.target.getX(), this.target.getY());
  }

  public getRemainingMs(): number {
    return this.remainingMs;
  }

  public hasStruck(): boolean {
    return this.struck;
  }
}
