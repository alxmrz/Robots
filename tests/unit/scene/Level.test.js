import Level from "@app/scene/Level";
import gameConfig from "@app/config/gameConfig";
import { withSceneStubs } from "../../helpers/scene";

function createLevel() {
  const level = withSceneStubs(new Level());
  level.add.grid = jest.fn().mockReturnValue(chainable());
  level.add.circle = jest.fn().mockReturnValue(chainable());
  level.add.rectangle = jest.fn().mockReturnValue(chainable());
  level.add.polygon = jest.fn().mockReturnValue(chainable());
  level.add.text = jest.fn().mockReturnValue(chainable());
  level.input.on = jest.fn();
  level.input.keyboard.on = jest.fn();
  level.events.once = jest.fn();

  return level;
}

function chainable() {
  const target = {};
  target.setOrigin = jest.fn().mockReturnValue(target);
  target.setStrokeStyle = jest.fn().mockReturnValue(target);
  target.setCellPadding = jest.fn().mockReturnValue(target);
  target.setFillStyle = jest.fn().mockReturnValue(target);
  target.setColor = jest.fn().mockReturnValue(target);
  return target;
}

function cursors(pressed = {}) {
  return {
    left: { isDown: !!pressed.left },
    right: { isDown: !!pressed.right },
    up: { isDown: !!pressed.up },
    down: { isDown: !!pressed.down },
  };
}

function keyEvent(key) {
  return { key };
}

function pointerAtWorld(x, y) {
  return { x, y };
}

function pointerAt(circleCall, camera) {
  return {
    x: circleCall[0] - camera.scrollX,
    y: circleCall[1] - camera.scrollY,
  };
}

test("create строит карту из seed и рисует все 20 месторождений", function () {
  const level = createLevel();

  level.create();

  expect(level.add.grid).toHaveBeenCalledTimes(1);
  expect(level.add.grid.mock.calls[0][2]).toBe(gameConfig.world.widthPx);
  expect(level.add.grid.mock.calls[0][3]).toBe(gameConfig.world.heightPx);
  expect(totalShapes(level)).toBe(20);
  expect(level.add.text).not.toHaveBeenCalled();
  expect(level.input.on).toHaveBeenCalledWith("pointerdown", level.handlePointerDown, level);
  expect(level.input.keyboard.on).toHaveBeenCalledWith("keydown", level.handleKeyDown, level);
  expect(level.events.once).toHaveBeenCalledWith("shutdown", level.handleShutdown, level);
});

function totalShapes(level) {
  return (
    level.add.circle.mock.calls.length +
    level.add.rectangle.mock.calls.length +
    level.add.polygon.mock.calls.length
  );
}

test("клик по месторождению выбирает его", function () {
  const level = createLevel();
  level.create();
  const circle = level.add.circle.mock.calls[0];
  const handler = jest.fn();
  level.setSelectionChangeHandler(handler);

  level.handlePointerDown(pointerAt(circle, level.cameras.main));

  expect(handler).toHaveBeenCalledTimes(1);
  expect(level.getSelectionInfo()).toStrictEqual(handler.mock.calls[0][0]);
  expect(level.getSelectionInfo().amount).toBe(gameConfig.world.depositAmount);
});

test("клик по месторождению после панорамирования учитывает камеру", function () {
  const level = createLevel();
  level.create();
  const circle = level.add.circle.mock.calls[0];
  const camera = level.cameras.main;
  camera.scrollX = 500;
  camera.scrollY = 300;

  level.handlePointerDown(pointerAt(circle, camera));

  expect(level.getSelectionInfo()).not.toBeNull();
});

test("выбор месторождения подсвечивает его границу", function () {
  const level = createLevel();
  level.create();
  const circle = level.add.circle.mock.calls[0];
  const selectSpy = jest.spyOn(level.renderer, "select");

  level.handlePointerDown(pointerAt(circle, level.cameras.main));

  const deposit = selectSpy.mock.calls[0][0];
  const shape = level.renderer.getShape(deposit);

  expect(shape.setStrokeStyle).toHaveBeenLastCalledWith(
    gameConfig.scene.deposit.selectionStrokeWidth,
    gameConfig.scene.deposit.selectionColor
  );
});

test("клик по свободной клетке сбрасывает выбор", function () {
  const level = createLevel();
  level.create();
  const circle = level.add.circle.mock.calls[0];
  const handler = jest.fn();
  level.setSelectionChangeHandler(handler);

  level.handlePointerDown(pointerAt(circle, level.cameras.main));
  level.handlePointerDown(pointerAtWorld(25, 25));

  expect(level.getSelectionInfo()).toBeNull();
  expect(handler).toHaveBeenLastCalledWith(null);
});

test("клик по другому месторождению", function () {
  const level = createLevel();
  level.create();
  const first = level.add.circle.mock.calls[0];
  const second = level.add.circle.mock.calls[1];
  const handler = jest.fn();
  level.setSelectionChangeHandler(handler);

  level.handlePointerDown(pointerAt(first, level.cameras.main));
  level.handlePointerDown(pointerAt(second, level.cameras.main));

  expect(handler).toHaveBeenCalledTimes(2);
  expect(level.getSelectionInfo()).toStrictEqual(handler.mock.calls[1][0]);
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

test("update тикает часы и панорамирует", function () {
  const level = createLevel();
  level.create();
  level.cursors = cursors({ right: true, down: true });

  level.update(0, 1000);

  expect(level.clock.getTime()).toBe(1000);
  expect(level.cameras.main.scrollX).toBe(gameConfig.camera.panSpeedPxPerSecond);
  expect(level.cameras.main.scrollY).toBe(gameConfig.camera.panSpeedPxPerSecond);
});

test("update при паузе не двигает камеру", function () {
  const level = createLevel();
  level.create();
  level.cursors = cursors({ right: true });
  level.clock.pause();

  level.update(0, 1000);

  expect(level.cameras.main.scrollX).toBe(0);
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
  const first = level.add.circle.mock.calls[0];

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
  const circle = level.add.circle.mock.calls[0];
  const selectSpy = jest.spyOn(level.renderer, "select");

  level.handlePointerDown(pointerAt(circle, level.cameras.main));
  const deposit = selectSpy.mock.calls[0][0];
  const shape = level.renderer.getShape(deposit);
  level.handlePointerDown(pointerAtWorld(25, 25));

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
  const first = level.add.circle.mock.calls[0];
  level.setSelectionChangeHandler(jest.fn());
  level.setSimulationChangeHandler(jest.fn());
  level.handlePointerDown(pointerAt(first, level.cameras.main));

  level.handleShutdown();

  expect(level.getSelectionInfo()).toBeNull();
  expect(() => level.handleKeyDown(keyEvent("2"))).not.toThrow();
});
