import gameConfig from "@app/config/gameConfig";
import type Building from "@app/buildings/Building";
import type Point from "@app/core/Point";

const ACTIVE_STATE = "active";

/**
 * Связь-кабель между двумя узлами энергосети: опорами, штабом или АЭС.
 *
 * Топология сети считается по явным связям: две опоры в соседних клетках без
 * связи не связаны. Длина связи — минимальное расстояние между клетками двух
 * площадок, поэтому она не зависит от порядка концов; диагональ разрешена.
 */
export default class PowerLink {
  private first: Building;

  private second: Building;

  public constructor(first: Building, second: Building) {
    this.first = first;
    this.second = second;
  }

  public getFirst(): Building {
    return this.first;
  }

  public getSecond(): Building {
    return this.second;
  }

  public connects(building: Building): boolean {
    return building === this.first || building === this.second;
  }

  public other(building: Building): Building {
    if (!this.connects(building)) {
      throw new Error("здание не участвует в связи");
    }

    return this.partner(building);
  }

  private partner(building: Building): Building {
    return building === this.first ? this.second : this.first;
  }

  public getLengthTiles(): number {
    return this.closestCells().reduce(
      (closest, [from, to]) => Math.min(closest, this.distance(from, to)),
      Number.POSITIVE_INFINITY
    );
  }

  public isValid(): boolean {
    return this.areActive() && this.getLengthTiles() <= gameConfig.energy.powerLinkRangeTiles;
  }

  private areActive(): boolean {
    return this.first.getState() === ACTIVE_STATE && this.second.getState() === ACTIVE_STATE;
  }

  private closestCells(): [Point, Point][] {
    return this.first
      .getCells()
      .flatMap((from) => this.second.getCells().map((to): [Point, Point] => [from, to]));
  }

  private distance(first: Point, second: Point): number {
    return Math.hypot(first.getX() - second.getX(), first.getY() - second.getY());
  }
}
