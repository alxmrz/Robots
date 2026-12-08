import Point from "@app/core/Point";

test("Check setting point x and y coords", function () {
    const point = createPoint(1, 2);

    expect(point.getX()).toBe(1);
    expect(point.getY()).toBe(2);
});

test("Check changing x value", function () {
    const point = createPoint();

    point.setX(5);

    expect(point.getX()).toBe(5);
});

test("Check changing y value", function () {
  const point = createPoint();

  point.setY(55);

  expect(point.getY()).toBe(55);
});

test("equals сравнивает координаты", function () {
  const point = new Point(1, 2);

  expect(point.equals(new Point(1, 2))).toBe(true);
  expect(point.equals(new Point(2, 1))).toBe(false);
  expect(point.equals(new Point(1, 3))).toBe(false);
});

test("equals безопасен для null и не-Point", function () {
  const point = new Point(1, 2);

  expect(point.equals(null)).toBe(false);
  expect(point.equals(undefined)).toBe(false);
  expect(point.equals({ x: 1, y: 2 })).toBe(false);
});

function createPoint(x?: number, y?: number): Point {
  return new Point(valueOr(x, 10), valueOr(y, 20));
}

function valueOr(value: number | undefined, fallback: number): number {
  return value ?? fallback;
}
