# Design: здания, строители и строительство (этап 2)

## Context

См. `proposal.md` — Why.

Текущее состояние, влияющее на подход:

- `src/world/Tile.ts` хранит координаты, занятость, стоимость прохода и ссылку на
  месторождение. `WorldMap` хранит сетку, список месторождений и стартовую зону 12 × 12,
  умеет `isFree`, `occupy`, `cellToPixels`, `pixelsToCell`, `getDepositAt`, `isStartZone`.
- `src/pathfinding/PathFinder.ts` — A* по 4 соседям; `isWalkable` требует `isFree`, поэтому
  занятые клетки непроходимы, а платформа (клетки здания/месторождения) целью быть не может.
- `src/scene/Level.ts` создаёт `WorldMap` через `MapGenerator`, рисует её через
  `SceneRenderer`, тикает `GameClock` в `update`, хранит `selection: Deposit | null` и отдаёт
  наружу `DepositInfo | null` через `SelectionChangeHandler`.
- `src/components/composables/useGame.ts` пробрасывает `selectionInfo` в `Game.vue`;
  `gameConfig` уже содержит стартовые ресурсы, юниты, HP и размеры зданий, но **не содержит**
  стоимости постройки, времени постройки и флагов зданий.
- Правила проекта: домен без Phaser/Vue, максимум одна точка ветвления на метод, все числа в
  `gameConfig`, клиент читает только геттерами.
- `tests/unit/tooling/LayerBoundaries.test.ts` перечисляет доменные каталоги явно; новые
  `buildings`, `construction`, `units` нужно добавить туда, иначе проверка слоёв их не увидит.
- Пользователь подтвердил: время постройки — фиксированные секунды по типу здания; ремонт
  стоит и длится пропорционально доле потерянной прочности; штаб ставится в центре стартовой
  зоны, склад — вплотную справа.

## Goals / Non-Goals

**Goals:**

- Доменный слой этапа 2 без Phaser/Vue: здания, реестр, размещение, склад, строительство,
  юниты и добыча — тестируется в обычном Jest.
- Один доменный оркестратор `GameWorld`, которому `Level` передаёт только игровое время; вся
  логика тика живёт в домене, сцена остаётся рендер-адаптером.
- Полный игровой цикл этапа: директор ставит задачу → строитель идёт → строит → здание
  активируется → рудник добывает на склад.
- Расширяемость без правки ядра на этапах 3–6: стабы (списание сметы при старте, добыча сразу
  на склад) локализованы в отдельных методах и заменяются логистикой/энергией.

**Non-Goals:**

- Логистика, грузовики как перевозчики, `Dispatcher`, `RequestQueue`, реальная доставка на
  стройку (этап 3).
- Дороги как объекты и влияние на A* (этап 4).
- Завод, преобразователь, производство, энергия и её расход (этапы 5–6).
- ИИ-планировщик (этап 7); его место временно занимает `DebugDirector`.
- Режим бога, сохранения, спрайтовая графика.

## Decisions

### 1. `buildings` — определение, реестр, здание и размещение разделены

- `BuildingType` — замороженный объект-константа с ключами `hq`, `warehouse`, `mine`,
  `factory`, `converter`, `powerPlant`, `powerLine`, `road` (совпадают с ключами
  `gameConfig.buildings.*`). Рудник один тип и добывает ресурс того месторождения, на котором
  стоит; четыре отдельные сущности «железный/каменный/…» из дизайна не нужны, пока у них
  одинаковые параметры.
- `BuildingRegistry` собирает `BuildingDefinition` из `gameConfig` один раз в конструкторе:
  размер, максимальная прочность, стоимость, время постройки, потребление, приоритет и флаги
  `requiresDeposit` / `isEnergySource`. `get(type)` бросает на неизвестном типе.
- `Building` — состояние одного объекта: определение, левый верхний угол, текущая прочность и
  состояние `planned / under_construction / active / destroyed`. `damage`/`repair` зажимают
  прочность в `[0, maxHp]`; `damage` до нуля переводит в `destroyed`. `getCells()` строит
  footprint из позиции и размера определения.
- `BuildingPlacement` — чистая проверка размещения поверх узкого интерфейса карты
  (`isInBounds`, `isFree`, `getDepositAt`). Для обычного здания все клетки должны быть
  свободны; для рудника каждая клетка должна быть месторождением (рудник 1 × 1, поэтому это
  ровно клетка месторождения). Отдельный класс, а не метод `WorldMap`, потому что проверка
  знает про флаги реестра и не должна тянуть `WorldMap` в домен зданий.

Почему `Building` не наследуется от `Tile`: у клетки и здания разные жизненные циклы и
владельцы; клетка лишь ссылается на здание, как уже ссылается на месторождение.

**Альтернатива:** проверка размещения внутри `WorldMap.canPlace(def, x, y)`. Отклонена:
карта начнёт зависеть от `BuildingDefinition` и реестра, а `WorldMap` сейчас знает только о
клетках и месторождениях.

### 2. `world-map` — клетка ссылается на здание, карта владеет списком

- `Tile` получает `building: Building | null` с `getBuilding` / `setBuilding` / `hasBuilding`
  по образцу месторождения.
- `WorldMap.addBuilding(building)` добавляет здание в список, занимает все клетки footprint и
  привязывает их к зданию. `getBuildingAt(x, y)` читает ссылку с клетки. `getBuildings()`
  отдаёт копию списка.
- Клетки здания считаются занятыми с момента планирования (до активации): это резервирует
  место, не даёт двум задачам встать на одну площадку и автоматически делает footprint
  непроходимым для A*.

Побочный эффект и осознанное решение: строитель не может войти в клетку площадки, поэтому
работает с соседней свободной клетки (см. решение 5).

### 3. `resource-storage` — `ResourceStore` с суммарной ёмкостью

`ResourceStore` хранит `Partial<Record<ResourceType, number>>`, ёмкость берёт из
`gameConfig.economy.storageCapacity`. `add` и `remove` атомарны: либо операция проходит
целиком, либо состояние не меняется и возвращается `false`. Некорректные (`<= 0`) количества
игнорируются. `getUsed()` суммирует остатки, `getInfo()` отдаёт плоский снимок для HUD.

Почему суммарная ёмкость, а не на ресурс: дизайн задаёт «склад имеет ограниченную ёмкость»,
исчерпание и второй склад — это суммарный лимит.

**Альтернатива:** отдельный лимит на каждый ресурс. Отклонена: не соответствует дизайну и
требует вдвое больше конфига без наблюдаемой разницы на этапе 2.

### 4. `units` — `Unit` двигается по пути в пикселях, `Builder` знает про задачу

- `Unit` хранит тип, прочность из конфига, позицию в пикселях, путь (`Point[]` клеток) и
  индекс следующей точки. `setPath(cells)` конвертирует клетки в пиксельные центры через
  карту; `update(elapsedMs)` двигает на `speedPxPerSecond * elapsedMs / 1000`, перескакивая
  пройденные точки пути. `getPosition()` возвращает текущую клетку, `getPixelPosition()` —
  точку для отрисовки; так юнит плавно едет по пикселям, но остаётся адресуемым по клетке.
- Движение разложено на мелкие приватные методы (`advance`, `arrive`, `stepToward`), чтобы
  каждый оставался в пределах одной-двух веток.
- `Builder extends Unit` добавляет состояние `idle / moving / working` и одну задачу.
  `isBusy()`, `assignTask(task)`, `startWork()`, `clearTask()`. Строитель не начинает вторую
  задачу, пока занят. Грузовик на этапе 2 — `Unit` без поведения (создаётся для полноты старта).
- Скорость и HP — из `gameConfig.units`; `map.cellToPixels` — единственный источник перевода.

**Альтернатива:** хранить позицию в клетках и двигать целыми клетками. Отклонена: дёрганая
картинка и ложное ощущение, что юнит «телепортируется»; пиксельная позиция не дороже.

### 5. `construction` — задача, очередь и работа строителя на соседней клетке

- `ConstructionTask` хранит вид (`build` / `repair`), здание, смету, доставленные ресурсы,
  требуемое и накопленное время, приоритет. `isReady()` — доставлено не меньше сметы;
  `isComplete()` — прогресс достиг требуемого; `complete()` активирует здание или чинит его
  до максимума. Фабрики `forBuild(definition, building)` и `forRepair(building)` считают
  смету и время: для ремонта — `cost * damageFraction` и `buildSeconds * damageFraction`.
- `ConstructionQueue` хранит записи `{task, seq}` и выдаёт `next()` по компаратору: сначала
  `build`, потом `repair`; внутри — больший приоритет, при равенстве — меньший `seq`.
  `remove(task)`, `size()`, `isEmpty()` для выдачи и возврата задач.
- `GameWorld` при выдаче задачи: находит свободного строителя, проверяет ресурсы, ищет
  **подход** — ближайшую свободную клетку, соседнюю с footprint здания — и строит путь до неё.
  Если ресурсов нет, подхода нет или пути нет, задача возвращается в очередь, строитель
  остаётся свободен. По достижении подхода строитель переходит в `working`, задача копит
  прогресс по игровому времени; по завершении здание активируется, строитель освобождается.
- Почему подход, а не вход в клетку: footprint занят (решение 2). Функция поиска подхода
  обходит 4 соседей клеток здания и берёт первый `isFree`, детерминированно.

**Альтернатива:** не занимать клетки до активации и пускать строителя внутрь. Отклонена:
два здания могли бы планироваться на одном месте, а A* строил бы путь сквозь площадку.

### 6. Смета списывается при старте задачи (стаб до этапа 3)

В момент выдачи задачи `GameWorld` пытается `ResourceStore.remove` по всей смете. Если не
хватает — задача не стартует. Успешное списание помечает ресурсы доставленными
(`task.deliver()`), задача становится `isReady()`. Это ровно тот стаб из допущения 4
`STEPS.md`; на этапе 3 вызов заменяется ожиданием доставки грузовиками, а интерфейс задачи
(`delivered`, `isReady`) остаётся.

### 7. `resource-extraction` — таймер добычи на активном руднике

`MineProduction` связывает рудник с месторождением и копит игровое время. Каждый интервал
`gameConfig.production.mine.seconds` (1 с) добывает `production.mine.amount` (1 ед.) через
`Deposit.take`, и добавляет добытое на склад. Если на складе нет места, добыча пропускается и
не теряется: рудник ждёт следующего интервала. Неактивный рудник не тикает. На этапе 3
добавление на склад заменится локальным буфером и грузовиками, но таймер и исчерпание
останутся.

**Альтернатива:** добывать и молча терять излишек при полном складе. Отклонена: скрытая
потеря ресурсов плохо наблюдаема и ломает ожидания тестов.

### 8. `core/GameWorld` — доменный оркестратор стартовой сцены и тика

`GameWorld` — единственное место, где сходятся карта, склад, здания, юниты, очередь и
директор:

- конструктор строит стартовую сцену: штаб 3 × 3 в центре стартовой зоны, склад 2 × 2
  вплотную справа, оба `active`; склад получает 250 камня и 80 стали; создаются 4 строителя и
  2 грузовика на свободной клетке под штабом; создаётся `DebugDirector`.
- `update(elapsedMs)` последовательно тикает директора, выдачу задач, строителей с задачами и
  добычу рудников. Каждый шаг — отдельный метод (`tickDirector`, `dispatchTask`,
  `tickBuilder`, `tickMines`), чтобы публичный `update` читался как сценарий.
- Отдаёт наружу карту, склад, здания, юнитов и очередь для сцены и тестов.

Почему не оставить оркестрацию в `Level`: сцена уже отвечает за Phaser-ввод, рендер и камеру;
перенос игрового цикла в домен делает его тестируемым без Phaser и повторяет решение этапа 1
(тонкие адаптеры). `Level` только вызывает `clock.tick(delta)` и передаёт результат в
`GameWorld.update`.

### 9. `game-runtime` и `ui-shell` — составной выбор объекта

- `Level.selection` становится `{ deposit } | { building } | { unit } | null`.
  `handlePointerDown` сначала ищет юнита по клетке (`world.getUnitAt`), затем здание
  (`map.getBuildingAt`), затем месторождение; клик по пустой клетке сбрасывает выбор. Наружу
  уходит плоский снимок:
  `{ kind: "deposit", deposit: DepositInfo } | { kind: "building", building: BuildingInfo } |
  { kind: "unit", unit: UnitInfo }`.
- `SceneRenderer` получает `drawBuilding`, `drawUnit`, `updateBuilding`, `updateUnit`,
  `selectUnit` и подсветку выбранного здания/юнита тем же зарезервированным цветом.
  `render()` рисует сетку, месторождения, здания и юнитов; `refresh(gameWorld)` на каждом тике
  обновляет подписи HP и позиции юнитов.
- `useGame` пробрасывает новый `SelectedInfo | null`; `Game.vue` ветвится по `kind` и
  показывает для здания тип, статус и `HP текущий/максимальный`, для юнита — тип, HP и
  занятость.
- Склад попадает в панель только по выбору: `Level` при каждом изменении выбора и на каждом
  тике `tickWorld` вызывает `notifyStore()`, который отдаёт наружу снимок выбранного склада
  `ResourceStoreInfo | null` (`amounts`, `used`, `free`, `capacity`). Снимок берётся у
  `WarehouseNetwork` по выбранному зданию; если выбрано не здание-склад, наружу уходит `null`.
  `useGame` держит его в `storeInfo`, `Game.vue` рисует занято/ёмкость и строку на каждый
  ресурс из `RESOURCE_TYPES` либо сообщение «склад не выбран».
- Склады раздельные: `WarehouseNetwork` хранит `ResourceStore` на каждое здание склада.
  Общие операции этапа 2 работают по сети: `canAfford`/`pay` считают суммарные остатки и
  списывают по порядку складов, `add`/`findStoreWithRoom` кладут добычу в первый склад со
  свободным местом. Стартовый склад регистрируется при создании мира, построенный склад — при
  завершении задачи. Логистика с перевозкой появится на этапе 3 и заменит эти стабы.

### 10. Новые числа — в `gameConfig`

| Группа | Ключ | Значение | Зачем |
| --- | --- | --- | --- |
| `buildings` | `costs` | `hq {1500 stone, 1000 steel}`, `warehouse {50, 20}`, `mine {10, 5}`, `factory {20, 10}`, `converter {15, 15}`, `powerPlant {50, 50}`, `powerLine {5, 1}`, `road {1, 0}` | смета из дизайна |
| `buildings` | `buildSeconds` | `hq 30`, `warehouse 15`, `mine 10`, `factory 20`, `converter 15`, `powerPlant 20`, `powerLine 5`, `road 3` | длительность стройки (допущение) |
| `buildings` | `requiresDeposit` | `["mine"]` | рудник только на месторождении |
| `buildings` | `energySources` | `["hq", "powerPlant"]` | флаг источника для этапа 6 |
| `director` | `intervalMs` | `5000` | шаг сценарного директора |
| `director` | `buildings` | `["mine", "warehouse"]` | что ставит директор |
| `scene.buildings` | `defaultColor`, `strokeColor`, `strokeWidth`, `labelColor` | фигуры зданий | временная графика |
| `scene.units` | `radius`, `builderColor`, `truckColor` | фигуры юнитов | временная графика |

Стоимость штаба в конфиге нужна только для возможной перестройки (допущение 2 `STEPS.md`).
Стоимость юнитов, HP и скорость уже есть в `gameConfig.units`.

## Диаграммы

### Процесс: постановка задачи → стройка → активация

```mermaid
%%{init: {"flowchart": {"curve": "step"}}}%%
flowchart TD
    A([Тик игрового времени]) --> B[Директор ставит задачу в очередь]
    B --> C{Есть свободный строитель?}
    C -- нет --> A
    C -- да --> D{На складе хватает сметы?}
    D -- нет --> A
    D -- да --> E{Найден подход к площадке?}
    E -- нет --> A
    E -- да --> F[Списание сметы и путь строителя]
    F --> G{Строитель дошёл?}
    G -- нет --> A
    G -- да --> H[Прогресс задачи по игровому времени]
    H --> I{Прогресс завершён?}
    I -- нет --> A
    I -- да --> J([Здание активно / ремонт завершён])
```

### Последовательность: выполнение задачи

```mermaid
sequenceDiagram
    participant D as DebugDirector
    participant Q as ConstructionQueue
    participant W as GameWorld
    participant S as ResourceStore
    participant P as PathFinder
    participant B as Builder
    participant T as ConstructionTask
    participant G as Building

    D->>Q: add(task)
    W->>Q: next()
    Q-->>W: task
    W->>S: remove(смета)
    alt ресурсов не хватает
        S-->>W: false
        W->>Q: add(task) — задача возвращается
    else ресурсы списаны
        S-->>W: true
        W->>T: deliver()
        W->>P: findPath(строитель, подход)
        alt пути нет
            P-->>W: null
            W->>Q: add(task)
        else путь найден
            P-->>W: path
            W->>B: assignTask(task)
            W->>B: setPath(path)
            B-->>W: достиг подхода
            W->>B: startWork()
            W->>T: addProgress(игровое время)
            W->>G: setState(active) / repair(maxHp)
            W->>B: clearTask()
        end
    end
```

### Классы

```mermaid
classDiagram
    class GameWorld {
        +update(elapsedMs) void
        +getMap() WorldMap
        +getStore() ResourceStore
        +getBuildings() Building[]
        +getUnits() Unit[]
        +getQueue() ConstructionQueue
    }
    class WorldMap {
        +addBuilding(building) void
        +getBuildings() Building[]
        +getBuildingAt(x, y) Building
        +isFree(x, y) bool
    }
    class BuildingRegistry {
        +get(type) BuildingDefinition
        +has(type) bool
        +list() BuildingDefinition[]
    }
    class Building {
        +getType() string
        +getState() string
        +setState(state) void
        +getHp() number
        +damage(amount) number
        +repair(amount) number
        +getCells() Point[]
        +getInfo() BuildingInfo
    }
    class BuildingPlacement {
        +canPlace(definition, x, y) bool
    }
    class ResourceStore {
        +add(type, amount) bool
        +remove(type, amount) bool
        +getAmount(type) number
        +getUsed() number
    }
    class ConstructionQueue {
        +add(task) void
        +next() ConstructionTask
        +remove(task) void
    }
    class ConstructionTask {
        +isReady() bool
        +isComplete() bool
        +addProgress(elapsedMs) void
        +complete() void
    }
    class DebugDirector {
        +update(elapsedMs) void
    }
    class Unit {
        +setPath(cells) void
        +update(elapsedMs) void
        +getPosition() Point
        +getInfo() UnitInfo
    }
    class Builder {
        +assignTask(task) bool
        +isBusy() bool
        +startWork() void
    }
    class MineProduction {
        +update(elapsedMs) void
    }

    GameWorld "1" *-- "1" WorldMap
    GameWorld "1" *-- "1" ResourceStore
    GameWorld "1" *-- "1" ConstructionQueue
    GameWorld "1" *-- "1" DebugDirector
    GameWorld "1" *-- "0..*" Unit
    GameWorld "1" --> "1" BuildingRegistry
    GameWorld "1" --> "1" BuildingPlacement
    GameWorld "1" *-- "0..*" MineProduction
    WorldMap "1" o-- "0..*" Building
    Unit <|-- Builder
    Builder "1" --> "0..1" ConstructionTask
    ConstructionQueue "1" o-- "0..*" ConstructionTask
    ConstructionTask "1" --> "1" Building
    MineProduction "1" --> "1" Building
```

ER-диаграмма не приводится: изменение не затрагивает схему БД.

## Таблица изменений

| Файл | Класс / модуль | Метод | Действие | Что меняется |
| --- | --- | --- | --- | --- |
| `src/buildings/BuildingType.ts` | `BuildingType` | `isBuildingType(value)` | добавляется | Константы и проверка типов зданий |
| `src/buildings/BuildingRegistry.ts` | `BuildingRegistry` | `constructor(config)` | добавляется | Собирает определения из конфига |
| `src/buildings/BuildingRegistry.ts` | `BuildingRegistry` | `get(type)`, `has(type)`, `list()` | добавляется | Доступ к определениям, ошибка на неизвестном |
| `src/buildings/Building.ts` | `Building` | `constructor(definition, x, y, state)` | добавляется | Определение, позиция, полная прочность, состояние |
| `src/buildings/Building.ts` | `Building` | `getType()`, `getState()`, `setState(state)` | добавляется | Тип и жизненный цикл |
| `src/buildings/Building.ts` | `Building` | `getHp()`, `getMaxHp()`, `damage(amount)`, `repair(amount)` | добавляется | Прочность с зажимом в `[0, maxHp]` |
| `src/buildings/Building.ts` | `Building` | `getX()`, `getY()`, `getWidth()`, `getHeight()`, `getCells()` | добавляется | Позиция и footprint |
| `src/buildings/Building.ts` | `Building` | `getInfo()` | добавляется | Снимок для карточки |
| `src/buildings/BuildingPlacement.ts` | `BuildingPlacement` | `constructor(map)` | добавляется | Узкий интерфейс карты |
| `src/buildings/BuildingPlacement.ts` | `BuildingPlacement` | `canPlace(definition, x, y)` | добавляется | Границы, занятость, месторождение |
| `src/buildings/MineProduction.ts` | `MineProduction` | `constructor(building, deposit, store)` | добавляется | Рудник, месторождение, склад |
| `src/buildings/MineProduction.ts` | `MineProduction` | `update(elapsedMs)` | добавляется | Таймер, `Deposit.take`, добавление на склад |
| `src/world/Tile.ts` | `Tile` | `getBuilding()`, `setBuilding(building)`, `hasBuilding()` | добавляется | Ссылка на здание |
| `src/world/WorldMap.ts` | `WorldMap` | `addBuilding(building)` | добавляется | Занимает footprint и привязывает здание |
| `src/world/WorldMap.ts` | `WorldMap` | `getBuildings()`, `getBuildingAt(x, y)` | добавляется | Список и поиск по клетке |
| `src/economy/ResourceStore.ts` | `ResourceStore` | `constructor(capacity)` | добавляется | Ёмкость из конфига |
| `src/economy/ResourceStore.ts` | `ResourceStore` | `add(type, amount)`, `remove(type, amount)` | добавляется | Атомарные операции |
| `src/economy/ResourceStore.ts` | `ResourceStore` | `getAmount(type)`, `getUsed()`, `getCapacity()`, `getInfo()` | добавляется | Остатки и снимок |
| `src/economy/WarehouseNetwork.ts` | `WarehouseNetwork` | `addWarehouse(building, store?)`, `getStore(building)`, `getStoreInfo(building)` | добавляется | Склад на каждое здание |
| `src/economy/WarehouseNetwork.ts` | `WarehouseNetwork` | `add(type, amount)`, `findStoreWithRoom(amount)` | добавляется | Добыча в первый склад со свободным местом |
| `src/economy/WarehouseNetwork.ts` | `WarehouseNetwork` | `getTotal(type)`, `canAfford(cost)`, `pay(cost)`, `take(type, amount)` | добавляется | Общая оплата по складам |
| `src/units/Unit.ts` | `Unit` | `constructor(type, map, cell)` | добавляется | Тип, HP, позиция, путь |
| `src/units/Unit.ts` | `Unit` | `setPath(cells)`, `update(elapsedMs)` | добавляется | Движение по пути в игровом времени |
| `src/units/Unit.ts` | `Unit` | `getPosition()`, `getPixelPosition()`, `getInfo()` | добавляется | Позиция для логики и рендера |
| `src/units/Unit.ts` | `Unit` | `damage(amount)`, `getHp()`, `getMaxHp()`, `isDestroyed()` | добавляется | Прочность юнита |
| `src/units/Builder.ts` | `Builder` | `constructor(map, cell)` | добавляется | Строитель с состоянием `idle` |
| `src/units/Builder.ts` | `Builder` | `assignTask(task)`, `isBusy()`, `startWork()`, `clearTask()` | добавляется | Одна задача и переходы состояния |
| `src/construction/ConstructionTask.ts` | `ConstructionTask` | `forBuild(definition, building)` | добавляется | Задача постройки со сметой и временем |
| `src/construction/ConstructionTask.ts` | `ConstructionTask` | `forRepair(building)` | добавляется | Смета и время пропорционально урону |
| `src/construction/ConstructionTask.ts` | `ConstructionTask` | `deliver()`, `isReady()`, `addProgress(elapsedMs)`, `isComplete()`, `complete()` | добавляется | Доставка, прогресс, завершение |
| `src/construction/ConstructionQueue.ts` | `ConstructionQueue` | `add(task)`, `next()`, `remove(task)`, `size()`, `isEmpty()` | добавляется | Стройка раньше ремонта, приоритет, FIFO |
| `src/construction/DebugDirector.ts` | `DebugDirector` | `constructor(queue, map, placement, registry)` | добавляется | Сценарный директор |
| `src/construction/DebugDirector.ts` | `DebugDirector` | `update(elapsedMs)`, `enqueueNext()` | добавляется | Ставит рудник и склад по таймеру |
| `src/core/GameWorld.ts` | `GameWorld` | `constructor(map)` | добавляется | Стартовая сцена и подсистемы |
| `src/core/GameWorld.ts` | `GameWorld` | `update(elapsedMs)` | добавляется | Тик директора, задач, строителей, добычи |
| `src/core/GameWorld.ts` | `GameWorld` | `getMap()`, `getStore()`, `getBuildings()`, `getUnits()`, `getQueue()` | добавляется | Доступ для сцены и тестов |
| `src/config/gameConfig.ts` | `gameConfig` | — | изменяется | Ключи из раздела 10 |
| `src/scene/SceneRenderer.ts` | `SceneRenderer` | `drawBuilding(building)`, `updateBuilding(building)` | добавляется | Прямоугольник, подпись, HP, подсветка |
| `src/scene/SceneRenderer.ts` | `SceneRenderer` | `drawUnit(unit)`, `updateUnit(unit)` | добавляется | Круг юнита и его позиция |
| `src/scene/SceneRenderer.ts` | `SceneRenderer` | `render(gameWorld)`, `refresh(gameWorld)` | изменяется | Рисует здания и юнитов, обновляет подписи |
| `src/scene/Level.ts` | `Level` | `createWorld()` | изменяется | Создаёт `GameWorld`, `MapGenerator` остаётся |
| `src/scene/Level.ts` | `Level` | `update(time, delta)` | изменяется | Тик часов, `GameWorld.update`, `refresh`, камера |
| `src/scene/Level.ts` | `Level` | `handlePointerDown(pointer)` | изменяется | Сначала юнит, затем здание, затем месторождение |
| `src/scene/Level.ts` | `Level` | `getSelectionInfo()`, `notifySelection()` | изменяется | Составной снимок выбора |
| `src/scene/Level.ts` | `Level` | `setStoreChangeHandler()`, `getStoreInfo()`, `notifyStore()` | добавляется | Снимок склада в панель |
| `src/components/composables/useGame.ts` | `useGame` | `selectionInfo`, `storeInfo` | изменяется | Тип `SelectedInfo \| null` и `ResourceStoreInfo` |
| `src/components/Game.vue` | `Game` | — | изменяется | Карточка объекта и запасы выбранного склада |
| `tests/unit/tooling/LayerBoundaries.test.ts` | — | — | изменяется | Каталоги `buildings`, `construction`, `units` |
| `tests/helpers/scene.ts` | — | — | изменяется | Стабы под здания, юнитов и обновление подписей |
| `tests/unit/**`, `tests/integration/**` | — | — | добавляется/изменяется | См. таблицу тестов и тесты сцены |
| `STEPS.md` | — | — | изменяется | Чек-лист этапа 2 |
| `AGENTS.md` | — | — | изменяется | Раскладка новых каталогов |
| `DESIGN-DOC.md` | — | — | изменяется | Раздел 15 «Текущее состояние кода» |

## Таблица API

| Модуль | Метод | Сигнатура | Возвращает | Ошибки / побочные эффекты |
| --- | --- | --- | --- | --- |
| `BuildingType` | `isBuildingType` | `isBuildingType(value: unknown): value is BuildingType` | признак | — |
| `BuildingRegistry` | `get` | `get(type: BuildingType): BuildingDefinition` | определение | Бросает на неизвестном типе |
| `BuildingRegistry` | `has` | `has(type: BuildingType): boolean` | наличие | — |
| `BuildingRegistry` | `list` | `list(): BuildingDefinition[]` | все определения | Копия |
| `Building` | `getType` | `getType(): BuildingType` | тип | — |
| `Building` | `getState` | `getState(): BuildingState` | состояние | — |
| `Building` | `setState` | `setState(state: BuildingState): void` | — | Мутирует состояние |
| `Building` | `getHp` / `getMaxHp` | `(): number` | прочность | — |
| `Building` | `damage` | `damage(amount: number): number` | фактический урон | `amount <= 0` → 0; при 0 HP состояние `destroyed` |
| `Building` | `repair` | `repair(amount: number): number` | фактический ремонт | Не выше `maxHp`; `<= 0` → 0 |
| `Building` | `getX` / `getY` | `(): number` | левый верхний угол | — |
| `Building` | `getWidth` / `getHeight` | `(): number` | размер | — |
| `Building` | `getCells` | `getCells(): Point[]` | клетки footprint | Новый массив |
| `Building` | `getInfo` | `getInfo(): BuildingInfo` | снимок | — |
| `BuildingPlacement` | `canPlace` | `canPlace(definition: BuildingDefinition, x: number, y: number): boolean` | можно ли ставить | — |
| `WorldMap` | `addBuilding` | `addBuilding(building: Building): void` | — | Занимает клетки и привязывает здание |
| `WorldMap` | `getBuildings` | `getBuildings(): Building[]` | список | Копия |
| `WorldMap` | `getBuildingAt` | `getBuildingAt(x: number, y: number): Building \| null` | здание клетки | `null`, если нет |
| `Tile` | `getBuilding` / `setBuilding` | `getBuilding(): Building \| null` / `setBuilding(building: Building \| null): void` | ссылка | Не занимает клетку сам |
| `Tile` | `hasBuilding` | `hasBuilding(): boolean` | признак | — |
| `ResourceStore` | `add` | `add(type: ResourceType, amount: number): boolean` | успех | Переполнение → `false`, без изменений |
| `ResourceStore` | `remove` | `remove(type: ResourceType, amount: number): boolean` | успех | Недостаточно → `false`, без изменений |
| `ResourceStore` | `getAmount` | `getAmount(type: ResourceType): number` | остаток | — |
| `ResourceStore` | `getUsed` / `getCapacity` | `(): number` | занято / ёмкость | — |
| `ResourceStore` | `getInfo` | `getInfo(): ResourceStoreInfo` | снимок | — |
| `Unit` | `setPath` | `setPath(cells: Point[]): void` | — | Копирует путь; пустой путь останавливает |
| `Unit` | `update` | `update(elapsedMs: number): void` | — | Двигает по пути; `<= 0` — без движения |
| `Unit` | `getPosition` | `getPosition(): Point` | текущая клетка | — |
| `Unit` | `getPixelPosition` | `getPixelPosition(): Point` | точка для рендера | — |
| `Unit` | `getHp` / `getMaxHp` | `(): number` | прочность | — |
| `Unit` | `damage` | `damage(amount: number): number` | фактический урон | Ниже 0 не опускает |
| `Unit` | `isDestroyed` | `isDestroyed(): boolean` | уничтожен ли | — |
| `Unit` | `getInfo` | `getInfo(): UnitInfo` | снимок | — |
| `Builder` | `assignTask` | `assignTask(task: ConstructionTask): boolean` | назначено ли | `false`, если занят |
| `Builder` | `isBusy` | `isBusy(): boolean` | занят ли | — |
| `Builder` | `startWork` | `startWork(): void` | — | Переход в `working` |
| `Builder` | `clearTask` | `clearTask(): void` | — | Освобождает строителя |
| `ConstructionTask` | `forBuild` | `forBuild(definition: BuildingDefinition, building: Building): ConstructionTask` | задача | — |
| `ConstructionTask` | `forRepair` | `forRepair(building: Building): ConstructionTask` | задача | — |
| `ConstructionTask` | `deliver` | `deliver(): void` | — | Помечает смету доставленной |
| `ConstructionTask` | `isReady` | `isReady(): boolean` | готова ли | — |
| `ConstructionTask` | `addProgress` | `addProgress(elapsedMs: number): void` | — | Накапливает игровое время |
| `ConstructionTask` | `isComplete` | `isComplete(): boolean` | завершена ли | — |
| `ConstructionTask` | `complete` | `complete(): void` | — | Активирует здание или ремонтирует |
| `ConstructionQueue` | `add` | `add(task: ConstructionTask): void` | — | Присваивает `seq` |
| `ConstructionQueue` | `next` | `next(): ConstructionTask \| null` | следующая задача | Стройка > ремонт, приоритет, FIFO |
| `ConstructionQueue` | `remove` | `remove(task: ConstructionTask): void` | — | Нет задачи — без ошибки |
| `ConstructionQueue` | `size` / `isEmpty` | `(): number` / `(): boolean` | размер | — |
| `DebugDirector` | `update` | `update(elapsedMs: number): void` | — | По интервалу ставит задачи |
| `MineProduction` | `update` | `update(elapsedMs: number): void` | — | Добыча по интервалу |
| `GameWorld` | `constructor` | `constructor(map: WorldMap)` | — | Строит стартовую сцену |
| `GameWorld` | `update` | `update(elapsedMs: number): void` | — | Продвигает симуляцию |
| `GameWorld` | `getMap` / `getStore` / `getQueue` | `(): WorldMap \| ResourceStore \| ConstructionQueue` | подсистема | — |
| `GameWorld` | `getBuildings` / `getUnits` | `(): Building[] \| Unit[]` | объекты | Копии |
| `GameWorld` | `getUnitAt` | `getUnitAt(x: number, y: number): Unit \| null` | юнит в клетке | — |
| `SceneRenderer` | `drawBuilding` / `drawUnit` | `(object): void` | — | Создаёт Phaser-объекты |
| `SceneRenderer` | `updateBuilding` / `updateUnit` | `(object): void` | — | Обновляет подпись/позицию |
| `SceneRenderer` | `selectUnit` | `selectUnit(unit: Unit): void` | — | Подсветка юнита |
| `SceneRenderer` | `refresh` | `refresh(world: GameWorld): void` | — | Обновляет подписи и юнитов |
| `Level` | `getSelectionInfo` | `getSelectionInfo(): SelectedInfo \| null` | снимок выбора | — |
| `Level` | `getStoreInfo` / `notifyStore` | `getStoreInfo(): ResourceStoreInfo \| null`, `notifyStore(): void` | снимок выбранного склада | — |
| `Level` | `setStoreChangeHandler` | `setStoreChangeHandler(handler: StoreChangeHandler \| null): void` | — | — |
| `useGame` | `selectionInfo` / `storeInfo` | `Ref<SelectedInfo \| null>` / `Ref<ResourceStoreInfo \| null>` | выбранный объект, склад | — |

Серверного API изменение не добавляет.

## Таблица тестов

| Файл тестов | Тестовый метод | Что проверяет |
| --- | --- | --- |
| `tests/unit/buildings/BuildingType.test.ts` | «все типы зданий перечислены» | 8 типов, уникальные значения |
| `tests/unit/buildings/BuildingType.test.ts` | «проверка принадлежности» | известный тип → `true`, постороннее → `false` |
| `tests/unit/buildings/BuildingRegistry.test.ts` | «определения покрывают все типы» | `list()` содержит все типы, размеры из конфига |
| `tests/unit/buildings/BuildingRegistry.test.ts` | «стоимость и время из конфига» | склад: 50 камня, 20 стали, время из конфига |
| `tests/unit/buildings/BuildingRegistry.test.ts` | «флаги зданий» | рудник требует месторождение, штаб/АЭС — источники |
| `tests/unit/buildings/BuildingRegistry.test.ts` | «неизвестный тип» | `get("unknown")` бросает; `has` → `false` |
| `tests/unit/buildings/Building.test.ts` | «новое здание активно и целое» | HP = max, состояние из конструктора |
| `tests/unit/buildings/Building.test.ts` | «клетки footprint 2 × 2» | здание в (10, 10) занимает 4 клетки |
| `tests/unit/buildings/Building.test.ts` | «клетки штаба 3 × 3» | 9 клеток от левого верхнего угла |
| `tests/unit/buildings/Building.test.ts` | «урон уменьшает прочность» | 800 − 300 → 500 |
| `tests/unit/buildings/Building.test.ts` | «урон больше прочности» | HP 0, состояние `destroyed` |
| `tests/unit/buildings/Building.test.ts` | «отрицательный урон игнорируется» | HP не меняется |
| `tests/unit/buildings/Building.test.ts` | «ремонт не выше максимума» | 300 + 600 при max 800 → 800 |
| `tests/unit/buildings/Building.test.ts` | «ремонт целого здания» | HP не меняется |
| `tests/unit/buildings/Building.test.ts` | «снимок getInfo» | тип, состояние, HP, позиция и размер |
| `tests/unit/buildings/BuildingPlacement.test.ts` | «свободное место разрешено» | `canPlace` → `true` |
| `tests/unit/buildings/BuildingPlacement.test.ts` | «выход за границу» | у края карты → `false` |
| `tests/unit/buildings/BuildingPlacement.test.ts` | «наложение на здание» | занятая клетка → `false` |
| `tests/unit/buildings/BuildingPlacement.test.ts` | «наложение на месторождение» | склад на месторождении → `false` |
| `tests/unit/buildings/BuildingPlacement.test.ts` | «рудник вне месторождения» | `false` |
| `tests/unit/buildings/BuildingPlacement.test.ts` | «рудник на месторождении» | `true` |
| `tests/unit/buildings/MineProduction.test.ts` | «добыча за интервал» | месторождение −1, склад +1 |
| `tests/unit/buildings/MineProduction.test.ts` | «несколько интервалов» | добыча кратна числу интервалов |
| `tests/unit/buildings/MineProduction.test.ts` | «исчерпание останавливает добычу» | пустое месторождение не добывает |
| `tests/unit/buildings/MineProduction.test.ts` | «добыча идёт по одной единице за интервал» | добыто оставшееся по единице |
| `tests/unit/buildings/MineProduction.test.ts` | «неактивный рудник не добывает» | состояние `planned` — без добычи |
| `tests/unit/buildings/MineProduction.test.ts` | «полный склад пропускает добычу» | ресурсы не теряются |
| `tests/unit/world/Tile.test.ts` | «привязка здания к клетке» | `setBuilding` → `getBuilding`, `hasBuilding` |
| `tests/unit/world/WorldMap.test.ts` | «addBuilding занимает footprint» | все клетки заняты, соседние — нет |
| `tests/unit/world/WorldMap.test.ts` | «getBuildingAt» | клетка здания → здание, свободная → `null` |
| `tests/unit/world/WorldMap.test.ts` | «getBuildings порядок» | список в порядке добавления |
| `tests/unit/economy/ResourceStore.test.ts` | «пустой склад» | все остатки 0, `getUsed` 0 |
| `tests/unit/economy/ResourceStore.test.ts` | «добавление в пределах ёмкости» | 500 + 300 → 800 |
| `tests/unit/economy/ResourceStore.test.ts` | «переполнение отклоняется» | 900 + 200 → `false`, остаётся 900 |
| `tests/unit/economy/ResourceStore.test.ts` | «ровно до ёмкости» | 900 + 100 → 1000 |
| `tests/unit/economy/ResourceStore.test.ts` | «списание при достатке» | 100 − 40 → 60 |
| `tests/unit/economy/ResourceStore.test.ts` | «списание при нехватке» | 30 − 50 → `false`, остаётся 30 |
| `tests/unit/economy/ResourceStore.test.ts` | «нулевые и отрицательные» | состояние не меняется |
| `tests/unit/economy/ResourceStore.test.ts` | «снимок getInfo» | остатки, `used`, `capacity` |
| `tests/unit/units/Unit.test.ts` | «начальная позиция и HP» | клетка и прочность из конфига |
| `tests/unit/units/Unit.test.ts` | «движение по пути» | позиция смещается по игровому времени |
| `tests/unit/units/Unit.test.ts` | «достижение конца пути» | конечная клетка, движение завершено |
| `tests/unit/units/Unit.test.ts` | «без пути не двигается» | позиция не меняется |
| `tests/unit/units/Unit.test.ts` | «урон и уничтожение» | HP уменьшается, при 0 — уничтожен |
| `tests/unit/units/Unit.test.ts` | «снимок getInfo» | тип, позиция, HP, занятость |
| `tests/unit/units/Builder.test.ts` | «свободный строитель берёт задачу» | `assignTask` → `true`, `isBusy` |
| `tests/unit/units/Builder.test.ts` | «занятый не берёт вторую» | второй `assignTask` → `false` |
| `tests/unit/units/Builder.test.ts` | «startWork и clearTask» | переходы состояния и освобождение |
| `tests/unit/construction/ConstructionTask.test.ts` | «смета новой задачи» | стоимость из определения, доставлено 0 |
| `tests/unit/construction/ConstructionTask.test.ts` | «готовность после deliver» | `isReady` → `true` |
| `tests/unit/construction/ConstructionTask.test.ts` | «прогресс до завершения» | `addProgress` → `isComplete` |
| `tests/unit/construction/ConstructionTask.test.ts` | «завершение активирует здание» | `complete` → состояние `active` |
| `tests/unit/construction/ConstructionTask.test.ts` | «ремонт пропорционален урону» | половина урона — половина сметы и времени |
| `tests/unit/construction/ConstructionTask.test.ts` | «полный ремонт равен постройке» | HP 0 — смета и время как при постройке |
| `tests/unit/construction/ConstructionTask.test.ts` | «ремент восстанавливает максимум» | после `complete` HP = max, состояние `active` |
| `tests/unit/construction/ConstructionQueue.test.ts` | «стройка раньше ремонта» | `next` отдаёт стройку |
| `tests/unit/construction/ConstructionQueue.test.ts` | «приоритет здания» | больший приоритет первым |
| `tests/unit/construction/ConstructionQueue.test.ts` | «равный приоритет FIFO» | раньше добавленная первой |
| `tests/unit/construction/ConstructionQueue.test.ts` | «пустая очередь» | `next` → `null`, `isEmpty` |
| `tests/unit/construction/ConstructionQueue.test.ts` | «remove» | задача исчезает, размер уменьшается |
| `tests/unit/construction/DebugDirector.test.ts` | «интервал ставит задачи» | по `intervalMs` в очереди рудник и склад |
| `tests/unit/construction/DebugDirector.test.ts` | «до интервала — тишина» | очередь пуста |
| `tests/unit/construction/DebugDirector.test.ts` | «нет дублей» | повторный интервал не дублирует планы |
| `tests/unit/core/GameWorld.test.ts` | «стартовая сцена» | штаб 3 × 3, склад справа, активны, ресурсы, 4 + 2 юнита |
| `tests/unit/core/GameWorld.test.ts` | «тик идёт на паузе только по elapsed» | `update(0)` не меняет состояние |
| `tests/unit/core/GameWorld.test.ts` | «выдача задачи свободному строителю» | задача ушла из очереди, строитель занят |
| `tests/unit/core/GameWorld.test.ts` | «нет ресурсов — задача ждёт» | смета не списана, задача в очереди |
| `tests/unit/core/GameWorld.test.ts` | «стройка завершается» | здание активно, строитель свободен |
| `tests/unit/core/GameWorld.test.ts` | «рудник добывает после активации» | склад пополняется по интервалу |
| `tests/unit/scene/SceneRenderer.test.ts` | «render рисует сетку и месторождения» | сетка и 20 месторождений |
| `tests/unit/scene/SceneRenderer.test.ts` | «здание — прямоугольник, подпись и HP» | вызовы и текст |
| `tests/unit/scene/SceneRenderer.test.ts` | «юнит — круг» | круг в позиции юнита |
| `tests/unit/scene/SceneRenderer.test.ts` | «refresh обновляет HP» | подпись после урона |
| `tests/unit/scene/SceneRenderer.test.ts` | «selectUnit подсвечивает юнита» | граница юнита и снятие подсветки |
| `tests/unit/scene/Level.test.ts` | «create строит мир и рендерит» | `GameWorld` создан, сетка и месторождения |
| `tests/unit/scene/Level.test.ts` | «клик по зданию выбирает его» | снимок здания |
| `tests/unit/scene/Level.test.ts` | «клик по юниту выбирает его» | снимок юнита |
| `tests/unit/scene/Level.test.ts` | «клик по месторождению» | снимок месторождения |
| `tests/unit/scene/Level.test.ts` | «клик по пустой клетке сбрасывает» | `null` и подписчик |
| `tests/unit/scene/Level.test.ts` | «update тикает мир» | `GameWorld.update` вызван с игровым временем |
| `tests/unit/scene/Level.test.ts` | «пауза останавливает мир» | `update` при паузе не двигает мир |
| `tests/unit/scene/Level.test.ts` | «create не отдаёт склад, пока объект не выбран» | снимок склада `null` на старте |
| `tests/unit/scene/Level.test.ts` | «клик по складу отдаёт снимок его запасов» | снимок выбранного склада |
| `tests/unit/scene/Level.test.ts` | «клик по штабу не отдаёт склад» / «клик по юниту не отдаёт склад» | снимок `null` для не-склада |
| `tests/unit/scene/Level.test.ts` | «тик обновляет снимок выбранного склада» | обновление снимка на тике |
| `tests/unit/economy/WarehouseNetwork.test.ts` | «запасы складов не смешиваются» | раздельные склады |
| `tests/unit/economy/WarehouseNetwork.test.ts` | «оплата списывает из складов по порядку» | общая оплата |
| `tests/unit/useGame.test.ts` | «mounted создаёт игру и подписки» | оба обработчика установлены |
| `tests/unit/useGame.test.ts` | «selectionInfo получает снимок» | объект выбора попадает в ref |
| `tests/unit/useGame.test.ts` | «selectionInfo получает снимок юнита» | снимок юнита попадает в ref |
| `tests/unit/useGame.test.ts` | «store updates are exposed through a reactive ref» | снимок склада попадает в ref |
| `tests/integration/BuildAndMine.test.ts` | «директор → стройка → добыча» | склад строится, рудник активируется и пополняет склад |
| `tests/integration/BuildAndMine.test.ts` | «нехватка ресурсов останавливает стройку» | задача ждёт, здание не активно |

## Risks / Trade-offs

- [Клетки площадки заняты с момента планирования, строитель работает с соседней клетки] →
  подход ищется детерминированно; если свободных соседей нет, задача ждёт; тест на отсутствие
  подхода.
- [Стаб списания сметы при старте не отражает логистику] → локализован в одном методе
  `GameWorld`; этап 3 заменяет вызов, интерфейс `delivered/isReady` уже готов.
- [Добыча сразу на склад может расходиться с будущими буферами] → `MineProduction` отделён от
  склада, на этапе 3 меняется только адресат добавления.
- [Несколько рудников делят один склад] → добыча проверяет место и не теряет ресурсы; тест на
  полный склад.
- [Пиксельная позиция юнита усложняет тесты] → `getPosition()` отдаёт клетку, `getPixelPosition`
  только для рендера; тесты проверяют клетку.
- [Сцена и `useGame` меняют тип выбора — ломается текущий контракт] → в том же изменении
  обновляются `SceneRenderer`, `Game.vue`, `useGame` и их тесты; критерий — `npm run tests` и
  `npm run build` зелёные.
- [100 % покрытие при росте кода] → тесты пишутся вместе с каждым модулем; финальная задача
  только прогоняет отчёт.

## Migration Plan

1. Добавить конфиг и доменные модули зданий с тестами (типы, реестр, здание, размещение).
2. Расширить `Tile`/`WorldMap` зданиями, обновить их тесты.
3. Добавить `ResourceStore`, `Unit`, `Builder`, задачи, очередь и директор с тестами.
4. Добавить `MineProduction` и `GameWorld` со стартовой сценой и тиком; интеграционный тест.
5. Переключить `Level`, `SceneRenderer`, `useGame`, `Game.vue` на `GameWorld` и составной
   выбор; обновить стабы и тесты сцены.
6. Добавить каталоги в `LayerBoundaries`, прогнать покрытие, обновить `STEPS.md`,
   `AGENTS.md`, `DESIGN-DOC.md`.
