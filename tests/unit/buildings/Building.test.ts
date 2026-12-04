import { definition, makeBuilding } from "../../helpers/buildings";
import Building from "@app/buildings/Building";

test("новое здание активно и целое", function () {
  const building = makeBuilding("warehouse");

  expect(building.getState()).toBe("active");
  expect(building.getHp()).toBe(building.getMaxHp());
  expect(building.getMaxHp()).toBe(definition("warehouse").getMaxHp());
});

test("клетки footprint 2 × 2", function () {
  const building = makeBuilding("warehouse", 10, 10);
  const cells = building.getCells().map((cell) => [cell.getX(), cell.getY()]);

  expect(cells).toEqual([
    [10, 10],
    [11, 10],
    [10, 11],
    [11, 11],
  ]);
});

test("клетки штаба 3 × 3", function () {
  const building = makeBuilding("hq", 4, 6);
  const cells = building.getCells();
  const first = cells[0]!;
  const last = cells[8]!;

  expect(cells).toHaveLength(9);
  expect([first.getX(), first.getY()]).toEqual([4, 6]);
  expect([last.getX(), last.getY()]).toEqual([6, 8]);
  expect(building.getWidth()).toBe(3);
  expect(building.getHeight()).toBe(3);
});

test("урон уменьшает прочность", function () {
  const building = makeBuilding("warehouse");

  const dealt = building.damage(300);

  expect(dealt).toBe(300);
  expect(building.getHp()).toBe(500);
});

test("урон больше прочности", function () {
  const building = makeBuilding("warehouse");

  building.damage(99999);

  expect(building.getHp()).toBe(0);
  expect(building.getState()).toBe("destroyed");
});

test("отрицательный урон игнорируется", function () {
  const building = makeBuilding("warehouse");

  expect(building.damage(-5)).toBe(0);
  expect(building.getHp()).toBe(building.getMaxHp());
});

test("ремонт не выше максимума", function () {
  const building = makeBuilding("warehouse");
  building.damage(500);

  expect(building.repair(600)).toBe(500);
  expect(building.getHp()).toBe(building.getMaxHp());
});

test("ремонт целого здания", function () {
  const building = makeBuilding("warehouse");

  expect(building.repair(100)).toBe(0);
  expect(building.repair(-100)).toBe(0);
  expect(building.getHp()).toBe(building.getMaxHp());
});

test("снимок getInfo", function () {
  const building = makeBuilding("warehouse", 10, 10);
  building.damage(100);

  expect(building.getInfo()).toStrictEqual({
    type: "warehouse",
    state: "active",
    hp: 700,
    maxHp: 800,
    x: 10,
    y: 10,
    width: 2,
    height: 2,
  });
});

test("setState меняет состояние", function () {
  const building = makeBuilding("mine", 10, 10, "planned");

  building.setState("under_construction");

  expect(building.getType()).toBe("mine");
  expect(building.getState()).toBe("under_construction");
  expect(building.getDefinition()).toBe(definition("mine"));
});

test("по умолчанию здание запланировано", function () {
  const building = new Building(definition("warehouse"), 1, 2);

  expect(building.getState()).toBe("planned");
  expect(building.getX()).toBe(1);
  expect(building.getY()).toBe(2);
});
