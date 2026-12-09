const mockOnMounted = jest.fn();
const mockOnBeforeUnmount = jest.fn();
const mockDestroy = jest.fn();
const mockSetSelectionChangeHandler = jest.fn();
const mockSetSimulationChangeHandler = jest.fn();
const mockSetSettlementChangeHandler = jest.fn();
const mockSetStoreChangeHandler = jest.fn();
const mockSetPowerChangeHandler = jest.fn();
const mockSetGodChangeHandler = jest.fn();
const mockSetDebugChangeHandler = jest.fn();
const mockSetGodTool = jest.fn();
const mockToggleDebugLayer = jest.fn();
const mockSetDepositType = jest.fn();

jest.mock('vue', () => {
    const actual = jest.requireActual('vue');
    return {
        ...actual,
        onMounted: (...args: unknown[]) => mockOnMounted(...args),
        onBeforeUnmount: (...args: unknown[]) => mockOnBeforeUnmount(...args)
    };
});

jest.mock('phaser', () => {
    const Game = jest.fn().mockImplementation(function (this: { input: unknown; destroy: jest.Mock }) {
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
    default: jest.fn().mockImplementation(function (this: {
        setSelectionChangeHandler: jest.Mock;
        setSimulationChangeHandler: jest.Mock;
        setSettlementChangeHandler: jest.Mock;
        setStoreChangeHandler: jest.Mock;
        setPowerChangeHandler: jest.Mock;
        setGodChangeHandler: jest.Mock;
        setDebugChangeHandler: jest.Mock;
        setGodTool: jest.Mock;
        toggleDebugLayer: jest.Mock;
        setDepositType: jest.Mock;
    }) {
        this.setSelectionChangeHandler = mockSetSelectionChangeHandler;
        this.setSimulationChangeHandler = mockSetSimulationChangeHandler;
        this.setSettlementChangeHandler = mockSetSettlementChangeHandler;
        this.setStoreChangeHandler = mockSetStoreChangeHandler;
        this.setPowerChangeHandler = mockSetPowerChangeHandler;
        this.setGodChangeHandler = mockSetGodChangeHandler;
        this.setDebugChangeHandler = mockSetDebugChangeHandler;
        this.setGodTool = mockSetGodTool;
        this.toggleDebugLayer = mockToggleDebugLayer;
        this.setDepositType = mockSetDepositType;
    })
}));

import { ref } from 'vue';
import type { Ref } from 'vue';
import useGame from '@app/components/composables/useGame';
import Phaser from 'phaser';
import type { GodPanelInfo, SelectedInfo, SettlementInfo, SimulationInfo } from '@app/scene/Level';
import type { ResourceStoreInfo } from '@app/economy/ResourceStore';

interface GameInstance {
    input: unknown;
    destroy: jest.Mock;
}

function container(): Ref<HTMLElement | null> {
    return ref<HTMLElement | null>(null);
}

function mountedCallback(): () => void {
    return mockOnMounted.mock.calls[mockOnMounted.mock.calls.length - 1]![0] as () => void;
}

function unmountedCallback(): () => void {
    return mockOnBeforeUnmount.mock.calls[mockOnBeforeUnmount.mock.calls.length - 1]![0] as () => void;
}

function latestGame(): GameInstance {
    const instances = (Phaser.Game as unknown as jest.Mock).mock.instances as GameInstance[];

    return instances[instances.length - 1]!;
}

beforeEach(function () {
    mockOnMounted.mockClear();
    mockOnBeforeUnmount.mockClear();
    mockDestroy.mockClear();
    mockSetSelectionChangeHandler.mockClear();
    mockSetSimulationChangeHandler.mockClear();
    mockSetSettlementChangeHandler.mockClear();
    mockSetStoreChangeHandler.mockClear();
    mockSetPowerChangeHandler.mockClear();
    mockSetGodChangeHandler.mockClear();
    mockSetDebugChangeHandler.mockClear();
    mockSetGodTool.mockClear();
    mockToggleDebugLayer.mockClear();
    mockSetDepositType.mockClear();
});

test("mounted creates a Phaser game and wires both handlers", function () {
    useGame(container());

    mountedCallback()();

    expect(Phaser.Game).toHaveBeenCalledTimes(1);
    expect((Phaser.Game as unknown as jest.Mock).mock.calls[0]![0]).toMatchObject({
        type: 'AUTO',
        width: 1075,
        height: 625,
        scene: expect.any(Object),
        input: {
            windowEvents: false
        },
        scale: {
            mode: 'FIT',
            autoCenter: 'CENTER_BOTH'
        }
    });
    expect(mockSetSelectionChangeHandler).toHaveBeenCalledWith(expect.any(Function));
    expect(mockSetSimulationChangeHandler).toHaveBeenCalledWith(expect.any(Function));
    expect(mockSetSettlementChangeHandler).toHaveBeenCalledWith(expect.any(Function));
    expect(mockSetStoreChangeHandler).toHaveBeenCalledWith(expect.any(Function));
    expect(mockSetPowerChangeHandler).toHaveBeenCalledWith(expect.any(Function));
    expect(mockSetGodChangeHandler).toHaveBeenCalledWith(expect.any(Function));
    expect(mockSetDebugChangeHandler).toHaveBeenCalledWith(expect.any(Function));
});

test("selection updates are exposed through a reactive ref", function () {
    const game = useGame(container());
    mountedCallback()();
    const handler = mockSetSelectionChangeHandler.mock.calls[0]![0] as (info: SelectedInfo) => void;

    handler({
        kind: 'deposit',
        deposit: { resourceType: 'stone', amount: 600, initialAmount: 600, depleted: false },
    });

    expect(game.selectionInfo.value).toStrictEqual({
        kind: 'deposit',
        deposit: { resourceType: 'stone', amount: 600, initialAmount: 600, depleted: false },
    });
});

test("selectionInfo получает снимок", function () {
    const game = useGame(container());
    mountedCallback()();
    const handler = mockSetSelectionChangeHandler.mock.calls[0]![0] as (info: SelectedInfo) => void;

    handler({
        kind: 'building',
        building: {
            type: 'warehouse',
            state: 'active',
            hp: 700,
            maxHp: 800,
            x: 10,
            y: 10,
            width: 2,
            height: 2,
        },
        production: null,
        powered: null,
    });

    expect(game.selectionInfo.value).toStrictEqual({
        kind: 'building',
        building: {
            type: 'warehouse',
            state: 'active',
            hp: 700,
            maxHp: 800,
            x: 10,
            y: 10,
            width: 2,
            height: 2,
        },
        production: null,
        powered: null,
    });
});

test("selectionInfo получает снимок юнита", function () {
    const game = useGame(container());
    mountedCallback()();
    const handler = mockSetSelectionChangeHandler.mock.calls[0]![0] as (info: SelectedInfo) => void;

    const unit = {
        type: 'builder' as const,
        x: 3,
        y: 4,
        hp: 300,
        maxHp: 300,
        destroyed: false,
        busy: true,
    };

    handler({ kind: 'unit', unit });

    expect(game.selectionInfo.value).toStrictEqual({ kind: 'unit', unit });
});

test("store updates are exposed through a reactive ref", function () {
    const game = useGame(container());
    mountedCallback()();
    const handler = mockSetStoreChangeHandler.mock.calls[0]![0] as (info: ResourceStoreInfo | null) => void;

    handler({ amounts: { stone: 250, steel: 80 }, used: 330, free: 670, capacity: 1000 });

    expect(game.storeInfo.value).toStrictEqual({
        amounts: { stone: 250, steel: 80 },
        used: 330,
        free: 670,
        capacity: 1000,
    });
});

test("снятие выбора обнуляет снимок склада", function () {
    const game = useGame(container());
    mountedCallback()();
    const handler = mockSetStoreChangeHandler.mock.calls[0]![0] as (info: ResourceStoreInfo | null) => void;

    handler(null);

    expect(game.storeInfo.value).toBeNull();
});

test("storeInfo начинается без выбранного склада", function () {
    const game = useGame(container());

    expect(game.storeInfo.value).toBeNull();
});

test("снятие выбора обнуляет снимок", function () {
    const game = useGame(container());
    mountedCallback()();
    const handler = mockSetSelectionChangeHandler.mock.calls[0]![0] as (info: SelectedInfo | null) => void;

    handler(null);

    expect(game.selectionInfo.value).toBeNull();
});

test("simulation updates are exposed through a reactive ref", function () {
    const game = useGame(container());
    mountedCallback()();
    const handler = mockSetSimulationChangeHandler.mock.calls[0]![0] as (info: SimulationInfo) => void;

    handler({ paused: true, speed: 2 });

    expect(game.simulation.value).toStrictEqual({ paused: true, speed: 2 });
});

test("панель получает суммарные ресурсы и население", function () {
    const game = useGame(container());
    mountedCallback()();
    const handler = mockSetSettlementChangeHandler.mock.calls[0]![0] as (info: SettlementInfo) => void;

    handler({ resources: { stone: 450, steel: 250 }, population: 6, paused: false, speed: 1 });

    expect(game.settlement.value).toStrictEqual({
        resources: { stone: 450, steel: 250 },
        population: 6,
        paused: false,
        speed: 1,
    });
});

test("на паузе и при смене скорости снимок обновляется", function () {
    const game = useGame(container());
    mountedCallback()();
    const handler = mockSetSettlementChangeHandler.mock.calls[0]![0] as (info: SettlementInfo) => void;

    handler({ resources: {}, population: 6, paused: true, speed: 1 });
    expect(game.settlement.value.paused).toBe(true);

    handler({ resources: {}, population: 6, paused: false, speed: 2 });
    expect(game.settlement.value.paused).toBe(false);
    expect(game.settlement.value.speed).toBe(2);
});

test("поселение начинается с нулевых остатков", function () {
    const game = useGame(container());

    expect(game.settlement.value.population).toBe(0);
    expect(game.settlement.value.resources.stone).toBe(0);
});

test("mouse movement rounds the pointer coordinates", function () {
    const game = useGame(container());
    mountedCallback()();

    game.onMouseMove();

    expect(game.mouseX.value).toBe(10);
    expect(game.mouseY.value).toBe(21);
});

test("mouse movement before the game starts leaves coordinates untouched", function () {
    const game = useGame(container());

    expect(() => game.onMouseMove()).not.toThrow();
    expect(game.mouseX.value).toBe(0);
});

test("mouse movement without a mouse pointer leaves coordinates untouched", function () {
    const game = useGame(container());
    mountedCallback()();
    latestGame().input = {};

    game.mouseX.value = 5;
    game.onMouseMove();

    expect(game.mouseX.value).toBe(5);
});

test("mouse movement without an input manager leaves coordinates untouched", function () {
    const game = useGame(container());
    mountedCallback()();
    latestGame().input = null;

    game.mouseX.value = 5;
    game.onMouseMove();

    expect(game.mouseX.value).toBe(5);
});

test("pointer leave resets the mouse coordinates", function () {
    const game = useGame(container());
    mountedCallback()();
    game.onMouseMove();

    game.onPointerLeave();

    expect(game.mouseX.value).toBe(0);
    expect(game.mouseY.value).toBe(0);
});

test("unmounting destroys the game and detaches the handlers", function () {
    useGame(container());
    mountedCallback()();

    unmountedCallback()();

    expect(mockSetSelectionChangeHandler).toHaveBeenLastCalledWith(null);
    expect(mockSetSimulationChangeHandler).toHaveBeenLastCalledWith(null);
    expect(mockSetSettlementChangeHandler).toHaveBeenLastCalledWith(null);
    expect(mockSetStoreChangeHandler).toHaveBeenLastCalledWith(null);
    expect(mockSetPowerChangeHandler).toHaveBeenLastCalledWith(null);
    expect(mockSetGodChangeHandler).toHaveBeenLastCalledWith(null);
    expect(mockSetDebugChangeHandler).toHaveBeenLastCalledWith(null);
    expect(mockDestroy).toHaveBeenCalledWith(true);
});

test("unmounting before mount is a no-op", function () {
    useGame(container());

    expect(() => unmountedCallback()()).not.toThrow();

    expect(mockDestroy).not.toHaveBeenCalled();
    expect(mockSetSelectionChangeHandler).not.toHaveBeenCalled();
    expect(mockSetSimulationChangeHandler).not.toHaveBeenCalled();
    expect(mockSetSettlementChangeHandler).not.toHaveBeenCalled();
    expect(mockSetStoreChangeHandler).not.toHaveBeenCalled();
    expect(mockSetPowerChangeHandler).not.toHaveBeenCalled();
    expect(mockSetGodChangeHandler).not.toHaveBeenCalled();
    expect(mockSetDebugChangeHandler).not.toHaveBeenCalled();
});

test("unmounting twice only destroys the game once", function () {
    useGame(container());
    mountedCallback()();

    unmountedCallback()();
    unmountedCallback()();

    expect(mockDestroy).toHaveBeenCalledTimes(1);
});

test("production в панели", function () {
    const game = useGame(container());
    mountedCallback()();
    const handler = mockSetSelectionChangeHandler.mock.calls[0]![0] as (info: SelectedInfo) => void;

    handler({
        kind: 'building',
        building: {
            type: 'factory',
            state: 'active',
            hp: 500,
            maxHp: 500,
            x: 20,
            y: 20,
            width: 3,
            height: 3,
        },
        production: { current: 'сталь', progress: 0.5, queue: ['провод', 'строитель'] },
        powered: true,
    });

    expect(game.selectionInfo.value).toStrictEqual({
        kind: 'building',
        building: {
            type: 'factory',
            state: 'active',
            hp: 500,
            maxHp: 500,
            x: 20,
            y: 20,
            width: 3,
            height: 3,
        },
        production: { current: 'сталь', progress: 0.5, queue: ['провод', 'строитель'] },
        powered: true,
    });
});

test("power в панели", function () {
    const game = useGame(container());
    mountedCallback()();
    const handler = mockSetPowerChangeHandler.mock.calls[0]![0] as (info: {
        output: number;
        consumption: number;
        battery: number;
        batteryCapacity: number;
    }) => void;

    handler({ output: 1000, consumption: 150, battery: 400, batteryCapacity: 500 });

    expect(game.power.value).toStrictEqual({
        output: 1000,
        consumption: 150,
        battery: 400,
        batteryCapacity: 500,
    });
});

test("power начинается пустым", function () {
    const game = useGame(container());

    expect(game.power.value).toBeNull();
});

test("панель получает снимок режима бога", function () {
    const game = useGame(container());
    mountedCallback()();
    const handler = mockSetGodChangeHandler.mock.calls[0]![0] as (info: GodPanelInfo) => void;

    handler({ tool: 'meteor', meteorTargets: [], message: null, defeated: false });

    expect(game.godInfo.value).toStrictEqual({ tool: 'meteor', meteorTargets: [], message: null, defeated: false });
});

test("godInfo начинается без выбранного инструмента", function () {
    const game = useGame(container());

    expect(game.godInfo.value).toStrictEqual({ tool: null, meteorTargets: [], message: null, defeated: false });
});

test("выбор инструмента доходит до сцены", function () {
    const game = useGame(container());
    mountedCallback()();

    game.setGodTool('meteor');

    expect(mockSetGodTool).toHaveBeenCalledWith('meteor');
});

test("отмена инструмента сбрасывает выбор", function () {
    const game = useGame(container());
    mountedCallback()();

    game.cancelGodTool();

    expect(mockSetGodTool).toHaveBeenCalledWith(null);
});

test("смена инструмента до монтирования безопасна", function () {
    const game = useGame(container());

    expect(() => game.setGodTool('meteor')).not.toThrow();
    expect(mockSetGodTool).not.toHaveBeenCalled();
});

test("панель показывает причину отказа", function () {
    const game = useGame(container());
    mountedCallback()();
    const handler = mockSetGodChangeHandler.mock.calls[0]![0] as (info: GodPanelInfo) => void;

    handler({ tool: 'demolish', meteorTargets: [], message: 'empty', defeated: false });

    expect(game.godInfo.value.message).toBe('empty');
});

test("панель предлагает только добываемые ресурсы", function () {
    const game = useGame(container());
    mountedCallback()();

    game.setDepositType('iron_ore');

    expect(mockSetDepositType).toHaveBeenCalledWith('iron_ore');
});

test("смена типа до монтирования безопасна", function () {
    const game = useGame(container());

    expect(() => game.setDepositType('stone')).not.toThrow();
    expect(mockSetDepositType).not.toHaveBeenCalled();
});

test("панель показывает поражение", function () {
    const game = useGame(container());
    mountedCallback()();
    const handler = mockSetGodChangeHandler.mock.calls[0]![0] as (info: GodPanelInfo) => void;

    handler({ tool: null, meteorTargets: [], message: null, defeated: true });

    expect(game.godInfo.value.defeated).toBe(true);
});

test("панель получает снимок отладочного слоя", function () {
    const game = useGame(container());
    mountedCallback()();
    const handler = mockSetDebugChangeHandler.mock.calls[0]![0] as (info: { enabled: boolean }) => void;

    handler({ enabled: false });

    expect(game.debug.value).toStrictEqual({ enabled: false });
});

test("отладочный слой начинается включённым", function () {
    const game = useGame(container());

    expect(game.debug.value).toStrictEqual({ enabled: true });
});

test("переключатель слоя доходит до сцены", function () {
    const game = useGame(container());
    mountedCallback()();

    game.toggleDebugLayer();

    expect(mockToggleDebugLayer).toHaveBeenCalledTimes(1);
});

test("переключатель слоя до монтирования безопасен", function () {
    const game = useGame(container());

    expect(() => game.toggleDebugLayer()).not.toThrow();
    expect(mockToggleDebugLayer).not.toHaveBeenCalled();
});
