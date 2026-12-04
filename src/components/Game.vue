<template>
  <div class="game-layout">
    <section class="game-pane">
      <div
        id="gameContainer"
        ref="container"
        class="game-canvas"
        @mousemove="onMouseMove"
        @mouseleave="onPointerLeave"
      ></div>
    </section>

    <aside id="debugPanel" class="debug-pane">
      <div class="pointer-readout">
        <label class="pointer-field">
          <span>mouseX</span>
          <input id="mouseX" type="text" :value="mouseX" readonly>
        </label>
        <label class="pointer-field">
          <span>mouseY</span>
          <input id="mouseY" type="text" :value="mouseY" readonly>
        </label>
      </div>
      <h3 class="debug-title">Информация по объекту:</h3>
      <p id="objectInfo" class="debug-value">{{ selectionText }}</p>
      <ul class="debug-list">
        <li>
          <span>Тип:</span>
          <span class="debug-number">{{ selectionType }}</span>
        </li>
        <li>
          <span>Количество:</span>
          <span class="debug-number">{{ selectionAmount }}</span>
        </li>
      </ul>
      <p id="simulationState" class="debug-value">{{ simulationText }}</p>
    </aside>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import useGame from './composables/useGame';
import type { ResourceType } from '@app/economy/ResourceType';

const RESOURCE_LABELS: Partial<Record<ResourceType, string>> = {
  stone: 'камень',
  iron_ore: 'железная руда',
  copper_ore: 'медная руда',
  uranium_ore: 'урановая руда',
};

const EMPTY_VALUE = '—';

const container = ref<HTMLElement | null>(null);
const { selectionInfo, simulation, mouseX, mouseY, onMouseMove, onPointerLeave } = useGame(container);

const selection = computed(() => {
  if (!selectionInfo.value) return null;

  const info = selectionInfo.value;
  return { ...info, label: RESOURCE_LABELS[info.resourceType] ?? info.resourceType };
});

const selectionText = computed(() => {
  if (!selection.value) return 'Объект не выбран';

  const { label, amount, depleted } = selection.value;
  const state = depleted ? 'исчерпано' : 'остаток';
  return `${label}: ${state} ${amount}`;
});

const selectionType = computed(() => selection.value?.label ?? EMPTY_VALUE);

const selectionAmount = computed(() =>
  selection.value ? String(selection.value.amount) : EMPTY_VALUE
);

const simulationText = computed(() => {
  if (simulation.value.paused) return 'Пауза';
  return `Скорость ×${simulation.value.speed}`;
});
</script>

<style scoped>
/* 80 / 20 split: the game pane and the debug pane scale with the window.
   No fixed widths, so the panel never runs off the edge. */
.game-layout {
  display: grid;
  grid-template-columns: minmax(0, 4fr) minmax(0, 1fr);
  gap: 1rem;
  box-sizing: border-box;
  width: 100%;
  height: 100vh;
  padding: 0.5rem;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
}

.game-pane {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
  min-height: 0;
}

.pointer-readout {
  display: flex;
  gap: 1rem;
  margin: 0 0 0.75rem;
  padding: 0 0 0.75rem;
  border-bottom: 0.0625rem solid #e0e0e0;
}

.pointer-field {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  min-width: 0;
  font-size: 0.8125rem;
  color: #444;
}

.pointer-field input {
  box-sizing: border-box;
  width: 5em;
  min-width: 0;
  padding: 0.125rem 0.25rem;
  font-variant-numeric: tabular-nums;
}

/* Phaser (`Scale.FIT`) measures this box and scales the canvas to it, so the
   game keeps its internal resolution and stays fully visible. */
.game-canvas {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  line-height: 0;
}

.game-canvas :deep(canvas) {
  display: block;
}

.debug-pane {
  box-sizing: border-box;
  min-width: 0;
  min-height: 0;
  padding: 0.75rem 1rem;
  border: 0.0625rem solid #d0d0d0;
  border-radius: 0.375rem;
  background: #fafafa;
  overflow-y: auto;
  overflow-wrap: anywhere;
  font-size: 0.875rem;
}

.debug-title {
  margin: 0 0 0.75rem;
  font-size: 0.9375rem;
}

.debug-value {
  box-sizing: border-box;
  min-height: 1.5em;
  margin: 0 0 0.75rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.debug-list {
  display: grid;
  gap: 0.25rem;
  margin: 0 0 0.75rem;
  padding: 0;
  list-style: none;
}

.debug-list li {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  min-height: 1.5em;
}

.debug-number {
  font-variant-numeric: tabular-nums;
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
