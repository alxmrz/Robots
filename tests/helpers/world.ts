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
  return rows(height).every((dy) => rowFree(world, x, y + dy, width));
}

export function findFreeSpot(world: GameWorld, width: number, height: number): Point {
  const zone = world.getMap().getStartZoneBounds();
  const spot = findSpot(world, width, height, zone);

  if (!spot) {
    throw new Error("нет свободного места");
  }

  return spot;
}

function rowFree(world: GameWorld, x: number, y: number, width: number): boolean {
  return columns(width).every((dx) => world.getMap().isFree(x + dx, y));
}

function findSpot(
  world: GameWorld,
  width: number,
  height: number,
  zone: ZoneRect
): Point | null {
  const row = rows(zone.height - height + 1)
    .map((dy) => zone.y + dy)
    .find((y) => rowHasSpot(world, width, height, zone, y));

  return row === undefined ? null : spotInRow(world, width, height, zone, row);
}

function rowHasSpot(
  world: GameWorld,
  width: number,
  height: number,
  zone: ZoneRect,
  y: number
): boolean {
  return columns(zone.width - width + 1).some((dx) =>
    isAreaFree(world, zone.x + dx, y, width, height)
  );
}

function spotInRow(
  world: GameWorld,
  width: number,
  height: number,
  zone: ZoneRect,
  y: number
): Point | null {
  const x = columns(zone.width - width + 1)
    .map((dx) => zone.x + dx)
    .find((column) => isAreaFree(world, column, y, width, height));

  return x === undefined ? null : new Point(x, y);
}

function rows(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index);
}

function columns(count: number): number[] {
  return rows(count);
}
