# Design: логистика грузовиками (этап 3)

## Context

См. `proposal.md` — Why и `specs/` — требования. Текущее состояние, влияющее на подход:

- `src/buildings/MineProduction.ts` сейчас добывает `Deposit.take` и сразу кладёт на склад
  через `WarehouseNetwork.findStoreWithRoom`; таймер и исчерпание уже отделены от адресата.
- `src/core/GameWorld.ts` при выдаче задачи делает `store.canAfford` → `store.pay` →
  `task.deliver()`. Это ровно стаб допущения 4 `STEPS.md`, который снимает этап 3.
- `ConstructionTask.deliver()` помечает доставленной всю смету сразу; `delivered` — уже
  `Partial<Record<ResourceType, number>>`, прогресс и `isReady()` есть.
- `WarehouseNetwork` хранит `ResourceStore` на каждое здание склада и имеет стабы этапа 2
  (`add`, `findStoreWithRoom`, `canAfford`, `pay`, `take`).
- `GameWorld.spawnTrucks()` создаёт безликие `Unit("truck")` в общем списке `units`; отдельного
  списка грузовиков нет, поведения у них нет.
- `Unit` двигается по пути в пикселях и умеет `setPath`/`update`; `PathFinder` считает
  стоимость пути; `GameWorld.findApproach` даёт свободную клетку у footprint здания.
- `SceneRenderer` рисует юнитов кругом, цвет грузовика уже в конфиге; снимка состояния рейса
  в `UnitInfo` нет.
- Правила проекта: домен без Phaser/Vue, максимум одна точка ветвления на метод, все числа в
  `gameConfig`, клиент читает только геттерами, покрытие 100 %.
- `tests/unit/tooling/LayerBoundaries.test.ts` перечисляет доменные каталоги явно — новый
  `logistics` нужно добавить, иначе проверка слоёв его не увидит.

Подтверждённые владельцем решения (вопросы при планировании):

1. Погрузка и выгрузка длятся фиксированные секунды из конфига.
2. Локальный буфер рудника ограничен значением из конфига.
3. За рейс грузовик везёт один тип ресурса до ёмкости.
4. Источник под заявку стройки — ближайший склад с нужным ресурсом.

## Goals / Non-Goals

**Goals:**

- Доменный слой логистики без Phaser/Vue: заявки, диспетчер, грузовик — тестируется в обычном
  Jest.
- Реальная доставка на стройку и вывоз из буфера рудника; стабы этапа 2 удалены, а не
  закомментированы.
- Единый оркестратор `GameWorld`, которому сцена передаёт только игровое время; логистика
  тикает вместе со стройкой и добычей.
- Резервирование, чтобы два грузовика не взяли одно и то же, и предсказуемая маршрутизация.

**Non-Goals:**

- Дороги и скорость на них (этап 4); выбор маршрута не оптимизируется, кроме стоимости A*.
- Завод, рецепты, производство юнитов (этап 5); «произведённое» на этапе 3 — только буфер
  рудника.
- Энергия (этап 6), ИИ-планировщик (этап 7), режим бога.
- Смешанный груз из нескольких ресурсов за рейс.

## Decisions

### 1. `LogisticsRequest` и `RequestQueue` — заявки на один ресурс, сортировка как у задач

- `LogisticsRequest` хранит получателя (`Building`), тип ресурса, требуемое количество,
  приоритет, последовательность, зарезервированное и доставленное количества. Геттеры —
  `getRequester()`, `getResourceType()`, `getAmount()`, `getRemaining()`,
  `getReserved()`, `getPriority()`.
- `RequestQueue` хранит записи `{request, seq}` и выдаёт `next()` по компаратору: больший
  приоритет, при равенстве — меньший `seq` (тот же приём, что в `ConstructionQueue`). Методы:
  `ensure(task, type, amount, priority)` — создать заявку, если её ещё нет для пары
  «задача + тип», иначе подтянуть количество; `next()`, `reserve(request, amount)`,
  `release(request, amount)`, `deliver(request, amount)`, `removeFor(task)`, `list()`,
  `size()`, `isEmpty()`.
- Почему не «одна заявка на всю смету»: подтверждено «один тип за рейс», значит рейс и заявка
  совпадают по единице груза, а смета из двух ресурсов — две заявки.

**Альтернатива:** заявка на весь список ресурсов. Отклонена: усложняет резервирование и
разгрузку, а грузовик всё равно везёт один тип.

### 2. `Truck` — состояния рейса и таймеры погрузки/выгрузки

- `Truck extends Unit` с типом `truck`, ёмкостью `gameConfig.units.truckCapacity`, полем
  `state: idle / to_pickup / loading / to_delivery / unloading`, грузом `{type, amount} | null`,
  текущей работой `TruckJob | null` и накопленным временем погрузки/выгрузки.
- Переходы делает диспетчер, а не сам грузовик: `assignJob(job)` (только из `idle`),
  `setPickupPath(path)`, `arriveAtPickup()`, `setDeliveryPath(path)`, `arriveAtDelivery()`,
  `finishUnloading()`, `clearJob()`. `update(elapsedMs)` двигает по пути и копит время
  погрузки/выгрузки; `isLoadingDone()` / `isUnloadingDone()` сообщают о завершении таймера.
- Длительности `truckLoadSeconds` и `truckUnloadSeconds` из конфига, умноженные на 1000.
  На паузе `GameWorld.update` не вызывается, поэтому таймеры сами стоят.
- `getInfo(): TruckInfo` расширяет `UnitInfo` полями `state`, `cargoType`, `cargoAmount`;
  `UnitInfo` получает эти же необязательные поля, чтобы карточка юнита не меняла контракт.
- Почему не таймер внутри `Unit`: состояние рейса — логистическое, базовый юнит остаётся
  «прочность + путь».

**Альтернатива:** грузовик сам ищет источники и цели. Отклонена: разносит политику
диспетчеризации по юнитам и мешает резервированию.

### 3. `Dispatcher` — выдача рейсов, резервирование и переходы

- `Dispatcher` получает на каждом тике окружение `LogisticsWorld` (интерфейс, реализуемый
  `GameWorld`): `getMap()`, `getPathFinder()`, `getRequests()`, `getWarehouses()`,
  `getMines()`, `findApproach(building)`, `settleDelivery(truck)`. Так логистика не импортирует
  `core` (нет циклической зависимости) и тестируется на стабе.
- На тике диспетчер идёт по свободным грузовикам и пытается выдать работу в порядке:
  1) **спрос**: самая приоритетная заявка, для которой на складе хватает ресурса (источник —
     ближайший к площадке склад с ресурсом); 2) **предложение**: буфер рудника с ресурсом —
     если на ресурс есть заявка, везём получателю, иначе на ближайший склад со свободной
     ёмкостью.
- Резервирование: диспетчер держит `Map<Building, Map<ResourceType, number>>` занятых
  количеств источника. Доступно = `store.getAmount(type) − reserved` (для рудника — буфер).
  `reserve` при выдаче работы, `release` при срыве пути/рейса, списание — при погрузке.
- Переходы по прибытии: дошёл до источника → `arriveAtPickup`, таймер; после погрузки
  списывается источник, грузовик получает груз и путь к цели; дошёл до цели → `arriveAtDelivery`,
  таймер; после выгрузки `settleDelivery(truck)` в `GameWorld` уменьшает заявку/смету или
  кладёт ресурс на склад.
- Если путь к источнику/цели не найден, задача не выдаётся, резерв снимается, заявка остаётся.
- Если все склады полны, предложение не выдаётся, ресурс остаётся в буфере; вывоз ждёт места.

**Альтернатива:** один общий планировщик рейсов. Отклонена: диспетчер обязан быть частью
этапа 3, а планировщик ИИ — этап 7; их смешение сломало бы границу этапов.

### 4. `ConstructionTask` — частичная доставка вместо мгновенного `deliver()`

- `deliver()` без аргументов заменяется на `deliver(type, amount): number`: прибавляет
  доставленное, не выше сметы по типу, возвращает принятое количество. Добавляется
  `getRemaining(type): number`. `isReady()` не меняется — «доставлено не меньше сметы по
  каждому типу».
- `GameWorld` больше не вызывает `store.pay`; вместо этого на каждом тике `syncRequests()`
  создаёт/обновляет заявки для задач в очереди, у которых остались недоставленные ресурсы.
  Строитель получает задачу только через новый `ConstructionQueue.nextReady()`, поэтому
  прогресс не начинается, пока `isReady()` ложно.
- `ConstructionQueue` получает `nextReady()` (снимает первую по порядку готовую задачу) и
  `list()` (копия задач для генерации заявок). `next()` остаётся для совместимости тестов.

### 5. `MineProduction` — ограниченный буфер вместо склада

- `MineProduction` больше не знает про `WarehouseNetwork`. Вместо склада — `ResourceStore`
  ёмкости `gameConfig.production.mine.bufferCapacity`, в который идёт добыча. Полный буфер
  останавливает добычу (таймер не списывает интервал, месторождение не уменьшается).
- Добавляются `getBuffer(): ResourceStore`, `getResourceType()` (тип месторождения),
  `take(amount): number` (забор грузовиком; уменьшает буфер и возвращает фактическое
  количество). `getBuilding()` сохраняется.
- Почему `ResourceStore`, а не отдельный класс буфера: у него уже есть ёмкость, атомарные
  `add`/`remove` и снимок для UI.

**Альтернатива:** неограниченный буфер. Отклонена владельцем: без лимита рудник добывал бы
весь запас в никуда и не создавал бы давление на логистику.

### 6. `WarehouseNetwork` — источник и приёмник, без стабов этапа 2

- Удаляются `add`, `findStoreWithRoom`, `canAfford`, `pay`, `take`, `takeFrom`: их роль
  переходит к диспетчеру и грузовикам.
- Остаются раздельные `ResourceStore` на здание: `addWarehouse`, `getStore`, `getStoreInfo`,
  `hasStore`, `getStores`, `getTotal(type)`. Добавляется `getWarehouses(): Building[]` — список
  зданий-складов для выбора источника/приёмника. Выбор по расстоянию делает диспетчер, у
  которого есть `PathFinder` и `GameWorld.findApproach`.
- Почему выбор не в сети складов: сети не нужен `PathFinder`, а домену складов — знание о
  маршрутах; диспетчер уже владеет и тем и другим.

### 7. `GameWorld` — оркестратор логистики

- Новые поля: `requests: RequestQueue`, `dispatcher: Dispatcher`, `trucks: Truck[]`.
  `spawnTrucks()` создаёт `Truck` и кладёт их и в `trucks`, и в общий `units` (рендер и выбор
  работают без изменений).
- `update(elapsedMs)` читается как сценарий: директор → `syncRequests()` → `dispatcher.update()`
  → `tickTrucks()` → `dispatchTasks()` → `syncMines()` → `tickMines()`.
- `dispatchTask`/`startTask` теряют оплату и `deliver()`: задача уже готова по доставке, путь
  строителя строится как раньше. `canAfford`/`payForTask` удаляются.
- `settleDelivery(truck)` (реализация окружения диспетчера) по цели работы: стройка —
  `task.deliver(type, amount)`; склад — `store.add`, при отказе пробует другие склады, иначе
  оставляет груз в грузовике до следующего тика.
- `resolveTaskFor(building)` ищет незавершённую задачу по зданию среди очереди и назначенных
  строителей. `getRequests()`, `getTrucks()` — доступ для тестов и сцены.
- Методы делятся на короткие приватные помощники, чтобы держать ≤ 2 точек ветвления.

### 8. `SceneRenderer` — признак погрузки/выгрузки

- Рядом с кругом грузовика рисуется подпись, текст которой — `погрузка`/`выгрузка` в
  соответствующих состояниях и пустая строка в остальных; `refresh` обновляет её каждый тик.
  Остальные юниты подписи не получают. Это закрывает «на карте видно загрузку и выгрузку» без
  новых Phaser-типов объектов (используется уже застабленный `text`).

### 9. Новые числа — в `gameConfig`

| Группа | Ключ | Значение | Зачем |
| --- | --- | --- | --- |
| `units` | `truckLoadSeconds` | `1` | длительность погрузки |
| `units` | `truckUnloadSeconds` | `1` | длительность выгрузки |
| `production.mine` | `bufferCapacity` | `50` | предел локального буфера (равен рейсу) |

Ёмкость грузовика (`units.truckCapacity = 50`), скорость, HP и приоритеты зданий уже есть в
конфиге и переиспользуются.

## Диаграммы

### Процесс: заявка → рейс → доставка

```mermaid
%%{init: {"flowchart": {"curve": "step"}}}%%
flowchart TD
    A([Тик игрового времени]) --> B[Синхронизация заявок из очереди задач]
    B --> C{Есть свободный грузовик?}
    C -- нет --> A
    C -- да --> D{Есть заявка с ресурсом на складе?}
    D -- да --> E[Резерв ресурса, путь к складу]
    D -- нет --> F{Есть ресурс в буфере рудника?}
    F -- да --> G[Путь к руднику, цель — заявка или склад]
    F -- нет --> A
    E --> H[Погрузка по игровому времени]
    G --> H
    H --> I[Путь к цели]
    I --> J[Выгрузка по игровому времени]
    J --> K{Цель — стройка?}
    K -- да --> L[Доставка в смету задачи]
    K -- нет --> M[Добавление на склад]
    L --> A
    M --> A
```

### Последовательность: полный рейс

```mermaid
sequenceDiagram
    participant W as GameWorld
    participant R as RequestQueue
    participant D as Dispatcher
    participant T as Truck
    participant S as ResourceStore/буфер
    W->>R: syncRequests (задачи из очереди)
    W->>D: update(trucks)
    D->>R: next()
    R-->>D: заявка
    D->>D: выбрать источник и зарезервировать
    D->>T: assignJob + setPickupPath
    T-->>D: прибыл к источнику
    D->>T: arriveAtPickup
    T-->>D: погрузка завершена
    D->>S: remove(загружено)
    D->>T: setDeliveryPath
    T-->>D: прибыл к цели
    D->>T: arriveAtDelivery
    T-->>D: выгрузка завершена
    D->>W: settleDelivery(truck)
    W->>R: deliver(заявка)
    W->>W: стройка готова / склад пополнен
    T-->>D: idle
```

### Классы

```mermaid
classDiagram
    class GameWorld {
        +update(elapsedMs) void
        +syncRequests() void
        +settleDelivery(truck) void
        +getRequests() RequestQueue
        +getTrucks() Truck[]
    }
    class RequestQueue {
        +ensure(task, type, amount, priority) void
        +next() LogisticsRequest
        +reserve(request, amount) void
        +release(request, amount) void
        +deliver(request, amount) void
    }
    class LogisticsRequest {
        +getRequester() Building
        +getResourceType() ResourceType
        +getRemaining() number
        +getReserved() number
    }
    class Dispatcher {
        +update(world, trucks, elapsedMs) void
        +assign(truck, world) bool
    }
    class Truck {
        +assignJob(job) bool
        +arriveAtPickup() void
        +arriveAtDelivery() void
        +update(elapsedMs) void
        +getState() TruckState
        +getInfo() TruckInfo
    }
    class MineProduction {
        +update(elapsedMs) void
        +getBuffer() ResourceStore
        +take(amount) number
    }
    class WarehouseNetwork {
        +getWarehouses() Building[]
        +getStore(building) ResourceStore
    }
    class ConstructionTask {
        +deliver(type, amount) number
        +getRemaining(type) number
        +isReady() bool
    }

    GameWorld "1" *-- "1" RequestQueue
    GameWorld "1" *-- "1" Dispatcher
    GameWorld "1" *-- "0..*" Truck
    GameWorld "1" *-- "0..*" MineProduction
    GameWorld "1" *-- "1" WarehouseNetwork
    RequestQueue "1" o-- "0..*" LogisticsRequest
    Dispatcher --> RequestQueue
    Dispatcher --> WarehouseNetwork
    Dispatcher --> Truck
    Truck --> LogisticsRequest
    ConstructionTask --> Building
    MineProduction --> Deposit
```

ER-диаграмма не приводится: изменение не затрагивает схему БД.

## Таблица изменений

| Файл | Класс / модуль | Метод | Действие | Что меняется |
| --- | --- | --- | --- | --- |
| `src/logistics/RequestQueue.ts` | `LogisticsRequest` | `constructor(requester, type, amount, priority)` | добавляется | Получатель, ресурс, количество, приоритет |
| `src/logistics/RequestQueue.ts` | `LogisticsRequest` | `getRequester()`, `getResourceType()`, `getAmount()`, `getRemaining()`, `getReserved()`, `getPriority()` | добавляется | Геттеры заявки |
| `src/logistics/RequestQueue.ts` | `LogisticsRequest` | `reserve(amount)`, `release(amount)`, `deliver(amount)` | добавляется | Резерв и доставка с зажимом |
| `src/logistics/RequestQueue.ts` | `RequestQueue` | `ensure(task, type, amount, priority)` | добавляется | Создание/обновление заявки пары «задача + тип» |
| `src/logistics/RequestQueue.ts` | `RequestQueue` | `next()`, `removeFor(task)`, `list()`, `size()`, `isEmpty()` | добавляется | Порядок, удаление, обзор |
| `src/units/Truck.ts` | `Truck` | `constructor(map, cell)` | добавляется | Грузовик с ёмкостью и состоянием `idle` |
| `src/units/Truck.ts` | `Truck` | `assignJob(job)`, `setPickupPath(path)`, `arriveAtPickup()`, `setDeliveryPath(path)`, `arriveAtDelivery()`, `finishUnloading()`, `clearJob()` | добавляется | Переходы рейса |
| `src/units/Truck.ts` | `Truck` | `update(elapsedMs)`, `isLoadingDone()`, `isUnloadingDone()` | добавляется | Движение и таймеры погрузки/выгрузки |
| `src/units/Truck.ts` | `Truck` | `getCapacity()`, `getState()`, `getCargo()`, `getJob()`, `getInfo()` | добавляется | Снимок рейса |
| `src/logistics/Dispatcher.ts` | `LogisticsWorld` | интерфейс | добавляется | Узкий контракт окружения |
| `src/logistics/Dispatcher.ts` | `Dispatcher` | `constructor(requests, warehouses)` | добавляется | Заявки и склады |
| `src/logistics/Dispatcher.ts` | `Dispatcher` | `update(world, trucks, elapsedMs)` | добавляется | Выдача работ и переходы грузовиков |
| `src/logistics/Dispatcher.ts` | `Dispatcher` | `assign(truck, world)`, `assignDemand(...)`, `assignSupply(...)`, `reserve/release` | добавляется | Резервирование и выбор источника/цели |
| `src/units/Unit.ts` | `UnitInfo` | — | изменяется | Необязательные `state`, `cargoType`, `cargoAmount` |
| `src/buildings/MineProduction.ts` | `MineProduction` | `constructor(building, deposit, bufferCapacity?)` | изменяется | Склад заменён буфером |
| `src/buildings/MineProduction.ts` | `MineProduction` | `update(elapsedMs)`, `produceOnce()` | изменяется | Добыча в буфер, полный буфер стоит |
| `src/buildings/MineProduction.ts` | `MineProduction` | `getBuffer()`, `getResourceType()`, `take(amount)` | добавляется | Забор грузовиком |
| `src/construction/ConstructionTask.ts` | `ConstructionTask` | `deliver(type, amount)` | изменяется | Частичная доставка вместо всей сметы |
| `src/construction/ConstructionTask.ts` | `ConstructionTask` | `getRemaining(type)` | добавляется | Остаток сметы по типу |
| `src/construction/ConstructionQueue.ts` | `ConstructionQueue` | `nextReady()`, `list()` | добавляется | Готовая задача и обзор очереди |
| `src/economy/WarehouseNetwork.ts` | `WarehouseNetwork` | `getWarehouses()` | добавляется | Список зданий-складов |
| `src/economy/WarehouseNetwork.ts` | `WarehouseNetwork` | `add`, `findStoreWithRoom`, `canAfford`, `pay`, `take`, `takeFrom` | удаляется | Стабы этапа 2 заменены логистикой |
| `src/core/GameWorld.ts` | `GameWorld` | `constructor(map)` | изменяется | Заявки, диспетчер, грузовики |
| `src/core/GameWorld.ts` | `GameWorld` | `spawnTrucks(spot)` | изменяется | Создаёт `Truck` |
| `src/core/GameWorld.ts` | `GameWorld` | `update(elapsedMs)` | изменяется | Тик логистики по порядку |
| `src/core/GameWorld.ts` | `GameWorld` | `syncRequests()`, `tickTrucks(elapsedMs)`, `settleDelivery(truck)`, `resolveTaskFor(building)` | добавляется | Синхронизация заявок и разгрузка |
| `src/core/GameWorld.ts` | `GameWorld` | `dispatchTo`, `tryDispatch`, `startTask` | изменяется | Только `isReady()`, без оплаты |
| `src/core/GameWorld.ts` | `GameWorld` | `canAfford`, `payForTask` | удаляется | Смета больше не списывается при старте |
| `src/core/GameWorld.ts` | `GameWorld` | `getRequests()`, `getTrucks()` | добавляется | Доступ для сцены и тестов |
| `src/config/gameConfig.ts` | `gameConfig` | — | изменяется | `truckLoadSeconds`, `truckUnloadSeconds`, `mine.bufferCapacity` |
| `src/scene/SceneRenderer.ts` | `SceneRenderer` | `drawUnit(unit)`, `updateUnit(unit)` | изменяется | Подпись состояния грузовика |
| `tests/unit/tooling/LayerBoundaries.test.ts` | — | — | изменяется | Каталог `logistics` |
| `tests/helpers/scene.ts` | — | — | изменяется | Стаб подписи состояния, если понадобится |
| `tests/unit/**`, `tests/integration/**` | — | — | добавляется/изменяется | См. таблицу тестов |
| `STEPS.md` | — | — | изменяется | Чек-лист этапа 3 |
| `AGENTS.md` | — | — | изменяется | Раскладка `logistics/`, `units/Truck.ts` |
| `DESIGN-DOC.md` | — | — | изменяется | Раздел 15 «Текущее состояние кода» |

## Таблица API

| Модуль | Метод | Сигнатура | Возвращает | Ошибки / побочные эффекты |
| --- | --- | --- | --- | --- |
| `LogisticsRequest` | `constructor` | `constructor(requester: Building, type: ResourceType, amount: number, priority: number)` | заявка | `amount <= 0` → заявка на 0 |
| `LogisticsRequest` | `getRequester` | `getRequester(): Building` | получатель | — |
| `LogisticsRequest` | `getResourceType` | `getResourceType(): ResourceType` | тип ресурса | — |
| `LogisticsRequest` | `getAmount` / `getRemaining` | `(): number` | требуется / осталось | Остаток = `amount − delivered − reserved` |
| `LogisticsRequest` | `getReserved` | `getReserved(): number` | зарезервировано | — |
| `LogisticsRequest` | `reserve` / `release` | `(amount: number): void` | — | Не уходит в минус |
| `LogisticsRequest` | `deliver` | `deliver(amount: number): number` | принято | Не выше остатка |
| `RequestQueue` | `ensure` | `ensure(task: ConstructionTask, type: ResourceType, amount: number, priority: number): void` | — | Создаёт или обновляет пару |
| `RequestQueue` | `next` | `next(): LogisticsRequest \| null` | заявка | Приоритет, затем FIFO |
| `RequestQueue` | `removeFor` | `removeFor(task: ConstructionTask): void` | — | Убирает заявки задачи |
| `RequestQueue` | `list` / `size` / `isEmpty` | `(): LogisticsRequest[]` / `number` / `boolean` | обзор | `list` — копия |
| `Truck` | `constructor` | `constructor(map: UnitMap, cell: Point)` | грузовик | Тип `truck`, HP из конфига |
| `Truck` | `assignJob` | `assignJob(job: TruckJob): boolean` | назначено | `false`, если не `idle` |
| `Truck` | `setPickupPath` / `setDeliveryPath` | `(cells: Point[]): void` | — | Путь через `Unit.setPath` |
| `Truck` | `arriveAtPickup` / `arriveAtDelivery` | `(): void` | — | Переход в `loading` / `unloading` |
| `Truck` | `finishUnloading` / `clearJob` | `(): void` | — | Освобождение к `idle` |
| `Truck` | `update` | `update(elapsedMs: number): void` | — | Движение и таймеры |
| `Truck` | `isLoadingDone` / `isUnloadingDone` | `(): boolean` | таймер истёк | — |
| `Truck` | `getCapacity` | `getCapacity(): number` | ёмкость | Из конфига |
| `Truck` | `getState` | `getState(): TruckState` | состояние | — |
| `Truck` | `getCargo` | `getCargo(): TruckCargo \| null` | груз | — |
| `Truck` | `getJob` | `getJob(): TruckJob \| null` | работа | — |
| `Truck` | `getInfo` | `getInfo(): TruckInfo` | снимок | Расширяет `UnitInfo` |
| `Dispatcher` | `constructor` | `constructor(requests: RequestQueue, warehouses: WarehouseNetwork)` | диспетчер | — |
| `Dispatcher` | `update` | `update(world: LogisticsWorld, trucks: Truck[], elapsedMs: number): void` | — | Выдаёт работы и ведёт переходы |
| `Dispatcher` | `assign` | `assign(truck: Truck, world: LogisticsWorld): boolean` | выдана ли работа | Резерв при выдаче |
| `MineProduction` | `constructor` | `constructor(building: Building, deposit: Deposit, bufferCapacity?: number)` | рудник | По умолчанию из конфига |
| `MineProduction` | `update` | `update(elapsedMs: number): void` | — | Добыча в буфер, полный стоит |
| `MineProduction` | `getBuffer` | `getBuffer(): ResourceStore` | буфер | — |
| `MineProduction` | `getResourceType` | `getResourceType(): ResourceType` | тип руды | Из месторождения |
| `MineProduction` | `take` | `take(amount: number): number` | фактически взято | Уменьшает буфер |
| `ConstructionTask` | `deliver` | `deliver(type: ResourceType, amount: number): number` | принято | Не выше сметы по типу |
| `ConstructionTask` | `getRemaining` | `getRemaining(type: ResourceType): number` | остаток | — |
| `ConstructionQueue` | `nextReady` | `nextReady(): ConstructionTask \| null` | готовая задача | Снимает из очереди |
| `ConstructionQueue` | `list` | `list(): ConstructionTask[]` | задачи | Копия |
| `WarehouseNetwork` | `getWarehouses` | `getWarehouses(): Building[]` | склады | Копия |
| `GameWorld` | `update` | `update(elapsedMs: number): void` | — | Тик директора, заявок, логистики, строителей, добычи |
| `GameWorld` | `syncRequests` | `syncRequests(): void` | — | Заявки для задач очереди |
| `GameWorld` | `tickTrucks` | `tickTrucks(elapsedMs: number): void` | — | Движение и переходы |
| `GameWorld` | `settleDelivery` | `settleDelivery(truck: Truck): void` | — | Смета или склад |
| `GameWorld` | `resolveTaskFor` | `resolveTaskFor(building: Building): ConstructionTask \| null` | задача | — |
| `GameWorld` | `getRequests` / `getTrucks` | `(): RequestQueue` / `Truck[]` | подсистема | `getTrucks` — копия |
| `GameWorld` | `getMap` / `getStore` / `getBuildings` / `getUnits` / `getQueue` / `getUnitAt` | как на этапе 2 | подсистемы | Без изменений |
| `SceneRenderer` | `drawUnit` / `updateUnit` | `(unit: Unit): void` | — | Подпись состояния грузовика |
| `gameConfig` | `units.truckLoadSeconds`, `units.truckUnloadSeconds`, `production.mine.bufferCapacity` | числа | — | Значения из решения 9 |

Серверного API изменение не добавляет.

## Таблица тестов

| Файл тестов | Тестовый метод | Что проверяет |
| --- | --- | --- |
| `tests/unit/logistics/RequestQueue.test.ts` | «приоритет получателя» | больший приоритет выдаётся первым |
| `tests/unit/logistics/RequestQueue.test.ts` | «равный приоритет FIFO» | раньше созданная первой |
| `tests/unit/logistics/RequestQueue.test.ts` | «резервирование не даёт взять дважды» | второй резерв не проходит |
| `tests/unit/logistics/RequestQueue.test.ts` | «освобождение резерва» | резерв снимается |
| `tests/unit/logistics/RequestQueue.test.ts` | «доставка уменьшает остаток» | `deliver` снижает `getRemaining` |
| `tests/unit/logistics/RequestQueue.test.ts` | «ensure не дублирует пару» | повторный `ensure` обновляет одну заявку |
| `tests/unit/logistics/RequestQueue.test.ts` | «removeFor убирает заявки задачи» | очередь без заявок задачи |
| `tests/unit/logistics/RequestQueue.test.ts` | «пустая очередь» | `next` → `null` |
| `tests/unit/units/Truck.test.ts` | «новая ёмкость и состояние» | ёмкость из конфига, `idle` |
| `tests/unit/units/Truck.test.ts` | «погрузка длится игровое время» | `loading` держится секунды, затем готово |
| `tests/unit/units/Truck.test.ts` | «выгрузка освобождает грузовик» | `unloading` → `idle` |
| `tests/unit/units/Truck.test.ts` | «занятый не берёт вторую работу» | второй `assignJob` → `false` |
| `tests/unit/units/Truck.test.ts` | «снимок содержит состояние и груз» | `getInfo().state`, `cargoType`, `cargoAmount` |
| `tests/unit/units/Truck.test.ts` | «нулевое время не тикает» | таймер и путь не меняются |
| `tests/unit/logistics/Dispatcher.test.ts` | «свободный грузовик берёт заявку» | работа выдана, путь задан |
| `tests/unit/logistics/Dispatcher.test.ts` | «источник — ближайший склад с ресурсом» | выбран ближайший |
| `tests/unit/logistics/Dispatcher.test.ts` | «нет ресурса — заявка ждёт» | работа не выдана |
| `tests/unit/logistics/Dispatcher.test.ts` | «произведённое без заявок едет на склад» | цель — склад с местом |
| `tests/unit/logistics/Dispatcher.test.ts` | «все склады полны — ждёт» | предложение не выдаётся |
| `tests/unit/logistics/Dispatcher.test.ts` | «цель по ёмкости и расстоянию» | ближайший склад с местом |
| `tests/unit/logistics/Dispatcher.test.ts` | «путь не найден — заявка возвращается» | резерв снят |
| `tests/unit/logistics/Dispatcher.test.ts` | «полный рейс меняет состояния» | `idle → to_pickup → loading → to_delivery → unloading → idle` |
| `tests/unit/buildings/MineProduction.test.ts` | «добыча в буфер» | месторождение −1, буфер +1 |
| `tests/unit/buildings/MineProduction.test.ts` | «буфер полон — добыча стоит» | остаток месторождения не меняется |
| `tests/unit/buildings/MineProduction.test.ts` | «буфер освободился — добыча идёт» | после `take` добыча возобновляется |
| `tests/unit/buildings/MineProduction.test.ts` | «take уменьшает буфер» | фактически взятое и остаток |
| `tests/unit/buildings/MineProduction.test.ts` | «неактивный рудник не добывает» | состояние `planned` |
| `tests/unit/construction/ConstructionTask.test.ts` | «частичная доставка не готова» | `isReady` ложно |
| `tests/unit/construction/ConstructionTask.test.ts` | «полная доставка готова» | `isReady` истинно |
| `tests/unit/construction/ConstructionTask.test.ts` | «доставка сверх сметы» | принято только до сметы |
| `tests/unit/construction/ConstructionQueue.test.ts` | «nextReady пропускает неготовые» | готовая задача снимается, не готовая остаётся |
| `tests/unit/construction/ConstructionQueue.test.ts` | «list отдаёт копию» | изменение копии не ломает очередь |
| `tests/unit/economy/WarehouseNetwork.test.ts` | «склады хранят отдельно» | остатки не смешиваются |
| `tests/unit/economy/WarehouseNetwork.test.ts` | «getWarehouses список» | здания-склады в порядке добавления |
| `tests/unit/economy/WarehouseNetwork.test.ts` | «getTotal суммарный» | сумма по складам |
| `tests/unit/core/GameWorld.test.ts` | «старт создаёт грузовики» | 2 грузовика `Truck`, в общем списке |
| `tests/unit/core/GameWorld.test.ts` | «стройка ждёт доставки» | без доставки прогресс не идёт |
| `tests/unit/core/GameWorld.test.ts` | «стройка стартует после доставки» | после `deliver` строитель берёт задачу |
| `tests/unit/core/GameWorld.test.ts` | «рудник копит буфер» | добыча в буфер, не на склад |
| `tests/unit/core/GameWorld.test.ts` | «syncRequests создаёт заявки» | по заявке на тип сметы |
| `tests/unit/core/GameWorld.test.ts` | «settleDelivery кладёт на склад» | ресурс на выбранном складе |
| `tests/unit/scene/SceneRenderer.test.ts` | «грузовик с подписью состояния» | текст `погрузка`/`выгрузка` |
| `tests/unit/scene/SceneRenderer.test.ts` | «refresh обнуляет подпись» | вне погрузки текст пуст |
| `tests/unit/config/gameConfig.test.ts` | «время погрузки и буфер» | новые значения конфига |
| `tests/unit/tooling/LayerBoundaries.test.ts` | существующий тест | `logistics` без Phaser/Vue |
| `tests/integration/LogisticsCycle.test.ts` | «склад → стройка» | грузовик доставляет смету, задача стартует |
| `tests/integration/LogisticsCycle.test.ts` | «рудник → склад» | добыча вывозится в буфер и на склад |
| `tests/integration/LogisticsCycle.test.ts` | «стройка без доставки не стартует» | задача ждёт, здание не активно |

## Risks / Trade-offs

- [Резервирование и реальное состояние склада могут разойтись между выдачей и погрузкой] →
  резерв живёт в диспетчере, при срыве рейса снимается; при погрузке списание атомарно, а при
  неудаче работа возвращается в очередь.
- [Склад может заполниться, пока грузовик везёт на него ресурс] → `settleDelivery` пробует
  другие склады, иначе оставляет груз в грузовике и повторяет на следующем тике; тест «все
  склады полны — ждёт».
- [Рост домена ломает 100 % покрытия] → каждый модуль получает тесты вместе с реализацией,
  стабы этапа 2 удаляются, а не оставляются «на память».
- [Несколько заявок одной задачи конкурируют за один склад] → источник выбирается по
  доступному остатку с учётом резерва; тест «нет ресурса — заявка ждёт».
- [Подпись грузовика добавляет Phaser-объект на юнита] → используется уже застабленный `text`,
  остальные юниты без подписи; тест на пустой текст вне погрузки.
- [Порядок `update` влияет на исход] → порядок зафиксирован в решении 7 и проверяется
  интеграционным тестом полного рейса.
- [Смена сигнатуры `deliver` ломает тесты этапа 2] → в том же изменении обновляются
  `ConstructionTask.test` и `GameWorld.test`; критерий — зелёные `npm run tests`.

## Migration Plan

1. Добавить конфиг, каталог `logistics` в проверку слоёв и тесты конфига.
2. Реализовать `LogisticsRequest`/`RequestQueue` с тестами.
3. Реализовать `Truck` с тестами.
4. Перевести `MineProduction` на буфер и обновить тесты.
5. Перевести `ConstructionTask` на частичную доставку, добавить `nextReady`/`list` с тестами.
6. Реализовать `Dispatcher` с тестами выбора и полного рейса.
7. Встроить логистику в `GameWorld`, удалить стабы, обновить тесты и интеграционный цикл.
8. Обновить `SceneRenderer` и тесты подписи; затем `STEPS.md`, `AGENTS.md`, `DESIGN-DOC.md`.
9. Прогнать `npm run tests` (100 %), `npm run build`, ревью инкапсуляции и сложности.
