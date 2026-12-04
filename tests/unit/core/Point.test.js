import Point from "@app/core/Point";

test("Check setting point x and y coords", function () {
    let point = createPoint(1, 2);

    expect(point.getX()).toBe(1);
    expect(point.getY()).toBe(2);
});

test("Check changing x value", function () {
    let point = createPoint();

    point.setX(5);

    expect(point.getX()).toBe(5);
});

test("Check changing y value", function () {
  let point = createPoint();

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

/**
 * @param {int} x
 * @param {int} y
 *
 * @returns {Point}
 */
function createPoint(x = 10, y = 20) {
  return new Point(x, y);
}
