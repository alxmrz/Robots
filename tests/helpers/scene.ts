import Phaser from "phaser";
import gameConfig from "@app/config/gameConfig";
import type { CameraPort } from "@app/scene/CameraController";

export interface CameraLike extends CameraPort {
  getWorldPoint(x: number, y: number): { x: number; y: number };
  bounds?: { x: number; y: number; width: number; height: number };
}

export interface ShapeStub {
  setStrokeStyle: jest.Mock;
  setFillStyle: jest.Mock;
  setOrigin: jest.Mock;
  setPosition?: jest.Mock;
  destroy: jest.Mock;
}

export interface GridStub {
  setOrigin: jest.Mock;
  setStrokeStyle: jest.Mock;
  setCellPadding: jest.Mock;
  destroy: jest.Mock;
}

export interface TextStub extends ShapeStub {
  x: number;
  y: number;
  text: string;
  setColor: jest.Mock;
  setStyle: jest.Mock;
  setText: jest.Mock;
}

export interface SceneStubs {
  events: Phaser.Events.EventEmitter;
  sys: {
    queueDepthSort: () => void;
    input: { enable: () => void };
    events: Phaser.Events.EventEmitter;
    game: { canvas: { clientWidth: number; clientHeight: number } };
  };
  add: MockedFactories;
  cameras: { main: CameraLike };
  physics: {
    add: { existing: (gameObject: { x: number; y: number; body?: unknown }) => void };
    collide: () => boolean;
    overlapRect: () => unknown[];
  };
  input: {
    on: () => void;
    mouse: { disableContextMenu: () => void };
    keyboard: {
      on: () => void;
      createCursorKeys: () => {
        left: { isDown: boolean };
        right: { isDown: boolean };
        up: { isDown: boolean };
        down: { isDown: boolean };
      };
    };
  };
}

export interface MockedFactories {
  existing: jest.Mock;
  grid: jest.Mock;
  rectangle: jest.Mock;
  circle: jest.Mock;
  polygon: jest.Mock;
  text: jest.Mock;
  graphics: jest.Mock;
}

/**
 * Minimal Phaser scene doubles used by unit tests.
 *
 * Phaser game objects expect a scene with `sys`, `add`, `physics` and
 * `input` services. Real Phaser scenes only receive them from the scene
 * manager, so tests have to provide them explicitly.
 */
function sceneStubs(): SceneStubs {
    return {
        events: new Phaser.Events.EventEmitter(),
        sys: {
            queueDepthSort: function () {},
            input: {
                enable: function () {}
            },
            events: new Phaser.Events.EventEmitter(),
            game: {
                canvas: {
                    clientWidth: 800,
                    clientHeight: 600
                }
            }
        },
        add: {
            existing: jest.fn(function () {}),
            grid: jest.fn(function () {
                return gridStub();
            }),
            rectangle: jest.fn(function () {
                return shapeStub();
            }),
            circle: jest.fn(function () {
                return circleStub();
            }),
            polygon: jest.fn(function () {
                return shapeStub();
            }),
            text: jest.fn(function (x: number, y: number, text: string) {
                return textStub(x, y, text);
            }),
            graphics: jest.fn(function () {
                return graphicsStub();
            })
        },
        cameras: {
            main: cameraStub()
        },
        physics: {
            add: {
                existing: function (gameObject) {
                    gameObject.body = {
                        setImmovable: function () {},
                        setSize: function () {},
                        setVelocityX: function (x: number) {
                            (this as { velocityX: number }).velocityX = x;
                        },
                        setVelocityY: function (y: number) {
                            (this as { velocityY: number }).velocityY = y;
                        },
                        position: { x: gameObject.x, y: gameObject.y }
                    };
                }
            },
            collide: function () {
                return false;
            },
            overlapRect: function () {
                return [];
            }
        },
        input: {
            on: function () {},
            mouse: {
                disableContextMenu: function () {}
            },
            keyboard: {
                on: function () {},
                createCursorKeys: function () {
                    return {
                        left: { isDown: false },
                        right: { isDown: false },
                        up: { isDown: false },
                        down: { isDown: false }
                    };
                }
            }
        }
    };
}

/**
 * Phaser `Camera` double: bounds and scroll state plus chainable setters.
 */
export function cameraStub(): CameraLike {
    const camera: CameraLike = {
        scrollX: 0,
        scrollY: 0,
        zoom: 1,
        width: gameConfig.viewport.widthPx,
        height: gameConfig.viewport.heightPx,
        setBounds: jest.fn(function (x: number, y: number, width: number, height: number) {
            camera.bounds = { x: x, y: y, width: width, height: height };
            return camera;
        }),
        setZoom: jest.fn(function (zoom: number) {
            camera.zoom = zoom;
            return camera;
        }),
        getWorldPoint: jest.fn(function (x: number, y: number) {
            return { x: x + camera.scrollX, y: y + camera.scrollY };
        })
    };

    return camera;
}

/**
 * Phaser `Grid` double: chainable setters.
 */
export function gridStub(): GridStub {
    const grid: GridStub = {
        setOrigin: jest.fn().mockReturnThis(),
        setStrokeStyle: jest.fn().mockReturnThis(),
        setCellPadding: jest.fn().mockReturnThis(),
        destroy: jest.fn()
    };

    return grid;
}

/**
 * Phaser `Arc` (circle) double: chainable setters plus `destroy`.
 */
export function circleStub(): ShapeStub {
    const circle: ShapeStub = {
        setStrokeStyle: jest.fn().mockReturnThis(),
        setFillStyle: jest.fn().mockReturnThis(),
        setOrigin: jest.fn().mockReturnThis(),
        setPosition: jest.fn().mockReturnThis(),
        destroy: jest.fn()
    };

    return circle;
}

/**
 * Phaser shape double (`Rectangle`, `Polygon`): chainable setters plus `destroy`.
 */
export function shapeStub(): ShapeStub {
    const shape: ShapeStub = {
        setStrokeStyle: jest.fn().mockReturnThis(),
        setFillStyle: jest.fn().mockReturnThis(),
        setOrigin: jest.fn().mockReturnThis(),
        setPosition: jest.fn().mockReturnThis(),
        destroy: jest.fn()
    };

    return shape;
}

/**
 * Phaser `Text` double: keeps the text value, chainable setters plus `destroy`.
 */
export function textStub(x: number, y: number, text: string): TextStub {
    const label: TextStub = {
        x: x,
        y: y,
        text: text,
        setOrigin: jest.fn().mockReturnThis(),
        setColor: jest.fn().mockReturnThis(),
        setStyle: jest.fn().mockReturnThis(),
        setStrokeStyle: jest.fn().mockReturnThis(),
        setFillStyle: jest.fn().mockReturnThis(),
        setText: jest.fn(function (value: string) {
            label.text = value;
            return label;
        }),
        destroy: jest.fn()
    };

    return label;
}

/**
 * Phaser `Graphics` double: chainable path methods plus `destroy`.
 */
export function graphicsStub(): Record<string, jest.Mock> {
    const graphics: Record<string, jest.Mock> = {};
    graphics.lineStyle = jest.fn().mockReturnValue(graphics);
    graphics.beginPath = jest.fn().mockReturnValue(graphics);
    graphics.moveTo = jest.fn().mockReturnValue(graphics);
    graphics.lineTo = jest.fn().mockReturnValue(graphics);
    graphics.strokePath = jest.fn().mockReturnValue(graphics);
    graphics.destroy = jest.fn();
    return graphics;
}

export type SceneOverrides = Partial<SceneStubs>;

export function createScene(overrides: SceneOverrides = {}): SceneStubs {
    return Object.assign(sceneStubs(), overrides);
}

export function withSceneStubs<T extends object>(scene: T): T & SceneStubs {
    return Object.assign(scene, sceneStubs());
}

export default createScene;
