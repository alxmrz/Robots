import Point from "@app/core/Point";

interface MapFill {
  getWidthTiles(): number;
  getHeightTiles(): number;
  occupy(x: number, y: number): boolean;
}

interface FootprintSize {
  getWidth(): number;
  getHeight(): number;
}

interface Square {
  getX(): number;
  getY(): number;
}

/** Занимает все клетки карты, чтобы в тесте не осталось свободного места. */
export function fillMap(map: MapFill): void {
  range(map.getHeightTiles()).forEach((y) => fillRow(map, y));
}

/** Клетки footprint здания от верхнего левого угла площадки. */
export function footprint(spot: Point, definition: FootprintSize): Point[] {
  return range(definition.getHeight()).flatMap((dy) =>
    range(definition.getWidth()).map((dx) => new Point(spot.getX() + dx, spot.getY() + dy))
  );
}

/** Занимает квадрат вокруг центра радиусом `radius`. */
export function blockSquare(map: MapFill, center: Square, radius: number): void {
  offsets(radius).forEach(([dx, dy]) => map.occupy(center.getX() + dx, center.getY() + dy));
}

function fillRow(map: MapFill, y: number): void {
  range(map.getWidthTiles()).forEach((x) => map.occupy(x, y));
}

function range(length: number): number[] {
  return Array.from({ length }, (_, index) => index);
}

function offsets(radius: number): [number, number][] {
  return range(radius * 2 + 1).flatMap((row) =>
    range(radius * 2 + 1).map((column): [number, number] => [column - radius, row - radius])
  );
}

/** Выполняет действие `count` раз (без ветвлений в теcте). */
export function repeat(count: number, action: () => void): void {
  range(count).forEach(() => action());
}
