import type Point from "@app/core/Point";

/** Инструменты наблюдателя, доступные из панели режима бога. */
export type GodTool = "meteor" | "demolish" | "deposit";

/** Результат применения сноса к клетке. */
export type DemolishResult = "ok" | "empty" | "deposit";

/** Сообщение панели о результате последнего вмешательства. */
export type GodMessage =
  | "ok"
  | "empty"
  | "deposit"
  | "occupied"
  | "out_of_bounds"
  | "not_minable"
  | "paused";

/** Снимок режима бога для панели и сцены. */
export interface GodInfo {
  meteorTargets: Point[];
  message: GodMessage | null;
  defeated: boolean;
}
