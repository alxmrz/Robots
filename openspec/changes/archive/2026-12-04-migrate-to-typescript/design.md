# Design

## Context

См. `proposal.md` — Why. Текущее состояние, важное для решения:

- 20 файлов в `src/`: 17 JS-модулей и 3 Vue SFC. Из них 11 доменных (без
  Phaser/Vue: `config`, `core`, `economy`, `libs`, `pathfinding`, `world`) и 9
  адаптеров (точка входа `main.js`, `src/scene/*`, `useGame`, SFC). Все — ES-модули.
- Единый Babel-конвейер: `babel.config.js` (`@babel/preset-env`) уже используется и
  `babel-loader` в webpack, и `babel-jest` в Jest. Это позволяет добавить TypeScript
  одним пресетом, без второго транспилятора.
- Vue 3 SFC собирает `vue-loader` 17: он клонирует правила webpack под язык блока,
  поэтому `<script lang="ts">` подхватит тот же `babel-loader`, если есть правило на
  `.ts`.
- Phaser 4 поставляет собственные типы (`node_modules/phaser/types/phaser.d.ts`,
  `export = Phaser`). Типы есть, но поведение v4 местами расходится с v3-привычками
  проекта (сетка через `add.grid`, `outline` → `stroke`, `cellPadding`).
- Покрытие сейчас 100 % по `src/**/*.js`; `.vue` в покрытие не входят.
- Тесты используют структурные двойники (`tests/helpers/scene.js`, объект-камера,
  «крошечная карта» в `MapGenerator.test.js`), а не реальные Phaser-объекты. Это
  задаёт форму интерфейсов-портов в дизайне.
- `vue-tsc` нужен, чтобы проверять типы внутри SFC: `tsc` не читает `.vue`.

## Goals / Non-Goals

**Goals:**

- Один язык и один конвейер: `src/` и `tests/` только на TypeScript, сборка и тесты
  идут через Babel, типы проверяет `vue-tsc`.
- `strict: true` с первого дня; контракты слоёв (`DepositInfo`, `SimulationInfo`,
  колбэки сцены, `MapLike`, `PathMap`, `SceneLike`, `CameraPort`) объявлены явно.
- Наблюдаемое поведение и все 162 существующих теста сохраняются без изменения
  смысла (меняются только типы/расширения имён).
- Порог покрытия 100 % по `src/**/*.ts` не снижается; проверка типов встроена в
  штатные `build` и `tests`.

**Non-Goals:**

- Не меняем архитектуру, имена классов, алгоритмы и поведение игры.
- Не добавляем покрытие `.vue` (для этого нужен отдельный `@vue/vue3-jest`); SFC
  типизируются через `vue-tsc`, но в отчёт покрытия не входят — как и раньше.
- Не вводим ESLint/Prettier, не переформатируем код.
- Не переходим на `ts-loader`/`swc` и не включаем `emitDeclarationOnly`/сборку
  `.d.ts`: проект — приложение, а не библиотека.
- Не типизируем `phaser4-rex-plugins` (в текущем коде он не импортируется).

## Decisions

### D1. Транспиляция: Babel + `@babel/preset-typescript`, проверка отдельно

Babel уже стоит на пути и webpack, и Jest. Добавляем `@babel/preset-typescript`
вторым пресетом; типы удаляются, синтаксис ES-модулей сохраняется.

- Плюсы: один конвейер для сборки и тестов, не растёт время Jest, не нужен
  `ts-jest`/`ts-loader`, Jest 27 не требует новых transform-зависимостей.
- Минусы: Babel не проверяет типы. Поэтому проверка вынесена в `vue-tsc --noEmit` и
  встроена в `build`/`tests`, чтобы CI-эквивалент не пропускал ошибки.
- Альтернативы: `ts-jest` (медленнее, второй компилятор), `ts-loader` (не умеет SFC
  без `appendTsSuffixTo` и хуже дружит с `vue-loader` 17).

### D2. Проверка типов: `vue-tsc` и TypeScript 5.9

`vue-tsc` — единственный способ проверить `<script setup lang="ts">` вместе с
шаблоном. `typescript` фиксируем на `~5.9.3`, а не на актуальной мажорной 7.x:
`vue-tsc` 3.x работает через JS API компилятора, а TypeScript 7 — нативный порт без
привычного API. Фиксация версии — часть контракта, а не удобство.

- `typecheck` = `vue-tsc --noEmit -p tsconfig.json`.
- `volta`/`engines` не добавляем: версия фиксируется в `devDependencies`.
- Альтернатива: `tsc` + `@vue/compiler-sfc` вручную — хрупко, шаблоны не проверяются.

### D3. Конфигурация компилятора

```jsonc
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "types": ["jest", "node"],
    "baseUrl": ".",
    "paths": { "@app/*": ["src/*"] },
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "isolatedModules": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["src/**/*.ts", "src/**/*.d.ts", "src/**/*.vue", "tests/**/*.ts"],
  "exclude": ["node_modules", "dist", "coverage", "tests/fixtures/**"]
}
```

- `moduleResolution: Bundler` соответствует webpack и алиасу `@app`.
- `isolatedModules` обязателен: Babel компилирует файл за файлом, поэтому
  `const enum` и `export =` в своём коде запрещены, а type-only импорты пишутся
  через `import type`.
- `noUncheckedIndexedAccess` включён осознанно: он ловит реальные ошибки в
  `PriorityQueue` и `SHAPE_METHODS`. Цена — точечные `!` там, где инвариант уже
  проверен (см. D7).
- `tests/fixtures/**` исключены: там лежат намеренно некорректные файлы для
  проверки самого `tsc` (см. тест-таблицу).
- Альтернатива: `allowJs: true` на время миграции — отклонено пользователем,
  миграция идёт целиком.

### D4. Webpack

- `entry.main` → `./src/main.ts`.
- `resolve.extensions` → `['.ts', '.tsx', '.js', '.jsx', '.json', '.html']`
  (`''` убираем: он устарел в webpack 5).
- Правило `{ test: /\.tsx?$/, exclude: /node_modules/, loader: 'babel-loader' }`.
  `VueLoaderPlugin` сам клонирует его для `?vue&type=script&lang=ts`, отдельный
  `ts-loader` не нужен.
- `module.rules` для `.js` оставляем: он нужен клонам шаблонных render-функций и
  сторонним пакетам, но своих `.js` в `src/` больше нет.
- Шаблон `public/index.html` не меняется; entry-скрипт подставляет
  `HtmlWebpackPlugin`.

### D5. Jest

```jsonc
{
  "moduleFileExtensions": ["ts", "tsx", "js", "jsx", "json"],
  "collectCoverageFrom": ["src/**/*.ts"],
  "coverageThreshold": { "global": { "statements": 100, "branches": 100, "functions": 100, "lines": 100 } }
}
```

- `babel-jest` берёт `babel.config.js` и трансформирует `.ts` тем же пресетом.
- `moduleNameMapper` (`@app`, `phaser`, css/asset-моки) не меняется.
- Тесты переименовываются в `*.test.ts`; `jest` в Jest 27 находит их по
  `testMatch` по умолчанию (`**/?(*.)+(spec|test).[jt]s?(x)`).
- `.vue` в покрытие не добавляем (Non-Goals), поэтому `@vue/vue3-jest` не нужен.
- Тестам нужны `@types/jest` (`^27.5.2`, под Jest 27) и `@types/node`
  (`^22.20.7`, для `fs`/`path`/`child_process` в tooling-тестах).

### D6. Скрипты и Makefile

```jsonc
{
  "typecheck": "vue-tsc --noEmit -p tsconfig.json",
  "typecheck:watch": "vue-tsc --noEmit --watch -p tsconfig.json",
  "build": "npm run typecheck && npx webpack build --config webpack.config.js",
  "tests": "npm run typecheck && jest",
  "tests-coverage": "npm run typecheck && jest --coverage",
  "watch": "npx webpack watch --config webpack.config.js"
}
```

`make tests-unit` и `make tests-coverage` вызывают `npm run typecheck` перед Jest,
чтобы обёртка не обходила контракт. `make build`/`make tests` уже идут через npm.

### D7. Доменные типы и границы

**Ресурсы.** Единственный источник значений — `ResourceType`; тип выводится из него:

```ts
export const ResourceType = Object.freeze({
  STONE: "stone",
  IRON_ORE: "iron_ore",
  COPPER_ORE: "copper_ore",
  URANIUM_ORE: "uranium_ore",
  STEEL: "steel",
  WIRE: "wire",
  FUEL: "fuel",
} as const);

export type ResourceType = (typeof ResourceType)[keyof typeof ResourceType];

export const RESOURCE_TYPES: readonly ResourceType[] = Object.freeze(
  Object.values(ResourceType) as ResourceType[]
);

export function isResourceType(value: unknown): value is ResourceType;
```

`Deposit` принимает `ResourceType`; `depositVisual(resourceType: string)` намеренно
принимает `string`, потому что рендер обязан пережить неизвестный ресурс. Тест
«неизвестный ресурс» создаёт месторождение через `as ResourceType` — это явная
симуляция некорректных данных, а не дыра в контракте.

**Снимки состояния.** Вместо «бесформенных» объектов — экспортируемые интерфейсы:

```ts
export interface DepositInfo {
  resourceType: ResourceType;
  amount: number;
  initialAmount: number;
  depleted: boolean;
}
export interface SimulationInfo { paused: boolean; speed: number; }
export type SelectionChangeHandler = (info: DepositInfo | null) => void;
export type SimulationChangeHandler = (info: SimulationInfo) => void;
export interface PathResult { path: Point[]; cost: number; }
export interface Rect { x: number; y: number; width: number; height: number; }
```

`getInfo()` в `Deposit` и `Level` возвращает эти типы; `useGame` и `Game.vue`
опираются на них, поэтому переименование поля падает на `typecheck`, а не в рантайме.

**Порты для двойников.** Тесты подставляют структурные объекты, поэтому адаптеры
принимают минимальный интерфейс, а не конкретный класс Phaser:

```ts
export interface MapLike { /* getWidthTiles, getHeightTiles, isInBounds, isFree,
                              isStartZone, addDeposit, getDeposits */ }
export interface IntSource { nextInt(min: number, max: number): number; }
export interface PathMap { isInBounds(x, y): boolean; isFree(x, y): boolean; getTile(x, y): Tile | null; }
export interface SceneLike { add: SceneFactories; }   // grid/circle/rectangle/polygon
export interface CameraPort { zoom: number; scrollX: number; scrollY: number;
                              setBounds(...): unknown; setZoom(zoom: number): unknown; }
export interface PointerLike { x: number; y: number; }
export interface KeyLike { key: string; }
```

Реальные `WorldMap`, `Phaser.Scene`, `Phaser.Cameras.Scene2D.Camera` структурно им
соответствуют, поэтому приведений в рабочем коде не появляется.

**`any` и `!`.** `any` в `src/` и `tests/` запрещён; исключение — моки Jest и
приведения в `tests/helpers/scene.ts` (`as unknown as LevelHarness`), изолированные
в хелпере. Non-null assertion `!` допускается только там, где инвариант обеспечен
вызывающим кодом и покрыт тестом (например, `PriorityQueue.shift()` после
`isEmpty()`-проверки, элемент кучи после `push`), — это дешевле, чем
недостижимая ветка, роняющая покрытие до 100 %.

**`SceneRenderer`.** `SHAPE_METHODS` (объект-словарь с прототипом) заменяется на
`Map<string, Drawer>`: `map.get(name) ?? circle` даёт тот же fallback, но не
цепляет `Object.prototype` (`toString`) и нормально типизируется без индексации
`this[method]`.

### D8. Документация как часть контракта

`STEPS.md` сейчас прямо запрещает TypeScript, `DESIGN-DOC.md` и `README.md`
описывают JS-стек. Их правка входит в изменение, иначе агент следующего этапа
получит противоречивые инструкции. `AGENTS.md` (стек, команды, gotchas) обновляется
в той же задаче, что и `tsconfig`.

## Change Table

| Файл | Класс | Метод (сигнатура) | Действие | Что меняется |
| --- | --- | --- | --- | --- |
| `tsconfig.json` | — | — | добавляется | Строгая конфигурация компилятора, `@app` paths, include `src`+`tests` |
| `webpack.config.js` | — | — | изменяется | Entry `main.ts`, `.ts`-правило, `resolve.extensions` |
| `babel.config.js` | — | — | изменяется | Добавлен `@babel/preset-typescript` |
| `package.json` | — | — | изменяется | Скрипты `typecheck*`, проверка типов в `build`/`tests*`, Jest расширения и покрытие, devDependencies |
| `Makefile` | — | `tests-unit`, `tests-coverage` | изменяется | Проверка типов перед Jest |
| `src/main.js` → `src/main.ts` | — | — | изменяется | Переименование и типы; импорт `.vue` |
| `src/config/gameConfig.js` → `.ts` | — | `gameConfig: GameConfig` | изменяется | Явные интерфейсы `GameConfig`, `ResourceVisual`, `Rect` и др. |
| `src/core/Point.js` → `.ts` | `Point` | `equals(other: unknown): boolean` | изменяется | Параметр сужен с неявного `any` |
| `src/core/Random.js` → `.ts` | `Random` | `constructor(seed: number)`, `nextInt(...): number` | изменяется | Типы параметров и возврата |
| `src/core/GameClock.js` → `.ts` | `GameClock` | `tick(deltaMs: number): number`, `setSpeed(speed: number): void` | изменяется | Типы; геттеры сохраняются |
| `src/economy/ResourceType.js` → `.ts` | — | `isResourceType(value: unknown): value is ResourceType` | изменяется | Union-тип ресурса и type guard |
| `src/libs/PriorityQueue.js` → `.ts` | `PriorityQueue<T>` | `add(item: T, priority: number): void`, `shift(): T \| undefined` | изменяется | Дженерик и узлы кучи |
| `src/pathfinding/PathFinder.js` → `.ts` | `PathFinder` | `findPath(from: Point, to: Point): PathResult \| null` | изменяется | `PathMap`, `SearchState`, `PathResult` |
| `src/world/Tile.js` → `.ts` | `Tile` | `getDeposit(): Deposit \| null`, `setDeposit(deposit: Deposit \| null): void` | изменяется | Nullable-типы |
| `src/world/Deposit.js` → `.ts` | `Deposit` | `getInfo(): DepositInfo`, `take(amount: number): number` | изменяется | `DepositInfo`, `ResourceType`, `Point[]` |
| `src/world/WorldMap.js` → `.ts` | `WorldMap` | `getTile(x, y): Tile \| null`, `getStartZoneBounds(): Rect` | изменяется | `Rect`, `Tile[][]`, `Deposit[]` |
| `src/world/MapGenerator.js` → `.ts` | `MapGenerator` | `constructor(map: MapLike, random: IntSource)` | изменяется | Порты `MapLike`, `IntSource` |
| `src/scene/CameraController.js` → `.ts` | `CameraController` | `constructor(camera: CameraPort)`, `panBy(dx: number, dy: number): void` | изменяется | Порт камеры |
| `src/scene/depositVisual.js` → `.ts` | — | `depositVisual(resourceType: string): ResourceVisual` | изменяется | Неизвестный ресурс остаётся допустимым |
| `src/scene/SceneRenderer.js` → `.ts` | `SceneRenderer` | `constructor(scene: SceneLike, map: WorldMap)`, `select(deposit: Deposit): void` | изменяется | `SceneLike`, `DepositShape`, `SHAPE_DRAWERS` |
| `src/scene/Level.js` → `.ts` | `Level` | `setSelectionChangeHandler(handler: SelectionChangeHandler \| null): void` | изменяется | Типы колбэков, курсоров, событий Phaser |
| `src/components/composables/useGame.js` → `.ts` | — | `useGame(containerRef: MaybeRef<HTMLElement \| null>): UseGameReturn` | изменяется | Типы ref-ов и возврата |
| `src/components/App.vue` | `App` | — | изменяется | `<script setup lang="ts">` |
| `src/components/layouts/Main.vue` | `Main` | — | изменяется | `<script setup lang="ts">` |
| `src/components/Game.vue` | `Game` | — | изменяется | `lang="ts"`, типизированные computed и словарь подписей |
| `tests/unit/**/*.test.js` → `*.test.ts` | — | — | изменяется | Переименование и типы; имена тестов не меняются |
| `tests/integration/WorldPath.test.js` → `.test.ts` | — | — | изменяется | Типы `PathResult` |
| `tests/helpers/scene.js` → `.ts` | — | `withSceneStubs<T>(scene: T): T & SceneStubs` | изменяется | Типы двойников, `LevelHarness`, `jest.Mock` |
| `tests/mocks/fileMock.js` → `.ts`, `styleMock.js` → `.ts` | — | — | изменяется | Типы заглушек |
| `tests/fixtures/type-error.ts` | — | — | добавляется | Намеренно некорректный файл для проверки отказа `tsc` |
| `tests/fixtures/type-ok.ts` | — | — | добавляется | Намеренно корректный файл для проверки успешного прогона |
| `tests/unit/tooling/ProjectLanguage.test.ts` | — | — | добавляется | Контракт языка, SFC, tsconfig, скриптов, покрытия |
| `tests/unit/tooling/LayerBoundaries.test.ts` | — | — | добавляется | Домен не импортирует Phaser/Vue |
| `tests/unit/tooling/TypeCheck.test.ts` | — | — | добавляется | `tsc` падает на ошибке и проходит на корректном файле |
| `README.md` | — | — | изменяется | Стек и команды |
| `STEPS.md` | — | — | изменяется | Сквозное правило о TS, структура `.ts` |
| `DESIGN-DOC.md` | — | — | изменяется | Стек и «Текущее состояние кода» |
| `AGENTS.md` | — | — | изменяется | Стек, команды `typecheck`, gotchas TS/Babel/vue-tsc |

## API Table

| Класс | Публичный метод (сигнатура) | Что делает |
| --- | --- | --- |
| `Point` | `constructor(x: number, y: number)` | Создаёт координату |
| `Point` | `equals(other: unknown): boolean` | Сравнивает с другим `Point`, иначе `false` |
| `Random` | `constructor(seed: number)` | Seeded RNG |
| `Random` | `nextFloat(): number` | Значение в `[0, 1)` |
| `Random` | `nextInt(min: number, max: number): number` | Целое в `[min, max]` |
| `GameClock` | `tick(deltaMs: number): number` | Возвращает игровое время тика |
| `GameClock` | `getTime(): number`, `getSpeed(): number`, `isPaused(): boolean` | Снимок часов |
| `GameClock` | `pause()`, `resume()`, `setSpeed(speed: number)`, `isAllowedSpeed(speed: number)` | Управление |
| — | `isResourceType(value: unknown): value is ResourceType` | Проверка идентификатора ресурса |
| `PriorityQueue<T>` | `add(item: T, priority: number): void` | Добавляет с приоритетом |
| `PriorityQueue<T>` | `shift(): T \| undefined`, `peek(): T \| undefined` | Извлекает/смотрит минимум |
| `PriorityQueue<T>` | `size(): number`, `isEmpty(): boolean` | Размер |
| `Tile` | `getX(): number`, `getY(): number`, `isOccupied(): boolean`, `occupy(): void` | Клетка |
| `Tile` | `getCost(): number`, `setCost(cost: number): void` | Стоимость прохода |
| `Tile` | `getDeposit(): Deposit \| null`, `setDeposit(deposit: Deposit \| null): void`, `hasDeposit(): boolean` | Месторождение клетки |
| `Deposit` | `constructor(resourceType: ResourceType, amount: number, cells: Point[])` | Месторождение |
| `Deposit` | `take(amount: number): number` | Добывает не больше остатка |
| `Deposit` | `isEmpty(): boolean`, `containsCell(point: Point \| null): boolean` | Состояние |
| `Deposit` | `getInfo(): DepositInfo` | Плоский снимок |
| `Deposit` | `getCells(): Point[]`, `getAmount(): number`, `getInitialAmount(): number`, `getResourceType(): ResourceType` | Геттеры |
| `WorldMap` | `getWidthTiles()`, `getHeightTiles()`, `getWidthPx()`, `getHeightPx()` | Размеры |
| `WorldMap` | `isInBounds(x: number, y: number): boolean`, `isFree(x: number, y: number): boolean` | Границы и занятость |
| `WorldMap` | `getTile(x: number, y: number): Tile \| null`, `occupy(x: number, y: number): boolean` | Доступ к клеткам |
| `WorldMap` | `cellToPixels(x: number, y: number): Point`, `pixelsToCell(px: number, py: number): Point` | Перевод координат |
| `WorldMap` | `addDeposit(deposit: Deposit): void`, `getDeposits(): Deposit[]`, `getDepositAt(x: number, y: number): Deposit \| null` | Месторождения |
| `WorldMap` | `isStartZone(x: number, y: number): boolean`, `getStartZoneBounds(): Rect` | Стартовая зона |
| `MapGenerator` | `constructor(map: MapLike, random: IntSource)` | Генератор |
| `MapGenerator` | `generate(): MapLike` | Расставляет месторождения |
| `PathFinder` | `constructor(map: PathMap)` | A* |
| `PathFinder` | `findPath(from: Point, to: Point): PathResult \| null` | Путь или `null` |
| `CameraController` | `constructor(camera: CameraPort)` | Адаптер камеры |
| `CameraController` | `setBounds(widthPx: number, heightPx: number)`, `zoomIn()`, `zoomOut()`, `setZoom(zoom: number)`, `panBy(dx: number, dy: number)` | Управление камерой |
| `SceneRenderer` | `constructor(scene: SceneLike, map: WorldMap)` | Адаптер отрисовки |
| `SceneRenderer` | `render()`, `select(deposit: Deposit)`, `clearSelection()` | Отрисовка/выбор |
| `SceneRenderer` | `getShape(deposit: Deposit): DepositShape \| undefined`, `getSelected(): Deposit \| null` | Состояние |
| `SceneRenderer` | `createShape(shapeName: string, point: Point, color: number): DepositShape`, `drawCircle/drawSquare/drawDiamond/drawTriangle(...)`, `drawPolygon(point: Point, color: number, sides: number)` | Фигуры |
| `Level` | `create()`, `update(time: number, delta: number)` | Жизненный цикл сцены |
| `Level` | `setSelectionChangeHandler(handler: SelectionChangeHandler \| null)`, `getSelectionInfo(): DepositInfo \| null` | Выбор |
| `Level` | `setSimulationChangeHandler(handler: SimulationChangeHandler \| null)`, `getSimulationInfo(): SimulationInfo` | Симуляция |
| `Level` | `handlePointerDown(pointer: PointerLike)`, `handleKeyDown(event: KeyLike)`, `handleWheel(pointer: unknown, objects: unknown[], deltaX: number, deltaY: number), `handleShutdown()` | Обработчики ввода и зум колесом |
| — | `useGame(containerRef: MaybeRef<HTMLElement \| null>): UseGameReturn` | Мост Vue ↔ Phaser |
| — | `depositVisual(resourceType: string): ResourceVisual` | Цвет и форма месторождения |

`UseGameReturn`:

```ts
export interface UseGameReturn {
  selectionInfo: Ref<DepositInfo | null>;
  simulation: Ref<SimulationInfo>;
  mouseX: Ref<number>;
  mouseY: Ref<number>;
  onMouseMove(): void;
  onPointerLeave(): void;
}
```

## Diagrams

Слои и направление импортов после миграции:

```mermaid
%%{init: {'flowchart': {'curve': 'step'}}}%%
flowchart LR
  config[config] --> economy[economy]
  core[core] --> world[world]
  economy --> world
  world --> pathfinding[pathfinding]
  pathfinding --> pathfinding
  world --> scene[scene]
  core --> scene
  config --> scene
  scene --> composables[composables]
  composables --> widgets[Vue SFC]
  domain[domain: config, core, economy, world, pathfinding, libs] -->|no Phaser/Vue| domain
  adapters[scene, composables, SFC] -->|Phaser/Vue| adapters
```

## Test Table

Все существующие тесты переименовываются в `.test.ts` без изменения имён проверок
и утверждений; это регрессионный контракт миграции (162 теста). Ниже — новые тесты,
которые добавляет изменение.

| Файл тестов | Тестовый метод | Что проверяет |
| --- | --- | --- |
| `tests/unit/tooling/ProjectLanguage.test.ts` | `нет JavaScript-модулей в исходниках и тестах` | В `src/` и `tests/` нет файлов `.js` |
| `tests/unit/tooling/ProjectLanguage.test.ts` | `все Vue-компоненты объявляют lang="ts"` | Каждый `.vue` использует `<script setup lang="ts">` |
| `tests/unit/tooling/ProjectLanguage.test.ts` | `tsconfig включает строгий режим и пути @app` | `strict`, `noUncheckedIndexedAccess`, `isolatedModules`, `paths` |
| `tests/unit/tooling/ProjectLanguage.test.ts` | `скрипты сборки и тестов запускают typecheck` | `build`/`tests`/`tests-coverage` содержат `typecheck` |
| `tests/unit/tooling/ProjectLanguage.test.ts` | `покрытие считается по .ts и держит порог 100` | `collectCoverageFrom` и `coverageThreshold` |
| `tests/unit/tooling/ProjectLanguage.test.ts` | `jest трансформирует .ts` | `moduleFileExtensions` содержит `ts`, preset-typescript в Babel |
| `tests/unit/tooling/LayerBoundaries.test.ts` | `доменные модули не импортируют Phaser и Vue` | `src/{config,core,economy,libs,pathfinding,world}` без Phaser/Vue |
| `tests/unit/tooling/LayerBoundaries.test.ts` | `адаптеры сцены и интерфейса используют Phaser/Vue` | `src/scene`, `src/components` импортируют движок/UI (контрольная проверка регулярки) |
| `tests/unit/tooling/TypeCheck.test.ts` | `tsc отклоняет файл с типовой ошибкой` | Компиляция `type-error.ts` завершается ненулевым кодом |
| `tests/unit/tooling/TypeCheck.test.ts` | `tsc принимает корректный файл` | Компиляция `type-ok.ts` завершается нулём |
| `tests/unit/tooling/TypeCheck.test.ts` | `ошибка импорта называется в выводе` | Сообщение содержит имя файла с несуществующим импортом |

## Risks / Trade-offs

- **Phaser-типы не совпадают с v3-привычками** (сетка, `outline`/`stroke`) → узкие
  интерфейсы `SceneLike`/`GridLike` в адаптере; домен от Phaser не зависит; при
  расхождении правится адаптер, а не типы библиотеки.
- **Строгие null-проверки добавляют ветки и роняют 100 % покрытия** → `!` только по
  доказанному инварианту; новые реальные ветки сопровождаются тестом в той же задаче.
- **Babel не проверяет типы** → `typecheck` встроен в `build` и `tests`, есть
  отдельный тест на отказ `tsc`; обойти можно только явным `npx jest`, что
  задокументировано в gotchas.
- **TypeScript 7 несовместим с `vue-tsc`** → версия зафиксирована `~5.9.3`, обновление
  — отдельное изменение с проверкой `vue-tsc`.
- **Структурные двойники не совпадут с реальным API** → порты описывают ровно то,
  что вызывает код; недостающий метод ловится `typecheck` тестов.
- **SFC не попадают в покрытие** → как и до изменения; типы SFC проверяет
  `vue-tsc`, поведение — тесты компонента/композабла через моки.
- **`as unknown as` в тестовых хелперах** → изолирован в `tests/helpers/scene.ts`,
  рабочего кода не касается.

## Migration Plan

1. Ветка `migrate-to-typescript`; точка отката — текущий `HEAD` (`df20845`).
2. Инфраструктура: зависимости, `tsconfig.json`, `babel.config.js`,
   `webpack.config.js`, `package.json`, `Makefile`; первый `.ts` (`main.ts`) —
   проверка, что Jest и webpack видят TS.
3. Домен по слоям: `config`/`economy` → `core`/`libs` → `world`/`pathfinding`;
   тесты переименовываются и типизируются в тех же задачах.
4. Адаптеры: `scene` (порты, `LevelHarness`) и Vue (`useGame`, SFC).
5. Tooling-тесты и фикстуры; прогон `npm run typecheck`, `npm run tests`,
   `npm run tests-coverage`, `npm run build`.
6. Документация (`README`, `STEPS`, `DESIGN-DOC`, `AGENTS`) и финальная ручная
   проверка в браузере.
7. Откат: изменение не трогает данные и внешние контракты — достаточно откатить
   ветку; частичный откат не предусмотрен, промежуточные состояния не деплоятся.

## Open Questions

Нет: стратегия (целиком, без `allowJs`), строгость (`strict`), тестраннер (Babel) и
обновление документации согласованы с пользователем до написания артефактов.
