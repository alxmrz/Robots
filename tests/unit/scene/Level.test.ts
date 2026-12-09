import type Phaser from "phaser";
import Level from "@app/scene/Level";
import gameConfig from "@app/config/gameConfig";
import { withSceneStubs } from "../../helpers/scene";
import type { CameraLike, MockedFactories } from "../../helpers/scene";
import type SceneRenderer from "@app/scene/SceneRenderer";
import type { SelectedInfo } from "@app/scene/Level";
import Point from "@app/core/Point";

interface Chainable {
  setOrigin: jest.Mock;
  setStrokeStyle: jest.Mock;
  setCellPadding: jest.Mock;
  setFillStyle: jest.Mock;
  setColor: jest.Mock;
  setPosition: jest.Mock;
  setText: jest.Mock;
  destroy: jest.Mock;
}

interface Pointer {
  x: number;
  y: number;
}

interface LevelInputStub {
  on: jest.Mock;
  keyboard: {
    on: jest.Mock;
    createCursorKeys: () => Phaser.Types.Input.Keyboard.CursorKeys;
  };
}

interface LevelEventsStub {
  once: jest.Mock;
}

type LevelHarness = Omit<Level, "add" | "input" | "events" | "cameras"> & {
  add: MockedFactories;
  input: LevelInputStub;
  events: LevelEventsStub;
  cameras: { main: CameraLike };
  sceneRenderer: SceneRenderer | null;
};

function createLevel(): LevelHarness {
  const level = withSceneStubs(new Level()) as unknown as LevelHarness;

  level.add.grid = jest.fn().mockReturnValue(chainable());
  level.add.circle = jest.fn().mockReturnValue(chainable());
  level.add.rectangle = jest.fn().mockReturnValue(chainable());
  level.add.polygon = jest.fn().mockReturnValue(chainable());
  level.add.text = jest.fn().mockImplementation((x: number, y: number, text: string) =>
    textStub(x, y, text)
  );
  level.input.on = jest.fn();
  level.input.keyboard.on = jest.fn();
  level.events.once = jest.fn();

  return level;
}

function textStub(
  x: number,
  y: number,
  text: string
): Chainable & { x: number; y: number; text: string } {
  const label = { x, y, text } as Chainable & { x: number; y: number; text: string };

  Object.assign(label, chainable());
  Object.assign(label, {
    x,
    y,
    text,
    setText: jest.fn(function (this: { text: string }, value: string) {
      this.text = value;
      return this;
    }),
  });

  return label;
}

function chainable(): Chainable {
  const target = {} as Chainable;
  target.setOrigin = jest.fn().mockReturnThis();
  target.setStrokeStyle = jest.fn().mockReturnThis();
  target.setCellPadding = jest.fn().mockReturnThis();
  target.setFillStyle = jest.fn().mockReturnThis();
  target.setColor = jest.fn().mockReturnThis();
  target.setPosition = jest.fn().mockReturnThis();
  target.setText = jest.fn().mockReturnThis();
  target.destroy = jest.fn();

  return target;
}

function cursors(
  pressed: { left?: boolean; right?: boolean; up?: boolean; down?: boolean } = {}
): Phaser.Types.Input.Keyboard.CursorKeys {
  return {
    left: { isDown: !!pressed.left },
    right: { isDown: !!pressed.right },
    up: { isDown: !!pressed.up },
    down: { isDown: !!pressed.down },
  } as unknown as Phaser.Types.Input.Keyboard.CursorKeys;
}

function keyEvent(key: string): { key: string } {
  return { key };
}

function pointerAtWorld(level: LevelHarness, x: number, y: number): Pointer {
  return { x: x - level.cameras.main.scrollX, y: y - level.cameras.main.scrollY };
}

function circleCall(level: LevelHarness): unknown[] {
  return level.add.circle.mock.calls[0] as unknown[];
}

function pointerAt(call: unknown[], camera: { scrollX: number; scrollY: number }): Pointer {
  return {
    x: (call[0] as number) - camera.scrollX,
    y: (call[1] as number) - camera.scrollY,
  };
}

function buildingCenter(level: LevelHarness): Pointer {
  const building = level.world!.getBuildings()[0]!;
  const tileSize = gameConfig.world.tileSizePx;
  const x = (building.getX() + building.getWidth() / 2) * tileSize;
  const y = (building.getY() + building.getHeight() / 2) * tileSize;

  return pointerAtWorld(level, x, y);
}

function buildingCenterOf(level: LevelHarness, type: string): Pointer {
  const building = level.world!.getBuildings().find((candidate) => candidate.getType() === type)!;
  const tileSize = gameConfig.world.tileSizePx;
  const x = (building.getX() + building.getWidth() / 2) * tileSize;
  const y = (building.getY() + building.getHeight() / 2) * tileSize;

  return pointerAtWorld(level, x, y);
}

test("create строит мир и рендерит", function () {
  const level = createLevel();

  level.create();

  expect(level.add.grid).toHaveBeenCalledTimes(1);
  expect(level.add.grid.mock.calls[0][2]).toBe(gameConfig.world.widthPx);
  expect(level.add.grid.mock.calls[0][3]).toBe(gameConfig.world.heightPx);
  expect(totalShapes(level)).toBe(20 + 2 + 6);
  expect(level.add.text).toHaveBeenCalled();
  expect(level.input.on).toHaveBeenCalledWith("pointerdown", level.handlePointerDown, level);
  expect(level.input.keyboard.on).toHaveBeenCalledWith("keydown", level.handleKeyDown, level);
  expect(level.events.once).toHaveBeenCalledWith("shutdown", level.handleShutdown, level);
  expect(level.requireWorld().getBuildings()).toHaveLength(2);
});

test("create центрирует камеру на штабе", function () {
  const level = createLevel();
  const zone = gameConfig.world.startZoneSizeTiles;
  const tileSize = gameConfig.world.tileSizePx;
  const hqSize = gameConfig.buildings.sizes.hq!.width;
  const zoneX = Math.floor((gameConfig.world.widthTiles - zone) / 2);
  const zoneY = Math.floor((gameConfig.world.heightTiles - zone) / 2);
  const hqX = zoneX + Math.floor((zone - hqSize) / 2);
  const hqY = zoneY + Math.floor((zone - hqSize) / 2);
  const centerX = (hqX + hqSize / 2) * tileSize;
  const centerY = (hqY + hqSize / 2) * tileSize;

  level.create();

  expect(level.cameras.main.scrollX).toBe(centerX - gameConfig.viewport.widthPx / 2);
  expect(level.cameras.main.scrollY).toBe(centerY - gameConfig.viewport.heightPx / 2);
});

function totalShapes(level: LevelHarness): number {
  return (
    level.add.circle.mock.calls.length +
    level.add.rectangle.mock.calls.length +
    level.add.polygon.mock.calls.length
  );
}

test("клик по месторождению выбирает его", function () {
  const level = createLevel();
  level.create();
  const circle = circleCall(level);
  const handler = jest.fn();
  level.setSelectionChangeHandler(handler);

  level.handlePointerDown(pointerAt(circle, level.cameras.main));

  const info = level.getSelectionInfo() as Extract<SelectedInfo, { kind: "deposit" }>;
  expect(handler).toHaveBeenCalledTimes(1);
  expect(info.kind).toBe("deposit");
  expect(info.deposit.amount).toBe(gameConfig.world.depositAmount);
});

test("клик по зданию выбирает его", function () {
  const level = createLevel();
  level.create();
  const handler = jest.fn();
  level.setSelectionChangeHandler(handler);

  level.handlePointerDown(buildingCenter(level));

  const info = level.getSelectionInfo() as Extract<SelectedInfo, { kind: "building" }>;
  expect(info.kind).toBe("building");
  expect(info.building.type).toBe("hq");
  expect(info.building.state).toBe("active");
  expect(info.building.hp).toBe(info.building.maxHp);
  expect(handler).toHaveBeenLastCalledWith({
      kind: "building",
      building: info.building,
      production: null,
      powered: null,
    });
});

test("клик по зданию после месторождения переключает выбор", function () {
  const level = createLevel();
  level.create();
  const circle = circleCall(level);

  level.handlePointerDown(pointerAt(circle, level.cameras.main));
  level.handlePointerDown(buildingCenter(level));

  const info = level.getSelectionInfo() as Extract<SelectedInfo, { kind: "building" }>;
  expect(info.kind).toBe("building");
});

test("клик по месторождению после панорамирования учитывает камеру", function () {
  const level = createLevel();
  level.create();
  const circle = circleCall(level);
  const camera = level.cameras.main;
  camera.scrollX = 500;
  camera.scrollY = 300;

  level.handlePointerDown(pointerAt(circle, camera));

  expect(level.getSelectionInfo()).not.toBeNull();
});

test("выбор месторождения подсвечивает его границу", function () {
  const level = createLevel();
  level.create();
  const circle = circleCall(level);
  const selectSpy = jest.spyOn(level.sceneRenderer!, "select");

  level.handlePointerDown(pointerAt(circle, level.cameras.main));

  const deposit = selectSpy.mock.calls[0]![0];
  const shape = level.sceneRenderer!.getShape(deposit) as unknown as { setStrokeStyle: jest.Mock };

  expect(shape.setStrokeStyle).toHaveBeenLastCalledWith(
    gameConfig.scene.deposit.selectionStrokeWidth,
    gameConfig.scene.deposit.selectionColor
  );
});

test("выбор здания подсвечивает его границу", function () {
  const level = createLevel();
  level.create();
  const selectSpy = jest.spyOn(level.sceneRenderer!, "selectBuilding");

  level.handlePointerDown(buildingCenter(level));

  expect(selectSpy).toHaveBeenCalledTimes(1);
  expect(level.sceneRenderer!.getSelectedBuilding()).not.toBeNull();
});

test("клик по юниту выбирает его", function () {
  const level = createLevel();
  level.create();
  const handler = jest.fn();
  level.setSelectionChangeHandler(handler);
  const unit = level.requireWorld().getUnits()[0]!;
  const cell = unit.getPosition();
  const center = level.requireMap().cellToPixels(cell.getX(), cell.getY());
  const camera = level.cameras.main;

  level.handlePointerDown(pointerAt([center.getX(), center.getY()], camera));

  const info = level.getSelectionInfo() as Extract<SelectedInfo, { kind: "unit" }>;
  expect(info.kind).toBe("unit");
  expect(info.unit.type).toBe(unit.getType());
  expect(info.unit.hp).toBe(unit.getHp());
  expect(handler).toHaveBeenLastCalledWith({ kind: "unit", unit: info.unit });
});

test("клик по юниту подсвечивает его", function () {
  const level = createLevel();
  level.create();
  const unit = level.requireWorld().getUnits()[0]!;
  const selectSpy = jest.spyOn(level.sceneRenderer!, "selectUnit");
  const cell = unit.getPosition();
  const center = level.requireMap().cellToPixels(cell.getX(), cell.getY());

  level.handlePointerDown(pointerAt([center.getX(), center.getY()], level.cameras.main));

  expect(selectSpy).toHaveBeenCalledWith(unit);
  expect(level.sceneRenderer!.getSelectedUnit()).toBe(unit);
});

test("клик по зданию снимает выбор юнита", function () {
  const level = createLevel();
  level.create();
  const unit = level.requireWorld().getUnits()[0]!;
  const cell = unit.getPosition();
  const center = level.requireMap().cellToPixels(cell.getX(), cell.getY());

  level.handlePointerDown(pointerAt([center.getX(), center.getY()], level.cameras.main));
  level.handlePointerDown(buildingCenter(level));

  const info = level.getSelectionInfo() as Extract<SelectedInfo, { kind: "building" }>;
  expect(info.kind).toBe("building");
  expect(level.sceneRenderer!.getSelectedUnit()).toBeNull();
});

test("create не отдаёт склад, пока объект не выбран", function () {
  const level = createLevel();
  const handler = jest.fn();
  level.setStoreChangeHandler(handler);

  level.create();

  expect(handler).toHaveBeenCalledTimes(1);
  expect(handler).toHaveBeenCalledWith(null);
  expect(level.getStoreInfo()).toBeNull();
});

test("клик по складу отдаёт снимок его запасов", function () {
  const level = createLevel();
  level.create();
  const handler = jest.fn();
  level.setStoreChangeHandler(handler);

  level.handlePointerDown(buildingCenterOf(level, "warehouse"));

  const info = level.getStoreInfo()!;
  expect(handler).toHaveBeenLastCalledWith(info);
  expect(info.used).toBe(
    gameConfig.resources.starting.stone +
      gameConfig.resources.starting.steel +
      gameConfig.resources.starting.wire +
      gameConfig.resources.starting.fuel
  );
  expect(info.amounts.stone).toBe(gameConfig.resources.starting.stone);
});

test("клик по штабу не отдаёт склад", function () {
  const level = createLevel();
  level.create();
  const handler = jest.fn();
  level.setStoreChangeHandler(handler);

  level.handlePointerDown(buildingCenterOf(level, "hq"));

  expect(handler).toHaveBeenLastCalledWith(null);
  expect(level.getStoreInfo()).toBeNull();
});

test("клик по юниту не отдаёт склад", function () {
  const level = createLevel();
  level.create();
  const handler = jest.fn();
  level.setStoreChangeHandler(handler);
  const cell = level.requireWorld().getUnits()[0]!.getPosition();
  const center = level.requireMap().cellToPixels(cell.getX(), cell.getY());

  level.handlePointerDown(pointerAt([center.getX(), center.getY()], level.cameras.main));

  expect(handler).toHaveBeenLastCalledWith(null);
});

test("тик обновляет снимок выбранного склада", function () {
  const level = createLevel();
  const handler = jest.fn();
  level.setStoreChangeHandler(handler);
  level.create();
  level.handlePointerDown(buildingCenterOf(level, "warehouse"));
  handler.mockClear();

  level.update(0, 1000);

  expect(handler).toHaveBeenCalledTimes(1);
  expect(handler.mock.calls[0]![0].capacity).toBe(gameConfig.economy.storageCapacity);
});

test("снимок склада без подписчика не падает", function () {
  const level = createLevel();
  level.create();

  expect(() => level.notifyStore()).not.toThrow();
});

test("снимок поселения отдаёт ресурсы и население", function () {
  const level = createLevel();
  level.create();

  const info = level.getSettlementInfo();

  expect(info.resources.stone).toBe(gameConfig.resources.starting.stone);
  expect(info.population).toBe(
    gameConfig.units.starting.builder + gameConfig.units.starting.truck
  );
  expect(info.paused).toBe(false);
  expect(info.speed).toBe(gameConfig.clock.defaultSpeed);
});

test("снимок поселения без мира даёт нулевые остатки", function () {
  const level = createLevel();

  const info = level.getSettlementInfo();

  expect(info.resources.stone).toBe(0);
  expect(info.population).toBe(0);
});

test("тик отгружает снимок поселения", function () {
  const level = createLevel();
  level.create();
  const handler = jest.fn();
  level.setSettlementChangeHandler(handler);

  level.advanceWorld(1000);

  expect(handler).toHaveBeenCalledTimes(1);
});

test("пауза и скорость обновляют снимок поселения", function () {
  const level = createLevel();
  level.create();
  const handler = jest.fn();
  level.setSettlementChangeHandler(handler);

  level.handleKeyDown(keyEvent(" "));
  expect(handler).toHaveBeenLastCalledWith(
    expect.objectContaining({ paused: true, speed: gameConfig.clock.defaultSpeed })
  );

  level.handleKeyDown(keyEvent(" "));
  level.handleKeyDown(keyEvent("2"));

  expect(handler).toHaveBeenLastCalledWith(expect.objectContaining({ paused: false, speed: 2 }));
});

test("снимок поселения без подписчика не падает", function () {
  const level = createLevel();
  level.create();

  expect(() => level.notifySettlement()).not.toThrow();
});

test("advanceWorld без мира не падает", function () {
  const level = createLevel();

  expect(() => level.advanceWorld(1000)).not.toThrow();
});

test("клик по пустой клетке сбрасывает выбор", function () {
  const level = createLevel();
  level.create();
  const handler = jest.fn();
  level.setSelectionChangeHandler(handler);

  level.handlePointerDown(buildingCenter(level));
  level.handlePointerDown(pointerAtWorld(level, 25, 25));

  expect(level.getSelectionInfo()).toBeNull();
  expect(handler).toHaveBeenLastCalledWith(null);
});

test("клик по другому месторождению", function () {
  const level = createLevel();
  level.create();
  const first = circleCall(level);
  const second = level.add.circle.mock.calls[1] as unknown[];
  const handler = jest.fn();
  level.setSelectionChangeHandler(handler);

  level.handlePointerDown(pointerAt(first, level.cameras.main));
  level.handlePointerDown(pointerAt(second, level.cameras.main));

  expect(handler).toHaveBeenCalledTimes(2);
  expect(level.getSelectionInfo()).toStrictEqual(handler.mock.calls[1]![0]);
});

test("SPACE переключает паузу", function () {
  const level = createLevel();
  const handler = jest.fn();
  level.setSimulationChangeHandler(handler);

  level.handleKeyDown(keyEvent(" "));

  expect(level.clock.isPaused()).toBe(true);
  expect(handler).toHaveBeenLastCalledWith({ paused: true, speed: 1 });

  level.handleKeyDown(keyEvent(" "));

  expect(level.clock.isPaused()).toBe(false);
  expect(handler).toHaveBeenLastCalledWith({ paused: false, speed: 1 });
});

test("клавиши 1/2/4 меняют скорость", function () {
  const level = createLevel();
  const handler = jest.fn();
  level.setSimulationChangeHandler(handler);

  level.handleKeyDown(keyEvent("2"));
  expect(level.clock.getSpeed()).toBe(2);
  expect(level.getSimulationInfo().speed).toBe(2);

  level.handleKeyDown(keyEvent("4"));
  expect(level.clock.getSpeed()).toBe(4);

  level.handleKeyDown(keyEvent("1"));
  expect(level.clock.getSpeed()).toBe(1);
  expect(handler).toHaveBeenCalledTimes(3);
});

test("неизвестная клавиша игнорируется", function () {
  const level = createLevel();

  level.handleKeyDown(keyEvent("3"));

  expect(level.clock.getSpeed()).toBe(gameConfig.clock.defaultSpeed);
  expect(level.clock.isPaused()).toBe(false);
});

test("колесо меняет зум", function () {
  const level = createLevel();
  level.create();
  const camera = level.cameras.main;

  level.handleWheel({}, [], 0, -1);

  expect(camera.zoom).toBe(1 + gameConfig.camera.zoomStep);
});

test("колесо с нулевым сдвигом игнорируется", function () {
  const level = createLevel();
  level.create();

  level.handleWheel({}, [], 0, 0);

  expect(level.cameras.main.zoom).toBe(1);
});

test("update тикает мир и панорамирует", function () {
  const level = createLevel();
  level.create();
  level.cursors = cursors({ right: true, down: true });
  const update = jest.spyOn(level.requireWorld(), "update");
  const startX = level.cameras.main.scrollX;
  const startY = level.cameras.main.scrollY;

  level.update(0, 1000);

  expect(level.clock.getTime()).toBe(1000);
  expect(update).toHaveBeenCalledWith(1000);
  expect(level.cameras.main.scrollX).toBe(startX + gameConfig.camera.panSpeedPxPerSecond);
  expect(level.cameras.main.scrollY).toBe(startY + gameConfig.camera.panSpeedPxPerSecond);
});

test("пауза останавливает мир и камеру", function () {
  const level = createLevel();
  level.create();
  level.cursors = cursors({ right: true });
  level.clock.pause();
  const update = jest.spyOn(level.requireWorld(), "update");
  const startX = level.cameras.main.scrollX;

  level.update(0, 1000);

  expect(update).not.toHaveBeenCalled();
  expect(level.clock.getTime()).toBe(0);
  expect(level.cameras.main.scrollX).toBe(startX);
});

test("update до create не падает", function () {
  const level = createLevel();

  expect(() => level.update(0, 1000)).not.toThrow();
});

test("getArrowDirection без курсоров даёт нулевое смещение", function () {
  const level = createLevel();
  level.create();
  level.cursors = null;

  expect(level.getArrowDirection()).toStrictEqual({ x: 0, y: 0 });
});

test("клик без подписчика не падает", function () {
  const level = createLevel();
  level.create();
  level.setSelectionChangeHandler(null);
  const first = circleCall(level);

  expect(() => level.handlePointerDown(pointerAt(first, level.cameras.main))).not.toThrow();
  expect(level.getSelectionInfo()).not.toBeNull();
});

test("недопустимая скорость игнорируется", function () {
  const level = createLevel();
  const handler = jest.fn();
  level.setSimulationChangeHandler(handler);

  level.setSpeed(3);

  expect(level.clock.getSpeed()).toBe(gameConfig.clock.defaultSpeed);
  expect(handler).not.toHaveBeenCalled();
});

test("колесо вниз отдаляет", function () {
  const level = createLevel();
  level.create();

  level.handleWheel({}, [], 0, 1);

  expect(level.cameras.main.zoom).toBe(1 - gameConfig.camera.zoomStep);
});

test("сброс выбора возвращает обычную границу", function () {
  const level = createLevel();
  level.create();
  const circle = circleCall(level);
  const selectSpy = jest.spyOn(level.sceneRenderer!, "select");

  level.handlePointerDown(pointerAt(circle, level.cameras.main));
  const deposit = selectSpy.mock.calls[0]![0];
  const shape = level.sceneRenderer!.getShape(deposit) as unknown as { setStrokeStyle: jest.Mock };
  level.handlePointerDown(pointerAtWorld(level, 25, 25));

  expect(shape.setStrokeStyle).toHaveBeenLastCalledWith(
    gameConfig.scene.deposit.strokeWidth,
    gameConfig.scene.deposit.strokeColor
  );
});

test("handleShutdown до create не падает при сбросе подсветки", function () {
  const level = createLevel();

  expect(() => level.handleShutdown()).not.toThrow();
});

test("handleShutdown сбрасывает обработчики и выбор", function () {
  const level = createLevel();
  level.create();
  const first = circleCall(level);
  level.setSelectionChangeHandler(jest.fn());
  level.setSimulationChangeHandler(jest.fn());
  level.handlePointerDown(pointerAt(first, level.cameras.main));

  level.handleShutdown();

  expect(level.getSelectionInfo()).toBeNull();
  expect(() => level.handleKeyDown(keyEvent("2"))).not.toThrow();
  expect(() => level.requireWorld()).toThrow("мир ещё не создан");
});

test("requireMap до create сообщает, что карта не создана", function () {
  const level = createLevel();

  expect(() => level.requireMap()).toThrow("карта ещё не создана");
});

test("requireRenderer до create сообщает, что рендерер не создан", function () {
  const level = createLevel();

  expect(() => level.requireRenderer()).toThrow("рендерер ещё не создан");
});

test("requireCamera до create сообщает, что камера не создана", function () {
  const level = createLevel();

  expect(() => level.requireCamera()).toThrow("камера ещё не создана");
});

test("requireKeyboard без клавиатуры сообщает, что она недоступна", function () {
  const level = createLevel();
  level.input.keyboard = undefined as unknown as LevelInputStub["keyboard"];

  expect(() => level.requireKeyboard()).toThrow("клавиатура недоступна");
});

test("подсветка без рендерера не падает", function () {
  const level = createLevel();
  level.world = null;
  level.selection = null;

  expect(() => level.highlightSelection(null)).not.toThrow();
});

test("карточка завода с производством", function () {
  const level = createLevel();
  level.create();
  const factory = level.requireWorld().addActiveBuilding("factory", new Point(20, 20));
  level.requireWorld().syncProduction();
  level.requireWorld().addProductionOrder(factory, "steel");

  level.handlePointerDown(buildingCenterOf(level, "factory"));

  const info = level.getSelectionInfo() as Extract<SelectedInfo, { kind: "building" }>;
  expect(info.kind).toBe("building");
  expect(info.production).not.toBeNull();
  expect(info.production!.queue).toEqual(["сталь"]);
});

test("склад без производства", function () {
  const level = createLevel();
  level.create();

  level.handlePointerDown(buildingCenterOf(level, "warehouse"));

  const info = level.getSelectionInfo() as Extract<SelectedInfo, { kind: "building" }>;
  expect(info.production).toBeNull();
});

test("рудник без производства", function () {
  const level = createLevel();
  level.create();
  level.requireWorld().addActiveBuilding("mine", new Point(40, 40));

  level.handlePointerDown(buildingCenterOf(level, "mine"));

  const info = level.getSelectionInfo() as Extract<SelectedInfo, { kind: "building" }>;
  expect(info.production).toBeNull();
});

test("карточка здания с питанием", function () {
  const level = createLevel();
  level.create();
  const world = level.requireWorld();
  const hq = world.getBuildings().find((building) => building.getType() === "hq")!;
  const x = hq.getX() + hq.getWidth() + 1;
  const y = hq.getY();
  const plant = world.addActiveBuilding("powerPlant", new Point(x + 1, y));
  const line = world.addActiveBuilding("powerLine", new Point(x, y));
  world.connectPower(plant, line);
  world.addActiveBuilding("mine", new Point(x + 3, y));
  world.tickPower(1000);

  level.handlePointerDown(buildingCenterOf(level, "mine"));

  const info = level.getSelectionInfo() as Extract<SelectedInfo, { kind: "building" }>;
  expect(info.powered).toBe(true);
});

test("здание без питания в карточке", function () {
  const level = createLevel();
  level.create();
  const world = level.requireWorld();
  const factory = world.addActiveBuilding("factory", new Point(30, 30));
  world.tickPower(1000);

  level.handlePointerDown(buildingCenterOf(level, "factory"));

  const info = level.getSelectionInfo() as Extract<SelectedInfo, { kind: "building" }>;
  expect(factory.getDefinition().getConsumption()).toBeGreaterThan(0);
  expect(info.powered).toBe(false);
});

test("не потребитель — питания нет в карточке", function () {
  const level = createLevel();
  level.create();
  level.requireWorld().addActiveBuilding("powerLine", new Point(30, 30));
  level.requireWorld().tickPower(1000);

  level.handlePointerDown(buildingCenterOf(level, "powerLine"));

  const info = level.getSelectionInfo() as Extract<SelectedInfo, { kind: "building" }>;
  expect(info.powered).toBeNull();
});

test("баланс отдаётся обработчику при создании", function () {
  const level = createLevel();
  const handler = jest.fn();
  level.setPowerChangeHandler(handler);

  level.create();

  expect(handler).toHaveBeenCalledTimes(1);
  expect(handler.mock.calls[0]![0].batteryCapacity).toBe(gameConfig.energy.hqBatteryCapacity);
});

test("баланс обновляется на тике", function () {
  const level = createLevel();
  level.create();
  const handler = jest.fn();
  level.setPowerChangeHandler(handler);

  level.update(0, 1000);

  expect(handler).toHaveBeenCalledTimes(1);
});

test("снимок баланса без подписчика не падает", function () {
  const level = createLevel();
  level.create();

  expect(() => level.notifyPower()).not.toThrow();
});

test("баланс без мира — null", function () {
  const level = createLevel();

  expect(level.getPowerInfo()).toBeNull();
});

test("сброс обработчика питания при выключении", function () {
  const level = createLevel();
  level.create();
  level.setPowerChangeHandler(jest.fn());

  expect(() => level.handleShutdown()).not.toThrow();
});

test("клик в режиме инструмента применяет метеорит", function () {
  const level = createLevel();
  level.create();
  level.setGodTool("meteor");
  const handler = jest.fn();
  level.setGodChangeHandler(handler);

  level.handlePointerDown(pointerAtWorld(level, 25, 25));

  expect(level.getGodInfo().meteorTargets).toHaveLength(1);
  expect(level.getSelectionInfo()).toBeNull();
  expect(handler).toHaveBeenCalled();
});

test("снимок режима бога отдаёт выбранный инструмент", function () {
  const level = createLevel();
  level.create();
  const handler = jest.fn();
  level.setGodChangeHandler(handler);
  handler.mockClear();

  level.setGodTool("meteor");
  level.setGodTool(null);

  expect(handler).toHaveBeenLastCalledWith(
    expect.objectContaining({ tool: null, meteorTargets: [] })
  );
});

test("тик обновляет снимок мишеней", function () {
  const level = createLevel();
  level.create();
  level.setGodTool("meteor");
  level.handlePointerDown(pointerAtWorld(level, 25, 25));
  const handler = jest.fn();
  level.setGodChangeHandler(handler);

  level.update(0, gameConfig.god.meteorFlightSeconds * 1000);

  expect(handler).toHaveBeenCalledWith(
    expect.objectContaining({ meteorTargets: [] })
  );
});

test("снимок режима бога без мира пуст", function () {
  const level = createLevel();

  expect(level.getGodInfo()).toStrictEqual({ tool: null, meteorTargets: [], message: null, defeated: false });
});

test("сброс режима бога при выключении", function () {
  const level = createLevel();
  level.create();
  level.setGodTool("meteor");

  level.handleShutdown();

  expect(level.getGodInfo().tool).toBeNull();
});

test("клик инструментом сноса снимает здание", function () {
  const level = createLevel();
  level.create();
  const world = level.requireWorld();
  const warehouse = world.getBuildings().find((building) => building.getType() === "warehouse")!;
  level.setGodTool("demolish");

  level.handlePointerDown(pointerAtWorld(level, warehouse.getX() * 50 + 25, warehouse.getY() * 50 + 25));
  level.update(0, 1000);

  expect(world.getBuildings()).not.toContain(warehouse);
});

test("снимок сообщения сноса", function () {
  const level = createLevel();
  level.create();
  level.setGodTool("demolish");

  level.handlePointerDown(pointerAtWorld(level, 25, 25));

  expect(level.getGodInfo().message).toBe("empty");
});

test("снимок режима бога содержит сообщение", function () {
  const level = createLevel();
  level.create();

  expect(level.getGodInfo().message).toBeNull();
});

test("снимок режима бога без мира содержит сообщение null", function () {
  const level = createLevel();

  expect(level.getGodInfo()).toStrictEqual({
    tool: null,
    meteorTargets: [],
    message: null,
    defeated: false,
  });
});

test("тип месторождения доходит до мира", function () {
  const level = createLevel();
  level.create();
  level.setGodTool("deposit");
  level.setDepositType("uranium_ore");

  level.handlePointerDown(pointerAtWorld(level, 25, 25));
  level.update(0, 1000);

  const deposit = level.requireMap().getDepositAt(0, 0);
  expect(deposit).not.toBeNull();
  expect(deposit!.getResourceType()).toBe("uranium_ore");
});

test("снимок поражения в информации", function () {
  const level = createLevel();
  level.create();
  const world = level.requireWorld();
  const hq = world.getBuildings().find((building) => building.getType() === "hq")!;
  hq.damage(hq.getMaxHp());

  level.update(0, 1000);

  expect(level.getGodInfo().defeated).toBe(true);
});

test("подсветка допустимой клетки обновляется на движении указателя", function () {
  const level = createLevel();
  level.create();
  level.setGodTool("meteor");
  const highlight = jest.spyOn(level.requireRenderer(), "showGodHighlight");

  level.handlePointerMove(pointerAtWorld(level, 25, 25));

  expect(highlight).toHaveBeenCalledWith(
    expect.any(Object),
    true,
    true
  );
});

test("движение указателя без инструмента не подсвечивает", function () {
  const level = createLevel();
  level.create();
  const highlight = jest.spyOn(level.requireRenderer(), "showGodHighlight");

  level.handlePointerMove(pointerAtWorld(level, 25, 25));

  expect(highlight).not.toHaveBeenCalled();
});

test("смена инструмента снимает подсветку", function () {
  const level = createLevel();
  level.create();
  const hide = jest.spyOn(level.requireRenderer(), "hideGodHighlight");

  level.setGodTool("meteor");

  expect(hide).toHaveBeenCalled();
});

test("выбор инструмента до create не падает при снятии подсветки", function () {
  const level = createLevel();

  expect(() => level.setGodTool("meteor")).not.toThrow();
});

test("занятая клетка подсвечена как запрещённая", function () {
  const level = createLevel();
  level.create();
  level.setGodTool("deposit");
  const highlight = jest.spyOn(level.requireRenderer(), "showGodHighlight");
  const hq = level.requireWorld().getBuildings().find((building) => building.getType() === "hq")!;

  level.handlePointerMove(pointerAtWorld(level, hq.getX() * 50 + 25, hq.getY() * 50 + 25));

  expect(highlight).toHaveBeenCalledWith(expect.any(Object), false, false);
});

test("на паузе снос помечается как отложенный", function () {
  const level = createLevel();
  level.create();
  const world = level.requireWorld();
  const warehouse = world.getBuildings().find((building) => building.getType() === "warehouse")!;
  level.setGodTool("demolish");
  level.clock.pause();

  level.handlePointerDown(pointerAtWorld(level, warehouse.getX() * 50 + 25, warehouse.getY() * 50 + 25));

  expect(level.getGodInfo().message).toBe("paused");
});

test("клик без инструмента не помечает паузу", function () {
  const level = createLevel();
  level.create();
  level.clock.pause();

  level.handlePointerDown(pointerAtWorld(level, 25, 25));

  expect(level.getGodInfo().message).toBeNull();
});

test("движение указателя в режиме сноса проверяет допустимость", function () {
  const level = createLevel();
  level.create();
  level.setGodTool("demolish");
  const highlight = jest.spyOn(level.requireRenderer(), "showGodHighlight");
  const warehouse = level.requireWorld()
    .getBuildings()
    .find((building) => building.getType() === "warehouse")!;

  level.handlePointerMove(
    pointerAtWorld(level, warehouse.getX() * 50 + 25, warehouse.getY() * 50 + 25)
  );

  expect(highlight).toHaveBeenCalledWith(expect.any(Object), true, false);
});

test("клик в режиме прицеливания не меняет выбор", function () {
  const level = createLevel();
  level.create();
  level.handlePointerDown(buildingCenterOf(level, "warehouse"));
  const before = level.getSelectionInfo();
  level.setGodTool("meteor");

  level.handlePointerDown(buildingCenterOf(level, "hq"));

  expect(level.getSelectionInfo()).toStrictEqual(before);
});

test("отмена инструмента возвращает выбор", function () {
  const level = createLevel();
  level.create();
  level.setGodTool("meteor");
  level.setGodTool(null);

  level.handlePointerDown(buildingCenterOf(level, "hq"));

  const info = level.getSelectionInfo() as Extract<SelectedInfo, { kind: "building" }>;
  expect(info.kind).toBe("building");
  expect(info.building.type).toBe("hq");
});

test("выбор инструмента без мира не падает", function () {
  const level = createLevel();

  expect(() => level.setGodTool("meteor")).not.toThrow();
});

test("выбор инструмента до create не падает", function () {
  const level = createLevel();

  expect(() => level.applyGodTool(new Point(10, 10))).not.toThrow();
});

test("переключатель меняет флаг слоя", function () {
  const level = createLevel();
  level.create();
  const handler = jest.fn();
  level.setDebugChangeHandler(handler);

  expect(level.getDebugInfo().enabled).toBe(true);

  level.toggleDebugLayer();

  expect(level.getDebugInfo().enabled).toBe(false);
  expect(handler).toHaveBeenLastCalledWith({ enabled: false });

  level.toggleDebugLayer();

  expect(level.getDebugInfo().enabled).toBe(true);
  expect(handler).toHaveBeenLastCalledWith({ enabled: true });
});

test("переключатель слоя до create не падает", function () {
  const level = createLevel();

  expect(() => level.toggleDebugLayer()).not.toThrow();
});

test("переключатель слоя без подписчика не падает", function () {
  const level = createLevel();
  level.create();
  level.setDebugChangeHandler(null);

  expect(() => level.toggleDebugLayer()).not.toThrow();
});

test("снимок слоя без рендерера использует значение по умолчанию", function () {
  const level = createLevel();

  expect(level.getDebugInfo()).toStrictEqual({ enabled: gameConfig.scene.debug.layerDefault });
});
