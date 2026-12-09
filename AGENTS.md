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
- Сборка: `npm run build` (сначала `typecheck`, `contract` и `lint`).
- Тесты: `npm run tests` (сначала `typecheck`, `contract` и `lint`) — быстрый прогон без
  покрытия; `make tests` вызывает его же. `npm run tests-coverage` / `make tests-coverage`
  добавляют `--coverage`, а порог 100 из конфига Jest роняет команду.
- Контракт инструментов: `npm run contract` (`scripts/check-contract.mjs`) — проверяет то,
  что не выражается линтером: строгий `tsconfig.json`, `typecheck` в скриптах и состав
  покрытия.
- Линтер: `npm run lint` (`eslint .`); автоисправления — `npm run lint:fix`.
  Встроен в `build`/`tests`/`tests-coverage`, поэтому `make tests` не обойти.
- Один тест: `npx jest tests/unit/libs/PriorityQueue.test.ts` (или `npm run tests -- <path>`;
  прямой `npx jest` минует проверку типов, контракт и линтер).
- Обёртка: `make init|up|build|tests|tests-unit|tests-coverage|contract|lint|lint-fix`
  (`Makefile`).
- CI (`.github/workflows/ci.yml`) гоняет `npm ci`, `typecheck`, `contract`, `lint` и
  `jest --coverage` на push и pull request; порог покрытия исполняет сам Jest, локальный
  эквивалент — `npm run tests-coverage`.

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

### Контракт языка и инструментов

Инварианты языка и инструментов исполняются двумя способами: линтером
(`eslint.config.mjs`) и скриптом `scripts/check-contract.mjs` (`npm run contract`).
Линтер закрывает то, что выражается правилом AST; скрипт — то, что живёт в конфигах
(`tsconfig.json`, `package.json`, `Makefile`, `babel.config.js`) и не видно линтеру.
Ослаблять эти настройки без отдельного решения нельзя.

- `tsconfig.json` остаётся строгим: `strict`, `noUncheckedIndexedAccess`, `isolatedModules`
  включены, `noImplicitAny` не выключен; алиас `@app/* → src/*` и `include` покрывают
  `src/**/*.ts`, `src/**/*.vue`, `tests/**/*.ts`. Ослабление флагов и потерю `.vue`/`tests`
  в `include` ловит `npm run contract`, сломанный алиас роняет `npm run typecheck`.
- `npm run typecheck` — `vue-tsc --noEmit`, `typecheck:watch` добавляет `--watch`;
  `build`/`tests`/`tests-coverage` и `Makefile` (`tests-unit`, `tests-coverage`) вызывают
  `typecheck` до тестов.
- Покрытие считается только по `src/**/*.ts` (`collectCoverageFrom`), а порог 100 по
  `statements`, `branches`, `functions`, `lines` задан в `coverageThreshold` секции `jest`
  и исполняется самим Jest; `moduleFileExtensions` не переопределяется (дефолт Jest уже
  знает `ts`/`tsx`), Babel использует `@babel/preset-typescript`.
- Предел сложности в линтере — `COMPLEXITY_LIMIT = 2`, то же число, что в правиле проекта.

Линтер исполняет: `.vue` только с `<script setup lang="ts">` (`vue/block-lang`,
`vue/component-api-style`); домен не импортирует Phaser/Vue/слой адаптеров
(`no-restricted-imports`); в `src/ai` и `src/god` нет `getMap()` (`no-restricted-syntax`);
в `src/` и `tests/` нет `.js`/`.jsx` (`no-restricted-syntax`).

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
  площадке) и `PowerLinePlanner.ts` (жадная цепочка опор ЛЭП с пролётами ≤ 10 клеток
  до покрытия цели).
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
- `src/energy/` — энергосеть: `PowerInfo.ts` (снимок баланса, зона ЛЭП, `PowerLinkInfo`),
  `PowerLink.ts` (связь двух узлов: длина ≤ 10 клеток, активность концов), `PowerPlant.ts`
  (таймер топлива АЭС), `HqBattery.ts` (заряд и разряд штаба), `PowerAllocator.ts` (раздача
  по приоритету) и `PowerNetwork.ts` (топология по связям, зона покрытия радиусом, баланс,
  снимок связей, отдача питания).
- `src/production/` — производство: `ProductionOrder.ts` (заказ, ключи, снимок
  `ProductionInfo`), `OrderCatalog.ts` (числа заказа из `production.recipes`/`units.costs`),
  `FactoryProgram.ts` (FIFO заказов), `Producer.ts` (общий цикл: входы на старте, прогресс,
  выход в локальный буфер), `FactoryProduction.ts` (завод по программе),
  `ConverterProduction.ts` (непрерывный цикл топлива) и `ProductionManager.ts`
  (производители по активным зданиям, снимок карточки, список источников предложения).
- `src/world/` — доменная модель карты: `Tile.ts` (клетка), `WorldMap.ts` (сетка 100 × 100,
  границы, занятость, месторождения, стартовая зона, здания), `Deposit.ts` (запас и добыча),
  `MapGenerator.ts` (seeded-генерация).
- `src/god/` — режим бога: `GodTool.ts` (идентификаторы инструментов, результат сноса,
  сообщения панели, снимок `GodInfo`), `GodWorld.ts` (узкий контракт мира),
  `MeteorStrike.ts` (полёт по игровому времени), `MeteorDamage.ts` (формула урона) и
  `GodTools.ts` (метеорит, снос, добавление месторождения, очередь отложенных приказов).
- `src/pathfinding/` — `PathFinder.ts` (A* по четырём соседям); очередь — `src/libs/PriorityQueue.ts`
  (`PriorityQueue<T>`).
- `src/scene/` — Phaser-адаптеры: `Level.ts` (сцена, составной выбор месторождения/здания/
  юнита), `SceneRenderer.ts` (сетка, месторождения, здания, юниты), `CameraController.ts`
  (bounds, зум, панорамирование), `depositVisual.ts`.
- `src/components/` — Vue-обёртка: `App.vue` → `layouts/MainLayout.vue` →
  `GameView.vue`; `composables/useGame.ts` создаёт `Phaser.Game` с `scene/Level` после
  монтирования и отдаёт сцене колбэки выбора, склада, симуляции, энергосети и режима
  бога.
- `tests/` — Jest-тесты (`tests/unit`, `tests/integration`) и стабы сцены
  (`tests/helpers/scene.ts`).
- `public/` — HTML-шаблон для `HtmlWebpackPlugin`; сборка кладётся в `dist/`.
- `openspec/` — спеки и изменения. Для планирования используется локальная схема
  `openspec/schemas/mvp/` (форк `spec-driven`): `proposal.md` — документ владельца с таблицей
  правил П1…Пn, `tasks.md` — вертикальные срезы с демо-строкой. Правила артефактов лежат в
  `openspec/config.yaml` (`rules:`), их и правьте, если формат генерации нужно поменять.
- Конфиги: `tsconfig.json`, `webpack.config.js`, `babel.config.js`, секция `jest` в
  `package.json`, `eslint.config.mjs`.
- `scripts/check-contract.mjs` — исполняемый контракт того, что не выражается линтером
  (`npm run contract`).
- `.github/workflows/ci.yml` — CI на каждый push и pull request: `npm ci`, затем
  `typecheck`, `contract`, `lint` и `jest --coverage` (порог 100 встроен в конфиг Jest).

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
  движения вынесены в `handlePointerDown`-хелперы, а не лежат в одном методе. То же
  значение стоит в линтере (`COMPLEXITY_LIMIT = 2`); расхождение правило/линтер не
  допускается.
- Домен не отдаёт карту наружу: `PlanningWorld` даёт `depositUnder` и `isCellFree`,
  `GodWorld` — `buildingAt`, `depositAt`, `inBounds`; `getMap()` в этих контрактах нет.
  `GameWorld.getMap()` остаётся для сцены и тестов, но не для доменных соседей. Запрет
  исполняет линтер (`no-restricted-syntax` в `src/ai` и `src/god`).
- Режим бога живёт в домене `src/god/`: инструменты применяются только внутри
  `GameWorld.update` (первым шагом), поэтому на паузе мишень видна, а удар, снос и новое
  месторождение не наступают. Не применяйте инструменты прямо из обработчика клика.
- `Phaser.Game` создаётся с `input.windowEvents: false`. По умолчанию Phaser слушает
  `mousedown` на `window`, и клик по кнопке панели Vue доходил до сцены как `pointerdown`:
  кнопка инструмента срабатывала ещё и как клик по карте, применяя предыдущий инструмент
  (наблюдалось: снос и месторождение «бросали метеорит»). Не включайте `windowEvents`
  обратно, иначе баг вернётся.
- Урон метеорита — `max(1000, ceil(80 % maxHp))` для целей прочнее 1000; попадание —
  если хотя бы одна клетка footprint в круге радиуса 5. Месторождения неуязвимы.
- Сеть теперь собирается по явным связям `PowerLink`, а не по соседству клеток:
  `PowerNetwork` строит компоненты из `getPowerLinks()`, а `GameWorld` хранит список связей.
  `GameWorld` не объявляет `implements PowerWorld` — сеть получает адаптер `powerWorld()`
  с сырыми `PowerLink[]`, а публичный `GameWorld.getPowerLinks()` отдаёт снимок
  `PowerLinkInfo[]` для сцены.
- `GameWorld.connectPower` ставит связь мгновенно за 1 провод (`energy.powerLinkCost`)
  через `StorePicker`, без задачи строителю. Связь к планируемой/строящейся опоре
  допустима, но ток проводит только после активации обоих концов (`PowerLink.isValid`).
  Смета опоры — 5 камня и 1 стали, провода в ней нет.
- `GameWorld.planPowerLinesTo` строит линию от активного **источника** (штаб/АЭС), а не от
  каждой опоры: иначе каждый такт каждая опора начинает свою параллельную цепочку и
  камень выгорает. За такт ставится не больше `planner.powerPolesPerPlan` новых опор;
  недостроенная линия не блокирует новые шаги.
- Убранный юнит исчезает из `units`/`builders`/`trucks`; `SceneRenderer.syncUnits` и
  `syncBuildings` уничтожают Phaser-объекты исчезнувших, иначе разрушенное остаётся на
  карте. Погибший строитель возвращает задачу в очередь, погибший грузовик теряет груз
  (`Dispatcher.discard`).
- Поражение — терминальный флаг `GameWorld.isDefeated()`: после потери штаба
  `planner.update` не вызывается, но рейсы и производство продолжаются; штаб не
  отстраивается.
- ESLint 10 (flat config `eslint.config.mjs`) требует Node ≥ 22.13. `.vue` разбирает
  `vue-eslint-parser` с `@typescript-eslint/parser` внутри.
- Инварианты слоёв и языка в линтере: `no-restricted-imports` запрещает домену
  `phaser`/`vue`/`phaser4-rex-plugins` и импорты из `**/scene/*`, `**/components/*`
  (группы сравниваются как glob, относительные пути тоже ловятся); `no-restricted-syntax`
  запрещает `getMap()` в `src/ai`/`src/god` и `Program` в `src/**/*.js`/`tests/**/*.js`;
  `vue/block-lang` и `vue/component-api-style` требуют `<script setup lang="ts">`.
  Файлов `.vue` без `<script setup lang="ts">` и `.js` в исходниках быть не может — это
  красный `npm run lint`, а не пожелание.
- `@typescript-eslint/explicit-member-accessibility` — `error`: у каждого члена класса
  обязателен `public`/`private`/`protected`. `complexity` — `error`, max 2 (как в правиле
  проекта). `no-console`, `no-explicit-any`, `consistent-type-imports` — `error`;
  `no-non-null-assertion` — `warn`.
- `tests/unit/main.test.ts` использует `require()` внутри `jest.mock`, чтобы проверить
  точку входа: для этого файла `@typescript-eslint/no-require-imports` выключен.
- Конфиги webpack/babel (`*.config.js`, CommonJS) проверяются отдельным блоком с
  `globals.node` и выключенным `no-require-imports`.

## Происхождение файлов

Файлы с префиксом `alxmrz_kit_` в `.agents/` ставит `agent-kit`. Правки в них будут
перезаписаны при обновлении; локальные изменения держите вне префиксованных файлов.
