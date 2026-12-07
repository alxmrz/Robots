import type GameWorld from "@app/core/GameWorld";

/**
 * Отключает гейт питания у мира на время теста.
 *
 * Сценарии, которые проверяют не энергосеть, а добычу или производство, не должны
 * собирать АЭС и ЛЭП: им достаточно объявить все здания питаемыми.
 */
export function powerEveryBuilding(world: GameWorld): void {
  jest.spyOn(world, "isPowered").mockReturnValue(true);
}
