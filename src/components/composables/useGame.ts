import { onBeforeUnmount, onMounted, ref, unref } from "vue";
import type { MaybeRef, Ref } from "vue";
import Phaser from "phaser";
import Level from "@app/scene/Level";
import gameConfig from "@app/config/gameConfig";
import type { DebugInfo, GodPanelInfo, SelectedInfo, SettlementInfo, SimulationInfo } from "@app/scene/Level";
import type { ResourceStoreInfo } from "@app/economy/ResourceStore";
import { emptyStoreSnapshot } from "@app/economy/ResourceStore";
import type { PowerInfo } from "@app/energy/PowerInfo";
import type { GodTool } from "@app/god/GodTool";
import type { ResourceType } from "@app/economy/ResourceType";

export interface UseGameReturn {
  selectionInfo: Ref<SelectedInfo | null>;
  storeInfo: Ref<ResourceStoreInfo | null>;
  simulation: Ref<SimulationInfo>;
  settlement: Ref<SettlementInfo>;
  power: Ref<PowerInfo | null>;
  godInfo: Ref<GodPanelInfo>;
  debug: Ref<DebugInfo>;
  mouseX: Ref<number>;
  mouseY: Ref<number>;
  onMouseMove(): void;
  onPointerLeave(): void;
  setGodTool(tool: GodTool | null): void;
  setDepositType(type: ResourceType): void;
  cancelGodTool(): void;
  toggleDebugLayer(): void;
}

/**
 * Runs the Phaser game inside a Vue component and bridges the scene state to
 * reactive refs. The scene owns Phaser objects, the composable only receives
 * plain data, so Vue never proxies game objects.
 */
export default function useGame(containerRef: MaybeRef<HTMLElement | null>): UseGameReturn {
  const selectionInfo = ref<SelectedInfo | null>(null);
  const storeInfo = ref<ResourceStoreInfo | null>(null);
  const simulation = ref<SimulationInfo>({
    paused: false,
    speed: gameConfig.clock.defaultSpeed,
  });
  const power = ref<PowerInfo | null>(null);
  const settlement = ref<SettlementInfo>({
    resources: emptyStoreSnapshot(),
    population: 0,
    paused: false,
    speed: gameConfig.clock.defaultSpeed,
  });
  const godInfo = ref<GodPanelInfo>({ tool: null, meteorTargets: [], message: null, defeated: false });
  const debug = ref<DebugInfo>({ enabled: gameConfig.scene.debug.layerDefault });
  const mouseX = ref(0);
  const mouseY = ref(0);

  let game: Phaser.Game | null = null;
  let level: Level | null = null;

  function handleSelectionChange(info: SelectedInfo | null): void {
    selectionInfo.value = info;
  }

  function handleStoreChange(info: ResourceStoreInfo | null): void {
    storeInfo.value = info;
  }

  function handleSimulationChange(info: SimulationInfo): void {
    simulation.value = info;
  }

  function handleSettlementChange(info: SettlementInfo): void {
    settlement.value = info;
  }

  function handlePowerChange(info: PowerInfo): void {
    power.value = info;
  }

  function handleGodChange(info: GodPanelInfo): void {
    godInfo.value = info;
  }

  function handleDebugChange(info: DebugInfo): void {
    debug.value = info;
  }

  onMounted(() => {
    level = new Level();
    level.setSelectionChangeHandler(handleSelectionChange);
    level.setStoreChangeHandler(handleStoreChange);
    level.setSimulationChangeHandler(handleSimulationChange);
    level.setSettlementChangeHandler(handleSettlementChange);
    level.setPowerChangeHandler(handlePowerChange);
    level.setGodChangeHandler(handleGodChange);
    level.setDebugChangeHandler(handleDebugChange);
    game = createGame(unref(containerRef), level);
  });

  onBeforeUnmount(() => {
    resetHandlers();
    destroyGame();
  });

  function resetHandlers(): void {
    if (level) {
      clearHandlers(level);
    }
  }

  function clearHandlers(scene: Level): void {
    scene.setSelectionChangeHandler(null);
    scene.setStoreChangeHandler(null);
    scene.setSimulationChangeHandler(null);
    scene.setSettlementChangeHandler(null);
    scene.setPowerChangeHandler(null);
    scene.setGodChangeHandler(null);
    scene.setDebugChangeHandler(null);
  }

  function destroyGame(): void {
    if (game) {
      game.destroy(true);
    }
    game = null;
    level = null;
  }

  function setGodTool(tool: GodTool | null): void {
    if (level) {
      level.setGodTool(tool);
    }
  }

  function setDepositType(type: ResourceType): void {
    if (level) {
      level.setDepositType(type);
    }
  }

  function cancelGodTool(): void {
    setGodTool(null);
  }

  function toggleDebugLayer(): void {
    if (level) {
      level.toggleDebugLayer();
    }
  }

  function onMouseMove(): void {
    const pointer = currentPointer();
    if (!pointer) {
      return;
    }

    updateMouse(Math.round(pointer.x), Math.round(pointer.y));
  }

  function currentPointer(): Phaser.Input.Pointer | null {
    return game ? pointerFrom(game) : null;
  }

  function pointerFrom(current: Phaser.Game): Phaser.Input.Pointer | null {
    return current.input ? current.input.mousePointer : null;
  }

  function updateMouse(x: number, y: number): void {
    mouseX.value = x;
    mouseY.value = y;
  }

  function onPointerLeave(): void {
    mouseX.value = 0;
    mouseY.value = 0;
  }

  return {
    selectionInfo,
    storeInfo,
    simulation,
    settlement,
    power,
    godInfo,
    debug,
    mouseX,
    mouseY,
    onMouseMove,
    onPointerLeave,
    setGodTool,
    setDepositType,
    cancelGodTool,
    toggleDebugLayer,
  };
}

function createGame(parent: HTMLElement | null, scene: Level): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent: parent,
    width: gameConfig.viewport.widthPx,
    height: gameConfig.viewport.heightPx,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    // Клики по панели интерфейса не должны доходить до сцены: иначе кнопка
    // инструмента срабатывает как клик по карте и применяет предыдущий инструмент.
    input: {
      windowEvents: false,
    },
    backgroundColor: 0xf4a460,
    scene: scene,
  });
}
