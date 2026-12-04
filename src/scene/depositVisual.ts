import gameConfig from "@app/config/gameConfig";
import type { ResourceVisual } from "@app/config/gameConfig";

const FALLBACK: ResourceVisual = {
  shape: "circle",
  color: gameConfig.scene.deposit.defaultColor,
};

/**
 * Returns the configured shape and colour for a resource deposit.
 * Unknown resources fall back to a plain circle so rendering never breaks.
 */
export default function depositVisual(resourceType: string): ResourceVisual {
  return gameConfig.resources.visuals[resourceType as keyof typeof gameConfig.resources.visuals] ?? FALLBACK;
}
