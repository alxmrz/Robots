import Point from "@app/core/Point";
import type GameWorld from "@app/core/GameWorld";

interface ZoneRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Поиск свободного прямоугольника в стартовой зоне карты для тестов,
 * которым нужно поставить здание рядом со стартовыми.
 */
export function isAreaFree(
  world: GameWorld,
  x: number,
  y: number,
  width: number,
  height: number
): boolean {
  for (let dy = 0; dy < height; dy += 1) {
    if (!isRowFree(world, x, y + dy, width)) {
      return false;
    }
  }

  return true;
}

export function findFreeSpot(world: GameWorld, width: number, height: number): Point {
  const zone = world.getMap().getStartZoneBounds();
  const spot = findSpotInZone(world, width, height, zone);

  if (!spot) {
    throw new Error("нет свободного места");
  }

  return spot;
}

function isRowFree(world: GameWorld, x: number, y: number, width: number): boolean {
  for (let dx = 0; dx < width; dx += 1) {
    if (!world.getMap().isFree(x + dx, y)) {
      return false;
    }
  }

  return true;
}

function findSpotInZone(
  world: GameWorld,
  width: number,
  height: number,
  zone: ZoneRect
): Point | null {
  for (let y = zone.y; y <= zone.y + zone.height - height; y += 1) {
    const spot = findSpotInRow(world, width, height, y, zone);

    if (spot) {
      return spot;
    }
  }

  return null;
}

function findSpotInRow(
  world: GameWorld,
  width: number,
  height: number,
  y: number,
  zone: ZoneRect
): Point | null {
  for (let x = zone.x; x <= zone.x + zone.width - width; x += 1) {
    if (isAreaFree(world, x, y, width, height)) {
      return new Point(x, y);
    }
  }

  return null;
}
