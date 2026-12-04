# Tasks

## 1. Инфраструктура: зависимости и конфигурация

- [x] 1.1 Добавить dev-зависимости `typescript@~5.9.3`, `vue-tsc@^3.3`,
      `@babel/preset-typescript@^7.29`, `@types/jest@^27.5.2`, `@types/node@^22`
      в `package.json` и установить их.
      Проверка: `npm ls typescript vue-tsc @babel/preset-typescript @types/jest`
      показывает установленные версии.
- [x] 1.2 Создать `tsconfig.json` по дизайну D3 (`strict`, `noUncheckedIndexedAccess`,
      `isolatedModules`, `paths` `@app/*`, include `src`+`tests`, exclude
      `tests/fixtures`).
      Проверка: `npx vue-tsc --noEmit -p tsconfig.json` на текущем пустом наборе
      `.ts` завершается без ошибок конфигурации.
- [x] 1.3 Обновить `babel.config.js` (добавить `@babel/preset-typescript`) и
      `webpack.config.js` (entry `main.ts`, правило `.tsx?`, `resolve.extensions`).
      Проверка: `npx webpack --config webpack.config.js --help >/dev/null` и
      временный `src/main.ts` собираются.
- [x] 1.4 Обновить `package.json` (скрипты `typecheck`, `typecheck:watch`,
      `build`, `tests`, `tests-coverage`; Jest `moduleFileExtensions`,
      `collectCoverageFrom`) и `Makefile` (`tests-unit`, `tests-coverage` с
      `npm run typecheck`).
      Проверка: `node -e "…"` подтверждает наличие `typecheck` в `build`/`tests`,
      `npm run typecheck` запускается.
- [x] 1.5 Переименовать точку входа `src/main.js` → `src/main.ts` с типами и
      импортом `App.vue`.
      Проверка: `npm run build` собирает бандл, `jest tests/unit/main.test.ts`
      зелёный.

## 2. Домен: конфиг и ресурсы

- [x] 2.1 Перевести `src/economy/ResourceType.js` → `.ts`: `ResourceType` как
      `as const` + union-тип, `RESOURCE_TYPES: readonly ResourceType[]`,
      `isResourceType(value: unknown): value is ResourceType`; обновить
      `tests/unit/economy/ResourceType.test.ts`.
      Проверка: `npx jest tests/unit/economy/ResourceType.test.ts` зелёный,
      `npm run typecheck` без ошибок по этим файлам.
- [x] 2.2 Перевести `src/config/gameConfig.js` → `.ts` с интерфейсами
      `GameConfig`, `ResourceVisual`, `WorldSize` и типами ресурсных ключей;
      обновить `tests/unit/config/gameConfig.test.ts`.
      Проверка: `npx jest tests/unit/config/gameConfig.test.ts` зелёный; `tsc`
      ловит обращение к несуществующему полю конфига.

## 3. Домен: core и libs

- [x] 3.1 Перевести `src/core/Point.js` → `.ts` (`equals(other: unknown)`),
      `src/core/Random.js` → `.ts`, `src/core/GameClock.js` → `.ts`; обновить
      `Point.test.ts`, `Random.test.ts`, `GameClock.test.ts`.
      Проверка: `npx jest tests/unit/core` зелёный.
- [x] 3.2 Перевести `src/libs/PriorityQueue.js` → `.ts` в дженерик
      `PriorityQueue<T>` с узлом `{ item, priority, seq }`; обновить
      `PriorityQueue.test.ts`.
      Проверка: `npx jest tests/unit/libs/PriorityQueue.test.ts` зелёный;
      `typecheck` не требует `any`.

## 4. Домен: мир и поиск пути

- [x] 4.1 Перевести `src/world/Tile.js` → `.ts`, `src/world/Deposit.js` → `.ts`
      (`DepositInfo`, `ResourceType`, `Point[]`); обновить `Tile.test.ts`,
      `Deposit.test.ts`, включая тест неизвестного ресурса через явное приведение.
      Проверка: `npx jest tests/unit/world/Tile.test.ts
      tests/unit/world/Deposit.test.ts` зелёный.
- [x] 4.2 Перевести `src/world/WorldMap.js` → `.ts` (`Rect`, `Tile[][]`,
      `Deposit[]`, nullable `getTile`/`getDepositAt`); обновить
      `WorldMap.test.ts`.
      Проверка: `npx jest tests/unit/world/WorldMap.test.ts` зелёный.
- [x] 4.3 Перевести `src/world/MapGenerator.js` → `.ts` с портами `MapLike` и
      `IntSource`; обновить `MapGenerator.test.ts`, включив `createTinyMap` как
      `MapLike`.
      Проверка: `npx jest tests/unit/world/MapGenerator.test.ts` зелёный;
      `typecheck` принимает `createTinyMap`.
- [x] 4.4 Перевести `src/pathfinding/PathFinder.js` → `.ts` (`PathMap`,
      `SearchState`, `PathResult`); обновить `PathFinder.test.ts` и
      `tests/integration/WorldPath.test.ts`.
      Проверка: `npx jest tests/unit/pathfinding
      tests/integration/WorldPath.test.ts` зелёный.

## 5. Адаптеры сцены

- [x] 5.1 Перевести `src/scene/CameraController.js` → `.ts` с портом `CameraPort`;
      обновить `CameraController.test.ts` и типизировать `cameraStub` в
      `tests/helpers/scene.ts`.
      Проверка: `npx jest tests/unit/scene/CameraController.test.ts` зелёный.
- [x] 5.2 Перевести `src/scene/depositVisual.js` → `.ts`
      (`depositVisual(resourceType: string): ResourceVisual`, сохранить fallback
      для неизвестного ресурса).
      Проверка: `typecheck` проходит; существующий тест неизвестного ресурса в
      `SceneRenderer.test.ts` зелёный.
- [x] 5.3 Перевести `src/scene/SceneRenderer.js` → `.ts`: `SceneLike`,
      `DepositShape`, заменить `SHAPE_METHODS` на `Map<string, Drawer>` с тем же
      fallback; обновить `SceneRenderer.test.ts`, сохранив проверки `toString`,
      `hexagon`, чётного/нечётного числа сторон.
      Проверка: `npx jest tests/unit/scene/SceneRenderer.test.ts` зелёный.
- [x] 5.4 Перевести `src/scene/Level.js` → `.ts` с типами колбэков
      (`SelectionChangeHandler`, `SimulationChangeHandler`), курсоров
      (`Phaser.Types.Input.Keyboard.CursorKeys`) и событий ввода; обновить
      `Level.test.ts` через `LevelHarness` из `tests/helpers/scene.ts`.
      Проверка: `npx jest tests/unit/scene/Level.test.ts` зелёный;
      `typecheck` не требует `any` в сцене.

## 6. Адаптеры Vue

- [x] 6.1 Перевести `src/components/composables/useGame.js` → `.ts`
      (`UseGameReturn`, `MaybeRef<HTMLElement | null>`); обновить
      `tests/unit/useGame.test.ts` с типизированными моками.
      Проверка: `npx jest tests/unit/useGame.test.ts` зелёный.
- [x] 6.2 Перевести `App.vue`, `layouts/Main.vue`, `Game.vue` на
      `<script setup lang="ts">`, типизировать `RESOURCE_LABELS` и computed в
      `Game.vue`.
      Проверка: `npm run typecheck` проходит по SFC; `npm run build` собирает
      бандл без ошибок vue-loader.

## 7. Контракт языка: tooling-тесты и фикстуры

- [x] 7.1 Добавить фикстуры `tests/fixtures/type-ok.ts` и
      `tests/fixtures/type-error.ts` (некорректное присваивание и несуществующий
      импорт) и исключить `tests/fixtures/**` из `tsconfig`.
      Проверка: `npx vue-tsc --noEmit` не жалуется на фикстуры.
- [x] 7.2 Добавить `tests/unit/tooling/TypeCheck.test.ts`: `tsc` отклоняет
      `type-error.ts`, принимает `type-ok.ts`, в выводе есть имя файла.
      Проверка: `npx jest tests/unit/tooling/TypeCheck.test.ts` зелёный.
- [x] 7.3 Добавить `tests/unit/tooling/ProjectLanguage.test.ts`: нет `.js` в
      `src`/`tests`, все SFC с `lang="ts"`, `tsconfig` строгий с `paths`,
      `build`/`tests`/`tests-coverage` вызывают `typecheck`, покрытие по `.ts` и
      порог 100, Babel содержит `preset-typescript`.
      Проверка: `npx jest tests/unit/tooling/ProjectLanguage.test.ts` зелёный.
- [x] 7.4 Добавить `tests/unit/tooling/LayerBoundaries.test.ts`: доменные
      каталоги не импортируют Phaser/Vue, адаптеры импортируют (контроль
      регулярки).
      Проверка: `npx jest tests/unit/tooling/LayerBoundaries.test.ts` зелёный.

## 8. Документация

- [x] 8.1 Обновить `README.md` (стек TypeScript, команды `typecheck`) и
      `STEPS.md` (снять «TypeScript не вводим», заменить `.js` на `.ts` в
      правилах и структуре).
      Проверка: в `STEPS.md` нет утверждения «TypeScript не вводим»; `README`
      перечисляет `typecheck`.
- [x] 8.2 Обновить `DESIGN-DOC.md` (стек и «Текущее состояние кода» с `.ts`) и
      `AGENTS.md` (стек, команды, gotchas: Babel не проверяет типы, `vue-tsc`,
      фиксация TypeScript 5.9, `isolatedModules`, покрытие `.ts`).
      Проверка: документы упоминают `typecheck` и `.ts`; нет устаревших примеров
      `.js` для `src`/`tests`.

## 9. Интеграция и приёмка

- [x] 9.1 Прогнать `npm run typecheck` и `npm run tests-coverage`; убедиться, что
      162 существующих теста и новые tooling-тесты зелёные, покрытие 100 %.
      Проверка: команды завершаются с кодом 0, отчёт показывает 100 %.
- [x] 9.2 Прогнать `npm run build` и вручную открыть `dist/index.html`: карта,
      сетка, 20 месторождений, выбор кликом, пауза и скорости 1/2/4, зум.
      Проверка: нет ошибок в консоли браузера, поведение совпадает с `HEAD`.
- [x] 9.3 Проверить, что в `src/` и `tests/` не осталось `.js`, а `dist/` не
      закоммичен; `git status` содержит только ожидаемые переименования.
      Проверка: `git status --short` и `find src tests -name '*.js'` пусты.

## Workflow follow-up

- Заархивировать изменение после ревью: `openspec archive migrate-to-typescript`.
- Синхронизировать новую спеку `typescript-build` в основные спеки при архивации.
