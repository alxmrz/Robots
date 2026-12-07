import { onBeforeUnmount, onMounted, ref, unref } from "vue";
import type { MaybeRef, Ref } from "vue";
import Phaser from "phaser";
import Level from "@app/scene/Level";
import gameConfig from "@app/config/gameConfig";
import type { SelectedInfo, SimulationInfo } from "@app/scene/Level";
import type { ResourceStoreInfo } from "@app/economy/ResourceStore";
import type { PowerInfo } from "@app/energy/PowerInfo";

export interface UseGameReturn {
  selectionInfo: Ref<SelectedInfo | null>;
  storeInfo: Ref<ResourceStoreInfo | null>;
  simulation: Ref<SimulationInfo>;
  power: Ref<PowerInfo | null>;
  mouseX: Ref<number>;
  mouseY: Ref<number>;
  onMouseMove(): void;
  onPointerLeave(): void;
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

  function handlePowerChange(info: PowerInfo): void {
    power.value = info;
  }

  onMounted(() => {
    level = new Level();
    level.setSelectionChangeHandler(handleSelectionChange);
    level.setStoreChangeHandler(handleStoreChange);
    level.setSimulationChangeHandler(handleSimulationChange);
    level.setPowerChangeHandler(handlePowerChange);
    game = createGame(unref(containerRef), level);
  });

  onBeforeUnmount(() => {
    if (level) {
      level.setSelectionChangeHandler(null);
      level.setStoreChangeHandler(null);
      level.setSimulationChangeHandler(null);
      level.setPowerChangeHandler(null);
    }
    if (game) {
      game.destroy(true);
    }
    game = null;
    level = null;
  });

  function onMouseMove(): void {
    const pointer = currentPointer();
    if (!pointer) {
      return;
    }

    updateMouse(Math.round(pointer.x), Math.round(pointer.y));
  }

  function currentPointer(): Phaser.Input.Pointer | null {
    const input = game ? game.input : undefined;

    return input ? input.mousePointer : null;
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
    power,
    mouseX,
    mouseY,
    onMouseMove,
    onPointerLeave,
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
    backgroundColor: 0xf4a460,
    scene: scene,
  });
}
