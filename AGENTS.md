# AGENTS.md

Файл создан из шаблона `alxmrz/agent-kit`. Дальше он ваш: kit его не перезаписывает.
Заполните разделы под проект; общие правила уже подключены в `instructions[]` файла
`opencode.json`.

## 1. Стек проекта

- TypeScript 5.9 (`~5.9.3`, strict), ES modules, Phaser 4 (`phaser` `^4.2.1`), Vue 3,
  webpack 5. Точка входа — `src/main.ts` (`createApp(App).mount('#app')`).
- Сцена — `src/scene/Level.ts`; A* — доменный `src/pathfinding/PathFinder.ts` (без Phaser).
- SFC собираются `vue-loader` 17 с `@vue/compiler-sfc`; компоненты написаны на Composition
  API (`<script setup lang="ts">`).
- ESLint 10 (flat config `eslint.config.mjs`): `typescript-eslint`, `eslint-plugin-vue`,
  `eslint-plugin-jest`.
- Источник истины по командам — `package.json` (секции `scripts` и `jest`).

## 2. Команды

- Запуск: `npm start` (раздаёт `dist/`); сначала нужен `npm run build`.
- Проверка типов: `npm run typecheck` (`vue-tsc --noEmit`); наблюдение —
  `npm run typecheck:watch`.
- Сборка: `npm run build` (сначала `typecheck` и `lint`).
- Тесты: `npm run tests` (сначала `typecheck` и `lint`).
- Линтер: `npm run lint` (`eslint .`); автоисправления — `npm run lint:fix`.
  Встроен в `build`/`tests`/`tests-coverage`, поэтому `make tests` не обойти.
- Один тест: `npx jest tests/unit/tools/PriorityQueue.test.ts` (или `npm run tests -- <path>`;
  прямой `npx jest` минует проверку типов и линтер).
- Обёртка: `make init|up|build|tests|tests-unit|tests-coverage|lint|lint-fix` (`Makefile`).

Обновляйте этот раздел, когда меняются команды запуска.

## 3. Правила

- Общие правила написания кода — `.agents/rules/alxmrz_kit_general_rules.md`. Подключены в
  `instructions[]` файла `opencode.json`; здесь они не повторяются.
- **Приоритет правил.** Правила языка и тестов
  (`.agents/rules/alxmrz_kit_typescript_rules.md`, `.agents/rules/alxmrz_kit_testing_rules.md`)
  важнее правила «следуй стилю окружающего кода» из `general_rules`. Если окружающий код
  противоречит правилу (например, у методов нет модификаторов доступа) — это дефект кода,
  а не образец для копирования: правится код, а не правило. Линтер (`npm run lint`) — тот же
  контракт в исполняемом виде; его замечания обязательны к исправлению.
- Работа после правок: запустить `npm run lint` и устранить замечания исправлением кода.
  `eslint-disable` и ослабление правил в `eslint.config.mjs` — не способ закрыть замечание.
- Правила написания артефактов (`proposal.md`, `spec.md`, `design.md`, `tasks.md`) —
  скилл `alxmrz_kit_spec-authoring`. Загружайте перед работой над спекой.
- Формат артефактов задаёт локальная схема `openspec/schemas/mvp/` плюс `rules:` в
  `openspec/config.yaml`. Это не рекомендации, а контракт: `proposal.md` — страница владельца с
  таблицей правил П1…Пn, после неё обязательна остановка на подтверждение; `tasks.md` — только
  вертикальные срезы. Правки формата — в схему/конфиг, а не в отдельный change.
- Владельцу не нужно читать `specs/` и `design.md` целиком: его маршрут — `proposal.md`
  (правила), демо-строки `tasks.md`, «Карта механизма» в `DESIGN-DOC.md`. Если для понимания
  этапа пришлось читать дельты — сначала правьте proposal, потом код.

## 3.1. Инкапсуляция и тесты

- Клиентский код обращается к объекту только через методы: чтение — геттером
  (`point.getX()`), запись — сеттером или командой. Прямое чтение полей
  (`destination.x`, `wall.point.x`) запрещено; внутри своего класса поля использовать
  можно. Нет подходящего метода — добавь его, а не обходи интерфейс.
- Не проверяй метод через чтение того же состояния, из которого он берёт результат:
  `expect(obj.getPoint()).toBe(obj.point)` — тавтология, такой тест не ловит ошибку в
  геттере. Задавай ожидание независимо: через конструктор или сеттер
  (`new Point(15, 25)` / `point.setX(5)`), а ссылки на объекты прокидывай снаружи и
  сравнивай с этим же внешним экземпляром. Подробнее — `.agents/rules/alxmrz_kit_testing_rules.md`.

## 4. Layout / wiring

- `src/main.ts` — точка входа (`createApp(App).mount('#app')`).
- `src/config/` — `gameConfig.ts`, единый модуль игровых констант и интерфейсы `GameConfig`,
  `ResourceVisual`, `WorldSize` (размеры, HP, стоимости,
  скорости, ресурсы, рецепты, лимиты, seed, стартовая зона, камера, вьюпорт).
- `src/core/` — основа симуляции: `GameClock.ts` (пауза, скорости, игровое время),
  `Random.ts` (seeded RNG для генерации мира), `Point.ts` (пара координат с `equals`)
  и `GameWorld.ts` (оркестратор: стартовая сцена, заявки на перевозку, выдача задач,
  стройка, добыча, производство, логистика, спавн юнитов).
- `src/buildings/` — здания: `BuildingType.ts` (8 типов), `BuildingDefinition.ts`
  (определение из конфига), `BuildingRegistry.ts` (реестр определений),
  `Building.ts` (footprint, HP, состояние, `getInfo`) и `BuildingPlacement.ts`
  (правила размещения), `MineProduction.ts` (добыча рудника в локальный буфер).
- `src/construction/` — `ConstructionTask.ts` (смета, прогресс, ремонт),
  `ConstructionQueue.ts` (приоритет + FIFO), `RoadPlanner.ts` (подъезд к новой
  площадке) и `PowerLinePlanner.ts` (ортогональная цепочка ЛЭП).
- `src/ai/` — планировщик: `Planner.ts` (такт `planner.intervalMs`, одно решение за
  такт), `PlanningWorld.ts` (узкий контракт мира, его реализует `GameWorld`),
  `PlannerNeed.ts` (контракт потребности), `PlannerPlacement.ts` (детерминированный
  поиск площадки и подъезд) и потребности `RestorationNeed`, `EnergyNeed`,
  `MiningNeed`, `RefiningNeed`, `StorageNeed`, `WorkforceNeed`.
- `src/units/` — `Unit.ts` (позиция, HP, движение по пути), `Builder.ts`
  (занят/свободен, задача, работа на площадке) и `Truck.ts` (рейс: состояния
  `idle/to_pickup/loading/to_delivery/unloading`, груз, таймеры погрузки/выгрузки).
- `src/logistics/` — перевозки: `RequestQueue.ts` (`LogisticsRequest` + `RequestQueue`:
  приоритет, FIFO, резерв, доставка) и `Dispatcher.ts` (раздача рейсов, выбор источника
  и приёмника, переходы грузовиков; контракт `LogisticsWorld`, источники предложения —
  `SupplySource` из буферов рудников и производителей).
- `src/economy/` — `ResourceType.ts`, `ResourceStore.ts` (ёмкость, добавление/списание),
  `WarehouseNetwork.ts` (отдельный запас на каждый склад; выбор источника и приёмника
  делает `Dispatcher`) и `StorePicker.ts` (план списания сметы по сети складов, атомарное
  применение).
- `src/energy/` — энергосеть: `PowerInfo.ts` (снимок баланса, зона ЛЭП, потребитель),
  `PowerPlant.ts` (таймер топлива АЭС), `HqBattery.ts` (заряд и разряд штаба),
  `PowerAllocator.ts` (раздача по приоритету) и `PowerNetwork.ts` (топология узлов и
  проводов, баланс, отдача питания).
- `src/production/` — производство: `ProductionOrder.ts` (заказ, ключи, снимок
  `ProductionInfo`), `OrderCatalog.ts` (числа заказа из `production.recipes`/`units.costs`),
  `FactoryProgram.ts` (FIFO заказов), `Producer.ts` (общий цикл: входы на старте, прогресс,
  выход в локальный буфер), `FactoryProduction.ts` (завод по программе),
  `ConverterProduction.ts` (непрерывный цикл топлива) и `ProductionManager.ts`
  (производители по активным зданиям, снимок карточки, список источников предложения).
- `src/world/` — доменная модель карты: `Tile.ts` (клетка), `WorldMap.ts` (сетка 100 × 100,
  границы, занятость, месторождения, стартовая зона, здания), `Deposit.ts` (запас и добыча),
  `MapGenerator.ts` (seeded-генерация).
- `src/pathfinding/` — `PathFinder.ts` (A* по четырём соседям); очередь — `src/libs/PriorityQueue.ts`
  (`PriorityQueue<T>`).
- `src/scene/` — Phaser-адаптеры: `Level.ts` (сцена, составной выбор месторождения/здания/
  юнита), `SceneRenderer.ts` (сетка, месторождения, здания, юниты), `CameraController.ts`
  (bounds, зум, панорамирование), `depositVisual.ts`.
- `src/components/` — Vue-обёртка на Composition API: `App.vue` → `layouts/MainLayout.vue` →
  `GameView.vue`; `composables/useGame.ts` создаёт `Phaser.Game` с `scene/Level` после
  монтирования и отдаёт сцене колбэки выбора, склада и симуляции.
- `tests/` — Jest-тесты (`tests/unit`, `tests/integration`) и стабы сцены
  (`tests/helpers/scene.ts`).
- `public/` — HTML-шаблон для `HtmlWebpackPlugin`; сборка кладётся в `dist/`.
- `openspec/` — спеки и изменения. Для планирования используется локальная схема
  `openspec/schemas/mvp/` (форк `spec-driven`): `proposal.md` — документ владельца с таблицей
  правил П1…Пn, `tasks.md` — вертикальные срезы с демо-строкой. Правила артефактов лежат в
  `openspec/config.yaml` (`rules:`), их и правьте, если формат генерации нужно поменять.
- Конфиги: `tsconfig.json`, `webpack.config.js`, `babel.config.js`, секция `jest` в
  `package.json`.
- `tests/unit/tooling/` — контракт языка: `ProjectLanguage`, `LayerBoundaries`,
  `TypeCheck`; фикстуры `tests/fixtures/` исключены из `tsconfig`.

## 5. Gotchas

- Babel (`@babel/preset-typescript`) удаляет типы, но не проверяет их. Поэтому
  `typecheck` (`vue-tsc --noEmit`) встроен в `build`/`tests`/`tests-coverage`; прямой
  `npx jest` идёт мимо проверки. `vue-tsc` читает `<script setup lang="ts">` и шаблоны,
  обычный `tsc` их не видит.
- TypeScript зафиксирован на `~5.9.3`: `vue-tsc` 3.x работает через JS API компилятора,
  а TypeScript 7 — нативный порт без привычного API. Обновление — отдельная задача с
  проверкой `vue-tsc`.
- `@babel/preset-typescript` включён с `allExtensions: true`: иначе `vue-loader`
  подсовывает Babel шаблонные render-функции с `: any` под `.vue`-именем, и сборка
  падает на парсинге.
- `isolatedModules: true` (Babel компилирует по файлу) запрещает `const enum` и
  `export =`; типовые импорты пишутся через `import type`.
- `noUncheckedIndexedAccess` включён: индексация массива/словаря даёт `T | undefined`.
  Non-null `!` — только по доказанному инварианту и с тестом; `any` в `src/`/`tests/`
  запрещён (исключение — `as unknown as` в `tests/helpers/scene.ts`).
- Покрытие считается по `src/**/*.ts`; `.vue` в отчёт не входят (их типы проверяет
  `vue-tsc`, поведение — тесты `useGame`/сцены).
- Jest 27 не транспилирует `node_modules`, а `phaser4-rex-plugins` поставляется ESM —
  без `transformIgnorePatterns: ["node_modules/(?!(phaser4-rex-plugins)/)"]` тесты падают на
  `Cannot use import statement outside a module`.
- `phaser` в Jest мэппится на `node_modules/phaser/dist/phaser.js` (UMD v4).
- В Phaser 4 у `Grid` `outline` переименован в `stroke`, а `cellPadding` по умолчанию `0.5`:
  для сплошной сетки как в v3 нужны `setStrokeStyle(1, 0x000000)` и `setCellPadding(0)`.
- Canvas-рендерер в v4 устарел; конфиг остаётся `Phaser.AUTO` (WebGL там, где доступен).
- Vue 3 в webpack требует feature-flags через `DefinePlugin` (`__VUE_OPTIONS_API__`,
  `__VUE_PROD_DEVTOOLS__`, `__VUE_PROD_HYDRATION_MISMATCH_DETAILS__`); без них сборка
  предупреждает о подставленных значениях по умолчанию.
- Алиаса `vue$ → vue/dist/vue.esm.js` больше нет: в Vue 3 файла не существует, webpack
  берёт `vue.runtime.esm-bundler.js`. Стили SFC идут через `style-loader` (не
  `vue-style-loader`).
- `Phaser.Game` создаётся только в `onMounted`, когда контейнер уже в DOM (`parent`
  принимает сам элемент, а не строку-id); `onBeforeUnmount` вызывает `game.destroy(true)`.
- Точка ветвления в методе — максимум одна (правило проекта): в `Level` ветки кликов и
  движения вынесены в `handlePointerDown`-хелперы, а не лежат в одном методе.
- ESLint 10 (flat config `eslint.config.mjs`) требует Node ≥ 22.13. `.vue` разбирает
  `vue-eslint-parser` с `@typescript-eslint/parser` внутри; `tests/fixtures/` исключены
  целиком, потому что `type-error.ts` там битый намеренно.
- `@typescript-eslint/explicit-member-accessibility` — `error`: у каждого члена класса
  обязателен `public`/`private`/`protected`. `complexity` — `error`, max 3. `no-console`,
  `no-explicit-any`, `consistent-type-imports` — `error`; `no-non-null-assertion` — `warn`.
- `tests/unit/main.test.ts` использует `require()` внутри `jest.mock`, чтобы проверить
  точку входа: для этого файла `@typescript-eslint/no-require-imports` выключен.
- Конфиги webpack/babel (`*.config.js`, CommonJS) проверяются отдельным блоком с
  `globals.node` и выключенным `no-require-imports`.

## Происхождение файлов

Файлы с префиксом `alxmrz_kit_` в `.agents/` ставит `agent-kit`. Правки в них будут
перезаписаны при обновлении; локальные изменения держите вне префиксованных файлов.
