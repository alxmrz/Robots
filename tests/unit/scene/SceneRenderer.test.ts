import SceneRenderer from "@app/scene/SceneRenderer";
import WorldMap from "@app/world/WorldMap";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import { withSceneStubs } from "../../helpers/scene";
import type { ShapeStub } from "../../helpers/scene";
import type { ResourceType } from "@app/economy/ResourceType";
import type { DepositShape, SceneLike } from "@app/scene/SceneRenderer";

interface SceneFactoriesMock extends Record<string, jest.Mock> {
  grid: jest.Mock;
  circle: jest.Mock;
  rectangle: jest.Mock;
  polygon: jest.Mock;
  text: jest.Mock;
}

interface SceneHarness {
  add: SceneFactoriesMock;
}

type PolygonCall = [number, number, { x: number; y: number }[], number];

interface RendererSetup {
  scene: SceneHarness;
  map: WorldMap;
  renderer: SceneRenderer;
}

function makeRenderer(deposits: Deposit[] = []): RendererSetup {
  const map = new WorldMap();
  const scene = withSceneStubs({ add: {} as SceneFactoriesMock }) as unknown as SceneHarness;
  scene.add.grid = jest.fn().mockReturnValue({
    setOrigin: jest.fn().mockReturnThis(),
    setStrokeStyle: jest.fn().mockReturnThis(),
    setCellPadding: jest.fn().mockReturnThis(),
  });
  scene.add.circle = jest.fn().mockReturnValue(shapeMock());
  scene.add.rectangle = jest.fn().mockReturnValue(shapeMock());
  scene.add.polygon = jest.fn().mockReturnValue(shapeMock());
  scene.add.text = jest.fn().mockImplementation((x, y, text) => ({
    text,
    setOrigin: jest.fn().mockReturnThis(),
    setColor: jest.fn().mockReturnThis(),
    destroy: jest.fn(),
  }));

  deposits.forEach((deposit) => map.addDeposit(deposit));

  const renderer = new SceneRenderer(scene as unknown as SceneLike, map);
  renderer.render();

  return { scene, map, renderer };
}

function shapeMock(): ShapeStub {
  return {
    setOrigin: jest.fn().mockReturnThis(),
    setStrokeStyle: jest.fn().mockReturnThis(),
    setFillStyle: jest.fn().mockReturnThis(),
    destroy: jest.fn(),
  };
}

function makeDeposit(resourceType: ResourceType | string = "stone", amount = 600): Deposit {
  return new Deposit(resourceType as ResourceType, amount, [
    new Point(10, 10),
    new Point(9, 10),
    new Point(11, 10),
    new Point(10, 9),
    new Point(10, 11),
  ]);
}

function depositRadiusPx(): number {
  return (gameConfig.world.tileSizePx * gameConfig.scene.deposit.sizeRatio) / 2;
}

function assertInscribed(points: { x: number; y: number }[], radius: number): void {
  points.forEach((point) => {
    expect(Math.hypot(point.x - radius, point.y - radius)).toBeCloseTo(radius);
  });
}

function polygonCalls(scene: SceneHarness): PolygonCall[] {
  return scene.add.polygon.mock.calls as unknown as PolygonCall[];
}

test("render рисует сетку и все месторождения без подписей", function () {
  const { scene } = makeRenderer([makeDeposit("stone"), makeDeposit("iron_ore")]);

  expect(scene.add.grid).toHaveBeenCalledTimes(1);
  expect(scene.add.grid.mock.calls[0][0]).toBe(0);
  expect(scene.add.grid.mock.calls[0][1]).toBe(0);
  expect(scene.add.grid.mock.calls[0][2]).toBe(gameConfig.world.widthPx);
  expect(scene.add.grid.mock.calls[0][3]).toBe(gameConfig.world.heightPx);
  expect(scene.add.grid.mock.calls[0][4]).toBe(gameConfig.world.tileSizePx);
  expect(scene.add.text).not.toHaveBeenCalled();
});

test("камень рисуется кругом своего цвета", function () {
  const { scene } = makeRenderer([makeDeposit("stone")]);
  const visual = gameConfig.resources.visuals.stone!;

  expect(scene.add.circle).toHaveBeenCalledTimes(1);
  expect(scene.add.circle.mock.calls[0][3]).toBe(visual.color);
});

test("железо рисуется квадратом своего цвета", function () {
  const { scene } = makeRenderer([makeDeposit("iron_ore")]);
  const visual = gameConfig.resources.visuals.iron_ore!;

  expect(scene.add.rectangle).toHaveBeenCalledTimes(1);
  expect(scene.add.rectangle.mock.calls[0][4]).toBe(visual.color);
});

test("медь рисуется ромбом своего цвета", function () {
  const { scene } = makeRenderer([makeDeposit("copper_ore")]);
  const visual = gameConfig.resources.visuals.copper_ore!;

  expect(scene.add.polygon).toHaveBeenCalledTimes(1);
  expect(polygonCalls(scene)[0]![2]).toHaveLength(4);
  expect(polygonCalls(scene)[0]![3]).toBe(visual.color);
});

test("ромб вписан в радиус и закреплён на пиксельном центре клетки", function () {
  const { scene, map } = makeRenderer([makeDeposit("copper_ore")]);
  const radius = depositRadiusPx();
  const center = map.cellToPixels(10, 10);
  const [x, y, points] = polygonCalls(scene)[0]!;

  expect(x).toBe(center.getX() - radius);
  expect(y).toBe(center.getY() - radius);
  assertInscribed(points, radius);
});

test("ромб закреплён по верхнему левому углу от нулевого origin", function () {
  const { scene } = makeRenderer([makeDeposit("copper_ore")]);
  const shape = scene.add.polygon.mock.results[0]!.value as DepositShape & { setOrigin: jest.Mock };

  expect(shape.setOrigin).toHaveBeenCalledWith(0, 0);
});

test("ромб направлен вершинами вверх, вниз, влево и вправо", function () {
  const { scene } = makeRenderer([makeDeposit("copper_ore")]);
  const radius = depositRadiusPx();
  const points = polygonCalls(scene)[0]![2];

  expect(points[0]!.x).toBeCloseTo(radius);
  expect(points[0]!.y).toBeCloseTo(0);
  expect(points[1]!.x).toBeCloseTo(radius * 2);
  expect(points[1]!.y).toBeCloseTo(radius);
  expect(points[2]!.x).toBeCloseTo(radius);
  expect(points[2]!.y).toBeCloseTo(radius * 2);
  expect(points[3]!.x).toBeCloseTo(0);
  expect(points[3]!.y).toBeCloseTo(radius);
});

test("уран рисуется треугольником своего цвета", function () {
  const { scene } = makeRenderer([makeDeposit("uranium_ore")]);
  const visual = gameConfig.resources.visuals.uranium_ore!;

  expect(scene.add.polygon).toHaveBeenCalledTimes(1);
  expect(polygonCalls(scene)[0]![2]).toHaveLength(3);
  expect(polygonCalls(scene)[0]![3]).toBe(visual.color);
});

test("треугольник вписан в радиус и закреплён на пиксельном центре клетки", function () {
  const { scene, map } = makeRenderer([makeDeposit("uranium_ore")]);
  const radius = depositRadiusPx();
  const center = map.cellToPixels(10, 10);
  const [x, y, points] = polygonCalls(scene)[0]!;

  expect(x).toBe(center.getX() - radius);
  expect(y).toBe(center.getY() - radius);
  assertInscribed(points, radius);
  expect(points[0]!.x).toBeCloseTo(radius);
  expect(points[0]!.y).toBeCloseTo(0);
});

test("у каждого ресурса свой цвет", function () {
  const colors = Object.values(gameConfig.resources.visuals).map((visual) => visual.color);

  expect(new Set(colors).size).toBe(colors.length);
});

test("неизвестный ресурс рисуется кругом цвета по умолчанию", function () {
  const { scene } = makeRenderer([makeDeposit("gold")]);

  expect(scene.add.circle).toHaveBeenCalledTimes(1);
  expect(scene.add.circle.mock.calls[0][3]).toBe(gameConfig.scene.deposit.defaultColor);
});

test("неизвестная фигура рисуется кругом", function () {
  const { scene, renderer } = makeRenderer();
  const point = new Point(50, 50);

  renderer.createShape("hexagon", point, 0x123456);

  expect(scene.add.circle).toHaveBeenCalledTimes(1);
  expect(scene.add.circle.mock.calls[0][3]).toBe(0x123456);
});

test("имя фигуры из прототипа не вызывает метод Object", function () {
  const { scene, renderer } = makeRenderer();
  const point = new Point(50, 50);

  renderer.createShape("toString", point, 0x123456);

  expect(scene.add.circle).toHaveBeenCalledTimes(1);
  expect(scene.add.circle.mock.calls[0][3]).toBe(0x123456);
  expect(scene.add.polygon).not.toHaveBeenCalled();
});

test("drawPolygon с числом сторон меньше трёх рисует треугольник", function () {
  const { scene, renderer } = makeRenderer();
  const point = new Point(50, 50);

  renderer.drawPolygon(point, 0x123456, 2);
  renderer.drawPolygon(point, 0x123456, 0);

  expect(scene.add.polygon).toHaveBeenCalledTimes(2);
  expect(polygonCalls(scene)[0]![2]).toHaveLength(3);
  expect(polygonCalls(scene)[1]![2]).toHaveLength(3);
});

test("drawPolygon рисует правильный многоугольник для любого числа сторон", function () {
  const { scene, renderer } = makeRenderer();
  const point = new Point(50, 50);

  renderer.drawPolygon(point, 0x123456, 6);

  const points = polygonCalls(scene)[0]![2];
  expect(points).toHaveLength(6);
  assertInscribed(points, depositRadiusPx());
});

test("каждая фигура месторождения создаётся с обычной границей", function () {
  const resources = ["stone", "iron_ore", "copper_ore", "uranium_ore"];
  const { scene } = makeRenderer(resources.map((resource) => makeDeposit(resource)));
  const calls = [
    ...scene.add.circle.mock.results,
    ...scene.add.rectangle.mock.results,
    ...scene.add.polygon.mock.results,
  ];

  expect(calls).toHaveLength(resources.length);
  calls.forEach((result) => {
    expect((result.value as DepositShape).setStrokeStyle).toHaveBeenCalledWith(
      gameConfig.scene.deposit.strokeWidth,
      gameConfig.scene.deposit.strokeColor
    );
  });
});

test("getShape возвращает фигуру месторождения и undefined для чужого", function () {
  const deposit = makeDeposit("stone");
  const { scene, renderer } = makeRenderer([deposit]);

  expect(renderer.getShape(deposit)).toBe(scene.add.circle.mock.results[0]!.value);
  expect(renderer.getShape(makeDeposit("stone"))).toBeUndefined();
});

test("getSelected до выбора возвращает null", function () {
  const { renderer } = makeRenderer();

  expect(renderer.getSelected()).toBeNull();
});

test("select подсвечивает границу выбранного месторождения", function () {
  const deposit = makeDeposit("stone");
  const { renderer } = makeRenderer([deposit]);
  const shape = renderer.getShape(deposit) as DepositShape & { setStrokeStyle: jest.Mock };
  const config = gameConfig.scene.deposit;

  renderer.select(deposit);

  expect(shape.setStrokeStyle).toHaveBeenCalledWith(
    config.selectionStrokeWidth,
    config.selectionColor
  );
});

test("select снимает подсветку с предыдущего месторождения", function () {
  const first = makeDeposit("stone");
  const second = makeDeposit("iron_ore");
  const { renderer } = makeRenderer([first, second]);
  const firstShape = renderer.getShape(first) as DepositShape & { setStrokeStyle: jest.Mock };
  const secondShape = renderer.getShape(second) as DepositShape & { setStrokeStyle: jest.Mock };

  renderer.select(first);
  renderer.select(second);

  expect(firstShape.setStrokeStyle).toHaveBeenLastCalledWith(
    gameConfig.scene.deposit.strokeWidth,
    gameConfig.scene.deposit.strokeColor
  );
  expect(secondShape.setStrokeStyle).toHaveBeenLastCalledWith(
    gameConfig.scene.deposit.selectionStrokeWidth,
    gameConfig.scene.deposit.selectionColor
  );
});

test("clearSelection возвращает обычную границу и безопасен без выбора", function () {
  const deposit = makeDeposit("stone");
  const { renderer } = makeRenderer([deposit]);
  const shape = renderer.getShape(deposit) as DepositShape & { setStrokeStyle: jest.Mock };

  renderer.clearSelection();
  renderer.select(deposit);
  renderer.clearSelection();

  expect(shape.setStrokeStyle).toHaveBeenLastCalledWith(
    gameConfig.scene.deposit.strokeWidth,
    gameConfig.scene.deposit.strokeColor
  );
  expect(renderer.getSelected()).toBeNull();
});

test("select для месторождения без фигуры не падает", function () {
  const { renderer } = makeRenderer();
  const orphan = makeDeposit("stone");

  expect(() => renderer.select(orphan)).not.toThrow();
  expect(renderer.getSelected()).toBe(orphan);
});

test("clearSelection при выбранном месторождении без фигуры не падает", function () {
  const { renderer } = makeRenderer();
  const orphan = makeDeposit("stone");
  renderer.select(orphan);

  expect(() => renderer.clearSelection()).not.toThrow();
  expect(renderer.getSelected()).toBeNull();
});
