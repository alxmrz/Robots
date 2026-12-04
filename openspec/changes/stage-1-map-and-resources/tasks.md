# Tasks

## 1. Фундамент: `Point`, конфиг, стабы

- [ ] 1.1 Перенести `src/Point.js` → `src/core/Point.js`, добавить `equals(other)`, обновить
  импорты прототипа и `tests/unit/Point.test.js`. Проверка: `npx jest tests/unit/Point.test.js`
  зелёный и содержит тесты `equals` для равных, разных и `null`.
- [ ] 1.2 Добавить в `src/config/gameConfig.js` ключи из design §8 (`world.seed`,
  `world.startZoneSizeTiles`, `world.depositShapeRadius`, `world.depositPlacementAttempts`,
  `economy.minableResources`, группа `camera`). Проверка: тест на константы в
  `tests/unit/config/gameConfig.test.js` фиксирует значения и состав `minableResources`.
- [ ] 1.3 Расширить `tests/helpers/scene.js` стабами `camera`, `add.circle`, `add.text`,
  `input.keyboard.on`, `input.on('wheel')`. Проверка: существующие тесты сцены остаются
  зелёными, новый стаб используется тестами `scene/*`.

## 2. `world-map`: карта и клетка

- [ ] 2.1 Добавить `tests/unit/world/Tile.test.js` по сценариям `world-map` и `resource-deposits`
  (занятость, идемпотентность, стоимость, привязка месторождения) — до реализации. Проверка:
  `npx jest tests/unit/world/Tile.test.js` падает из-за отсутствия модуля.
- [ ] 2.2 Реализовать `src/world/Tile.js` с геттерами/командами из design. Проверка:
  `npx jest tests/unit/world/Tile.test.js` зелёный.
- [ ] 2.3 Добавить `tests/unit/world/WorldMap.test.js` (размеры, границы, занятость,
  `cellToPixels`/`pixelsToCell`, месторождения, стартовая зона, граничные клетки). Проверка:
  `npx jest tests/unit/world/WorldMap.test.js` падает до реализации.
- [ ] 2.4 Реализовать `src/world/WorldMap.js`, включая `addDeposit` с отметкой клеток.
  Проверка: `npx jest tests/unit/world/WorldMap.test.js` зелёный.

## 3. `resource-deposits`: месторождение

- [ ] 3.1 Добавить `tests/unit/world/Deposit.test.js` по сценариям `Deposit`
  (частичная/полная/избыточная добыча, нулевая и отрицательная, исчерпание, `containsCell`,
  копия клеток, `getInfo`). Проверка: `npx jest tests/unit/world/Deposit.test.js` падает до
  реализации.
- [ ] 3.2 Реализовать `src/world/Deposit.js` с `take()` возвращающим фактически добытое.
  Проверка: `npx jest tests/unit/world/Deposit.test.js` зелёный.
- [ ] 3.3 Добавить в `tests/unit/world/WorldMap.test.js` проверку связки `Deposit` ↔ `Tile`
  (`addDeposit` занимает клетки и `getDepositAt` их находит). Проверка:
  `npx jest tests/unit/world` зелёный.

## 4. `world-generation`: генерация карты

- [ ] 4.1 Добавить `tests/unit/world/MapGenerator.test.js` по сценариям `world-generation`
  (состав 5 × 4, запас 600, сумма 3000, ромб из 5 клеток, свободная стартовая зона,
  непересечение, границы, занятость, детерминизм по seed, fallback). Проверка:
  `npx jest tests/unit/world/MapGenerator.test.js` падает до реализации.
- [ ] 4.2 Реализовать `src/world/MapGenerator.js` (случайные попытки + детерминированный
  fallback, порядок ресурсов из `gameConfig.economy.minableResources`). Проверка:
  `npx jest tests/unit/world/MapGenerator.test.js` зелёный.
- [ ] 4.3 Добавить в `tests/unit/world/MapGenerator.test.js` прогон с уменьшенной картой,
  где случайное размещение заведомо не помещается, и убедиться, что генерация завершается
  детерминированно. Проверка: тест покрывает ветку fallback в отчёте покрытия.

## 5. `pathfinding`: куча и A*

- [ ] 5.1 Переписать `tests/unit/libs/PriorityQueue.test.js` под бинарную кучу (порядок,
  стабильность равных приоритетов, `peek`, `size`/`isEmpty`, пустая очередь). Проверка:
  `npx jest tests/unit/libs/PriorityQueue.test.js` падает на новой реализации.
- [ ] 5.2 Реализовать `src/libs/PriorityQueue.js` на бинарной куче со стабильным `seq`.
  Проверка: `npx jest tests/unit/libs/PriorityQueue.test.js` зелёный.
- [ ] 5.3 Добавить `tests/unit/pathfinding/PathFinder.test.js` по сценариям `pathfinding`
  (прямой путь, старт = цель, обход, дорога выгоднее, отрезанная цель, границы, занятый
  старт/цель, стоимость). Проверка: `npx jest tests/unit/pathfinding/PathFinder.test.js`
  падает до реализации.
- [ ] 5.4 Реализовать `src/pathfinding/PathFinder.js` с результатом `{path, cost} | null`.
  Проверка: `npx jest tests/unit/pathfinding/PathFinder.test.js` зелёный.

## 6. `game-runtime`: рендер, камера, сцена, Vue

- [ ] 6.1 Добавить `tests/unit/scene/CameraController.test.js` и реализовать
  `src/scene/CameraController.js` (bounds, пределы зума, `panBy`). Проверка:
  `npx jest tests/unit/scene/CameraController.test.js` зелёный.
- [ ] 6.2 Добавить `tests/unit/scene/SceneRenderer.test.js` и реализовать
  `src/scene/SceneRenderer.js` (сетка, круг и подпись на месторождение, нулевой остаток).
  Проверка: `npx jest tests/unit/scene/SceneRenderer.test.js` зелёный.
- [ ] 6.3 Добавить `tests/unit/scene/Level.test.js` и реализовать `src/scene/Level.js`
  (генерация из seed, клик → выбор/сброс, `SPACE`, `1`/`2`/`4`, колесо, `update` с паузой,
  `handleShutdown`). Проверка: `npx jest tests/unit/scene/Level.test.js` зелёный.
- [ ] 6.4 Переключить `src/components/composables/useGame.js` на `scene/Level` с двумя
  обработчиками и обновить `tests/unit/useGame.test.js`. Проверка: `npx jest
  tests/unit/useGame.test.js` зелёный.
- [ ] 6.5 Обновить `src/components/Game.vue`: карточка месторождения (тип, остаток,
  исчерпано) и индикатор `Пауза`/`Скорость ×N`. Проверка: `npm run build` проходит, а
  `tests/unit/main.test.js` по-прежнему зелёный.

## 7. Удаление прототипа

- [ ] 7.1 Удалить `src/Level.js`, `src/Builder.js`, `src/Destination.js`, `src/Wall.js`,
  `src/Gate.js`, `src/Tower.js`, `src/RobotFactory.js`, `src/ObjectFactory.js` и их тесты
  (`tests/unit/{Builder,Destination,Gate,Tower,Wall,RobotFactory,ObjectFactory,Level,Level.behavior}.test.js`,
  `tests/integration/Pathfinding.test.js`). Проверка: `grep -rn` по удалённым классам не
  находит импортов в `src/`, `npx jest` не падает на отсутствующих модулях.

## 8. Интеграция и приёмка этапа

- [ ] 8.1 Добавить `tests/integration/WorldPath.test.js` (сгенерированная карта → путь между
  свободными клетками; месторождение обходится; цель внутри месторождения недостижима).
  Проверка: `npx jest tests/integration/WorldPath.test.js` зелёный.
- [ ] 8.2 Прогнать `npm run tests` с покрытием и убедиться в 100 % по всем файлам `src/**`.
  Проверка: команда завершается кодом 0, таблица покрытия без непокрытых строк.
- [ ] 8.3 Проверить отсутствие прямого доступа к полям в новом клиентском коде (сцена, Vue,
  тесты) и отсутствие магических чисел вне `gameConfig`. Проверка: ревью диффа `src/scene`,
  `src/components`, `src/world`, `src/pathfinding`.
- [ ] 8.4 Обновить `STEPS.md` (отметить этап 1), `AGENTS.md` (раздел 4) и `DESIGN-DOC.md`
  (раздел 15). Проверка: `grep -n "scene/" AGENTS.md` и `grep -n "\[x\] 1\." STEPS.md`
  показывают результат.

## Workflow follow-up

- Заархивировать изменение после ревью и зелёных проверок.
- Ручная проверка критериев приёмки: карта 5000 × 5000 на экране, 20 месторождений, камера не
  выходит за край, клик показывает остаток, пауза и скорость работают.
