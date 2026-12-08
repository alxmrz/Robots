# Design: Приёмка MVP: качество и документация (этап 9, часть 2)

## Context

См. `proposal.md` — Why; `specs/typescript-build/spec.md`, `specs/runtime-performance/spec.md` —
требования. Текущее состояние, влияющее на подход:

- `npm run tests` = `typecheck && lint && jest`; порог покрытия `100 %` задан в `package.json`, но
  проверяется только в `tests-coverage`. Поэтому регресс покрытия не останавливает штатные тесты.
- Фактическое покрытие после этапа 8: statements 2603/2613 (99,61 %), branches 925/951 (97,26 %).
  Без покрытия 12 файлов: `BuildingDefinition` (строки 60, 82), `ConstructionQueue` (81),
  `ConstructionTask` (103, 138), `RoadPlanner` (166 default-arg), `GameWorld` (305, 370),
  `PriorityQueue` (120), `Dispatcher` (400, 422, 453), `PathFinder` (94, 151, 183, 211),
  `Level` (158, 170, 298, 362, 521), `SceneRenderer` (695), `Unit` (128), `WorldMap` (86).
- `eslint.config.mjs` задаёт `COMPLEXITY_LIMIT = 3`, а правило проекта требует ≤ 2; на пределе 2
  ловится 110 методов со сложностью 3 (17 — `components`, 13 — `logistics`, 12 — `scene`, 12 —
  `core`, 11 — `ai`, 9 — `construction`, 7 — `world`, 6 — `energy`, 5 — `god`, 5 — `buildings`,
  4 — `units`, 4 — `production`, 4 — `libs`, 1 — `economy`).
- Инкапсуляция нарушена в двух местах: `PlanningWorld.getMap()` (`MiningNeed`) и
  `GodWorld.getMap()` (`GodTools`); `GameWorld.getMap()` публичен ради них и тестов.
- Измерение тика: пробный прогон 900 кадров по 16 мс на 52 юнитах и 123 зданиях дал среднее 0,37 мс
  и p95 0,51 мс — многократный запас до 16 мс.

## Goals / Non-Goals

**Goals:**

- Порог покрытия 100 % снова держится и не может упасть молча.
- Сложность методов подчиняется правилу проекта, правило и линтер называют одно число.
- Домен не отдаёт карту наружу; узкие контракты мира достаточны соседям.
- Замер производительности защищён тестом, а документация и чек-лист этапа 9 закрыты.

**Non-Goals:**

- Модель опор и связей ЛЭП и полный цикл развития — часть 1.
- Оптимизация производительности сверх порога: запас уже более чем 30-кратный.
- Новые проверки, которых не требуют П1–П6.

## Decisions

### 1. Покрытие 100 % закрывается тестами, а его контракт охраняет существующий тест

- Порог проверяет уже существующая команда `npm run tests-coverage` (и цель `make tests-coverage`);
  новая команда и правка скриптов не нужны.
- Контракт порога охраняет существующий `tests/unit/tooling/ProjectLanguage.test.ts`: он читает
  `package.json` и требует 100 по statements, branches, functions и lines. В него добавляется
  проверка, что порог не снижен.
- Сами цифры закрываются тестами в 12 файлах: строки и ветви получают сценарии, а не исключения.
- **Причина:** правки в `package.json` и новые скрипты не увеличивают защиту; тест контракта уже
  есть и переиспользуется.

### 2. Сложность ≤ 2: сначала линтер, затем разложение методов

- `COMPLEXITY_LIMIT` становится 2; `.agents/rules/alxmrz_kit_general_rules.md` уже говорит «≤ 2»,
  значит меняется только код.
- 110 методов раскладываются на приватные помощники с говорящими именами. Правило проекта разрешает
  один `if` в методе; типичные приёмы — ранний `return` через отдельный `guard`, вынос условия в
  `isX`-предикат, замена тernарника двумя методами, замена `a || b` двумя вызовами.
- Это механическая работа без изменения поведения: тесты остаются прежними, а покрытие должно
  остаться 100 % (новые ветки тоже покрываются).
- **Альтернатива:** ослабить правило до 3. Отклонена: правило проекта и так строже линтера, а
  ослабление противоречит П3.

### 3. Инкапсуляция: узкие запросы вместо карты

```ts
// PlanningWorld
depositUnder(building: Building): Deposit | null;
isCellFree(x: number, y: number): boolean;

// GodWorld
depositAt(x: number, y: number): Deposit | null;
buildingAt(x: number, y: number): Building | null;
inBounds(x: number, y: number): boolean;
```

- `MiningNeed` зовёт `world.depositUnder(building)`; `GodTools` — `world.buildingAt/depositAt/inBounds`.
- `getMap()` убирается из `PlanningWorld` и `GodWorld`; `GameWorld.getMap()` остаётся публичным
  только если им пользуются тесты и сцена — а сцена получает карту как аргумент конструктора
  (`SceneRenderer` уже так делает), поэтому в `design` фиксируется: `getMap()` остаётся для
  `tests/` и `scene`, но не входит в доменные контракты.
- **Причина:** П4 говорит именно о домене; адаптеры сцены — законный владелец карты.
- Тест инкапсуляции расширяется: `tests/unit/tooling/LayerBoundaries.test.ts` проверяет, что в
  `src/ai/**` и `src/god/**` нет `getMap()`.

### 4. Производительность: тест как порог, без новой инфраструктуры

- `tests/integration/RuntimePerformance.test.ts` собирает мир с 50 юнитами и 100+ зданиями
  (детерминированно, без планировщика), прогоняет серию тиков по 16 мс и проверяет среднее и p95
  ≤ 16 мс.
- Замер через `process.hrtime.bigint()`; порог — `gameConfig.performance.frameBudgetMs = 16`.
- **Причина:** порог в конфиге, а не магическое число в тесте; тест живёт в `integration` и ничего
  не делает в продакшен-сборке.
- **Риск ложного падения на медленной CI-машине:** p95 с запасом 30× — маловероятно; если появится,
  порог остаётся, а тест помечается проблемой конфигурации CI, а не снижением порога.

### 5. Документация и чек-лист — часть Definition of Done

- `DESIGN-DOC.md`: раздел 7 переписывается под опоры и связи (часть 1), «Карта механизма» получает
  `PowerLink` и `getPowerLinks`, «Открытые вопросы» теряет тупик ЛЭП, «Текущее состояние кода»
  получает `PowerLink`.
- `README.md`: команды и ограничения (опоры, связи, 100 % покрытия в `tests-coverage`).
- `AGENTS.md`: `src/energy/PowerLink.ts`, gotchas о мгновенной связи и пределе сложности 2.
- `STEPS.md`: 9.2–9.5 и раздел 7 отмечаются, 9.1 отмечен в части 1.

## Risks / Trade-offs

- [110 методов со сложностью 3 — большой механический диф] риск случайно изменить поведение →
  правило «сначала тест, потом разложение»: каждый файл закрывается существующими тестами, диф
  проверяется `npm run tests` и `tests-coverage`.
- [Покрытие 100 % на новых ветках] разложение плодит ветки → новые ветки покрываются теми же
  сценариями, а недостающие тесты добавляются в задаче файла.
- [Тест производительности нестабилен] зависит от машины → порог 16 мс при замере 0,37 мс, риск
  ложного падения минимален.
- [Удаление `getMap()` из домена ломает стабы] `tests/helpers/planner.ts` содержит `getMap` →
  стаб обновляется вместе с контрактом.

## Изменения

| Файл | Класс / модуль | Метод | Действие | Что меняется |
| --- | --- | --- | --- | --- |
| `eslint.config.mjs` | — | `COMPLEXITY_LIMIT` | изменяется | 3 → 2 |
| `src/config/gameConfig.ts` | `GameConfig` | `performance.frameBudgetMs` | добавляется | 16 |
| `src/ai/PlanningWorld.ts` | `PlanningWorld` | `depositUnder`, `isCellFree` | добавляется | узкие запросы вместо `getMap` |
| `src/ai/PlanningWorld.ts` | `PlanningWorld` | `getMap` | удаляется | карта не нужна планировщику |
| `src/ai/MiningNeed.ts` | `MiningNeed` | `depositUnder` | изменяется | зовёт запрос мира |
| `src/god/GodWorld.ts` | `GodWorld` | `buildingAt`, `depositAt`, `inBounds` | добавляется | узкие запросы вместо `getMap` |
| `src/god/GodWorld.ts` | `GodWorld` | `getMap` | удаляется | карта не нужна инструментам |
| `src/god/GodTools.ts` | `GodTools` | `buildingAt`, `depositAt`, `inBounds`, `placeFailure` | изменяется | зовут запросы мира |
| `src/core/GameWorld.ts` | `GameWorld` | `buildingAt`, `depositAt`, `inBounds`, `isCellFree` | добавляется | реализация узких запросов |
| `src/**` | 110 методов | — | изменяется | сложность 3 → ≤ 2 разложением без смены поведения |
| `tests/helpers/planner.ts` | стаб `PlanningWorld` | `getMap` | удаляется | стаб следует контракту |
| `tests/unit/tooling/ProjectLanguage.test.ts` | — | — | изменяется | контракт покрытия и предела сложности |
| `tests/unit/tooling/LayerBoundaries.test.ts` | — | — | изменяется | запрет `getMap()` в `src/ai` и `src/god` |
| `tests/integration/RuntimePerformance.test.ts` | — | — | добавляется | замер среднего и p95 тика |
| `tests/**` | 12 файлов | — | изменяется | покрытие недостающих строк и ветвей |
| `DESIGN-DOC.md` | — | разделы 7, 15, 16 | изменяется | опоры и связи, карта механизма, открытые вопросы |
| `README.md` | — | — | изменяется | команды и ограничения MVP |
| `AGENTS.md` | — | `src/energy/`, gotchas | изменяется | `PowerLink`, предел сложности, мгновенная связь |
| `STEPS.md` | — | этап 9, раздел 7 | изменяется | отметки 9.2–9.5 и чек-листа |

## API

| Модуль | Метод | Сигнатура | Побочные эффекты / ошибки |
| --- | --- | --- | --- |
| `PlanningWorld` | `depositUnder` | `(building: Building) => Deposit \| null` | без побочных эффектов |
| `PlanningWorld` | `isCellFree` | `(x: number, y: number) => boolean` | без побочных эффектов |
| `GodWorld` | `buildingAt` | `(x: number, y: number) => Building \| null` | без побочных эффектов |
| `GodWorld` | `depositAt` | `(x: number, y: number) => Deposit \| null` | без побочных эффектов |
| `GodWorld` | `inBounds` | `(x: number, y: number) => boolean` | без побочных эффектов |

## Тесты

| Файл тестов | Тестовый метод | Что проверяет | Правило |
| --- | --- | --- | --- |
| `tests/integration/RuntimePerformance.test.ts` | «тик укладывается в кадр на 50 юнитах и 100 зданиях» | среднее и p95 ≤ 16 мс | П1 |
| `tests/unit/config/gameConfig.test.ts` | «бюджет кадра в конфиге» | число 16 | П1 |
| `tests/unit/tooling/ProjectLanguage.test.ts` | «порог покрытия не ниже 100» | контракт `package.json` | П2 |
| `tests/unit/tooling/ProjectLanguage.test.ts` | «предел сложности 2 в линтере» | линтер и правило | П3 |
| `tests/unit/tooling/LayerBoundaries.test.ts` | «домен не запрашивает карту» | `getMap` в `src/ai`, `src/god` | П4 |
| `tests/unit/ai/MiningNeed.test.ts` | «месторождение под зданием через запрос мира» | `depositUnder` | П4 |
| `tests/unit/god/GodTools.test.ts` | «инструмент спрашивает мир о клетке» | `buildingAt/depositAt/inBounds` | П4 |
| `tests/unit/buildings/BuildingDefinition.test.ts` | «неизвестный тип здания отклоняется» | строки 60, 82 | П2 |
| `tests/unit/construction/ConstructionQueue.test.ts` | «сравнение без разницы в ключах» | ветвь 81 | П2 |
| `tests/unit/construction/ConstructionTask.test.ts` | «пустая смета и пустая доставка» | ветви 103, 138 | П2 |
| `tests/unit/construction/RoadPlanner.test.ts` | «ключ точки без готовых координат» | строка 166 | П2 |
| `tests/unit/core/GameWorld.test.ts` | «уборка без разрушенного и без юнитов» | строки 305, 370 | П2 |
| `tests/unit/libs/PriorityQueue.test.ts` | «сосед без узла в куче» | строка 120 | П2 |
| `tests/unit/logistics/Dispatcher.test.ts` | «выгрузка без рейса и без источника» | строки 400, 422, 453 | П2 |
| `tests/unit/pathfinding/PathFinder.test.ts` | «старт на препятствии и пустой путь» | строки 94, 151, 183, 211 | П2 |
| `tests/unit/scene/Level.test.ts` | «тик без карты и без мира» | строки 158, 170, 298, 362, 521 | П2 |
| `tests/unit/scene/SceneRenderer.test.ts` | «отрисовка без фабрики фигуры» | строка 695 | П2 |
| `tests/unit/units/Unit.test.ts` | «шаг без пути» | строка 128 | П2 |
| `tests/unit/world/WorldMap.test.ts` | «месторождение вне стартовой зоны» | строка 86 | П2 |

## Открытые вопросы

Нет.
