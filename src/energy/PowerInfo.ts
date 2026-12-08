import type Building from "@app/buildings/Building";
import type Point from "@app/core/Point";

/**
 * Снимок баланса энергосети для панели наблюдателя.
 *
 * `battery` — текущий заряд батареи штаба, `batteryCapacity` — её ёмкость;
 * при разрушенном штабе батареи нет, и оба значения равны нулю.
 */
export interface PowerInfo {
  output: number;
  consumption: number;
  battery: number;
  batteryCapacity: number;
}

/** Зона действия активной ЛЭП: её клетка и радиус покрытия в клетках. */
export interface PowerLineZone {
  cell: Point;
  radius: number;
}

/** Конец связи в координатах центров площадок, без доменного `Point`. */
export interface PowerLinkCell {
  x: number;
  y: number;
}

/** Снимок проложенной связи для сцены и панели наблюдателя. */
export interface PowerLinkInfo {
  first: PowerLinkCell;
  second: PowerLinkCell;
}

/** Питание здания: `null` — здание не является потребителем энергии. */
export type PoweredState = boolean | null;

/** Потребитель, которого энергосеть может подключить или отключить. */
export interface PowerConsumer {
  building: Building;
  consumption: number;
  priority: number;
  connectedAt: number;
}

export function emptyPowerInfo(): PowerInfo {
  return { output: 0, consumption: 0, battery: 0, batteryCapacity: 0 };
}
