import gameConfig from "@app/config/gameConfig";

/**
 * Урон метеорита по цели с максимальной прочностью `maxHp`.
 *
 * Слабая цель получает базовый урон, а цель прочнее базы — ещё и не меньше
 * гарантированной доли максимальной прочности, чтобы один удар не оставлял
 * крепкую цель почти целой.
 */
export function meteorDamage(maxHp: number): number {
  const { meteorDamage: base, meteorGuaranteedFraction } = gameConfig.god;

  return maxHp > base ? Math.max(base, Math.ceil(maxHp * meteorGuaranteedFraction)) : base;
}
