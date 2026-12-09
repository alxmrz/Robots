import SceneRenderer from "@app/scene/SceneRenderer";
import WorldMap from "@app/world/WorldMap";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import { withSceneStubs } from "../../helpers/scene";
import { graphicsStub } from "../../helpers/scene";
import type { ShapeStub, TextStub } from "../../helpers/scene";
import type { ResourceType } from "@app/economy/ResourceType";
import type { DepositShape, SceneLike } from "@app/scene/SceneRenderer";
import type Building from "@app/buildings/Building";
import type Unit from "@app/units/Unit";
import type GameWorld from "@app/core/GameWorld";
import { makeBuilding } from "../../helpers/buildings";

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
    destroy: jest.fn(),
  });
  scene.add.circle = jest.fn().mockImplementation(() => shapeMock());
  scene.add.rectangle = jest.fn().mockImplementation(() => shapeMock());
  scene.add.polygon = jest.fn().mockImplementation(() => shapeMock());
  scene.add.text = jest.fn().mockImplementation((x, y, text) => textMock(x, y, text));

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
    setPosition: jest.fn().mockReturnThis(),
    destroy: jest.fn(),
  };
}

function textMock(x: number, y: number, text: string): TextStub {
  const label: TextStub = {
    x,
    y,
    text,
    setOrigin: jest.fn().mockReturnThis(),
    setStrokeStyle: jest.fn().mockReturnThis(),
    setFillStyle: jest.fn().mockReturnThis(),
    setColor: jest.fn().mockReturnThis(),
    setStyle: jest.fn().mockReturnThis(),
    setText: jest.fn(function (value: string) {
      label.text = value;
      return label;
    }),
    destroy: jest.fn(),
  };

  return label;
}

function makeDeposit(resourceType?: ResourceType | string, amount?: number): Deposit {
  return new Deposit((resourceType ?? "stone") as ResourceType, depositAmount(amount), [
    new Point(10, 10),
    new Point(9, 10),
    new Point(11, 10),
    new Point(10, 9),
    new Point(10, 11),
  ]);
}

function depositAmount(amount: number | undefined): number {
  return amount ?? 600;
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

function makeWorld(overrides: Partial<{ buildings: Building[]; units: Unit[] }> = {}): GameWorld {
  return {
    getDeposits: () => [],
    getBuildings: () => overrides.buildings ?? [],
    getUnits: () => overrides.units ?? [],
    getLastPath: () => null,
    getLineZones: () => [],
    getPowerLinks: () => [],
    getGodInfo: () => ({ meteorTargets: [] }),
  } as unknown as GameWorld;
}

interface PathSceneHarness extends SceneHarness {
  add: SceneFactoriesMock & { graphics: jest.Mock };
}

function makePathScene(): { scene: PathSceneHarness; renderer: SceneRenderer; graphics: Record<string, jest.Mock> } {
  const setup = makeRenderer();
  const scene = setup.scene as PathSceneHarness;
  const graphics: Record<string, jest.Mock> = {};
  graphics.lineStyle = jest.fn().mockReturnValue(graphics);
  graphics.beginPath = jest.fn().mockReturnValue(graphics);
  graphics.moveTo = jest.fn().mockReturnValue(graphics);
  graphics.lineTo = jest.fn().mockReturnValue(graphics);
  graphics.strokePath = jest.fn().mockReturnValue(graphics);
  graphics.destroy = jest.fn();
  scene.add.graphics = jest.fn().mockReturnValue(graphics);

  return { scene, renderer: setup.renderer, graphics };
}

function makeUnit(x?: number, y?: number, type?: string): Unit {
  const cell = new Point(unitPixels(x, DEFAULT_X), unitPixels(y, DEFAULT_Y));

  return {
    getType: () => typeOrBuilder(type),
    getPixelPosition: () => cell,
    getInfo: () => ({ state: "" }),
  } as unknown as Unit;
}

const DEFAULT_X = 3;

const DEFAULT_Y = 4;

function typeOrBuilder(type: string | undefined): string {
  return type ?? "builder";
}

function unitPixels(cell: number | undefined, fallback: number): number {
  return (cell ?? fallback) * 50 + 25;
}

function makeTruckUnit(state: string, x?: number, y?: number): Unit {
  return {
    getType: () => "truck",
    getPixelPosition: () => new Point(unitPixels(x, 3), unitPixels(y, 4)),
    getInfo: () => ({ state }),
  } as unknown as Unit;
}

test("render рисует сетку и подписи месторождений", function () {
  const { scene } = makeRenderer([makeDeposit("stone"), makeDeposit("iron_ore")]);

  expect(scene.add.grid).toHaveBeenCalledTimes(1);
  expect(scene.add.grid.mock.calls[0][0]).toBe(0);
  expect(scene.add.grid.mock.calls[0][1]).toBe(0);
  expect(scene.add.grid.mock.calls[0][2]).toBe(gameConfig.world.widthPx);
  expect(scene.add.grid.mock.calls[0][3]).toBe(gameConfig.world.heightPx);
  expect(scene.add.grid.mock.calls[0][4]).toBe(gameConfig.world.tileSizePx);
  expect(scene.add.text).toHaveBeenCalledTimes(2);
});

test("render с миром рисует здания и юнитов", function () {
  const { scene, renderer } = makeRenderer();
  const building = makeBuilding("warehouse", 10, 10);
  const unit = makeUnit();

  renderer.render(makeWorld({ buildings: [building], units: [unit] }));

  expect(scene.add.rectangle).toHaveBeenCalledWith(
    500,
    500,
    100,
    100,
    gameConfig.scene.buildings.defaultColor
  );
  expect(scene.add.circle).toHaveBeenCalledWith(
    175,
    225,
    gameConfig.scene.units.radius,
    gameConfig.scene.units.builderColor
  );
});

test("здание — прямоугольник и подпись типа", function () {
  const { scene, renderer } = makeRenderer();
  const building = makeBuilding("warehouse", 10, 10);
  building.damage(100);

  renderer.drawBuilding(building);

  expect(scene.add.rectangle).toHaveBeenCalledTimes(1);
  const shape = scene.add.rectangle.mock.results[0]!.value as ShapeStub;
  expect(shape.setOrigin).toHaveBeenCalledWith(0, 0);
  expect(shape.setStrokeStyle).toHaveBeenCalledWith(
    gameConfig.scene.buildings.strokeWidth,
    gameConfig.scene.buildings.strokeColor
  );

  const label = renderer.getBuildingLabel(building) as TextStub;
  expect(label.text).toBe("warehouse");
});

test("дорога своим цветом", function () {
  const { scene, renderer } = makeRenderer();
  const road = makeBuilding("road", 4, 4);

  renderer.drawBuilding(road);

  expect(scene.add.rectangle.mock.calls[0][4]).toBe(gameConfig.scene.buildings.roadColor);
});

test("подпись дороги без прочности", function () {
  const { renderer } = makeRenderer();
  const road = makeBuilding("road", 4, 4);
  road.damage(30);

  renderer.drawBuilding(road);

  expect((renderer.getBuildingLabel(road) as TextStub).text).toBe("road");
});

test("повторная отрисовка здания не создаёт дублей", function () {
  const { scene, renderer } = makeRenderer();
  const building = makeBuilding("warehouse", 10, 10);

  renderer.drawBuilding(building);
  renderer.drawBuilding(building);

  expect(scene.add.rectangle).toHaveBeenCalledTimes(1);
  expect(scene.add.text).toHaveBeenCalledTimes(1);
});

test("юнит — круг", function () {
  const { scene, renderer } = makeRenderer();
  const unit = makeUnit(3, 4);

  renderer.drawUnit(unit);
  renderer.drawUnit(unit);

  expect(scene.add.circle).toHaveBeenCalledTimes(1);
  expect(scene.add.circle.mock.calls[0][0]).toBe(175);
  expect(scene.add.circle.mock.calls[0][1]).toBe(225);
  expect(scene.add.circle.mock.calls[0][3]).toBe(gameConfig.scene.units.builderColor);
});

test("грузовик рисуется своим цветом", function () {
  const { scene, renderer } = makeRenderer();
  const truck = makeUnit(1, 1, "truck");

  renderer.drawUnit(truck);

  expect(scene.add.circle.mock.calls[0][3]).toBe(gameConfig.scene.units.truckColor);
});

test("refresh обновляет подпись здания и позицию юнита", function () {
  const { renderer } = makeRenderer();
  const building = makeBuilding("warehouse", 10, 10);
  const unit = makeUnit(3, 4);
  const world = makeWorld({ buildings: [building], units: [unit] });

  renderer.render(world);
  building.damage(100);
  renderer.refresh(world);

  const label = renderer.getBuildingLabel(building) as TextStub;
  expect(label.text).toBe("warehouse");

  const shape = renderer.getUnitShape(unit) as ShapeStub;
  expect(shape.setPosition).toHaveBeenCalledWith(175, 225);
});

test("обновление юнита без setPosition не падает", function () {
  const { scene, renderer } = makeRenderer();
  const unit = makeUnit(3, 4);
  scene.add.circle.mockReturnValueOnce({
    setStrokeStyle: jest.fn().mockReturnThis(),
    setOrigin: jest.fn().mockReturnThis(),
    setFillStyle: jest.fn().mockReturnThis(),
    destroy: jest.fn(),
  });

  renderer.drawUnit(unit);

  expect(() => renderer.updateUnit(unit)).not.toThrow();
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
  expect(renderer.getSelectedBuilding()).toBeNull();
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

test("selectBuilding подсвечивает здание и снимает подсветку здания", function () {
  const { renderer } = makeRenderer();
  const first = makeBuilding("warehouse", 10, 10);
  const second = makeBuilding("mine", 20, 20);
  renderer.drawBuilding(first);
  renderer.drawBuilding(second);
  const firstShape = renderer.getBuildingShape(first) as ShapeStub;

  renderer.selectBuilding(first);
  expect(renderer.getSelectedBuilding()).toBe(first);
  expect(firstShape.setStrokeStyle).toHaveBeenLastCalledWith(
    gameConfig.scene.deposit.selectionStrokeWidth,
    gameConfig.scene.deposit.selectionColor
  );

  renderer.selectBuilding(second);
  expect(firstShape.setStrokeStyle).toHaveBeenLastCalledWith(
    gameConfig.scene.buildings.strokeWidth,
    gameConfig.scene.buildings.strokeColor
  );
});

test("selectBuilding снимает подсветку месторождения", function () {
  const deposit = makeDeposit("stone");
  const { renderer } = makeRenderer([deposit]);
  const shape = renderer.getShape(deposit) as ShapeStub;

  renderer.select(deposit);
  renderer.selectBuilding(makeBuilding("warehouse", 10, 10));

  expect(shape.setStrokeStyle).toHaveBeenLastCalledWith(
    gameConfig.scene.deposit.strokeWidth,
    gameConfig.scene.deposit.strokeColor
  );
  expect(renderer.getSelected()).toBeNull();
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

test("selectBuilding для здания без фигуры не падает", function () {
  const { renderer } = makeRenderer();
  const orphan = makeBuilding("warehouse", 10, 10);

  expect(() => renderer.selectBuilding(orphan)).not.toThrow();
  expect(renderer.getSelectedBuilding()).toBe(orphan);
});

test("clearSelection при выбранном месторождении без фигуры не падает", function () {
  const { renderer } = makeRenderer();
  const orphan = makeDeposit("stone");
  renderer.select(orphan);

  expect(() => renderer.clearSelection()).not.toThrow();
  expect(renderer.getSelected()).toBeNull();
});

test("clearSelection при выбранном здании без фигуры не падает", function () {
  const { renderer } = makeRenderer();
  renderer.selectBuilding(makeBuilding("warehouse", 10, 10));

  expect(() => renderer.clearSelection()).not.toThrow();
  expect(renderer.getSelectedBuilding()).toBeNull();
});

test("selectUnit подсвечивает юнита и снимает подсветку при смене выбора", function () {
  const { renderer } = makeRenderer();
  const first = makeUnit(3, 4);
  const second = makeUnit(5, 6);
  renderer.drawUnit(first);
  renderer.drawUnit(second);
  const firstShape = renderer.getUnitShape(first) as ShapeStub;

  renderer.selectUnit(first);
  expect(renderer.getSelectedUnit()).toBe(first);
  expect(firstShape.setStrokeStyle).toHaveBeenLastCalledWith(
    gameConfig.scene.deposit.selectionStrokeWidth,
    gameConfig.scene.deposit.selectionColor
  );

  renderer.selectUnit(second);
  expect(firstShape.setStrokeStyle).toHaveBeenLastCalledWith(
    gameConfig.scene.buildings.strokeWidth,
    gameConfig.scene.buildings.strokeColor
  );
});

test("selectUnit снимает подсветку здания и месторождения", function () {
  const deposit = makeDeposit("stone");
  const { renderer } = makeRenderer([deposit]);
  const building = makeBuilding("warehouse", 10, 10);
  const unit = makeUnit(3, 4);
  renderer.drawBuilding(building);
  renderer.drawUnit(unit);

  renderer.select(deposit);
  renderer.selectBuilding(building);
  renderer.selectUnit(unit);

  expect(renderer.getSelected()).toBeNull();
  expect(renderer.getSelectedBuilding()).toBeNull();
  expect(renderer.getSelectedUnit()).toBe(unit);
});

test("selectUnit для юнита без фигуры не падает", function () {
  const { renderer } = makeRenderer();
  const orphan = makeUnit(3, 4);

  expect(() => renderer.selectUnit(orphan)).not.toThrow();
  expect(renderer.getSelectedUnit()).toBe(orphan);
});

test("clearSelection при выбранном юните без фигуры не падает", function () {
  const { renderer } = makeRenderer();
  renderer.selectUnit(makeUnit(3, 4));

  expect(() => renderer.clearSelection()).not.toThrow();
  expect(renderer.getSelectedUnit()).toBeNull();
});

test("getSelectedUnit до выбора возвращает null", function () {
  const { renderer } = makeRenderer();

  expect(renderer.getSelectedUnit()).toBeNull();
});

test("render без мира рисует только сетку, месторождения и их подписи", function () {
  const { scene } = makeRenderer([makeDeposit("stone")]);

  expect(scene.add.text).toHaveBeenCalledTimes(1);
  expect(scene.add.circle).toHaveBeenCalledTimes(1);
  expect(scene.add.rectangle).not.toHaveBeenCalled();
});

test("грузовик в погрузке получает подпись", function () {
  const { scene, renderer } = makeRenderer();
  const truck = makeTruckUnit("loading");

  renderer.drawUnit(truck);

  const label = renderer.getUnitLabel(truck) as TextStub;
  expect(label.text).toBe("погрузка");
  expect(scene.add.text).toHaveBeenCalledTimes(1);
});

test("грузовик в выгрузке получает подпись", function () {
  const { renderer } = makeRenderer();
  const truck = makeTruckUnit("unloading");

  renderer.drawUnit(truck);

  expect((renderer.getUnitLabel(truck) as TextStub).text).toBe("выгрузка");
});

test("строитель и грузовик в пути — без подписи", function () {
  const { renderer } = makeRenderer();
  const builder = makeUnit(1, 1);
  const truck = makeTruckUnit("to_pickup", 2, 2);

  renderer.drawUnit(builder);
  renderer.drawUnit(truck);

  expect(renderer.getUnitLabel(builder)).toBeUndefined();
  expect(renderer.getUnitLabel(truck)).toBeUndefined();
});

test("refresh обновляет подпись состояния грузовика", function () {
  const { renderer } = makeRenderer();
  let state = "loading";
  const truck = {
    getType: () => "truck",
    getPixelPosition: () => new Point(175, 225),
    getInfo: () => ({ state }),
  } as unknown as Unit;
  const world = makeWorld({ units: [truck] });

  renderer.render(world);
  expect((renderer.getUnitLabel(truck) as TextStub).text).toBe("погрузка");

  state = "unloading";
  renderer.refresh(world);
  expect((renderer.getUnitLabel(truck) as TextStub).text).toBe("выгрузка");

  state = "idle";
  renderer.refresh(world);
  expect((renderer.getUnitLabel(truck) as TextStub).text).toBe("");
});

test("отладочный путь с участком дороги", function () {
  const { scene, renderer } = makePathScene();
  const trace = {
    cells: [new Point(0, 0), new Point(1, 0)],
    roadFlags: [true, false],
  };

  renderer.showPath(trace);

  expect(scene.add.graphics).toHaveBeenCalledTimes(1);
  expect(renderer.pathGraphics).not.toBeNull();
  expect((scene.add.graphics.mock.results[0]!.value as { lineStyle: jest.Mock }).lineStyle).toHaveBeenCalledWith(
    gameConfig.scene.debug.strokeWidth,
    gameConfig.scene.debug.pathColor
  );
  expect((scene.add.graphics.mock.results[0]!.value as { lineStyle: jest.Mock }).lineStyle).toHaveBeenCalledWith(
    gameConfig.scene.debug.strokeWidth,
    gameConfig.scene.debug.roadColor
  );
});

test("путь без дорог", function () {
  const { scene, renderer } = makePathScene();
  const trace = {
    cells: [new Point(0, 0), new Point(1, 0)],
    roadFlags: [false, false],
  };

  renderer.showPath(trace);

  const created = scene.add.graphics.mock.results[0]!.value as { lineStyle: jest.Mock };
  expect(created.lineStyle).toHaveBeenCalledTimes(1);
  expect(created.lineStyle).toHaveBeenCalledWith(
    gameConfig.scene.debug.strokeWidth,
    gameConfig.scene.debug.pathColor
  );
});

test("последняя клетка пути по дороге не рисует отрезок", function () {
  const { scene, renderer } = makePathScene();
  const trace = {
    cells: [new Point(0, 0), new Point(1, 0)],
    roadFlags: [false, true],
  };

  renderer.showPath(trace);

  const created = scene.add.graphics.mock.results[0]!.value as { lineStyle: jest.Mock };
  expect(created.lineStyle).toHaveBeenCalledWith(
    gameConfig.scene.debug.strokeWidth,
    gameConfig.scene.debug.roadColor
  );
});

test("повторный showPath удаляет предыдущий слой", function () {
  const { scene, renderer } = makePathScene();
  const first = {
    cells: [new Point(0, 0), new Point(1, 0)],
    roadFlags: [false, false],
  };

  renderer.showPath(first);
  const firstGraphics = scene.add.graphics.mock.results[0]!.value as { destroy: jest.Mock };
  renderer.showPath(first);

  expect(firstGraphics.destroy).toHaveBeenCalledTimes(1);
  expect(scene.add.graphics).toHaveBeenCalledTimes(2);
});

test("refreshPath без пути очищает слой", function () {
  const { scene, renderer } = makePathScene();
  const trace = {
    cells: [new Point(0, 0), new Point(1, 0)],
    roadFlags: [false, false],
  };
  renderer.showPath(trace);
  const graphics = scene.add.graphics.mock.results[0]!.value as { destroy: jest.Mock };

  renderer.refreshPath(makeWorld());

  expect(graphics.destroy).toHaveBeenCalledTimes(1);
  expect(renderer.pathGraphics).toBeNull();
});

test("refreshPath рисует путь из мира", function () {
  const { scene, renderer } = makePathScene();
  const trace = {
    cells: [new Point(0, 0), new Point(1, 0)],
    roadFlags: [true, false],
  };
  const world = {
    getDeposits: () => [],
    getBuildings: () => [],
    getUnits: () => [],
    getLastPath: () => trace,
    getLineZones: () => [],
    getPowerLinks: () => [],
    getGodInfo: () => ({ meteorTargets: [] }),
  } as unknown as GameWorld;

  renderer.refresh(world);

  expect(scene.add.graphics).toHaveBeenCalledTimes(1);
});

test("снимок без поля состояния не ломает подпись", function () {
  const { renderer } = makeRenderer();
  let state: string | undefined = "loading";
  const truck = {
    getType: () => "truck",
    getPixelPosition: () => new Point(175, 225),
    getInfo: () => ({ state }),
  } as unknown as Unit;
  const world = makeWorld({ units: [truck] });

  renderer.render(world);
  state = undefined;
  renderer.refresh(world);

  expect((renderer.getUnitLabel(truck) as TextStub).text).toBe("");
});

function makeZoneWorld(
  zones: { cell: Point; radius: number }[],
  links: { first: { x: number; y: number }; second: { x: number; y: number } }[] = []
): GameWorld {
  return {
    getDeposits: () => [],
    getBuildings: () => [],
    getUnits: () => [],
    getLastPath: () => null,
    getLineZones: () => zones,
    getPowerLinks: () => links,
    getGodInfo: () => ({ meteorTargets: [] }),
  } as unknown as GameWorld;
}

test("зона ЛЭП нарисована", function () {
  const { scene, renderer } = makePathScene();
  const world = makeZoneWorld([{ cell: new Point(3, 4), radius: 5 }]);

  renderer.refresh(world);

  expect(scene.add.graphics).toHaveBeenCalledTimes(1);
  const graphics = scene.add.graphics.mock.results[0]!.value as {
    lineStyle: jest.Mock;
    lineTo: jest.Mock;
  };
  expect(graphics.lineStyle).toHaveBeenCalledWith(
    gameConfig.scene.debug.strokeWidth,
    gameConfig.scene.debug.powerZoneColor
  );
  expect(graphics.lineTo.mock.calls.length).toBeGreaterThan(10);
});

test("разрушенная ЛЭП без зоны", function () {
  const { scene, renderer } = makePathScene();
  const withZone = makeZoneWorld([{ cell: new Point(3, 4), radius: 5 }]);

  renderer.refresh(withZone);
  const graphics = scene.add.graphics.mock.results[0]!.value as { destroy: jest.Mock };
  renderer.refresh(makeZoneWorld([]));

  expect(graphics.destroy).toHaveBeenCalledTimes(1);
});

test("несколько линий — несколько зон", function () {
  const { scene, renderer } = makePathScene();
  const world = makeZoneWorld([
    { cell: new Point(3, 4), radius: 5 },
    { cell: new Point(7, 8), radius: 5 },
  ]);

  renderer.refresh(world);

  expect(scene.add.graphics).toHaveBeenCalledTimes(2);
});

test("связи опор рисуются линиями", function () {
  const { scene, renderer } = makePathScene();
  const created: Record<string, jest.Mock>[] = [];
  (scene.add.graphics as jest.Mock).mockImplementation(() => {
    const stub = graphicsStub();
    created.push(stub);
    return stub;
  });

  renderer.refresh(makeZoneWorld([{ cell: new Point(3, 4), radius: 5 }]));
  const zones = created.length;

  renderer.refresh(
    makeZoneWorld(
      [{ cell: new Point(3, 4), radius: 5 }],
      [{ first: { x: 3, y: 4 }, second: { x: 9, y: 4 } }]
    )
  );

  const link = created[created.length - 1]!;
  expect(created.length - zones).toBe(2);
  expect(link.lineTo).toHaveBeenCalledWith(9 * 50 + 25, 4 * 50 + 25);
});

test("разрушенная опора теряет связь", function () {
  const { renderer } = makePathScene();
  const withLink = makeZoneWorld(
    [{ cell: new Point(3, 4), radius: 5 }],
    [{ first: { x: 3, y: 4 }, second: { x: 9, y: 4 } }]
  );

  renderer.refresh(withLink);
  expect((renderer as unknown as { zoneGraphics: unknown[] }).zoneGraphics).toHaveLength(2);

  renderer.refresh(makeZoneWorld([]));

  expect((renderer as unknown as { zoneGraphics: unknown[] }).zoneGraphics).toHaveLength(0);
});

function makeGodWorld(targets: Point[]): GameWorld {
  return {
    getDeposits: () => [],
    getBuildings: () => [],
    getUnits: () => [],
    getLastPath: () => null,
    getLineZones: () => [],
    getPowerLinks: () => [],
    getGodInfo: () => ({ meteorTargets: targets }),
  } as unknown as GameWorld;
}

test("мишень рисуется из снимка мира", function () {
  const { scene, renderer } = makePathScene();
  const world = makeGodWorld([new Point(3, 4)]);

  renderer.refresh(world);

  expect(scene.add.graphics).toHaveBeenCalledTimes(1);
  const graphics = scene.add.graphics.mock.results[0]!.value as {
    lineStyle: jest.Mock;
    lineTo: jest.Mock;
  };
  expect(graphics.lineStyle).toHaveBeenCalledWith(
    gameConfig.scene.god.targetStrokeWidth,
    gameConfig.scene.god.targetColor
  );
  expect(graphics.lineTo.mock.calls.length).toBeGreaterThan(10);
});

test("мишень исчезает после удара", function () {
  const { scene, renderer } = makePathScene();
  const world = makeGodWorld([new Point(3, 4)]);

  renderer.refresh(world);
  const graphics = scene.add.graphics.mock.results[0]!.value as { destroy: jest.Mock };
  renderer.refresh(makeGodWorld([]));

  expect(graphics.destroy).toHaveBeenCalledTimes(1);
});

test("несколько мишеней — несколько кругов", function () {
  const { scene, renderer } = makePathScene();
  const world = makeGodWorld([new Point(3, 4), new Point(7, 8)]);

  renderer.refresh(world);

  expect(scene.add.graphics).toHaveBeenCalledTimes(2);
});

test("погибший юнит не рисуется", function () {
  const { scene, renderer } = makeRenderer();
  const unit = makeUnit(3, 4);
  const world = makeWorld({ units: [unit] });

  renderer.render(world);
  const shape = renderer.getUnitShape(unit) as ShapeStub;
  renderer.refresh(makeWorld({ units: [] }));

  expect(shape.destroy).toHaveBeenCalledTimes(1);
  expect(renderer.getUnitShape(unit)).toBeUndefined();
  expect(scene.add.circle).toHaveBeenCalledTimes(1);
});

test("разрушенное здание перестаёт рисоваться", function () {
  const { scene, renderer } = makeRenderer();
  const building = makeBuilding("warehouse", 10, 10);
  const world = makeWorld({ buildings: [building] });

  renderer.render(world);
  const shape = renderer.getBuildingShape(building) as ShapeStub;
  const label = renderer.getBuildingLabel(building) as TextStub;
  renderer.refresh(makeWorld({ buildings: [] }));

  expect(shape.destroy).toHaveBeenCalledTimes(1);
  expect(label.destroy).toHaveBeenCalledTimes(1);
  expect(renderer.getBuildingShape(building)).toBeUndefined();
  expect(scene.add.rectangle).toHaveBeenCalledTimes(1);
});

test("допустимая клетка подсвечена одним цветом", function () {
  const { scene, renderer } = makePathScene();

  renderer.showGodHighlight(new Point(3, 4), true);

  const graphics = scene.add.graphics.mock.results[0]!.value as { lineStyle: jest.Mock };
  expect(graphics.lineStyle).toHaveBeenCalledWith(
    gameConfig.scene.god.targetStrokeWidth,
    gameConfig.scene.god.allowedCellColor
  );
});

test("занятая клетка подсвечена запрещающим цветом", function () {
  const { scene, renderer } = makePathScene();

  renderer.showGodHighlight(new Point(3, 4), false);

  const graphics = scene.add.graphics.mock.results[0]!.value as { lineStyle: jest.Mock };
  expect(graphics.lineStyle).toHaveBeenCalledWith(
    gameConfig.scene.god.targetStrokeWidth,
    gameConfig.scene.god.forbiddenCellColor
  );
});

test("подсветка снимается при смене инструмента", function () {
  const { scene, renderer } = makePathScene();

  renderer.showGodHighlight(new Point(3, 4), true);
  const graphics = scene.add.graphics.mock.results[0]!.value as { destroy: jest.Mock };
  renderer.hideGodHighlight();

  expect(graphics.destroy).toHaveBeenCalledTimes(1);
});

test("повторная подсветка заменяет предыдущую", function () {
  const { scene, renderer } = makePathScene();

  renderer.showGodHighlight(new Point(3, 4), true);
  const first = scene.add.graphics.mock.results[0]!.value as { destroy: jest.Mock };
  renderer.showGodHighlight(new Point(5, 6), false);

  expect(first.destroy).toHaveBeenCalledTimes(1);
  expect(scene.add.graphics).toHaveBeenCalledTimes(2);
});

test("снятие подсветки без неё безопасно", function () {
  const { renderer } = makePathScene();

  expect(() => renderer.hideGodHighlight()).not.toThrow();
});

test("подсветка метеорита — круг радиуса 5", function () {
  const { scene, renderer } = makePathScene();

  renderer.showGodHighlight(new Point(3, 4), true, true);

  const graphics = scene.add.graphics.mock.results[0]!.value as {
    lineTo: jest.Mock;
  };
  expect(graphics.lineTo.mock.calls.length).toBeGreaterThan(10);
  const outside = graphics.lineTo.mock.calls.some(
    ([x, y]) => Math.abs((x as number) - (3 * 50 + 25)) > 25 || Math.abs((y as number) - (4 * 50 + 25)) > 25
  );
  expect(outside).toBe(true);
});

test("подсветка инструмента без метеорита остаётся клеткой", function () {
  const { scene, renderer } = makePathScene();

  renderer.showGodHighlight(new Point(3, 4), true);

  const graphics = scene.add.graphics.mock.results[0]!.value as { lineTo: jest.Mock };
  expect(graphics.lineTo).toHaveBeenCalledTimes(4);
  expect(graphics.lineTo).toHaveBeenLastCalledWith(3 * 50, 4 * 50);
});

test("цвет допустимости и запрета у подсветки метеорита", function () {
  const { scene, renderer } = makePathScene();

  renderer.showGodHighlight(new Point(3, 4), false, true);

  const graphics = scene.add.graphics.mock.results[0]!.value as { lineStyle: jest.Mock };
  expect(graphics.lineStyle).toHaveBeenCalledWith(
    gameConfig.scene.god.targetStrokeWidth,
    gameConfig.scene.god.forbiddenCellColor
  );
});

test("подсветка метеорита использует радиус из конфига", function () {
  const { scene, renderer } = makePathScene();
  const center = { x: 3 * 50 + 25, y: 4 * 50 + 25 };
  const radius = gameConfig.god.meteorRadiusTiles * gameConfig.world.tileSizePx;

  renderer.showGodHighlight(new Point(3, 4), true, true);

  const graphics = scene.add.graphics.mock.results[0]!.value as { lineTo: jest.Mock };
  const firstPoint = graphics.lineTo.mock.calls[0]! as [number, number];
  expect(Math.hypot(firstPoint[0] - center.x, firstPoint[1] - center.y)).toBeCloseTo(radius);
});

function makeDepositWorld(deposits: Deposit[]): GameWorld {
  return {
    getDeposits: () => deposits,
    getBuildings: () => [],
    getUnits: () => [],
    getLastPath: () => null,
    getLineZones: () => [],
    getPowerLinks: () => [],
    getGodInfo: () => ({ meteorTargets: [] }),
  } as unknown as GameWorld;
}

test("новое месторождение дорисовывается на тике", function () {
  const { scene, renderer } = makeRenderer();
  const deposit = makeDeposit("copper_ore");

  renderer.refresh(makeDepositWorld([deposit]));

  expect(scene.add.polygon).toHaveBeenCalledTimes(1);
  expect(renderer.getShape(deposit)).toBeDefined();
});

test("повторный тик не дублирует месторождение", function () {
  const { scene, renderer } = makeRenderer();
  const deposit = makeDeposit("stone");

  renderer.refresh(makeDepositWorld([deposit]));
  renderer.refresh(makeDepositWorld([deposit]));

  expect(scene.add.circle).toHaveBeenCalledTimes(1);
});

test("подпись ещё не нарисованного юнита — undefined", function () {
  const { renderer } = makeRenderer();
  const unit = makeUnit(5, 5);

  expect(renderer.getUnitLabel(unit)).toBeUndefined();
});

function depositLabelText(scene: SceneHarness, index = 0): string {
  return (scene.add.text.mock.results[index]!.value as TextStub).text;
}

test("месторождение подписано типом и остатком", function () {
  const { scene } = makeRenderer([makeDeposit("iron_ore", 420)]);

  expect(depositLabelText(scene)).toBe("iron_ore: 420");
});

test("подпись обновляется вместе с остатком месторождения", function () {
  const deposit = makeDeposit("stone", 600);
  const { scene, renderer } = makeRenderer([deposit]);

  deposit.take(150);
  renderer.refresh(makeDepositWorld([deposit]));

  expect(depositLabelText(scene)).toBe("stone: 450");
});

test("исчерпанное месторождение показывает ноль", function () {
  const deposit = makeDeposit("copper_ore", 100);
  const { scene, renderer } = makeRenderer([deposit]);

  deposit.take(100);
  renderer.refresh(makeDepositWorld([deposit]));

  expect(depositLabelText(scene)).toBe("copper_ore: 0");
});

test("одинаковый остаток не дёргает подпись", function () {
  const deposit = makeDeposit("stone", 600);
  const { scene, renderer } = makeRenderer([deposit]);
  const label = scene.add.text.mock.results[0]!.value as TextStub;

  renderer.refresh(makeDepositWorld([deposit]));

  expect(label.setText).not.toHaveBeenCalled();
});

function makeDebugWorld(): GameWorld {
  return {
    getDeposits: () => [],
    getBuildings: () => [],
    getUnits: () => [],
    getLastPath: () => ({ cells: [new Point(0, 0), new Point(1, 0)], roadFlags: [false, false] }),
    getLineZones: () => [{ cell: new Point(3, 4), radius: 5 }],
    getPowerLinks: () => [{ first: { x: 3, y: 4 }, second: { x: 9, y: 4 } }],
    getGodInfo: () => ({ meteorTargets: [] }),
  } as unknown as GameWorld;
}

test("по умолчанию слой включён", function () {
  const { renderer } = makeRenderer();

  expect(renderer.isDebugEnabled()).toBe(true);
});

test("слой выключен — сетка, путь и зоны не рисуются", function () {
  const { scene, renderer } = makePathScene();
  renderer.setDebugEnabled(false);
  scene.add.graphics.mockClear();

  renderer.refresh(makeDebugWorld());

  expect(scene.add.graphics).not.toHaveBeenCalled();
  expect(renderer.pathGraphics).toBeNull();
});

test("слой включён — сетка, путь и зоны рисуются", function () {
  const { scene, renderer } = makePathScene();

  renderer.setDebugEnabled(true);
  renderer.refresh(makeDebugWorld());

  expect(scene.add.graphics).toHaveBeenCalled();
});

test("выключение слоя убирает сетку и возврат рисует её заново", function () {
  const { scene, renderer } = makeRenderer();
  const grid = scene.add.grid.mock.results[0]!.value as { destroy: jest.Mock };

  renderer.setDebugEnabled(false);
  expect(grid.destroy).toHaveBeenCalledTimes(1);

  renderer.setDebugEnabled(true);
  expect(scene.add.grid).toHaveBeenCalledTimes(2);
});

test("повторная установка того же флага не перерисовывает слой", function () {
  const { scene, renderer } = makeRenderer();

  renderer.setDebugEnabled(true);

  expect(scene.add.grid).toHaveBeenCalledTimes(1);
});

test("render при выключенном слое не рисует сетку", function () {
  const { scene, renderer } = makeRenderer();
  renderer.setDebugEnabled(false);

  renderer.render();

  expect(scene.add.grid).toHaveBeenCalledTimes(1);
});

test("обновление подписи неизвестного месторождения безопасно", function () {
  const { renderer } = makeRenderer();

  expect(() => renderer.updateDepositLabel(makeDeposit("stone"))).not.toThrow();
});

