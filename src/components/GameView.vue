<template>
  <div class="game-layout">
    <section class="game-pane">
      <div
        id="gameContainer"
        ref="container"
        class="game-canvas"
        @mousemove="onMouseMove"
        @mouseleave="onPointerLeave"
      />
    </section>

    <aside
      id="debugPanel"
      class="debug-pane"
    >
      <div class="pointer-readout">
        <label class="pointer-field">
          <span>mouseX</span>
          <input
            id="mouseX"
            type="text"
            :value="mouseX"
            readonly
          >
        </label>
        <label class="pointer-field">
          <span>mouseY</span>
          <input
            id="mouseY"
            type="text"
            :value="mouseY"
            readonly
          >
        </label>
      </div>
      <h3 class="debug-title">
        Поселение:
      </h3>
      <ul
        id="settlementList"
        class="debug-list"
      >
        <li
          v-for="row in settlementRows"
          :key="row.type"
        >
          <span>{{ row.label }}:</span>
          <span class="debug-number">{{ row.amount }}</span>
        </li>
        <li>
          <span>Население:</span>
          <span class="debug-number">{{ settlement.population }}</span>
        </li>
        <li>
          <span>Время:</span>
          <span class="debug-number">{{ settlementTime }}</span>
        </li>
      </ul>
      <h3 class="debug-title">
        Информация по объекту:
      </h3>
      <p
        id="objectInfo"
        class="debug-value"
      >
        {{ selectionText }}
      </p>
      <ul class="debug-list">
        <li>
          <span>Тип:</span>
          <span class="debug-number">{{ selectionType }}</span>
        </li>
        <li>
          <span>{{ selectionAmountLabel }}</span>
          <span class="debug-number">{{ selectionAmount }}</span>
        </li>
      </ul>
      <p
        id="simulationState"
        class="debug-value"
      >
        {{ simulationText }}
      </p>
      <h3 class="debug-title">
        Отладочный слой:
      </h3>
      <div class="god-tools">
        <button
          id="debugToggle"
          type="button"
          :class="{ 'god-active': debug.enabled }"
          @click="toggleDebugLayer"
        >
          {{ debugText }}
        </button>
      </div>
      <h3 class="debug-title">
        Энергосеть:
      </h3>
      <ul
        id="powerList"
        class="debug-list"
      >
        <li>
          <span>Выработка:</span>
          <span class="debug-number">{{ powerOutput }}</span>
        </li>
        <li>
          <span>Потребление:</span>
          <span class="debug-number">{{ powerConsumption }}</span>
        </li>
        <li>
          <span>Батарея штаба:</span>
          <span class="debug-number">{{ powerBattery }}</span>
        </li>
      </ul>
      <template v-if="production">
        <h3 class="debug-title">
          Производство:
        </h3>
        <ul
          id="productionList"
          class="debug-list"
        >
          <li>
            <span>Питание:</span>
            <span class="debug-number">{{ powerStateText }}</span>
          </li>
          <li>
            <span>Рецепт:</span>
            <span class="debug-number">{{ production.current || EMPTY_VALUE }}</span>
          </li>
          <li>
            <span>Прогресс:</span>
            <span class="debug-number">{{ productionProgress }}</span>
          </li>
          <li
            v-for="(order, index) in production.queue"
            :key="index"
          >
            <span>Заказ {{ index + 1 }}:</span>
            <span class="debug-number">{{ order }}</span>
          </li>
        </ul>
      </template>
      <h3 class="debug-title">
        Режим бога:
      </h3>
      <p
        id="godState"
        class="debug-value"
      >
        {{ godStateText }}
      </p>
      <p
        id="godMessage"
        class="debug-value"
      >
        {{ godMessageText }}
      </p>
      <p
        v-if="godInfo.defeated"
        id="defeatState"
        class="debug-value debug-defeat"
      >
        Поселение пало
      </p>
      <div class="god-tools">
        <button
          v-for="tool in GOD_TOOLS"
          :key="tool.value"
          type="button"
          :class="{ 'god-active': godInfo.tool === tool.value }"
          @click="selectGodTool(tool.value)"
        >
          {{ tool.label }}
        </button>
        <button
          type="button"
          :disabled="godInfo.tool === null"
          @click="cancelGodTool"
        >
          Отмена
        </button>
      </div>
      <div
        v-if="godInfo.tool === 'deposit'"
        class="god-tools"
      >
        <button
          v-for="type in minableTypes"
          :key="type"
          type="button"
          :class="{ 'god-active': depositType === type }"
          @click="selectDepositType(type)"
        >
          {{ RESOURCE_LABELS[type] ?? type }}
        </button>
      </div>
      <h3 class="debug-title">
        Склад выбранного объекта:
      </h3>
      <p
        id="storeSummary"
        class="debug-value"
      >
        {{ storeSummary }}
      </p>
      <ul
        v-if="storeInfo"
        id="storeList"
        class="debug-list"
      >
        <li
          v-for="row in storeRows"
          :key="row.type"
        >
          <span>{{ row.label }}:</span>
          <span class="debug-number">{{ row.amount }}</span>
        </li>
      </ul>
    </aside>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import useGame from './composables/useGame';
import { RESOURCE_TYPES, type ResourceType } from '@app/economy/ResourceType';
import gameConfig from '@app/config/gameConfig';
import type { ResourceStoreInfo, ResourceStoreSnapshot } from '@app/economy/ResourceStore';
import type { SelectedInfo } from '@app/scene/Level';
import type { UnitType } from '@app/units/Unit';
import type { GodTool, GodMessage } from '@app/god/GodTool';

type NonDepositSelection = Exclude<SelectedInfo, { kind: 'deposit' }>;

interface Summary {
  text: string;
  type: string;
}

const RESOURCE_LABELS: Partial<Record<ResourceType, string>> = {
  stone: 'камень',
  iron_ore: 'железная руда',
  copper_ore: 'медная руда',
  uranium_ore: 'урановая руда',
  steel: 'сталь',
  wire: 'провод',
  fuel: 'топливо',
};

const UNIT_LABELS: Record<UnitType, string> = {
  builder: 'строитель',
  truck: 'грузовик',
  tank: 'танк',
  combatRobot: 'боевой робот',
  scout: 'разведчик',
};

const BUILDING_LABELS: Record<string, string> = {
  hq: 'штаб',
  warehouse: 'склад',
  mine: 'рудник',
  factory: 'завод',
  converter: 'преобразователь',
  powerPlant: 'АЭС',
  powerLine: 'ЛЭП',
  road: 'дорога',
};

const BUILDING_STATES: Record<string, string> = {
  planned: 'запланировано',
  under_construction: 'строится',
  active: 'активно',
  destroyed: 'разрушено',
};

const EMPTY_VALUE = '—';

interface GodToolChoice {
  value: GodTool;
  label: string;
}

const GOD_TOOLS: GodToolChoice[] = [
  { value: 'meteor', label: 'Метеорит' },
  { value: 'demolish', label: 'Снос' },
  { value: 'deposit', label: 'Месторождение' },
];

const GOD_TOOL_HINTS: Record<GodTool, string> = {
  meteor: 'выберите точку падения',
  demolish: 'выберите здание',
  deposit: 'выберите свободную клетку',
};

const GOD_MESSAGES: Record<string, string> = {
  ok: 'Готово',
  empty: 'Здание не выбрано',
  deposit: 'Месторождения не удаляются',
  occupied: 'Клетка занята',
  out_of_bounds: 'За границей карты',
  not_minable: 'Ресурс не добывается',
  paused: 'Применится после снятия паузы',
};
const container = ref<HTMLElement | null>(null);
const {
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
} = useGame(container);

const minableTypes = computed(() => gameConfig.economy.minableResources);
const depositType = ref<ResourceType>(gameConfig.economy.minableResources[0] ?? 'stone');

function selectGodTool(tool: GodTool): void {
  setGodTool(tool);
}

function selectDepositType(type: ResourceType): void {
  depositType.value = type;
  setDepositType(type);
}

const depositSelection = computed(() => depositOf(selectionInfo.value));

const buildingSelection = computed(() => buildingOf(selectionInfo.value));

const unitSelection = computed(() => unitOf(selectionInfo.value));

const production = computed(() => productionOf(selectionInfo.value));

const productionProgress = computed(() => {
  if (!production.value) return EMPTY_VALUE;

  return `${Math.round(production.value.progress * 100)} %`;
});

const selectionSummary = computed(() => summarizeSelection(selectionInfo.value));

const selectionText = computed(() => summaryText(selectionSummary.value));

const selectionType = computed(() => summaryType(selectionSummary.value));

const selectionAmount = computed(() => {
  if (depositSelection.value) return String(depositSelection.value.amount);

  return healthAmount(healthSelection.value);
});

function healthAmount(health: { hp: number; maxHp: number } | null): string {
  return health ? healthText(health) : EMPTY_VALUE;
}

function summaryText(summary: Summary | null): string {
  return summary ? summary.text : 'Объект не выбран';
}

function summaryType(summary: Summary | null): string {
  return summary ? summary.type : EMPTY_VALUE;
}

function healthText(health: { hp: number; maxHp: number }): string {
  return `${health.hp}/${health.maxHp}`;
}

const selectionAmountLabel = computed(() => (healthSelection.value ? 'HP:' : 'Количество:'));

const healthSelection = computed(() => buildingSelection.value ?? unitSelection.value);

const simulationText = computed(() => {
  if (simulation.value.paused) return 'Пауза';
  return `Скорость ×${simulation.value.speed}`;
});

const settlementRows = computed(() => settlementRowsOf(settlement.value.resources));

function settlementRowsOf(resources: ResourceStoreSnapshot) {
  return RESOURCE_TYPES.map((type) => ({
    type,
    label: resourceLabelOf(type),
    amount: resources[type] ?? 0,
  }));
}

const settlementTime = computed(() =>
  settlement.value.paused ? 'Пауза' : `Скорость ×${settlement.value.speed}`
);

const debugText = computed(() => (debug.value.enabled ? 'Скрыть слой' : 'Показать слой'));

const godStateText = computed(() => {
  const tool = godInfo.value.tool;

  return tool ? `Выбран: ${GOD_TOOL_HINTS[tool]}` : 'Инструмент не выбран';
});

const godMessageText = computed(() => {
  const message = godInfo.value.message;

  return message ? messageText(message) : EMPTY_VALUE;
});

function messageText(message: GodMessage): string {
  return GOD_MESSAGES[message] ?? message;
}

const powerOutput = computed(() => String(powerNumber(power.value?.output)));

const powerConsumption = computed(() => String(powerNumber(power.value?.consumption)));

function powerNumber(value: number | undefined): number {
  return value ?? 0;
}

const powerBattery = computed(() => {
  const info = power.value;

  if (!info) return EMPTY_VALUE;

  return `${Math.round(info.battery)} / ${info.batteryCapacity}`;
});

const powerStateText = computed(() => powerStateLabel(poweredStateOf(selectionInfo.value)));

function poweredStateOf(selection: SelectedInfo | null): boolean | null {
  return isBuildingSelection(selection) ? selection.powered : null;
}

function isBuildingSelection(
  selection: SelectedInfo | null
): selection is Extract<SelectedInfo, { kind: 'building' }> {
  return selection !== null && selection.kind === 'building';
}

function powerStateLabel(state: boolean | null): string {
  return state === null ? EMPTY_VALUE : onOffLabel(state);
}

function onOffLabel(state: boolean): string {
  return state ? POWER_ON_LABEL : POWER_OFF_LABEL;
}

const POWER_ON_LABEL = 'есть';
const POWER_OFF_LABEL = 'нет — работа остановлена';

const storeRows = computed(() => {
  const info = storeInfo.value;

  return info ? storeRowsOf(info) : [];
});

function storeRowsOf(info: ResourceStoreInfo) {
  return RESOURCE_TYPES.map((type) => storeRow(type, info));
}

function storeRow(type: ResourceType, info: ResourceStoreInfo) {
  return {
    type,
    label: resourceLabelOf(type),
    amount: info.amounts[type] ?? 0,
  };
}

function resourceLabelOf(type: ResourceType): string {
  return RESOURCE_LABELS[type] ?? type;
}

const storeSummary = computed(() => storeText(storeInfo.value, selectionInfo.value));

function depositOf(info: SelectedInfo | null) {
  return isDepositSelection(info) ? info.deposit : null;
}

function isDepositSelection(
  info: SelectedInfo | null
): info is Extract<SelectedInfo, { kind: 'deposit' }> {
  return info !== null && info.kind === 'deposit';
}

function summarizeSelection(info: SelectedInfo | null): Summary | null {
  return info ? summaryOf(info) : null;
}

function summaryOf(info: SelectedInfo): Summary {
  return isDepositSelection(info) ? summarizeDeposit(info) : summarizeNonDeposit(info);
}

function summarizeNonDeposit(info: NonDepositSelection): Summary {
  return info.kind === 'building' ? summarizeBuilding(info) : summarizeUnit(info);
}

function summarizeDeposit(info: Extract<SelectedInfo, { kind: 'deposit' }>): Summary {
  return { text: depositText(info.deposit), type: resourceLabel(info.deposit) };
}

function summarizeBuilding(info: Extract<SelectedInfo, { kind: 'building' }>): Summary {
  return { text: buildingText(info.building), type: buildingLabel(info.building.type) };
}

function summarizeUnit(info: Extract<SelectedInfo, { kind: 'unit' }>): Summary {
  return { text: unitText(info.unit), type: unitLabel(info.unit.type) };
}

function storeText(info: ResourceStoreInfo | null, selection: SelectedInfo | null): string {
  return info ? storeAmounts(info) : missingStoreText(selection);
}

function storeAmounts(info: ResourceStoreInfo): string {
  return `${info.used} / ${info.capacity}`;
}

function missingStoreText(selection: SelectedInfo | null): string {
  return selection ? 'Склад не выбран' : 'Объект не выбран';
}

function buildingOf(info: SelectedInfo | null) {
  return isBuildingSelection(info) ? info.building : null;
}

function unitOf(info: SelectedInfo | null) {
  return isUnitSelection(info) ? info.unit : null;
}

function isUnitSelection(
  info: SelectedInfo | null
): info is Extract<SelectedInfo, { kind: 'unit' }> {
  return info !== null && info.kind === 'unit';
}

function productionOf(info: SelectedInfo | null) {
  return isBuildingSelection(info) ? info.production : null;
}

function resourceLabel(info: { resourceType: ResourceType }): string {
  return RESOURCE_LABELS[info.resourceType] ?? info.resourceType;
}

function buildingLabel(type: string): string {
  return BUILDING_LABELS[type] ?? type;
}

function unitLabel(type: UnitType): string {
  return UNIT_LABELS[type];
}

function depositText(info: { resourceType: ResourceType; amount: number; depleted: boolean }): string {
  const state = info.depleted ? 'исчерпано' : 'остаток';
  return `${resourceLabel(info)}: ${state} ${info.amount}`;
}

function buildingText(info: { type: string; state: string }): string {
  const state = BUILDING_STATES[info.state] ?? info.state;
  return `${buildingLabel(info.type)}: ${state}`;
}

function unitText(info: { type: UnitType; busy: boolean }): string {
  const state = info.busy ? 'занят' : 'свободен';
  return `${unitLabel(info.type)}: ${state}`;
}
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

.god-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin: 0 0 0.75rem;
}

.god-tools button {
  padding: 0.25rem 0.5rem;
  border: 0.0625rem solid #b0b0b0;
  border-radius: 0.25rem;
  background: #ffffff;
  font-size: 0.8125rem;
  cursor: pointer;
}

.god-tools button.god-active {
  border-color: #d50000;
  background: #ffebee;
}

.debug-defeat {
  color: #d50000;
  font-weight: 600;
}
</style>
