# Tasks

## 1. Дорога как проходимая клетка (Закрывает: П2)

- Демо: на карте появляется дорога, и юнит проходит по её клетке, хотя поставить на неё склад нельзя.
- [x] 1.1 Добавить в `src/world/Tile.ts` флаг `passable` (по умолчанию `true`) с `isPassable()`/`setPassable()` и гасить его в `occupy()`; тест `tests/unit/world/Tile.test.ts` — «новая клетка проходима», «occupy делает клетку непроходимой», «setPassable не снимает занятость».
- [x] 1.2 Добавить в `src/config/gameConfig.ts` `buildings.passable: ["road"]`, в `src/buildings/BuildingDefinition.ts` — признак `isPassable()` в `createDefinition`/`definitionFor`; тест `tests/unit/buildings/BuildingRegistry.test.ts` — «дорога проходима, склад — нет».
- [x] 1.3 Добавить в `src/world/WorldMap.ts` `isPassable(x, y)` и переключить `src/pathfinding/PathFinder.ts` (`PathMap.isPassable`, `isWalkable`) на проходимость вместо свободы; тест `tests/unit/world/WorldMap.test.ts` — «isPassable на дороге», тест `tests/unit/pathfinding/PathFinder.test.ts` — «здание непроходимо, дорога проходима».
- [x] 1.4 Добавить в `WorldMap` `applyBuildingPassage(building)` и вызвать его из `src/core/GameWorld.ts` в `completeTask()` после `task.complete()`; тест `tests/unit/core/GameWorld.test.ts` — «активация дороги включает стоимость и скорость».
- [x] 1.5 Обновить `DESIGN-DOC.md`, раздел «Карта механизма»: `WorldMap`/`PathFinder` в таблице подсистем получают проходимость отдельно от занятости.
- Проверка: `npm run tests && npm run typecheck`.

## 2. Дорога строится как здание и ускоряет движение (Закрывает: П1, П3, П4)

- Демо: строитель возводит клетку дороги за камень со склада, и по ней грузовик проезжает заметно быстрее, чем по земле.
- [x] 2.1 Проверить и закрепить параметры дороги: `buildings.priorities.road: 4` в `src/config/gameConfig.ts`; тест `tests/unit/buildings/BuildingRegistry.test.ts` — «параметры дороги» (1 × 1, 1 камень, 100 HP, приоритет 4), тест `tests/unit/config/gameConfig.test.ts` — «приоритет дороги».
- [x] 2.2 Проставлять стоимость и множитель скорости при активации: в `WorldMap.applyBuildingPassage` — `setCost(roadTileCost)` и `setSpeedMultiplier(roadSpeedMultiplier)`, в `Tile` — `getSpeedMultiplier()`/`setSpeedMultiplier()`; тест `tests/unit/world/WorldMap.test.ts` — «дорога ставит стоимость и множитель», тест `tests/unit/world/Tile.test.ts` — «множитель скорости по умолчанию 1».
- [x] 2.3 Учесть множитель в движении: `UnitMap.getTravelMultiplier(x, y)` и умножение в `Unit.distanceFor()` по текущей клетке; тесты `tests/unit/units/Unit.test.ts` — «скорость на дороге», «возврат к базовой скорости».
- [x] 2.4 Включить грузовик в то же правило скорости: тест `tests/unit/units/Truck.test.ts` — «рейс по дороге быстрее» (участок по дороге проезжается втрое быстрее).
- [x] 2.5 Интеграционный тест `tests/integration/RoadRoute.test.ts` — «стройка дороги и рейс по ней»: строитель строит дорогу, грузовик везёт груз по ней, время рейса меньше, чем по обычным клеткам.
- [x] 2.6 Обновить `DESIGN-DOC.md`: в «Карте механизма» добавить строку про скорость по клетке в `Unit`/`Truck`.
- Проверка: `npm run tests && npm run build`.

## 3. Подъезд к новой площадке (Закрывает: П5, П6)

- Демо: при постановке нового здания к нему сама появляется цепочка дорожных задач от ближайшей дороги или базы.
- [x] 3.1 Создать `src/construction/RoadPlanner.ts`: `plan(map, queue, building)` — no-op для дороги, `findRoadCells(map, target)` — BFS по свободным клеткам до клетки с активным зданием, `isNetworkCell`, `enqueueCells` создаёт `planned`-дорогу и задачу; тесты `tests/unit/construction/RoadPlanner.test.ts` — «подъезд от ближайшей дороги», «подъезд от базы».
- [x] 3.2 Защитить от дублей и пустого места: в `findRoadCells` пропускать клетки, где дорога есть или уже запланирована, и возвращать `[]` без пути; в `enqueueCells` — ничего не делать на пустом списке; тесты `tests/unit/construction/RoadPlanner.test.ts` — «клетка уже дорога», «нет свободного пути», «дорога не прокладывает подъезд к дороге».
- [x] 3.3 Подключить подъезд к постановке задач: в `src/construction/DebugDirector.ts` `place()` после добавления задачи вызывает `RoadPlanner.plan`, а `src/core/GameWorld.ts` получает `planRoadTo(building)` как точку входа для этапа 7; тест `tests/unit/construction/DebugDirector.test.ts` — «директор планирует подъезд».
- [x] 3.4 Убедиться, что отсутствие дороги не блокирует стройку: тест `tests/unit/core/GameWorld.test.ts` — «здание строится без подъезда, задача не теряется».
- [x] 3.5 Обновить `DESIGN-DOC.md`: в «Карте механизма» добавить `RoadPlanner` в таблицу подсистем и строку в «Точках отладки» («появились ли задачи на дорогу»).
- Проверка: `npm run tests && npm run build`.

## 4. Дороги и влияние на путь на экране (Закрывает: П7)

- Демо: дороги видны на карте своим цветом, а отладочная линия пути подсвечивает участки, проходящие по дороге.
- [x] 4.1 Добавить в `src/config/gameConfig.ts` цвета `scene.buildings.roadColor`, `scene.debug.pathColor`, `scene.debug.roadColor`, `scene.debug.strokeWidth`; тест `tests/unit/config/gameConfig.test.ts` — «цвета дороги и отладки» (`roadColor ≠ defaultColor`, `pathColor ≠ selectionColor`).
- [x] 4.2 Рисовать дорогу своим цветом: `SceneRenderer.drawBuilding` выбирает цвет по типу здания; тесты `tests/unit/scene/SceneRenderer.test.ts` — «дорога своим цветом», «подпись прочности дороги».
- [x] 4.3 Запоминать последний путь: в `src/core/GameWorld.ts` — `recordPath(path)` в `dispatchPath`/`routeToTarget` и `getLastPath()` со снимком клеток и флагов дорог; тест `tests/unit/core/GameWorld.test.ts` — «последний путь запомнен».
- [x] 4.4 Нарисовать отладочный путь: в `SceneRenderer` — `showPath(trace)`/`clearPath()`, `ShapeFactories.graphics()`; участки по дороге рисуются вторым цветом; тесты `tests/unit/scene/SceneRenderer.test.ts` — «отладочный путь с участком дороги», «путь без дорог».
- [x] 4.5 Обновить `tests/helpers/scene.ts`, если стабу `graphics` не хватает методов для пути (без ослабления типов). Стаб уже содержал `lineStyle`/`beginPath`/`moveTo`/`lineTo`/`strokePath`/`destroy` — правок не потребовалось.
- [x] 4.6 Обновить `STEPS.md`: отметить пункты 4.1–4.6 чек-листа этапа 4 как выполненные. Пункт 4.4 закрыт множителем `Tile.getSpeedMultiplier` в `Unit.distanceFor`, а не только стоимостью A* — это записано в самом пункте.
- [x] 4.7 Обновить `DESIGN-DOC.md`, раздел 15 «Текущее состояние кода»: добавить `road-network` (дорога, подъезд) и отладочный слой пути; в разделе «Карта механизма» — отрисовку дорог и пути.
- Проверка: `npm run tests && npm run build && npm start`.

## Workflow follow-up

- Пройти ручную приёмку этапа 4 из `STEPS.md`: путь через дорогу короче и быстрее, рейсы грузовиков по дорогам ускоряются.
- Заархивировать изменение после прохождения ревью и проверок.
