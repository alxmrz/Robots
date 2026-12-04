# Design: карта и ресурсы (этап 1)

## Context

См. `proposal.md` — Why.

Текущее состояние, влияющее на подход:

- Есть `src/config/gameConfig.js` (группы `world`, `economy`, `clock`), `src/core/GameClock.js`,
  `src/core/Random.js` (mulberry32) и `src/economy/ResourceType.js`.
- `src/Level.js` — старый прототип: сетка 25 px, один `Builder`, три `Wall`, A* на Phaser
  physics-запросах, выбор билдера, отладочная линия пути. Запускается из `useGame`.
- `src/libs/PriorityQueue.js` — массив с `sort()` на каждой вставке. Для A* на 100 × 100
  пригоден, но порядок равных приоритетов зависит от реализации `sort`.
- `src/Point.js` — простая пара координат с геттерами/сеттерами; используется прототипом.
- Тесты — Jest 27 + jsdom, порог покрытия 100 %. Стабы Phaser-сцены —
  `tests/helpers/scene.js`; доменные тесты пишутся без Phaser.
- Правила проекта: клиент читает только геттерами, пишет сеттерами/командами; в методе не
  больше одной точки ветвления; все игровые числа — в `gameConfig.js`.
- `STEPS.md` требует: центр 12 × 12 свободен, по 5 месторождений каждого ресурса по 600,
  A* по 4 соседям со стоимостью 3, камера с bounds/зумом, клик в Vue-карточку, пауза/скорость.
- Пользователь подтвердил: месторождение — ромб радиуса 1 (5 клеток); старый прототип можно
  удалять, если он противоречит `DESIGN-DOC.md`, а полезные части переносить.

## Goals / Non-Goals

**Goals:**

- Доменная модель карты без Phaser: границы, занятость, координаты, месторождения, стартовая
  зона. Тестируется в обычном Jest.
- Детерминированная генерация, встроенная в модель карты, а не в сцену.
- A* как доменный модуль с явным результатом и стоимостью; корректная бинарная куча.
- Тонкая Phaser-сцена: карта, месторождения, камера, клик, клавиши паузы/скорости. Никакой
  игровой логики в сцене.
- Полное удаление старого прототипа и его тестов как противоречащих целевой структуре.

**Non-Goals:**

- Дороги как объекты, здания, юниты, стройка, логистика, энергия, производство, ИИ, режим
  бога (этапы 2–8).
- Отрисовка стартовой зоны, debug-слои, миникарта, спрайтовая графика.
- Переработка `GameClock`/`Random`/`ResourceType`: используются как есть.
- Мобильные жесты, тач-управление, сохранения.

## Decisions

### 1. `world-map` — `Tile` + `WorldMap`, доступ только через методы

`Tile` — одна клетка: координаты, флаг занятости, стоимость прохода, ссылка на месторождение.
`WorldMap` — двумерный массив `Tile` и список месторождений.

Почему `Tile`, а не голые массивы флагов: занятость, стоимость и месторождение меняются
вместе (дорога меняет стоимость, месторождение занимает клетку), и это одна ответственность.
Почему двумерный массив, а не `Map` по ключу `"x,y"`: карта фиксированная, O(1) доступ без
сериализации ключей; плотность 100 % — `Map` не даёт выигрыша.

Клиент (сцена, A*, генератор, тесты) читает `tile.isOccupied()`, `tile.getCost()`,
`tile.getDeposit()`, `map.isInBounds()`, `map.getTile()` и не трогает поля.

Стоимость клетки хранится в самой клетке (`getCost()`/`setCost()`), а не передаётся в
`PathFinder` снаружи: на этапе 4 дорога просто выставит клетке стоимость из конфига, а A*
останется без изменений. Дублировать источник стоимости в поиске и в карте не нужно.

**Альтернатива:** `Map<string, Tile>`. Отклонена: ключ-строка на каждое обращение и лишняя
сериализация в горячем цикле A*.

**Альтернатива:** cost provider в `PathFinder`. Отклонена: ещё один интерфейс ради того, что
уже есть у клетки; конфиг дороги всё равно сведётся к `tile.setCost()`.

### 2. `resource-deposits` — `Deposit` владеет запасом и клетками, `take()` возвращает добытое

Состояние: тип ресурса, начальный запас, текущий запас, клетки (`Point[]`).
`take(amount)` урезает запрос по остатку, уменьшает запас и возвращает **фактически добытое**.
`getInfo()` отдаёт плоский снимок `{ resourceType, amount, initialAmount, depleted }` без
клеток и ссылок на карту.

Зачем возвращать добытое: на этапе 2 рудник должен положить на склад ровно столько, сколько
реально было в месторождении; иначе при остатке 3 и запросе 10 на склад уедет 10.

Ограничения снизу (`amount <= 0`) отсекаются до арифметики, поэтому запас не растёт и не
уходит в минус. Это одна точка ветвления в `take()`, остальное — `Math.min`.

**Альтернатива:** `take()` без результата и отдельный `getAmount()` после. Отклонена: два
вызова и риск прочитать запас до/после в другом порядке.

**Альтернатива:** месторождение хранит запас по клеткам. Отклонена: в MVP добыча списывается
с месторождения целиком, рудник стоит на одной из его клеток; дробление запаса не нужно.

### 3. `world-generation` — генератор заполняет переданную карту и использует `Random`

`MapGenerator` получает `WorldMap` и `Random` в конструкторе; `generate()` заполняет карту и
возвращает её. Сцена создаёт `new MapGenerator(new WorldMap(), new Random(seed)).generate()`.
Генератор не создаёт карту сам, чтобы тесты могли подставить карту с уменьшенными размерами
или уже занятыми клетками.

Форма месторождения — ромб радиуса 1: центр `(cx, cy)` и четыре ортогональных соседа, всего
5 клеток. Ромб согласован с временной графикой «круг/ромб» и с будущим рудником 1 × 1.
Радиус и размер стартовой зоны — в конфиге.

Алгоритм размещения одного месторождения:

1. Случайный кандидат-центр в диапазоне, где ромб целиком в границах карты.
2. Отбраковка, если хоть одна клетка ромба занята или попадает в стартовую зону.
3. Ограниченное число попыток; если все неудачны — детерминированный обход клеток построчно
   и первое подходящее место.

Детерминированный fallback нужен, чтобы генерация не зависела от «повезло/не повезло» на
плотной карте и всегда завершалась при наличии места. При равном seed порядок попыток и
fallback-обхода одинаков, поэтому результат одинаков.

Порядок ресурсов фиксирован (`STONE`, `IRON_ORE`, `COPPER_ORE`, `URANIUM_ORE`) — от него
зависит карта, поэтому он берётся из конфига (`minableResources`), а не из перебора ключей
объекта.

**Альтернатива:** генерировать карту внутри `WorldMap`. Отклонена: карта — состояние, а
генерация — алгоритм; разделение позволяет тестировать занятость без генерации.

**Альтернатива:** чисто случайные попытки без fallback. Отклонена: возможен бесконечный цикл
или недетерминированное число вызовов RNG.

### 4. `pathfinding` — A* с бинарной кучей, результат `{ path, cost } | null`

`PathFinder.findPath(from, to)`:

- вне границ, старт или цель непроходимы → `null`;
- старт совпадает с целью → `{ path: [from], cost: 0 }`;
- иначе A* по 4 соседям, эвристика — манхэттенское расстояние × минимальная стоимость клетки;
- стоимость шага — `tile.getCost()` клетки, в которую входим;
- при равном `f` узлы разбираются в порядке добавления (стабильная куча), поэтому путь
  воспроизводим;
- цель недостижима → `null`.

Эвристика умножается на минимальную стоимость (1, цена дороги), чтобы оставаться
допустимой при разных стоимостях: при цене 3 без множителя A* переоценивал бы и мог вернуть
неоптимальный путь.

`PriorityQueue` переписывается на бинарную кучу с полем `seq` для стабильности. Публичный
контракт `add(item, priority)` / `shift()` сохраняется, добавляются `size()`, `isEmpty()`,
`peek()`. Старый `sort()` удаляется.

**Альтернатива:** оставить `sort()`-очередь. Отклонена: `O(n log n)` на вставку, порядок
равных приоритетов не гарантирован, а от него зависит воспроизводимость пути.

**Альтернатива:** Dijkstra без эвристики. Отклонена: на 100 × 100 разница невелика, но A*
пригодится на этапе 9 при 50+ юнитах, а цена реализации та же.

### 5. `game-runtime` — сцена разбита на `Level`, `SceneRenderer`, `CameraController`

- `SceneRenderer` знает, как рисовать сетку и месторождения (`add.grid`, `add.circle`,
  `add.text`). Сцена не занимается геометрией подписей.
- `CameraController` держит камеру в bounds, меняет зум в пределах из конфига и панорамирует
  на смещение. Сцена не пишет `camera.scrollX` напрямую.
- `Level` — оркестратор: создаёт карту через `MapGenerator`, рендерер и контроллер камеры,
  подписывается на ввод, тикает `GameClock` в `update()`, публикует состояние наружу.
- Клик: пиксели → клетка через `WorldMap.pixelsToCell()`, затем `getDepositAt()`. Выбор
  хранится как `Deposit`; наружу уходит `getInfo()`.
- Клавиши: `SPACE` — пауза/возобновление, `1`/`2`/`4` — скорость, стрелки — панорамирование,
  колесо — зум. Скорость 0 доступна только программно (в конфиге), с клавиатуры не выставляется:
  пауза уже покрывает «время стоит».

Почему отдельный `CameraController`, а не методы сцены: bounds и пределы зума — это
повторяемая логика с ветками, её проще покрыть тестами на стабе камеры, а `Level` оставить
односценарным.

Почему выбор — `Deposit`, а не `Tile`: на этапе 1 осматривать можно только месторождение;
клетка без месторождения сбрасывает выбор. Здания на этапе 2 добавят второй тип выбора, и
`Selection` будет расширен, а не переделан.

**Альтернатива:** оставить всё в `Level`, как в прототипе. Отклонена: сцена превращается в
600-строчный класс с физикой, рендером, вводом и A*, что уже показал старый `Level.js`.

### 6. Перенос `Point` и удаление прототипа

`src/Point.js` переносится в `src/core/Point.js` (доменный примитив, не Phaser). Импорты
обновляются. В `Point` добавляется `equals(other)` — сравнение клеток без `JSON.stringify`,
которое использовал старый `Level`.

Удаляются: `src/Level.js`, `src/Builder.js`, `src/Destination.js`, `src/Wall.js`, `src/Gate.js`,
`src/Tower.js`, `src/RobotFactory.js`, `src/ObjectFactory.js` и их тесты
(`tests/unit/{Builder,Destination,Gate,Tower,Wall,RobotFactory,ObjectFactory,Level,Level.behavior}.test.js`,
`tests/integration/Pathfinding.test.js`). Эти классы относятся к прототипу и прямо противоречат
целевой структуре из раздела 2 `STEPS.md` (здания — `buildings/`, юниты — `units/`, сцена —
`scene/`).

**Альтернатива:** оставить файлы «на потом». Отклонена: решение пользователя — удалять
противоречащее дизайну; мёртвый код и его тесты мешают покрытию и поиску.

### 7. Vue-слой: два обработчика состояния

`useGame` создаёт `scene/Level`, подписывается на два независимых потока:

- `setSelectionChangeHandler(handler)` → `selectionInfo` (снимок месторождения или `null`);
- `setSimulationChangeHandler(handler)` → `simulation` (`{ paused, speed }`).

Два обработчика, а не один «мешок» состояния: выбор меняется по клику, симуляция — по
клавишам; Vue-карточка и индикатор паузы обновляются независимо и не перерисовывают друг
друга. Оба используют существующий паттерн «сцена отдаёт плоские данные, Vue не проксирует
Phaser-объекты».

`Game.vue` показывает карточку месторождения (тип, остаток, исчерпано) и строку
`Пауза` / `Скорость ×N`.

### 8. Новые числа — в `gameConfig`

Добавляются:

| Группа | Ключ | Значение | Зачем |
| --- | --- | --- | --- |
| `world` | `seed` | `1` | стартовая карта воспроизводима |
| `world` | `startZoneSizeTiles` | `12` | стартовая база 12 × 12 |
| `world` | `depositShapeRadius` | `1` | ромб из 5 клеток |
| `world` | `depositPlacementAttempts` | `200` | попытки случайного размещения до fallback |
| `economy` | `minableResources` | `[stone, iron_ore, copper_ore, uranium_ore]` | порядок генерации и состав месторождений |
| `camera` | `minZoom` | `0.25` | предел отдаления |
| `camera` | `maxZoom` | `2` | предел приближения |
| `camera` | `zoomStep` | `0.1` | шаг колеса |
| `camera` | `panSpeedPxPerSecond` | `600` | скорость панорамирования стрелками |

Существующие `defaultTileCost: 3` и `roadTileCost: 1` используются клеткой и A*.

## Диаграммы

```mermaid
%%{init: {'flowchart': {'curve': 'step'}}}%%
flowchart LR
    A[Level.create] --> B[WorldMap]
    B --> C[MapGenerator]
    C --> D[Random]
    C --> E[Deposit]
    E --> B
    A --> F[SceneRenderer]
    F --> B
    A --> G[CameraController]
    A --> H[GameClock]
    A --> I[PathFinder]
    I --> B
```

```mermaid
classDiagram
    class WorldMap {
        +isInBounds(x, y) bool
        +getTile(x, y) Tile
        +isFree(x, y) bool
        +occupy(x, y) bool
        +cellToPixels(x, y) Point
        +pixelsToCell(px, py) Point
        +addDeposit(deposit) void
        +getDeposits() Deposit[]
        +getDepositAt(x, y) Deposit
        +isStartZone(x, y) bool
    }
    class Tile {
        +isOccupied() bool
        +occupy() void
        +getCost() number
        +setCost(cost) void
        +getDeposit() Deposit
        +setDeposit(deposit) void
    }
    class Deposit {
        +getResourceType() string
        +getAmount() number
        +take(amount) number
        +isEmpty() bool
        +containsCell(point) bool
        +getInfo() object
    }
    WorldMap "1" *-- "10000" Tile
    WorldMap "1" o-- "*" Deposit
    Tile "0..1" --> "1" Deposit
```

## Таблица изменений

| Файл | Класс / модуль | Метод | Действие | Что меняется |
| --- | --- | --- | --- | --- |
| `src/core/Point.js` | `Point` | `equals(other)` | добавляется | Сравнение координат без `JSON.stringify` |
| `src/Point.js` | — | — | удаляется | Перенесён в `core/Point.js` |
| `src/world/Tile.js` | `Tile` | `constructor(x, y)` | добавляется | Координаты, `occupied = false`, стоимость из конфига, `deposit = null` |
| `src/world/Tile.js` | `Tile` | `getX()`, `getY()` | добавляется | Координаты клетки |
| `src/world/Tile.js` | `Tile` | `isOccupied()`, `occupy()` | добавляется | Флаг занятости; повторная пометка идемпотентна |
| `src/world/Tile.js` | `Tile` | `getCost()`, `setCost(cost)` | добавляется | Стоимость прохода |
| `src/world/Tile.js` | `Tile` | `getDeposit()`, `setDeposit(deposit)`, `hasDeposit()` | добавляется | Ссылка на месторождение |
| `src/world/Deposit.js` | `Deposit` | `constructor(resourceType, amount, cells)` | добавляется | Тип, начальный и текущий запас, клетки |
| `src/world/Deposit.js` | `Deposit` | `getResourceType()`, `getAmount()`, `getInitialAmount()` | добавляется | Геттеры |
| `src/world/Deposit.js` | `Deposit` | `take(amount)` | добавляется | Возвращает фактически добытое, запас не ниже нуля |
| `src/world/Deposit.js` | `Deposit` | `isEmpty()` | добавляется | `amount === 0` |
| `src/world/Deposit.js` | `Deposit` | `containsCell(point)` | добавляется | Принадлежность клетки месторождению |
| `src/world/Deposit.js` | `Deposit` | `getCells()`, `getInfo()` | добавляется | Клетки и плоский снимок для UI |
| `src/world/WorldMap.js` | `WorldMap` | `constructor()` | добавляется | Сетка из конфига, список месторождений, стартовая зона |
| `src/world/WorldMap.js` | `WorldMap` | `getWidthTiles()`, `getHeightTiles()`, `getWidthPx()`, `getHeightPx()` | добавляется | Размеры |
| `src/world/WorldMap.js` | `WorldMap` | `isInBounds(x, y)` | добавляется | Границы |
| `src/world/WorldMap.js` | `WorldMap` | `getTile(x, y)` | добавляется | Клетка или `null` за границей |
| `src/world/WorldMap.js` | `WorldMap` | `isFree(x, y)` | добавляется | Свободна ли клетка |
| `src/world/WorldMap.js` | `WorldMap` | `occupy(x, y)` | добавляется | Помечает свободную клетку, возвращает успех |
| `src/world/WorldMap.js` | `WorldMap` | `cellToPixels(x, y)` | добавляется | Центр клетки в пикселях |
| `src/world/WorldMap.js` | `WorldMap` | `pixelsToCell(px, py)` | добавляется | Клетка по пикселям |
| `src/world/WorldMap.js` | `WorldMap` | `addDeposit(deposit)` | добавляется | Регистрирует месторождение и занимает его клетки |
| `src/world/WorldMap.js` | `WorldMap` | `getDeposits()`, `getDepositAt(x, y)` | добавляется | Список и поиск по клетке |
| `src/world/WorldMap.js` | `WorldMap` | `isStartZone(x, y)`, `getStartZoneBounds()` | добавляется | Стартовая зона |
| `src/world/MapGenerator.js` | `MapGenerator` | `constructor(map, random)` | добавляется | Карта и RNG |
| `src/world/MapGenerator.js` | `MapGenerator` | `generate()` | добавляется | Заполняет карту, возвращает её |
| `src/world/MapGenerator.js` | `MapGenerator` | `placeDeposits(resourceType)` | добавляется | 5 месторождений одного ресурса |
| `src/world/MapGenerator.js` | `MapGenerator` | `findPlacement()` | добавляется | Случайные попытки и детерминированный fallback |
| `src/world/MapGenerator.js` | `MapGenerator` | `buildDiamond(x, y)` | добавляется | 5 клеток ромба |
| `src/world/MapGenerator.js` | `MapGenerator` | `isPlacementFree(cells)` | добавляется | Проверка границ, занятости и стартовой зоны |
| `src/world/MapGenerator.js` | `MapGenerator` | `createDeposit(resourceType, cells)` | добавляется | Создаёт и добавляет месторождение |
| `src/pathfinding/PathFinder.js` | `PathFinder` | `constructor(map)` | добавляется | Карта |
| `src/pathfinding/PathFinder.js` | `PathFinder` | `findPath(from, to)` | добавляется | `{ path, cost }` или `null` |
| `src/pathfinding/PathFinder.js` | `PathFinder` | `isWalkable(point)` | добавляется | Границы и занятость |
| `src/pathfinding/PathFinder.js` | `PathFinder` | `neighbors(point)` | добавляется | 4 ортогональных соседа |
| `src/pathfinding/PathFinder.js` | `PathFinder` | `heuristic(point, goal)` | добавляется | Манхэттен × минимальная стоимость |
| `src/pathfinding/PathFinder.js` | `PathFinder` | `reconstruct(parents, current)` | добавляется | Путь и стоимость |
| `src/libs/PriorityQueue.js` | `PriorityQueue` | `add(item, priority)` | изменяется | Бинарная куча, стабильный порядок по `seq` |
| `src/libs/PriorityQueue.js` | `PriorityQueue` | `shift()` | изменяется | Извлечение корня кучи |
| `src/libs/PriorityQueue.js` | `PriorityQueue` | `size()`, `isEmpty()`, `peek()` | добавляется | Наблюдение за очередью |
| `src/scene/SceneRenderer.js` | `SceneRenderer` | `constructor(scene, map)` | добавляется | Сцена-адаптер и карта |
| `src/scene/SceneRenderer.js` | `SceneRenderer` | `render()` | добавляется | Сетка и все месторождения |
| `src/scene/SceneRenderer.js` | `SceneRenderer` | `drawGrid()` | добавляется | `add.grid` по размерам карты |
| `src/scene/SceneRenderer.js` | `SceneRenderer` | `drawDeposit(deposit)` | добавляется | Круг/ромб + подпись типа и остатка |
| `src/scene/CameraController.js` | `CameraController` | `constructor(camera)` | добавляется | Камера Phaser |
| `src/scene/CameraController.js` | `CameraController` | `setBounds(widthPx, heightPx)` | добавляется | Ограничивает обзор картой |
| `src/scene/CameraController.js` | `CameraController` | `zoomIn()`, `zoomOut()` | добавляется | Зум в пределах конфига |
| `src/scene/CameraController.js` | `CameraController` | `panBy(dx, dy)` | добавляется | Смещение камеры |
| `src/scene/Level.js` | `Level` | `constructor()` | добавляется | Карта, часы, рендерер, контроллер камеры |
| `src/scene/Level.js` | `Level` | `create()` | добавляется | Генерация мира, рендер, ввод |
| `src/scene/Level.js` | `Level` | `update(time, delta)` | добавляется | Тик часов и панорамирование |
| `src/scene/Level.js` | `Level` | `handlePointerDown(pointer)` | добавляется | Выбор месторождения или сброс |
| `src/scene/Level.js` | `Level` | `handleWheel(pointer, objects, dx, dy)` | добавляется | Зум |
| `src/scene/Level.js` | `Level` | `togglePause()`, `setSpeed(speed)` | добавляется | Управление часами |
| `src/scene/Level.js` | `Level` | `handleKeyDown(event)` | добавляется | `SPACE`, `1`, `2`, `4` |
| `src/scene/Level.js` | `Level` | `setSelectionChangeHandler(handler)` | добавляется | Колбэк выбора |
| `src/scene/Level.js` | `Level` | `getSelectionInfo()` | добавляется | Снимок выбранного месторождения |
| `src/scene/Level.js` | `Level` | `setSimulationChangeHandler(handler)` | добавляется | Колбэк паузы/скорости |
| `src/scene/Level.js` | `Level` | `getSimulationInfo()` | добавляется | `{ paused, speed }` |
| `src/scene/Level.js` | `Level` | `handleShutdown()` | добавляется | Сброс ссылок на коллбэки |
| `src/Level.js` | `Level` | — | удаляется | Заменён `scene/Level` |
| `src/Builder.js`, `src/Destination.js`, `src/Wall.js`, `src/Gate.js`, `src/Tower.js`, `src/RobotFactory.js`, `src/ObjectFactory.js` | — | — | удаляется | Старый прототип, противоречит целевой структуре |
| `src/components/composables/useGame.js` | `useGame` | — | изменяется | Создаёт `scene/Level`, два обработчика, refs выбора и симуляции |
| `src/components/Game.vue` | `Game` | — | изменяется | Карточка месторождения и индикатор паузы/скорости |
| `src/config/gameConfig.js` | `gameConfig` | — | изменяется | Ключи из раздела 8 |
| `tests/helpers/scene.js` | — | — | изменяется | Стабы камеры, `add.circle`, `add.text`, `input.keyboard.on`, `input.on('wheel')` |
| `tests/unit/core/Point.test.js` | — | — | изменяется | Новый путь импорта, тест `equals` |
| `tests/unit/libs/PriorityQueue.test.js` | — | — | изменяется | Куча, стабильность, `peek`/`size`/`isEmpty` |
| `tests/unit/world/*.test.js`, `tests/unit/pathfinding/*.test.js`, `tests/unit/scene/*.test.js`, `tests/integration/WorldPath.test.js` | — | — | добавляется | См. таблицу тестов |
| `tests/unit/{Builder,Destination,Gate,Tower,Wall,RobotFactory,ObjectFactory,Level,Level.behavior}.test.js`, `tests/integration/Pathfinding.test.js` | — | — | удаляется | Тесты удалённого прототипа |
| `STEPS.md` | — | — | изменяется | Чек-лист этапа 1 |
| `AGENTS.md` | — | — | изменяется | Раздел 4: `world/`, `pathfinding/`, `scene/`, `Point` в `core/` |
| `DESIGN-DOC.md` | — | — | изменяется | Раздел 15 «Текущее состояние кода» |

## Таблица API

| Модуль | Метод | Сигнатура | Возвращает | Ошибки / побочные эффекты |
| --- | --- | --- | --- | --- |
| `Point` | `getX` | `getX(): number` | координата | — |
| `Point` | `getY` | `getY(): number` | координата | — |
| `Point` | `setX` | `setX(x: number): void` | — | Мутирует |
| `Point` | `setY` | `setY(y: number): void` | — | Мутирует |
| `Point` | `equals` | `equals(other: Point): boolean` | совпадение координат | `false` при `null`/не-`Point` |
| `Tile` | `getX` / `getY` | `getX(): number` / `getY(): number` | координата клетки | — |
| `Tile` | `isOccupied` | `isOccupied(): boolean` | флаг занятости | — |
| `Tile` | `occupy` | `occupy(): void` | — | Идемпотентно |
| `Tile` | `getCost` / `setCost` | `getCost(): number` / `setCost(cost: number): void` | стоимость прохода | — |
| `Tile` | `getDeposit` | `getDeposit(): Deposit \| null` | месторождение клетки | — |
| `Tile` | `setDeposit` | `setDeposit(deposit: Deposit \| null): void` | — | Не занимает клетку сам |
| `Tile` | `hasDeposit` | `hasDeposit(): boolean` | есть ли месторождение | — |
| `Deposit` | `getResourceType` | `getResourceType(): string` | тип ресурса | — |
| `Deposit` | `getAmount` | `getAmount(): number` | текущий остаток | — |
| `Deposit` | `getInitialAmount` | `getInitialAmount(): number` | начальный запас | — |
| `Deposit` | `take` | `take(amount: number): number` | фактически добытое, `[0, amount]` | Не бросает; `amount <= 0` → `0` |
| `Deposit` | `isEmpty` | `isEmpty(): boolean` | `amount === 0` | — |
| `Deposit` | `containsCell` | `containsCell(point: Point): boolean` | принадлежность клетки | `false` при `null` |
| `Deposit` | `getCells` | `getCells(): Point[]` | копия списка клеток | Копия, мутация снаружи не меняет запас |
| `Deposit` | `getInfo` | `getInfo(): {resourceType: string, amount: number, initialAmount: number, depleted: boolean}` | снимок для UI | — |
| `WorldMap` | `getWidthTiles` / `getHeightTiles` | `(): number` | размеры в клетках | — |
| `WorldMap` | `getWidthPx` / `getHeightPx` | `(): number` | размеры в пикселях | — |
| `WorldMap` | `isInBounds` | `isInBounds(x: number, y: number): boolean` | признак границ | — |
| `WorldMap` | `getTile` | `getTile(x: number, y: number): Tile \| null` | клетка | `null` за границей |
| `WorldMap` | `isFree` | `isFree(x: number, y: number): boolean` | клетка в границах и свободна | — |
| `WorldMap` | `occupy` | `occupy(x: number, y: number): boolean` | удалось ли занять | `false` за границей или уже занята |
| `WorldMap` | `cellToPixels` | `cellToPixels(x: number, y: number): Point` | центр клетки | — |
| `WorldMap` | `pixelsToCell` | `pixelsToCell(px: number, py: number): Point` | клетка по пикселям | Может вернуть координаты за границей; вызывающий проверяет `isInBounds` |
| `WorldMap` | `addDeposit` | `addDeposit(deposit: Deposit): void` | — | Занимает клетки и привязывает их к месторождению |
| `WorldMap` | `getDeposits` | `getDeposits(): Deposit[]` | список в порядке добавления | Копия |
| `WorldMap` | `getDepositAt` | `getDepositAt(x: number, y: number): Deposit \| null` | месторождение клетки | `null`, если нет |
| `WorldMap` | `isStartZone` | `isStartZone(x: number, y: number): boolean` | входит ли в стартовую зону | `false` за границей |
| `WorldMap` | `getStartZoneBounds` | `getStartZoneBounds(): {x, y, width, height}` | прямоугольник в клетках | — |
| `MapGenerator` | `generate` | `generate(): WorldMap` | заполненная карта | Мутирует переданную карту |
| `MapGenerator` | `findPlacement` | `findPlacement(): Point[] \| null` | 5 клеток или `null` | Внутренний, вызывается из `generate` |
| `PathFinder` | `findPath` | `findPath(from: Point, to: Point): {path: Point[], cost: number} \| null` | путь и стоимость | Не бросает; `null` при недостижимости |
| `PriorityQueue` | `add` | `add(item: *, priority: number): void` | — | Стабильно при равном приоритете |
| `PriorityQueue` | `shift` | `shift(): * \| undefined` | элемент с минимальным приоритетом | `undefined` на пустой |
| `PriorityQueue` | `peek` | `peek(): * \| undefined` | элемент без извлечения | `undefined` на пустой |
| `PriorityQueue` | `size` / `isEmpty` | `size(): number` / `isEmpty(): boolean` | размер | — |
| `CameraController` | `setBounds` | `setBounds(widthPx: number, heightPx: number): void` | — | Вызывает `camera.setBounds` |
| `CameraController` | `zoomIn` / `zoomOut` | `(): void` | — | Ограничивает зум конфигом |
| `CameraController` | `panBy` | `panBy(dx: number, dy: number): void` | — | Смещает камеру; bounds применяет Phaser |
| `SceneRenderer` | `render` | `render(): void` | — | Создаёт Phaser-объекты |
| `Level` | `create` | `create(): void` | — | Создаёт карту и подписки |
| `Level` | `update` | `update(time: number, delta: number): void` | — | Тикает `GameClock`, панорамирует |
| `Level` | `handlePointerDown` | `handlePointerDown(pointer: Phaser.Input.Pointer): void` | — | Меняет выбор |
| `Level` | `handleWheel` | `handleWheel(pointer, objects, deltaX, deltaY): void` | — | Меняет зум |
| `Level` | `handleKeyDown` | `handleKeyDown(event: KeyboardEvent): void` | — | Меняет паузу/скорость |
| `Level` | `togglePause` / `setSpeed` | `togglePause(): void` / `setSpeed(speed: number): void` | — | Меняет часы и уведомляет подписчика |
| `Level` | `getSelectionInfo` | `getSelectionInfo(): object \| null` | снимок выбора | — |
| `Level` | `getSimulationInfo` | `getSimulationInfo(): {paused: boolean, speed: number}` | состояние часов | — |
| `Level` | `setSelectionChangeHandler` / `setSimulationChangeHandler` | `(handler: Function\|null): void` | — | — |
| `Level` | `handleShutdown` | `handleShutdown(): void` | — | Сбрасывает обработчики |
| `useGame` | `selectionInfo` | `Ref<object\|null>` | выбранное месторождение | — |
| `useGame` | `simulation` | `Ref<{paused, speed}>` | состояние часов | — |

Серверного API изменение не добавляет.

## Таблица тестов

| Файл тестов | Тестовый метод | Что проверяет |
| --- | --- | --- |
| `tests/unit/core/Point.test.js` | «equals сравнивает координаты» | `new Point(1,2).equals(new Point(1,2))` → `true`, другое → `false` |
| `tests/unit/core/Point.test.js` | «equals безопасен для null» | `point.equals(null)` → `false` |
| `tests/unit/world/Tile.test.js` | «новая клетка свободна и стоит из конфига» | `isOccupied() === false`, `getCost() === 3` |
| `tests/unit/world/Tile.test.js` | «occupy делает клетку занятой» | `occupy()` → `isOccupied() === true` |
| `tests/unit/world/Tile.test.js` | «повторный occupy идемпотентен» | два вызова, клетка занята, без исключения |
| `tests/unit/world/Tile.test.js` | «setCost меняет стоимость» | `setCost(1)` → `getCost() === 1` |
| `tests/unit/world/Tile.test.js` | «месторождение привязывается к клетке» | `setDeposit` → `getDeposit()`, `hasDeposit()` |
| `tests/unit/world/Deposit.test.js` | «начальный и текущий запас» | `getAmount()`, `getInitialAmount()`, тип |
| `tests/unit/world/Deposit.test.js` | «частичная добыча уменьшает запас» | `take(250)` → 250, остаток 350 |
| `tests/unit/world/Deposit.test.js` | «добыча ровно остатка исчерпывает» | `take(600)` → 600, остаток 0, `isEmpty()` |
| `tests/unit/world/Deposit.test.js` | «добыча больше остатка не уходит в минус» | `take(250)` при 100 → 100, остаток 0 |
| `tests/unit/world/Deposit.test.js` | «нулевая и отрицательная добыча» | `take(0)`/`take(-5)` → 0, остаток не меняется |
| `tests/unit/world/Deposit.test.js` | «пустое месторождение исчерпано» | запас 0 → `isEmpty() === true` |
| `tests/unit/world/Deposit.test.js` | «containsCell по клеткам» | своя клетка → `true`, чужая → `false` |
| `tests/unit/world/Deposit.test.js` | «getCells возвращает копию» | мутация массива не меняет `containsCell` |
| `tests/unit/world/Deposit.test.js` | «getInfo — плоский снимок» | тип, остаток, начальный запас, `depleted` после добычи |
| `tests/unit/world/WorldMap.test.js` | «размеры карты» | 100 × 100 клеток, 5000 × 5000 px |
| `tests/unit/world/WorldMap.test.js` | «границы клеток» | (0,0)/(99,99) внутри, (-1,0)/(100,0)/(0,-1)/(0,100) снаружи |
| `tests/unit/world/WorldMap.test.js` | «getTile за границей — null» | `getTile(100, 0) === null` |
| `tests/unit/world/WorldMap.test.js` | «новая клетка свободна» | `isFree(0, 0) === true` |
| `tests/unit/world/WorldMap.test.js` | «occupy и повторный occupy» | первый `true`, второй `false`, клетка занята |
| `tests/unit/world/WorldMap.test.js` | «occupy за границей» | `occupy(100, 0) === false`, состояние не меняется |
| `tests/unit/world/WorldMap.test.js` | «cellToPixels — центр клетки» | (0,0) → (25,25), (3,4) → (175,225) |
| `tests/unit/world/WorldMap.test.js` | «pixelsToCell» | (60,60) → (1,1), (50,50) → (1,1) повторяемо |
| `tests/unit/world/WorldMap.test.js` | «addDeposit занимает клетки» | все клетки месторождения заняты, другие свободны |
| `tests/unit/world/WorldMap.test.js` | «getDepositAt» | клетка месторождения → объект, свободная → `null` |
| `tests/unit/world/WorldMap.test.js` | «getDeposits сохраняет порядок» | список в порядке добавления |
| `tests/unit/world/WorldMap.test.js` | «стартовая зона» | центр и угол (55,55) внутри, (56,56) и (0,0) снаружи |
| `tests/unit/world/MapGenerator.test.js` | «по 5 месторождений каждого ресурса» | 4 ресурса × 5 объектов, суммарный запас 3000 каждого |
| `tests/unit/world/MapGenerator.test.js` | «запас одного месторождения 600» | каждый `getAmount() === 600` |
| `tests/unit/world/MapGenerator.test.js` | «клетки — ромб из 5» | `getCells()` ромб радиуса 1 |
| `tests/unit/world/MapGenerator.test.js` | «стартовая зона свободна» | ни одна клетка зоны не занята |
| `tests/unit/world/MapGenerator.test.js` | «месторождения не пересекаются» | множества клеток попарно не пересекаются |
| `tests/unit/world/MapGenerator.test.js` | «все клетки в границах» | каждая клетка `isInBounds` |
| `tests/unit/world/MapGenerator.test.js` | «клетки месторождений заняты» | `getTile(...).isOccupied() === true` |
| `tests/unit/world/MapGenerator.test.js` | «один seed — одна карта» | два прогона: типы, клетки, запасы совпадают |
| `tests/unit/world/MapGenerator.test.js` | «разные seed — разные карты» | расположение различается |
| `tests/unit/world/MapGenerator.test.js` | «fallback при плотной карте» | карта 5 × 5 с занятым центром: генерация завершается детерминированно |
| `tests/unit/libs/PriorityQueue.test.js` | «порядок по приоритету» | меньший приоритет извлекается первым |
| `tests/unit/libs/PriorityQueue.test.js` | «стабильность равных приоритетов» | равные приоритеты в порядке добавления |
| `tests/unit/libs/PriorityQueue.test.js` | «peek не извлекает» | `peek` → элемент, `size` не меняется |
| `tests/unit/libs/PriorityQueue.test.js` | «пустая очередь» | `shift()`/`peek()` → `undefined`, `isEmpty()` |
| `tests/unit/pathfinding/PathFinder.test.js` | «прямой путь» | начало и конец, ортогональные шаги, стоимость = 3 × шаги |
| `tests/unit/pathfinding/PathFinder.test.js` | «цель совпадает со стартом» | `{ path: [start], cost: 0 }` |
| `tests/unit/pathfinding/PathFinder.test.js` | «обход препятствия» | путь не содержит занятых клеток |
| `tests/unit/pathfinding/PathFinder.test.js` | «дорога выгоднее» | при равной длине путь идёт через клетку со стоимостью 1 |
| `tests/unit/pathfinding/PathFinder.test.js` | «цель отрезана» | `null` |
| `tests/unit/pathfinding/PathFinder.test.js` | «цель за границей» | `null` |
| `tests/unit/pathfinding/PathFinder.test.js` | «старт за границей / занят» | `null` для обоих случаев |
| `tests/unit/pathfinding/PathFinder.test.js` | «цель занята» | `null` |
| `tests/unit/pathfinding/PathFinder.test.js` | «стоимость с дорогой» | каждый шаг по дороге уменьшает стоимость на 2 |
| `tests/unit/scene/CameraController.test.js` | «setBounds передаёт размеры» | `camera.setBounds(0,0,5000,5000)` |
| `tests/unit/scene/CameraController.test.js` | «зум в пределах» | `zoomIn`/`zoomOut` не выходят за `minZoom`/`maxZoom` |
| `tests/unit/scene/CameraController.test.js` | «panBy смещает камеру» | `scrollX/scrollY` меняются на смещение |
| `tests/unit/scene/SceneRenderer.test.js` | «render рисует сетку и все месторождения» | один `add.grid`, по объекту и подписи на месторождение |
| `tests/unit/scene/SceneRenderer.test.js` | «подпись содержит тип и остаток» | текст подписи — тип ресурса и текущее число |
| `tests/unit/scene/SceneRenderer.test.js` | «исчерпанное месторождение» | подпись показывает 0 |
| `tests/unit/scene/Level.test.js` | «create строит карту из seed» | карта 100 × 100, 20 месторождений, рендер вызван |
| `tests/unit/scene/Level.test.js` | «клик по месторождению выбирает его» | `getSelectionInfo()` — снимок месторождения |
| `tests/unit/scene/Level.test.js` | «клик по свободной клетке сбрасывает выбор» | `getSelectionInfo() === null`, подписчик получил `null` |
| `tests/unit/scene/Level.test.js` | «клик по другому месторождению» | подписчик получил данные нового |
| `tests/unit/scene/Level.test.js` | «SPACE переключает паузу» | `clock.isPaused()` меняется, подписчик симуляции вызван |
| `tests/unit/scene/Level.test.js` | «клавиши 1/2/4 меняют скорость» | `clock.getSpeed()` |
| `tests/unit/scene/Level.test.js` | «неизвестная клавиша игнорируется» | скорость и пауза не меняются |
| `tests/unit/scene/Level.test.js` | «колесо меняет зум» | делегирует в `CameraController` |
| `tests/unit/scene/Level.test.js` | «update тикает часы и панорамирует» | `clock.tick(delta)` вызван, камера сдвинута стрелкой |
| `tests/unit/scene/Level.test.js` | «update при паузе не двигает камеру» | `panBy` не вызван при `paused` |
| `tests/unit/scene/Level.test.js` | «handleShutdown сбрасывает обработчики» | оба обработчика `null` |
| `tests/unit/useGame.test.js` | «mounted создаёт игру и подписки» | `Phaser.Game` создан, оба `set*Handler` вызваны |
| `tests/unit/useGame.test.js` | «обновление выбора и симуляции» | refs получают данные |
| `tests/unit/useGame.test.js` | «мышь и leave» | округление координат и сброс |
| `tests/unit/useGame.test.js` | «unmount уничтожает игру» | `destroy(true)`, обработчики сняты |
| `tests/integration/WorldPath.test.js` | «сгенерированная карта даёт путь между свободными клетками» | `MapGenerator` → `PathFinder`: путь существует и не задевает месторождения |
| `tests/integration/WorldPath.test.js` | «месторождение блокирует путь» | прямое направление через месторождение обходится |
| `tests/integration/WorldPath.test.js` | «цель внутри месторождения недостижима» | `findPath` → `null` |

## Risks / Trade-offs

- [Удаление прототипа ломает старые тесты и `useGame`] → в том же изменении обновляются
  `useGame`, `Game.vue`, стабы сцены и удаляются тесты прототипа; критерий — `npm run tests`
  и `npm run build` зелёные.
- [100 × 100 × 20 объектов на сцене замедляют старт] → сетка рисуется одним `add.grid`,
  месторождения — 20 кругов и 20 подписей; A* работает по 10 000 клеток, это доли миллисекунды.
- [Стабильность кучи зависит от `seq`] → `seq` монотонно растёт и сравнивается вторым ключом;
  тест на равные приоритеты закрепляет порядок.
- [Эвристика с ценой дороги может стать недопустимой] → множитель — минимальная стоимость
  клетки (1), поэтому оценка не превышает реальную; тест «дорога выгоднее» ловит регрессию.
- [Fallback-обход клеток замедляет генерацию на плотной карте] → обход включается только
  после 200 неудачных попыток и на карте MVP заведомо не нужен; тест на маленькой карте
  проверяет завершаемость.
- [Снимок `getInfo()` без клеток ограничивает UI] → для карточки этапа 1 достаточно; когда
  понадобятся клетки, добавится отдельный метод, а не расширение снимка.
- [`Point` переезжает] → все импорты обновляются в том же коммите; поиск по `@app/Point`
  проверяется перед тестами.

## Migration Plan

1. Перенести `Point`, обновить импорты и тест.
2. Добавить доменные модули и их тесты (карта, месторождение, генерация, A*, куча).
3. Добавить `scene/*`, переключить `useGame`/`Game.vue`, обновить стабы.
4. Удалить старый прототип и его тесты одним коммитом.
5. Обновить `STEPS.md`, `AGENTS.md`, `DESIGN-DOC.md`.
6. Проверить `npm run tests` (100 %), `npm run build`.

Откат — `git revert` коммита этапа: изменение аддитивно для конфига и не трогает данные.
Новых зависимостей нет.

## Open Questions

Нет. Пределы зума и скорость панорамирования приняты как стартовые числа в `gameConfig`;
их уточнение не меняет спецификации, API или нарезку задач.
