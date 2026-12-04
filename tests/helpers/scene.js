import Phaser from "phaser";

/**
 * Minimal Phaser scene doubles used by unit tests.
 *
 * Phaser game objects expect a scene with `sys`, `add`, `physics` and
 * `input` services. Real Phaser scenes only receive them from the scene
 * manager, so tests have to provide them explicitly.
 */
function sceneStubs() {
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
            existing: function () {},
            grid: function () {
                return {
                    setOrigin: function () {
                        return this;
                    },
                    setStrokeStyle: function () {
                        return this;
                    },
                    setCellPadding: function () {
                        return this;
                    }
                };
            },
            rectangle: function () {
                return shapeStub();
            },
            circle: function () {
                return circleStub();
            },
            polygon: function () {
                return shapeStub();
            },
            text: function (x, y, text) {
                return textStub(x, y, text);
            },
            graphics: function () {
                return graphicsStub();
            }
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
                        setVelocityX: function (x) { this.velocityX = x; },
                        setVelocityY: function (y) { this.velocityY = y; },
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
export function cameraStub() {
    const camera = {
        scrollX: 0,
        scrollY: 0,
        zoom: 1,
        setBounds: jest.fn(function (x, y, width, height) {
            camera.bounds = { x: x, y: y, width: width, height: height };
            return camera;
        }),
        setZoom: jest.fn(function (zoom) {
            camera.zoom = zoom;
            return camera;
        }),
        getWorldPoint: jest.fn(function (x, y) {
            return { x: x + camera.scrollX, y: y + camera.scrollY };
        })
    };

    return camera;
}

/**
 * Phaser `Arc` (circle) double: chainable setters plus `destroy`.
 */
export function circleStub() {
    const circle = {
        setStrokeStyle: jest.fn().mockReturnThis(),
        setFillStyle: jest.fn().mockReturnThis(),
        setOrigin: jest.fn().mockReturnThis(),
        destroy: jest.fn()
    };

    return circle;
}

/**
 * Phaser shape double (`Rectangle`, `Polygon`): chainable setters plus `destroy`.
 */
export function shapeStub() {
    const shape = {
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
export function textStub(x, y, text) {
    const label = {
        x: x,
        y: y,
        text: text,
        setOrigin: jest.fn().mockReturnThis(),
        setColor: jest.fn().mockReturnThis(),
        setStyle: jest.fn().mockReturnThis(),
        setText: jest.fn(function (value) {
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
export function graphicsStub() {
    let graphics = {};
    graphics.lineStyle = jest.fn().mockReturnValue(graphics);
    graphics.beginPath = jest.fn().mockReturnValue(graphics);
    graphics.moveTo = jest.fn().mockReturnValue(graphics);
    graphics.lineTo = jest.fn().mockReturnValue(graphics);
    graphics.strokePath = jest.fn().mockReturnValue(graphics);
    graphics.destroy = jest.fn();
    return graphics;
}

export function createScene(overrides = {}) {
    return Object.assign(sceneStubs(), overrides);
}

export function withSceneStubs(scene) {
    return Object.assign(scene, sceneStubs());
}

export default createScene;
