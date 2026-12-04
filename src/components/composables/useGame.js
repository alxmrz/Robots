import { onBeforeUnmount, onMounted, ref, unref } from 'vue';
import Phaser from 'phaser';
import Level from "@app/scene/Level";
import gameConfig from "@app/config/gameConfig";

/**
 * Runs the Phaser game inside a Vue component and bridges the scene state to
 * reactive refs. The scene owns Phaser objects, the composable only receives
 * plain data, so Vue never proxies game objects.
 *
 * @param {import('vue').Ref<HTMLElement|null>|HTMLElement} containerRef
 */
export default function useGame(containerRef) {
  const selectionInfo = ref(null);
  const simulation = ref({ paused: false, speed: gameConfig.clock.defaultSpeed });
  const mouseX = ref(0);
  const mouseY = ref(0);

  let game = null;
  let level = null;

  function handleSelectionChange(info) {
    selectionInfo.value = info;
  }

  function handleSimulationChange(info) {
    simulation.value = info;
  }

  onMounted(() => {
    level = new Level();
    level.setSelectionChangeHandler(handleSelectionChange);
    level.setSimulationChangeHandler(handleSimulationChange);
    game = createGame(unref(containerRef), level);
  });

  onBeforeUnmount(() => {
    if (level) {
      level.setSelectionChangeHandler(null);
      level.setSimulationChangeHandler(null);
    }
    if (game) {
      game.destroy(true);
    }
    game = null;
    level = null;
  });

  function onMouseMove() {
    if (!game || !game.input || !game.input.mousePointer) return;
    mouseX.value = Math.round(game.input.mousePointer.x);
    mouseY.value = Math.round(game.input.mousePointer.y);
  }

  function onPointerLeave() {
    mouseX.value = 0;
    mouseY.value = 0;
  }

  return {
    selectionInfo,
    simulation,
    mouseX,
    mouseY,
    onMouseMove,
    onPointerLeave
  };
}

function createGame(parent, scene) {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent: parent,
    width: gameConfig.viewport.widthPx,
    height: gameConfig.viewport.heightPx,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH
    },
    backgroundColor: 0xf4a460,
    scene: scene
  });
}
