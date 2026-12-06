# Design: дороги (этап 4)

## Context

См. `proposal.md` — Why. Техническое состояние, влияющее на подход:

- `WorldMap` держит два независимых факта на клетку: `Tile.occupied` и `Tile.cost`. Проходимость в
  `PathFinder.isWalkable()` сейчас равна `isFree()`, то есть «занято ⇒ непроходимо». Дорога — первое
  здание, у которого занятость и проходимость расходятся.
- `PathFinder` уже берёт стоимость шага из `Map.getTile(...).getCost()`, а эвристику считает как
  манхэттенское расстояние × `world.roadTileCost` (1), поэтому она остаётся допустимой при стоимости
  дороги 1: менять эвристику не нужно.
- `Unit.distanceFor()` — единственное место, где считается пройденный путь за тик. Юнит хранит
  текущую клетку (`this.cell`, обновляется в `refreshCell()` после продвижения), а `UnitMap`
  (`WorldMap`) умеет `cellToPixels`/`pixelsToCell`.
- Задачи на постройку ставит только `DebugDirector` (этап 7 заменит его планировщиком); именно он
  размещает здание и добавляет задачу в `ConstructionQueue`. Другой точки постановки задач в домене
  нет.
- `BuildingDefinition` — фабрика параметров из конфига (`createDefinition`/`definitionFor`), значит
  новый признак «пропускает движение» добавляется туда же, как `requiresDeposit`/`isEnergySource`.
- `SceneRenderer` рисует здания через `add.rectangle` с одним `defaultColor`; в `SceneLike` нет
  `add.graphics`, хотя стаб уже есть в `tests/helpers/scene.ts`.
- Отладочная отрисовка пути из прототипа удалена; путь сейчас нигде не визуализируется.

## Goals / Non-Goals

**Goals:**

- Развести «занято» и «проходимо» на уровне клетки, карты и A*.
- Построить дорогу тем же путём, что и любое здание: задача в очереди → доставка камня → активация.
- Сделать скорость юнита функцией клетки, которую он проходит, без второй системы таймеров.
- Проложить подъезд к площадке детерминированно и без оптимизации сети.
- Показать дорогу и её влияние на путь в отладочном слое.

**Non-Goals:**

- Поиск «правильной» сети дорог, перекладка дорог, их снос — этапы 7–8.
- Влияние дорог на ЛЭП/энергию и что-либо из этапа 6.
- Связанность дорог как графа для планировщика: подъезд — это BFS по свободным клеткам, а не
  дорожный граф.

## Decisions

### 1. Проходимость — отдельный признак клетки, производный от занятости

`Tile` получает `passable: boolean` (по умолчанию `true`) с `isPassable()`/`setPassable()`.
`Tile.occupy()` теперь ставит и `occupied = true`, и `passable = false` — это сохраняет нынешнее
поведение для месторождений и тестового `WorldMap.occupy()`. Дорога — исключение: её
`WorldMap.attachBuilding` сразу открывает клетку (`occupied = true`, `passable = true`), поэтому
запланированная дорога не перекрывает движение. `PathFinder.isWalkable()` переключается с
`map.isFree()` на `map.isPassable()`, и в `PathMap` появляется `isPassable`.

**Почему `occupy()` гасит проходимость:** иначе «по умолчанию проходимо» сделало бы проходимыми все
здания и месторождения разом. Опт-ин дороги — единственное исключение и потому явный вызов.

**Почему дорога проходима уже на площадке:** цепочка запланированных дорог идёт от базы до новой
площадки; будь она непроходимой, грузовик не смог бы провезти камень на её собственные клетки и
стройка встала бы (П2, П6). Скорость и стоимость клетки при этом появляются только при активации —
иначе «быстрее» получалось бы до постройки.

**Почему не «сделать дорогу не занимающей клетку»:** тогда на дорогу можно поставить здание и
вторую дорогу, рушится П2 и правило размещения из `buildings`.

**Почему не отдельный `Tile.kind`:** для одного флага это лишний тип и ветвления в рендере; признак
проходимости понадобится и позже (ЛЭП — та же категория «занято, но проходимо»).

### 2. Дорога ускоряет движение при активации, а не при планировании

`WorldMap.applyBuildingPassage(building)` проставляет каждой клетке footprint `setCost(world.roadTileCost)` и `setSpeedMultiplier(world.roadSpeedMultiplier)` и явно `setPassable(true)` (страховка на случай, если клетку заняло что-то ещё до этого), но только для определения с `isPassable()`; для прочих — no-op. Вызывается из `GameWorld.completeTask()` после `task.complete()`.

**Почему так:** пока дорога — стройплощадка, юниты не должны получать ускорение, иначе «быстрее» получается до постройки. Заодно одна точка входа для этапа 6.

**Альтернатива:** проставлять стоимость и множитель при `addBuilding`. Отклонено: нарушает «дорога ускоряет, когда построена» и ломает смысл задачи.

**Альтернатива:** считать проходимость и скорость в `WorldMap.isPassable()` по типу и состоянию здания на клетке. Отклонено: геттер начинает зависеть от состояния и пересчитывать его на каждом шаге A*; флаг на клетке дёшев и проверяется тестом.

### 3. Скорость: множитель клетки, на которой юнит стоит в начале тика

`UnitMap` получает `getTravelMultiplier(x, y)`, `WorldMap` отдаёт `Tile.getSpeedMultiplier()`.
`Unit.distanceFor(elapsedMs)` умножает базовую скорость на множитель текущей клетки (`this.cell`).
Клетка обновляется в `refreshCell()` после продвижения, как и сейчас.

**Почему текущая клетка, а не цель шага:** решение детерминировано, не зависит от того, как далеко
юнит прошёл за тик, и не требует дробления тика по клеткам. Граница «выехал с дороги» описана в спеке:
следующий тик идёт с базовой скоростью.

**Почему не «делить delta на стоимость шага»:** стоимость — свойство A*, а не времени; смешивание
сделало бы ускорение функцией выбранного маршрута, а не клетки.

**Альтернатива:** множитель следующей клетки. Даёт «телепорт-ускорение» на подъезде к дороге; хуже
читается в отладке.

### 4. A* ничего не знает о дороге

Стоимость шага берётся из `Tile.getCost()` (уже так), а `WorldMap.applyBuildingPassage` выставляет
`roadTileCost`. В `PathFinder` меняется ровно одна строка — источник проходимости.

**Почему:** правило «дорога дешевле» уже описано в `pathfinding` и покрыто тестом на `setCost`;
менять алгоритм незачем.

### 5. Подъезд: BFS по свободным клеткам до ближайшего здания, без графа дорог

Новый доменный модуль `src/construction/RoadPlanner.ts`:

- `plan(map, queue, building)` — точка входа; для дороги и для здания без свободного соседа — no-op.
- `findRoadCells(map, target)` — BFS по 4 соседям по свободным клеткам от ближайшей к `target`
  свободной клетки; цель BFS — клетка, у которой есть сосед с **активным** зданием (дорога или любое
  другое). Возвращает клетки кратчайшего такого пути (свободные, ещё не занятые дорогой).
- `enqueueCells(...)` — на каждую клетку создаёт `Building("road", ...)` в состоянии `planned`,
  кладёт его на карту и ставит `ConstructionTask.forBuild`.

**Почему BFS, а не A\*:** ищется не «стоимость прохода», а «кратчайшая цепочка свободных клеток до
сети»; BFS на равных весах даёт детерминированный результат по фиксированному порядку соседей и не
требует эвристики. A\* функционально то же самое, но здесь нечего взвешивать — оптимизация стоимости
сети относится к этапу 7.

**Почему не прокладывать от базы всегда:** П5 говорит «от ближайшей дороги/здания»; старт от сети
даёт короткие подъезды к уже освоенным участкам.

**Почему без оптимизации:** STEPS 4.5 прямо ограничивает — «простой поиск пути …, без оптимизации
сети (уточняется на этапе 7)».

### 6. Точка инициирования подъезда — `DebugDirector`

`DebugDirector.place()` после постановки задачи на здание вызывает `RoadPlanner.plan(...)`. Отдельный
вызов в `GameWorld` (`planRoadTo(building)`) нужен, чтобы этап 7 подставил планировщик, не теребя
директор.

**Почему не в `GameWorld.update()`:** подъезд — следствие решения строить, а не глобальный тик; без
планировщика единственный, кто принимает это решение, — директор.

**Альтернатива:** планировать подъезд в `ConstructionQueue.add`. Отклонено: очередь знает только
порядок, ей не место искать путь и создавать здания — это раздувает её контракт.

### 7. Порядок «сначала дорога, потом дом» не гарантируется кворумом очереди

Задачи на дорогу идут с приоритетом дороги из конфига (4), поэтому при 4 строителях дорожные участки
начнут строиться раньше многих других задач, но здание не ждёт дорогу: если путь к дороге не найден
или места нет, задача на здание остаётся в очереди (П6).

**Почему:** жёсткая зависимость «здание не строится без дороги» превратила бы отладочный директор в
второй планировщик и заблокировала этап при отсутствии места.

### 8. Отрисовка: цвет дороги в конфиге, отладочный путь — отдельным объектом

- `gameConfig.scene.buildings.roadColor` — цвет дороги; `SceneRenderer.drawBuilding` выбирает цвет по
  `building.getType()`, подпись остаётся общей (`тип hp/maxHp`), поэтому прочность видна.
- `SceneLike` получает `graphics()`, `SceneRenderer` — `drawPathTrace(trace)`/`showPath()`: ломаная по
  клеткам пути, участки по дороге рисуются вторым цветом (`scene.debug.pathColor` и
  `scene.debug.roadColor`).
- Источник пути для отладочного слоя — `GameWorld.getLastPath()`: `GameWorld` запоминает последний
  выданный юниту путь (`{ cells: Point[], roadFlags: boolean[] }`) в `dispatchPath`/`routeToTarget`
  через общий хелпер `recordPath(path)`.

**Почему `getLastPath()`, а не путь в юните:** юнит — доменная сущность движения; визуализация
«последнего решения маршрутизации» — свойство мира, её и отдаём сцене. Плюс не нужно хранить путь в
каждом юните ради отладки.

**Почему не отдельный `DebugRenderer`:** один объект `graphics` и две операции — не окупают класс
(правило проекта про ответственность, а не два вызова).

**Альтернатива:** рисовать путь по выбору юнита (как в старом прототипе). Отклонено: для проверки
влияния дорог нужно видеть маршрут только что отданного задания, а не выбранного юнита.

### 9. Конфиг

Новые значения (все — в `gameConfig.ts`):

| Ключ | Значение | Причина |
| --- | --- | --- |
| `buildings.priorities.road` | 4 | инфраструктура выше ЛЭП (3), ниже рудников (5) |
| `buildings.passable` | `["road"]` | признак «не блокирует движение» |
| `scene.buildings.roadColor` | `0x5c6bc0` | отличим от `defaultColor 0x78909c` |
| `scene.debug.pathColor` | `0xff7043` | отличим от `selectionColor 0x90ee90` |
| `scene.debug.roadColor` | `0xffffff` | участки пути по дороге |
| `scene.debug.strokeWidth` | 2 | толщина отладочной линии |

Тест уникальности цветов (`gameConfig.test.ts`) расширяется новыми цветами и проверяет, что
`roadColor ≠ defaultColor`, а `pathColor ≠ selectionColor`.

## Risks / Trade-offs

- **Множитель берётся по клетке в начале тика** → на границе дороги ускорение включается на тик позже.
  Митигация: это зафиксировано сценарием «Выход с дороги»; шаг тика мал относительно клетки.
- **BFS подъезда на 100 × 100 клетках** → до 10 000 посещений на одно здание. Митигация: подъезд
  считается только при постановке задачи, не каждый тик; BFS ограничивается границей карты и первым
  достижением сети.
- **Дорога занимает клетку, но проходима** → `WorldMap.isFree()` больше не равен «можно идти».
  Митигация: проходимость спрашивают только `PathFinder` и `Unit`; размещение зданий продолжает
  спрашивать `isFree()`, что покрыто отдельным сценарием.
- **Дорога до площадки строится дольше, чем сама площадка** → визуально «дом стоит без подъезда».
  Митигация: приоритет дороги выше ЛЭП и близок к рудникам; отсутствие дороги стройку не блокирует.
- **Отладочный слой рисует последний путь всех юнитов поверх карты** → шум при многих юнитах.
  Митигация: хранится только один последний путь; слой отключается удалением вызова в `refresh`.

## Migration Plan

Порядок безопасный, каждый шаг оставляет зелёные тесты:

1. Проходимость (клетка/карта/A*) — тесты `Tile`, `WorldMap`, `PathFinder`.
2. Признак дороги в определении и конфиге — тесты `BuildingRegistry`, `gameConfig`.
3. Активация дороги (`applyBuildingPassage`) в `GameWorld.completeTask`.
4. Скорость по клетке в `Unit` — тесты `Unit`, `Truck`.
5. `RoadPlanner` и вызов из `DebugDirector` — тесты `RoadPlanner`, `DebugDirector`, `GameWorld`.
6. Отрисовка и отладочный слой — тесты `SceneRenderer`, `Level`.
7. Интеграционный сценарий «рейс по дороге короче по времени» — `tests/integration`.

Откат: изменения локальны по файлам; `passable` по умолчанию `true`, а `roadColor`/отладочный слой не
влияют на домен, поэтому откат сводится к снятию вызовов `applyBuildingPassage` и `RoadPlanner.plan`.

## Open Questions

Нет. Вопросы «кто инициирует подъезд» и «что значит “дорога уже есть”» закрыты решениями 5–6 и
разделом П6: повторная задача не ставится для клетки с дорогой или уже запланированной дорогой.

## Таблица изменений

| Файл | Класс | Метод | Действие | Что меняется |
| --- | --- | --- | --- | --- |
| `src/config/gameConfig.ts` | `GameConfig` | `buildings.passable` | добавляется | список типов, не блокирующих движение: `["road"]` |
| `src/config/gameConfig.ts` | `GameConfig` | `buildings.priorities.road` | добавляется | приоритет дороги `4` |
| `src/config/gameConfig.ts` | `GameConfig` | `scene.buildings.roadColor` | добавляется | цвет дороги `0x5c6bc0` |
| `src/config/gameConfig.ts` | `GameConfig` | `scene.debug` | добавляется | `pathColor`, `roadColor`, `strokeWidth` |
| `src/world/Tile.ts` | `Tile` | `isPassable(): boolean` | добавляется | чтение флага проходимости |
| `src/world/Tile.ts` | `Tile` | `setPassable(value: boolean): void` | добавляется | запись флага |
| `src/world/Tile.ts` | `Tile` | `getSpeedMultiplier(): number` | добавляется | множитель скорости клетки (1 по умолчанию) |
| `src/world/Tile.ts` | `Tile` | `setSpeedMultiplier(value: number): void` | добавляется | множитель дороги `roadSpeedMultiplier` |
| `src/world/Tile.ts` | `Tile` | `occupy(): void` | изменяется | ставит `occupied = true` и `passable = false` |
| `src/world/WorldMap.ts` | `WorldMap.attachBuilding` | `attachBuilding(cell, building)` | изменяется | для проходимого здания сразу ставит `passable = true` (дорога идёт по площадке) |
| `src/world/Tile.ts` | `Tile` | `constructor(x: number, y: number)` | изменяется | инициализирует `passable = true`, `speedMultiplier = 1` |
| `src/world/WorldMap.ts` | `WorldMap` | `isPassable(x: number, y: number): boolean` | добавляется | в границах и клетка проходима |
| `src/world/WorldMap.ts` | `WorldMap` | `applyBuildingPassage(building: Building): void` | добавляется | для `isPassable`-определения открывает клетки, ставит `roadTileCost` и `roadSpeedMultiplier` |
| `src/buildings/BuildingDefinition.ts` | `BuildingDefinition` | `isPassable(): boolean` | добавляется | признак «пропускает движение» |
| `src/buildings/BuildingDefinition.ts` | `BuildingDefinitionParams` | `passable: boolean` | добавляется | вход фабрики |
| `src/buildings/BuildingDefinition.ts` | `createDefinition` | `createDefinition(params)` | изменяется | пробрасывает `passable` в геттер |
| `src/buildings/BuildingDefinition.ts` | `definitionFor` | `definitionFor(type, config)` | изменяется | читает `config.buildings.passable` |
| `src/pathfinding/PathFinder.ts` | `PathMap` | `isPassable(x: number, y: number): boolean` | добавляется | контракт проходимости |
| `src/pathfinding/PathFinder.ts` | `PathFinder` | `isWalkable(point: Point): boolean` | изменяется | `isPassable` вместо `isFree` |
| `src/units/Unit.ts` | `UnitMap` | `getTravelMultiplier(x: number, y: number): number` | добавляется | множитель скорости клетки |
| `src/units/Unit.ts` | `Unit` | `distanceFor(elapsedMs: number): number` | изменяется | умножает скорость на множитель текущей клетки |
| `src/units/Unit.ts` | `Unit` | `currentTravelMultiplier(): number` | добавляется | множитель скорости текущей клетки `this.cell` |
| `src/construction/RoadPlanner.ts` | `RoadPlanner` | `plan(map: RoadPlannerMap, queue: ConstructionQueue, building: Building): void` | добавляется | точка входа подъезда; дорога/нет соседа — no-op |
| `src/construction/RoadPlanner.ts` | `RoadPlanner` | `findRoadCells(map, target: Point): Point[]` | добавляется | BFS по свободным клеткам до сети |
| `src/construction/RoadPlanner.ts` | `RoadPlanner` | `isNetworkCell(map, point: Point): boolean` | добавляется | сосед с активным зданием |
| `src/construction/RoadPlanner.ts` | `RoadPlanner` | `enqueueCells(map, queue, cells: Point[]): void` | добавляется | создаёт planned-дорогу и задачу на каждую клетку |
| `src/construction/DebugDirector.ts` | `DebugDirector` | `place(type: BuildingType): void` | изменяется | после постановки задачи вызывает `RoadPlanner.plan` |
| `src/core/GameWorld.ts` | `GameWorld` | `completeTask(builder, task)` | изменяется | вызывает `map.applyBuildingPassage(task.getBuilding())` |
| `src/core/GameWorld.ts` | `GameWorld` | `recordPath(path: Point[]): void` | добавляется | запоминает последний путь и флаги дорог |
| `src/core/GameWorld.ts` | `GameWorld` | `getLastPath(): PathTrace \| null` | добавляется | снимок пути для отладочного слоя |
| `src/core/GameWorld.ts` | `GameWorld` | `dispatchPath(...)`, `routeToTarget(...)` | изменяется | вызывают `recordPath` |
| `src/scene/SceneRenderer.ts` | `ShapeFactories` | `graphics()` | добавляется | фабрика `Phaser.GameObjects.Graphics` |
| `src/scene/SceneRenderer.ts` | `SceneRenderer` | `drawBuilding(building: Building): void` | изменяется | цвет по типу (`roadColor`) |
| `src/scene/SceneRenderer.ts` | `SceneRenderer` | `showPath(trace: PathTrace): void` | добавляется | ломаная пути с подсветкой участков дороги |
| `src/scene/SceneRenderer.ts` | `SceneRenderer` | `clearPath(): void` | добавляется | уничтожает отладочную линию |
| `src/scene/SceneRenderer.ts` | `SceneRenderer` | `refresh(world: GameWorld): void` | изменяется | после юнитов обновляет отладочный путь |

## Таблица тестов

| Файл тестов | Тестовый метод | Что проверяет |
| --- | --- | --- |
| `tests/unit/world/Tile.test.ts` | `новая клетка проходима` | `isPassable()` по умолчанию `true`, множитель скорости 1 (П2, П4) |
| `tests/unit/world/Tile.test.ts` | `occupy делает клетку непроходимой` | `occupy()` гасит проходимость, `setPassable(true)` открывает (П2) |
| `tests/unit/world/Tile.test.ts` | `setPassable не снимает занятость` | занятость и проходимость независимы (П2) |
| `tests/unit/world/WorldMap.test.ts` | `isPassable на дороге` | клетка с открытой дорогой проходима, хотя `isFree` = false (П2) |
| `tests/unit/world/WorldMap.test.ts` | `applyBuildingPassage только для дороги` | у склада проходимость не меняется (П2) |
| `tests/unit/world/WorldMap.test.ts` | `дорога ставит стоимость и множитель` | `roadTileCost` и `roadSpeedMultiplier` на клетках (П3, П4) |
| `tests/unit/pathfinding/PathFinder.test.ts` | `путь через дорогу` | дорога проходима и дешевле (П2, П3) |
| `tests/unit/pathfinding/PathFinder.test.ts` | `здание не проходимо, дорога проходима` | различие занятости и проходимости в A* (П2) |
| `tests/unit/buildings/BuildingDefinition.test.ts` | `признак проходимости из конфига` | `isPassable()` у дороги `true`, у склада `false` (П1) |
| `tests/unit/buildings/BuildingRegistry.test.ts` | `параметры дороги` | 1 × 1, 1 камень, 100 HP, приоритет 4 (П1) |
| `tests/unit/config/gameConfig.test.ts` | `цвета дороги и отладки` | `roadColor ≠ defaultColor`, `pathColor ≠ selectionColor` (П7) |
| `tests/unit/units/Unit.test.ts` | `скорость на дороге` | на клетке дороги проходит втрое больше за тик (П4) |
| `tests/unit/units/Unit.test.ts` | `возврат к базовой скорости` | выход с дороги возвращает множитель 1 (П4) |
| `tests/unit/units/Truck.test.ts` | `рейс по дороге быстрее` | грузовик проходит дорожный участок втрое быстрее (П4) |
| `tests/unit/construction/RoadPlanner.test.ts` | `подъезд от ближайшей дороги` | BFS строит цепочку от существующей дороги (П5) |
| `tests/unit/construction/RoadPlanner.test.ts` | `подъезд от базы` | без дорог цепочка идёт от здания базы (П5) |
| `tests/unit/construction/RoadPlanner.test.ts` | `клетка уже дорога` | задача на существующую дорогу не ставится (П6) |
| `tests/unit/construction/RoadPlanner.test.ts` | `нет свободного пути` | пустой список, стройка здания не отменяется (П6) |
| `tests/unit/construction/RoadPlanner.test.ts` | `дорога не прокладывает подъезд к дороге` | для типа «дорога» `plan` — no-op (П6) |
| `tests/unit/construction/DebugDirector.test.ts` | `директор планирует подъезд` | при постановке склада появляются задачи на дорогу (П5) |
| `tests/unit/core/GameWorld.test.ts` | `активация дороги включает стоимость и скорость` | после завершения задачи проходимость сохраняется, появляется множитель скорости (П2, П4) |
| `tests/unit/core/GameWorld.test.ts` | `последний путь запомнен` | `getLastPath()` возвращает клетки и флаги дорог (П7) |
| `tests/unit/scene/SceneRenderer.test.ts` | `дорога своим цветом` | `add.rectangle` получает `roadColor` (П7) |
| `tests/unit/scene/SceneRenderer.test.ts` | `подпись прочности дороги` | подпись `road hp/maxHp` (П1, П7) |
| `tests/unit/scene/SceneRenderer.test.ts` | `отладочный путь с участком дороги` | вторая обводка рисуется для клеток дороги (П7) |
| `tests/unit/scene/SceneRenderer.test.ts` | `путь без дорог` | обводка дорожных участков не рисуется (П7) |
| `tests/integration/RoadRoute.test.ts` | `стройка дороги и рейс по ней` | дорога строится строителем, рейс по ней короче по времени (П1, П3, П4) |

## Таблица API

| Класс | Метод | Поведение | Ошибки | Побочные эффекты |
| --- | --- | --- | --- | --- |
| `Tile` | `isPassable(): boolean` | отдаёт флаг проходимости | — | — |
| `Tile` | `setPassable(value: boolean): void` | задаёт флаг, занятость не трогает | — | меняет решения `PathFinder` |
| `Tile` | `getSpeedMultiplier(): number` | множитель скорости клетки | — | — |
| `Tile` | `setSpeedMultiplier(value: number): void` | задаёт множитель | — | меняет скорость юнита на клетке |
| `WorldMap` | `isPassable(x, y): boolean` | `false` вне границ и на непроходимой клетке | — | — |
| `WorldMap` | `applyBuildingPassage(building): void` | открывает клетки и ставит стоимость/множитель для `isPassable`-определения | — | меняет `Tile` footprint; для прочих типов — no-op |
| `BuildingDefinition` | `isPassable(): boolean` | признак «не блокирует движение» | — | — |
| `PathFinder` | `isWalkable(point): boolean` | в границах и проходимо | — | — |
| `Unit` | `currentTravelMultiplier(): number` | множитель скорости текущей клетки | — | — |
| `UnitMap` | `getTravelMultiplier(x, y): number` | множитель клетки для юнита | — | — |
| `RoadPlanner` | `plan(map, queue, building): void` | ставит задачи на дорогу до площадки | не бросает: отсутствие пути — no-op | создаёт `Building("road", "planned")` и `ConstructionTask` в очереди |
| `RoadPlanner` | `findRoadCells(map, target): Point[]` | свободные клетки кратчайшей цепочки до сети | не бросает: `[]` без пути | — |
| `GameWorld` | `getLastPath(): PathTrace \| null` | последний выданный путь с флагами дорог | — | — |
| `SceneRenderer` | `showPath(trace): void` | рисует ломаную и участки дороги | — | создаёт `Graphics` |
| `SceneRenderer` | `clearPath(): void` | уничтожает отладочную линию | безопасно при `null` | — |
