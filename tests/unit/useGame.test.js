const mockOnMounted = jest.fn();
const mockOnBeforeUnmount = jest.fn();
const mockDestroy = jest.fn();
const mockSetSelectionChangeHandler = jest.fn();
const mockSetSimulationChangeHandler = jest.fn();

jest.mock('vue', () => {
    const actual = jest.requireActual('vue');
    return {
        ...actual,
        onMounted: (...args) => mockOnMounted(...args),
        onBeforeUnmount: (...args) => mockOnBeforeUnmount(...args)
    };
});

jest.mock('phaser', () => {
    const Game = jest.fn().mockImplementation(function () {
        this.input = { mousePointer: { x: 10.4, y: 20.6 } };
        this.destroy = mockDestroy;
    });
    return {
        __esModule: true,
        default: {
            AUTO: 'AUTO',
            Scale: {
                FIT: 'FIT',
                CENTER_BOTH: 'CENTER_BOTH'
            },
            Game: Game
        }
    };
});

jest.mock('@app/scene/Level', () => ({
    __esModule: true,
    default: jest.fn().mockImplementation(function () {
        this.setSelectionChangeHandler = mockSetSelectionChangeHandler;
        this.setSimulationChangeHandler = mockSetSimulationChangeHandler;
    })
}));

import useGame from '@app/components/composables/useGame';
import Phaser from 'phaser';

function mountedCallback() {
    return mockOnMounted.mock.calls[mockOnMounted.mock.calls.length - 1][0];
}

function unmountedCallback() {
    return mockOnBeforeUnmount.mock.calls[mockOnBeforeUnmount.mock.calls.length - 1][0];
}

beforeEach(function () {
    mockOnMounted.mockClear();
    mockOnBeforeUnmount.mockClear();
    mockDestroy.mockClear();
    mockSetSelectionChangeHandler.mockClear();
    mockSetSimulationChangeHandler.mockClear();
});

test("mounted creates a Phaser game and wires both handlers", function () {
    useGame({ current: null });

    mountedCallback()();

    expect(Phaser.Game).toHaveBeenCalledTimes(1);
    expect(Phaser.Game.mock.calls[0][0]).toMatchObject({
        type: 'AUTO',
        width: 1075,
        height: 625,
        scene: expect.any(Object),
        scale: {
            mode: 'FIT',
            autoCenter: 'CENTER_BOTH'
        }
    });
    expect(mockSetSelectionChangeHandler).toHaveBeenCalledWith(expect.any(Function));
    expect(mockSetSimulationChangeHandler).toHaveBeenCalledWith(expect.any(Function));
});

test("selection updates are exposed through a reactive ref", function () {
    let game = useGame({ current: null });
    mountedCallback()();
    let handler = mockSetSelectionChangeHandler.mock.calls[0][0];

    handler({ resourceType: 'stone', amount: 600 });

    expect(game.selectionInfo.value).toStrictEqual({ resourceType: 'stone', amount: 600 });
});

test("simulation updates are exposed through a reactive ref", function () {
    let game = useGame({ current: null });
    mountedCallback()();
    let handler = mockSetSimulationChangeHandler.mock.calls[0][0];

    handler({ paused: true, speed: 2 });

    expect(game.simulation.value).toStrictEqual({ paused: true, speed: 2 });
});

test("mouse movement rounds the pointer coordinates", function () {
    let game = useGame({ current: null });
    mountedCallback()();

    game.onMouseMove();

    expect(game.mouseX.value).toBe(10);
    expect(game.mouseY.value).toBe(21);
});

test("mouse movement before the game starts leaves coordinates untouched", function () {
    let game = useGame({ current: null });

    expect(() => game.onMouseMove()).not.toThrow();
    expect(game.mouseX.value).toBe(0);
});

test("mouse movement without a mouse pointer leaves coordinates untouched", function () {
    let game = useGame({ current: null });
    mountedCallback()();
    let created = Phaser.Game.mock.instances[Phaser.Game.mock.instances.length - 1];
    created.input = {};

    game.mouseX.value = 5;
    game.onMouseMove();

    expect(game.mouseX.value).toBe(5);
});

test("mouse movement without an input manager leaves coordinates untouched", function () {
    let game = useGame({ current: null });
    mountedCallback()();
    let created = Phaser.Game.mock.instances[Phaser.Game.mock.instances.length - 1];
    created.input = null;

    game.mouseX.value = 5;
    game.onMouseMove();

    expect(game.mouseX.value).toBe(5);
});

test("pointer leave resets the mouse coordinates", function () {
    let game = useGame({ current: null });
    mountedCallback()();
    game.onMouseMove();

    game.onPointerLeave();

    expect(game.mouseX.value).toBe(0);
    expect(game.mouseY.value).toBe(0);
});

test("unmounting destroys the game and detaches the handlers", function () {
    useGame({ current: null });
    mountedCallback()();

    unmountedCallback()();

    expect(mockSetSelectionChangeHandler).toHaveBeenLastCalledWith(null);
    expect(mockSetSimulationChangeHandler).toHaveBeenLastCalledWith(null);
    expect(mockDestroy).toHaveBeenCalledWith(true);
});

test("unmounting before mount is a no-op", function () {
    useGame({ current: null });

    expect(() => unmountedCallback()()).not.toThrow();

    expect(mockDestroy).not.toHaveBeenCalled();
    expect(mockSetSelectionChangeHandler).not.toHaveBeenCalled();
    expect(mockSetSimulationChangeHandler).not.toHaveBeenCalled();
});

test("unmounting twice only destroys the game once", function () {
    useGame({ current: null });
    mountedCallback()();

    unmountedCallback()();
    unmountedCallback()();

    expect(mockDestroy).toHaveBeenCalledTimes(1);
});
