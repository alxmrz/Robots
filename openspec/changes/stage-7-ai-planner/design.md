# Design: ИИ-планировщик (этап 7)

## Context

См. `proposal.md` — Why; `specs/ai-planner/spec.md` и `specs/construction/spec.md` — требования.
Текущее состояние, влияющее на подход:

- `src/construction/DebugDirector.ts` — временный сценарный директор из этапа 5: по таймеру
  `director.intervalMs` ставит здания из `director.buildings`, рудники из `director.mining`,
  тянет ЛЭП и заполняет программу завода. Внутри уже есть готовые куски, которые переезжают в
  планировщик: поиск места под рудник (`findDepositSpot`, `cellFits`), поиск свободной площадки
  (`findFreeSpot`, `scanRect`), постановка задачи (`placeAt`).
- `src/construction/RoadPlanner.ts` — подъезд от сети к новой площадке; `plan(map, queue, building)`
  идемпотентен по занятым клеткам (уже запланированная дорога занимает клетку и пропускается).
- `src/construction/PowerLinePlanner.ts` — `plan(map, queue, from, target, budget)`; бюджет клеток
  сейчас приходит из `director.powerLineBudget`.
- `src/construction/ConstructionQueue.ts` — `list()`, `size()`, `add()`, `remove()`, сортировка
  «стройка раньше ремонта», приоритет, FIFO. Планировщику достаточно `add`/`list`/`size`.
- `src/core/GameWorld.ts` — оркестратор, порядок `update` фиксирован (DESIGN-DOC 15.1); уже
  реализует `LogisticsWorld`, `ProductionWorld`, `PowerWorld`; планировщик подключается тем же
  образом.
- `src/economy/WarehouseNetwork.ts` — `getTotal(type)`, `getStores()`; суммарная ёмкость считается
  по `getStores()`. Склада нет в списке — учёт сети.
- `src/production/ProductionManager.ts` — производитель на активное здание; программы завода
  доступны только как подписи в `ProductionInfo` (`queue: string[]` — русские метки), а
  планировщику нужны ключи заказов для дедупликации.
- `src/energy/PowerNetwork.ts` — `isPowered(building)`, `getInfo(): PowerInfo`,
  `getLineZones(): PowerLineZone[]`; спрос в `PowerInfo.consumption` считается только по покрытым
  потребителям.
- `src/world/WorldMap.ts` / `Tile.ts` — добавление здания занимает клетки; удаления нет. У
  `Tile` есть `building`, `deposit`, `occupied`, `passable`, `cost`, `speedMultiplier`.
- `src/buildings/Building.ts` — `damage()` переводит здание в `destroyed` при нулевой прочности;
  объект остаётся в карте и продолжает занимать клетки.
- Правила проекта: домен без Phaser/Vue, ≤ 1 точка ветвления на метод, все числа в конфиге,
  покрытие 100 %, `tests/unit/tooling/LayerBoundaries.test.ts` перечисляет доменные каталоги.

Подтверждено владельцем при планировании: интервал 2 с; одно решение за такт в порядке
«ремонт/восстановление → энергия → добыча → переработка → ёмкость → юниты»; порог ресурса 100;
свободная ёмкость 20 %; два свободных строителя; лимит очереди 10 задач; лимит программы завода
3 заказа; сценарный директор удаляется.

## Goals / Non-Goals

**Goals:**

- Доменный каталог `src/ai/` без Phaser/Vue; узкий контракт `PlanningWorld`, который реализует
  `GameWorld`, чтобы правила планировщика тестировались на стабе.
- Один шаг планировщика в фиксированном тике; только игровое время, никаких `Date.now()`.
- Каждое правило П# — отдельный маленький класс-потребность с предсказуемым решением, чтобы
  тест читал то же, что делает игра.
- Восстановление разрушенного как штатный путь: карта освобождает клетки, планировщик решает, что
  строить заново.
- Детерминизм: одинаковый seed и состояние мира → одинаковые задачи.

**Non-Goals:**

- Режим бога и поражение при потере штаба — этап 8; планировщик просто не отстраивает штаб.
- Оптимизация дорожной сети (кольца, перекладка, снос лишних дорог) — используется текущий
  `RoadPlanner`.
- Нейросетевой планировщик и сменный интерфейс стратегий — вне MVP; остаются классы потребностей
  за стабильным `Planner`.
- HUD планировщика, ручное управление постройками, армия, бесконечная карта — вне этапа.
- Ремонт юнитов и восполнение боевых потерь — открытые вопросы DESIGN-DOC, не этап 7.

## Decisions

### 1. Планировщик — короткий цикл поверх списка потребностей

```ts
export default class Planner {
  public update(elapsedMs: number): void;   // копит время, на интервале вызывает evaluate()
  public evaluate(): void;                  // одно решение или пустой такт
}
```

- `Planner` держит только `elapsedMs` и упорядоченный список `PlannerNeed[]`. На такте перебирает
  потребности по порядку и останавливается на первой, которая вернула `true` («решение принято»).
- Каждая потребность — отдельный класс с одним публичным методом `plan(): boolean`:
  `RestorationNeed`, `EnergyNeed`, `MiningNeed`, `RefiningNeed`, `StorageNeed`, `WorkforceNeed`.
- Почему так, а не «одна большая функция `decide()`»: порядок из П2 становится физическим
  порядком массива (его видно в одном месте), а правило проекта «≤ 1 точка ветвления на метод»
  выдерживается без каскада приватных методов.

**Альтернатива:** одна функция-стратегия с `switch` по типу потребности. Отклонена: `switch` —
это многопутевая ветка в одном методе; тесты на каждое правило цеплялись бы за общий вход.

### 2. `PlanningWorld` — узкий контракт, `GameWorld` его реализует

```ts
export interface PlanningWorld {
  getBuildings(): Building[];
  getDeposits(): Deposit[];
  getStorageTotal(type: ResourceType): number;
  getStorageFree(): number;
  getStorageCapacity(): number;
  canAfford(cost: BuildingCost): boolean;
  isPowered(building: Building): boolean;
  getPowerInfo(): PowerInfo;
  getBuilders(): Builder[];
  getTrucks(): Truck[];
  getPendingRequests(): number;
  canSpawnUnit(): boolean;
  getQueue(): ConstructionQueue;
  getRegistry(): BuildingRegistry;
  getPlacement(): BuildingPlacement;
  getMap(): WorldMap;
  planRoadTo(building: Building): void;
  planPowerLinesTo(target: Building): boolean;
  getFactoryProgram(building: Building): ProductionOrderKey[];
  addProductionOrder(building: Building, key: ProductionOrderKey): boolean;
  takePendingRebuild(): BuildingType | null;
}
```

- `GameWorld` реализует `PlanningWorld` рядом с существующими контрактами; `Planner` создаётся в
  конструкторе `GameWorld` и получает `this`.
- `getStorageFree()` / `getStorageCapacity()` — суммы по `WarehouseNetwork.getStores()`.
- `canAfford(cost)` — сравнение `getStorageTotal` по каждому типу сметы; проверка на момент
  планирования, без резервирования.
- `getPendingRequests()` — число заявок с непокрытым остатком из `RequestQueue.list()`.
- Почему не передавать `GameWorld` целиком: циклический импорт `ai → core` и стаб на весь мир в
  каждом тесте; остальные подсистемы уже работают по такому же узкому контракту.

**Альтернатива:** планировщик как метод `GameWorld`. Отклонена: `GameWorld` станет ещё больше, а
правила будет невозможно тестировать по одному.

### 3. Дедупликация — по присутствию здания, без «журнала решений»

- Потребность не ставит задачу, если в карте уже есть здание того же типа в состоянии
  `planned`, `under_construction` или `active`. Для рудников ключ — тип ресурса месторождения:
  проверяется рудник на месторождении этого типа.
- `EnergyNeed` дополнительно не планирует линию, если в карте есть ЛЭП в `planned` или
  `under_construction`: незавершённая цепочка считается «линия уже планируется».
- Программа завода дедуплицируется по ключам: `getFactoryProgram(factory)` отдаёт текущий заказ и
  очередь; повторно тот же ключ не добавляется.
- Почему не журнал поставленных задач: жизненный цикл задачи уже виден в мире (здание живёт на
  карте с `planned` до `active`), а журнал пришлось бы чистить при разрушении, отмене и загрузке.
  Состояние мира — единственный источник истины.

**Альтернатива:** `PlanningLedger` с ключом «потребность + координата» и ручной инвалидацией.
Отклонена: лишнее состояние, которое рассинхронизируется при разрушении и ремонте.

### 4. Пороги и лимиты — в `gameConfig.planner`

```ts
planner: {
  intervalMs: 2000;
  queueLimit: 10;
  programLimit: 3;
  resourceThreshold: 100;
  freeCapacityRatio: 0.2;
  freeBuildersMinimum: 2;
  powerLineBudget: 40;
}
```

- `director` из конфига удаляется вместе с `DebugDirector`.
- Числа читаются только потребностями через `gameConfig`; `Planner` знает лишь `intervalMs`
  и `queueLimit`.
- Почему порог ресурса один на все типы, а не карта по типам: MVP-балансировка, правила П3 не
  различают ресурсы; отдельные пороги — отдельная задача баланса.

**Альтернатива:** пороги внутри классов потребностей. Отклонена: правило «все числа в
`gameConfig`» прямое, и тест конфига уже проверяет значения.

### 5. Поиск места: ближайшее к стартовой зоне, детерминированный обход

- `PlannerPlacement` (в `src/ai/`) получает `WorldMap`, `BuildingPlacement`, `BuildingRegistry`.
- Рудник: перебирает месторождения нужного типа, у которых есть запас и свободная клетка под
  площадку с проходимым соседом; сортирует по расстоянию до центра стартовой зоны, при равенстве —
  по `y`, затем `x`. Первое подходящее — площадка.
- Не рудник: перебирает клетки карты в порядке «расстояние до центра стартовой зоны, затем `y`,
  затем `x`»; принимает клетку, если `placement.canPlace` и у площадки есть сосед с активным
  зданием или дорогой. Если таких нет — берётся первая подходящая по тому же порядку свободная
  клетка (подъезд к ней проложит `RoadPlanner` от ближайшей сети).
- После постановки здания вызывается `world.planRoadTo(building)`; для проходимых зданий (дорога,
  ЛЭП) `RoadPlanner` сам не ставит дорогу.
- Почему не случайный поиск: детерминизм (П11) и предсказуемость тестов; при этом обход по
  расстоянию даёт «рядом с базой», как требует П9.

**Альтернатива:** переиспользовать приватные методы `DebugDirector`. Отклонена: директор
удаляется, а его поиск не знает про сеть и детерминированный порядок.

### 6. Потребности решают только свою нужду и не трогают чужие

Порядок и алгоритмы (по одному решению на такт):

1. **`RestorationNeed`** (П10).
   - Повреждённое (`0 < hp < maxHp`, состояние `active`) и без задачи ремонта в очереди →
     `queue.add(ConstructionTask.forRepair(building))`.
   - Иначе `world.takePendingRebuild()`; если тип пришёл — строит его как новое здание: рудник —
     на месторождение того же типа, остальные — на свободную площадку. Штаб в `pendingRebuild` не
     попадает (`GameWorld` его не записывает).
   - Почему восстановление первым: разрушенное здание уже освободило клетки и не работает;
   остальные потребности всё равно увидят мир без него на следующем такте. Ремонт в общей
   очереди уступает стройке по существующему правилу `ConstructionQueue`.
2. **`EnergyNeed`** (П4).
   - `uncovered` — активные потребители (`getConsumption() > 0`) без питания; пусто → `false`.
   - Нет ни одной АЭС (`planned|under_construction|active`) → ставит АЭС.
   - Активной АЭС нет (строится) → `false`.
   - `PowerInfo.consumption > PowerInfo.output` → нужное число АЭС
     `ceil(consumption / powerPlantOutput)`; если всех АЭС меньше — ставит АЭС.
   - Есть незавершённая ЛЭП → `false` (линия уже планируется).
   - Иначе выбирает первого непокрытого потребителя в порядке карты и вызывает
     `world.planPowerLinesTo(target)`; если цепочка не влезла в бюджет — `false`, повтор на
     следующем такте.
   - Почему отдельно «нет АЭС» и «мощности мало»: П4 различает эти случаи; в первом нужен
     источник, во втором — ещё один, а не линия.
3. **`MiningNeed`** (П3).
   - Для каждого типа из `economy.minableResources` (фиксированный порядок): если
     `getStorageTotal(type) < resourceThreshold` и нет рудника этого типа, у которого месторождение
     не исчерпано и который не `destroyed`, а на карте есть месторождение с запасом → ставит
     рудник.
   - Почему порядок из конфига: он же порядок генерации карты, поэтому мир с одним seed даёт
     одинаковые решения.
4. **`RefiningNeed`** (П5, П7).
   - Нет завода и `getStorageTotal(iron_ore) + getStorageTotal(copper_ore) > 0` → ставит завод.
   - Нет преобразователя, есть уран и `getStorageTotal(fuel) < resourceThreshold` → ставит
     преобразователь.
   - Активный завод есть → добирает программу: `steel` при стали ниже порога и железной руде,
     `wire` при проводе ниже порога и медной руде, `builder`/`truck` по правилу юнитов; не больше
     `programLimit` заказов и без ключей, которые уже стоят.
   - Почему программа в этой же потребности: П7 — про содержание программы, и источник данных у
     неё тот же снимок склада.
5. **`StorageNeed`** (П6): `getStorageFree() / getStorageCapacity() < freeCapacityRatio`,
   `canAfford(warehouse)` и нет склада в `planned|under_construction` → ставит склад.
6. **`WorkforceNeed`** (П8): активный завод и место в программе; свободных строителей меньше
   `freeBuildersMinimum` → заказ `builder`; иначе непокрытых заявок больше свободных грузовиков →
   заказ `truck`; `canSpawnUnit()` ограничивает лимитом 50.

### 7. Разрушение — жизненный цикл мира, выбор восстановления — планировщик

- `GameWorld.cleanupDestroyed()` выполняется каждый тик до планировщика:
  - находит здания в состоянии `destroyed`;
  - снимает задачи очереди по этому зданию, заявки на его смету и задачу со строителя;
  - `map.removeBuilding(building)` освобождает клетки;
  - `store.removeWarehouse(building)` и `production.forget(building)` убирают склад и производителя;
  - запоминает тип в `pendingRebuilds` (кроме `hq`).
- `WorldMap.removeBuilding` проходит по клеткам площадки и вызывает новый `Tile.releaseBuilding()`:
  клетка теряет здание, возвращает стоимость и множитель скорости по умолчанию, а занятость
  переходит к месторождению, если оно на клетке есть (`occupied = deposit !== null`,
  `passable = deposit === null`). Иначе рудник после сноса оставил бы непроходимую клетку.
- `takePendingRebuild()` отдаёт тип по одному; планировщик ставит его как новое здание.
- Почему не «отстраивать прямо в момент разрушения»: разрушение может произойти в любом тике
  (этап 8 — метеорит), а решение о месте — дело планировщика; разделение оставляет мир
  консистентным, даже если планировщик в этот такт занят другой нуждой.

**Альтернатива:** удалять здание прямо в `Building.damage()`. Отклонена: `Building` не знает ни
карты, ни очереди, ни складов — это ровно та зависимость, которую избегают остальные подсистемы.

### 8. Программа завода: ключи, а не метки

- `Producer` получает `getCurrentKey(): ProductionOrderKey | null`.
- `FactoryProduction.getProgramKeys(): ProductionOrderKey[]` — текущий ключ (если есть) и ключи
  программы в порядке очереди.
- `ProductionManager.getProgramKeys(building): ProductionOrderKey[]`.
- `GameWorld.getFactoryProgram(building)` делегирует в `ProductionManager`.
- Почему не парсить `ProductionInfo.queue` (русские метки): метка — текст для панели, и
  сравнение по ней сломается при смене подписи.

**Альтернатива:** добавить ключи в `ProductionInfo`. Отклонена: снимок панели стал бы нести
внутренние ключи, которые интерфейсу не нужны.

### 9. Тик мира: уборка, планировщик, затем существующие подсистемы

```
GameWorld.update(elapsedMs)
  ├─ cleanupDestroyed()        // разрушенное освобождает клетки, тип уходит в pendingRebuilds
  ├─ planner.update(elapsedMs) // одно решение на такте, ставит здание/задачу/заказ
  ├─ syncRequests()            // заявки по новой смете появляются в этом же тике
  ├─ dispatcher.update(...)
  ├─ tickTrucks(...)
  ├─ dispatchTasks()
  ├─ tickBuilders(...)
  ├─ tickPower(...)
  ├─ syncMines(...)
  ├─ tickMines(...)
  └─ tickProduction(...)
```

- Планировщик стоит выше `syncRequests`: поставленная задача получает заявки на ресурсы в том же
  тике, и грузовик не ждёт следующего.
- `cleanupDestroyed` выше планировщика: восстановление видит уже освобождённые клетки.
- Почему не отдельный `tickPlanner` в конце: тогда заявки новой задачи появлялись бы через тик, а
  тест «задача и заявки в одном такте» стал бы недетерминированным по времени.

**Альтернатива:** планировщик в `Level` (адаптере). Отклонена: решения — доменное поведение,
сцена лишь тикает мир.

### 10. Сценарный директор удаляется целиком

- Удаляются `src/construction/DebugDirector.ts`, его тесты и секция `director` конфига.
- Тесты, которые раньше отключали директора (`EnergyGrid`, `ProductionCycle`), отключают
  планировщик тем же приёмом (`(world as unknown as { planner: … }).planner.update = () => …`).
- `tests/integration/BuildAndMine.test.ts` переписывается на планировщик: первый рудник ставит он.
- Почему не оставить директор «за флагом»: два источника задач дают дубли и недетерминизм, а
  этап 7 по определению заменяет директора.
- Адрес снятия временного упрощения — этот же этап; пометок «временно» не остаётся.

## Risks / Trade-offs

- **Одно решение за такт при 2 с замедляет старт** → первый рудник появляется к ~2 с, АЭС и ЛЭП —
  позже; это подтверждённое правило П2. Демо этапа показывает рост, а не мгновенную базу.
- **Ремонт первым может задерживать развитие** → ремонт ставится только при наличии повреждённого
  здания без задачи, а очередь ограничена; при перегрузке задач планировщик молчит (лимит 10), и
  ремонт рассасывается вместе с очередью.
- **Планировщик не видит только что поставленное в ёмкость** → склад в `planned` не увеличивает
  `getStorageCapacity`, поэтому дедупликация по присутствию склада обязательна; она же защищает от
  ежесекундной постановки.
- **Энергетический тупик без провода** → каждая клетка ЛЭП требует провод; при исчерпании провода
  `planPowerLinesTo` вернёт `false`, потребители останутся без питания, а планировщик повторит
  попытку на следующем такте. Разрыв закрывает производство провода (П7) и запас на старте.
- **Очередь из одних дорог** → `RoadPlanner` ставит дороги как обычные задачи; при лимите 10
  задачи на само здание могут ждать. Это ожидаемое поведение: дорога нужна раньше, чем грузовик
  доедет.
- **Восстановление рудника на исчерпанном месторождении** → `MiningNeed`/`PlannerPlacement`
  выбирают месторождение с запасом; если такого нет, тип остаётся в `pendingRebuilds` и ждёт.
- **Разрушение в одном тике с планированием** → `cleanupDestroyed` идёт до планировщика, поэтому
  планировщик никогда не видит `destroyed` и не ставит дубль поверх старого здания.

## Таблица изменений

| Файл | Класс / функция | Метод | Действие | Что меняется | Правило |
| --- | --- | --- | --- | --- | --- |
| `src/ai/Planner.ts` | `Planner` | `update(elapsedMs)`, `evaluate()` | добавляется | Такт 2 с, одно решение в порядке потребностей | П1, П2 |
| `src/ai/PlanningWorld.ts` | `PlanningWorld` | — | добавляется | Узкий контракт мира для планировщика | П1–П11 |
| `src/ai/PlannerNeed.ts` | `PlannerNeed` | `plan(): boolean` | добавляется | Общий контракт потребности | П2 |
| `src/ai/RestorationNeed.ts` | `RestorationNeed` | `plan()` | добавляется | Ремонт повреждённого и восстановление разрушенного | П10 |
| `src/ai/EnergyNeed.ts` | `EnergyNeed` | `plan()` | добавляется | АЭС по нехватке выработки, ЛЭП до непокрытого потребителя | П4 |
| `src/ai/MiningNeed.ts` | `MiningNeed` | `plan()` | добавляется | Рудник под дефицит ресурса | П3 |
| `src/ai/RefiningNeed.ts` | `RefiningNeed` | `plan()` | добавляется | Завод, преобразователь и программа завода из потребностей | П5, П7 |
| `src/ai/StorageNeed.ts` | `StorageNeed` | `plan()` | добавляется | Склад по заполнению ёмкости | П6 |
| `src/ai/WorkforceNeed.ts` | `WorkforceNeed` | `plan()` | добавляется | Строитель и грузовик под нагрузку | П8 |
| `src/ai/PlannerPlacement.ts` | `PlannerPlacement` | `depositSpot(type, definition)`, `freeSpot(definition)` | добавляется | Детерминированный поиск площадки и подъезда | П9 |
| `src/ai/PlannerTypes.ts` | `PlannedSolution` | — | добавляется | Решение: тип здания и площадка | П2, П9 |
| `src/core/GameWorld.ts` | `GameWorld` | `update(elapsedMs)` | изменяется | `cleanupDestroyed` и `planner.update` вместо директора | П1–П11 |
| `src/core/GameWorld.ts` | `GameWorld` | `cleanupDestroyed()`, `takePendingRebuild()`, `getFactoryProgram()`, `planPowerLinesTo()`, `getStorageTotal/Free/Capacity()`, `canAfford()`, `getPendingRequests()`, `getPlacement()`, `getDeposits()` | добавляется | Реализация `PlanningWorld` и уборка разрушенного | П3–П11 |
| `src/construction/DebugDirector.ts` | `DebugDirector` | — | удаляется | Сценарный директор заменён планировщиком | П2 |
| `src/world/WorldMap.ts` | `WorldMap` | `removeBuilding(building)` | добавляется | Освобождение клеток разрушенного здания | П10 |
| `src/world/Tile.ts` | `Tile` | `releaseBuilding()` | добавляется | Клетка теряет здание, занятость переходит к месторождению | П10 |
| `src/economy/WarehouseNetwork.ts` | `WarehouseNetwork` | `removeWarehouse(building)` | добавляется | Склад разрушенного здания убирается из сети | П10 |
| `src/production/ProductionManager.ts` | `ProductionManager` | `forget(building)`, `getProgramKeys(building)` | добавляется | Забыть разрушенного производителя, отдать ключи программы | П7, П10 |
| `src/production/FactoryProduction.ts` | `FactoryProduction` | `getProgramKeys()` | добавляется | Текущий ключ и очередь программы | П7, П11 |
| `src/production/Producer.ts` | `Producer` | `getCurrentKey()` | добавляется | Ключ текущего заказа | П7 |
| `src/config/gameConfig.ts` | `GameConfig.planner` | — | изменяется | Интервал, лимиты, пороги, бюджет линии | П1–П11 |
| `src/config/gameConfig.ts` | `GameConfig.director` | — | удаляется | Сценарная программа удалена | П2 |
| `src/construction/RoadPlanner.ts` | `RoadPlanner` | `plan(map, queue, building)` | изменяется | Используется планировщиком (без смены сигнатуры) | П9 |
| `src/construction/PowerLinePlanner.ts` | `PowerLinePlanner` | `plan(map, queue, from, target, budget)` | изменяется | Вызывается через `GameWorld.planPowerLinesTo` | П4 |
| `tests/unit/tooling/LayerBoundaries.test.ts` | `DOMAIN_DIRECTORIES` | — | изменяется | Каталог `ai` | — |
| `tests/integration/BuildAndMine.test.ts` | сценарий этапа | — | изменяется | Первый рудник ставит планировщик | П1–П3 |
| `tests/integration/EnergyGrid.test.ts`, `tests/integration/ProductionCycle.test.ts` | отключение директора | — | изменяется | Отключается планировщик | — |
| `tests/helpers/planner.ts` | `makeStubPlannerWorld` | — | добавляется | Стаб `PlanningWorld` для тестов потребностей | — |
| `STEPS.md` | чек-лист этапа 7 | — | изменяется | Отметки 7.1–7.6 и раздел 4 | — |
| `DESIGN-DOC.md` | разделы 10, 15, «Карта механизма» | — | изменяется | Планировщик вместо директора, шаг тика | — |
| `AGENTS.md` | раскладка `src/ai/` | — | изменяется | Новый доменный каталог | — |

## Таблица тестов

| Файл тестов | Тестовый метод | Что проверяет |
| --- | --- | --- |
| `tests/unit/ai/Planner.test.ts` | «до интервала — тишина» | такт 2 с (П1) |
| `tests/unit/ai/Planner.test.ts` | «интервал запускает оценку» | решение на такте (П1) |
| `tests/unit/ai/Planner.test.ts` | «нулевое время ничего не делает» | пауза (П1) |
| `tests/unit/ai/Planner.test.ts` | «одно решение за такт» | порядок ремонт → энергия → добыча (П2) |
| `tests/unit/ai/Planner.test.ts` | «мир в порядке — решений нет» | пустой такт (П2) |
| `tests/unit/ai/Planner.test.ts` | «очередь переполнена — тишина» | лимит 10 задач (П11) |
| `tests/unit/ai/Planner.test.ts` | «одинаковый мир — одинаковые решения» | детерминизм (П11) |
| `tests/unit/ai/MiningNeed.test.ts` | «нет руды — рудник ставится» | дефицит ресурса (П3) |
| `tests/unit/ai/MiningNeed.test.ts` | «запас выше порога — тишина» | порог 100 (П3) |
| `tests/unit/ai/MiningNeed.test.ts` | «рудник исчерпан — новый» | исчерпанное месторождение (П3) |
| `tests/unit/ai/MiningNeed.test.ts` | «месторождений нет — решение отложено» | отказ от постановки (П9) |
| `tests/unit/ai/MiningNeed.test.ts` | «дубль рудника не ставится» | дедупликация (П11) |
| `tests/unit/ai/EnergyNeed.test.ts` | «без АЭС ставится АЭС» | источник по нехватке (П4) |
| `tests/unit/ai/EnergyNeed.test.ts` | «АЭС есть — тянется линия» | ЛЭП до потребителя (П4) |
| `tests/unit/ai/EnergyNeed.test.ts` | «энергии хватает — тишина» | нет лишних линий (П4) |
| `tests/unit/ai/EnergyNeed.test.ts` | «незавершённая линия — тишина» | дедупликация линии (П11) |
| `tests/unit/ai/EnergyNeed.test.ts` | «мощности мало — вторая АЭС» | расчёт числа АЭС (П4) |
| `tests/unit/ai/RefiningNeed.test.ts` | «руда есть — завод ставится» | переработка сырьём (П5) |
| `tests/unit/ai/RefiningNeed.test.ts` | «урана нет — преобразователя нет» | отказ (П5) |
| `tests/unit/ai/RefiningNeed.test.ts` | «мало стали — заказ в программу» | программа завода (П7) |
| `tests/unit/ai/RefiningNeed.test.ts` | «заказ уже стоит — дубля нет» | дедупликация программы (П7, П11) |
| `tests/unit/ai/RefiningNeed.test.ts` | «программа переполнена» | лимит 3 заказа (П11) |
| `tests/unit/ai/RefiningNeed.test.ts` | «нет сырья — заказа нет» | отказ по сырью (П7) |
| `tests/unit/ai/StorageNeed.test.ts` | «склады почти полны — новый склад» | порог 20 % (П6) |
| `tests/unit/ai/StorageNeed.test.ts` | «ёмкости хватает — тишина» | нет лишних складов (П6) |
| `tests/unit/ai/StorageNeed.test.ts` | «нечем платить — задача не ставится» | проверка сметы (П6) |
| `tests/unit/ai/StorageNeed.test.ts` | «склад строится — дубля нет» | дедупликация (П11) |
| `tests/unit/ai/WorkforceNeed.test.ts` | «строителей мало — заказ строителя» | нагрузка (П8) |
| `tests/unit/ai/WorkforceNeed.test.ts` | «заявок больше грузовиков — заказ грузовика» | нагрузка (П8) |
| `tests/unit/ai/WorkforceNeed.test.ts` | «лимит юнитов» | 50 юнитов (П8) |
| `tests/unit/ai/RestorationNeed.test.ts` | «повреждённое здание — ремонт» | ремонт (П10) |
| `tests/unit/ai/RestorationNeed.test.ts` | «ремонт не дублируется» | одна задача ремонта (П10, П11) |
| `tests/unit/ai/RestorationNeed.test.ts` | «разрушенный склад — новый склад» | восстановление (П10) |
| `tests/unit/ai/RestorationNeed.test.ts` | «разрушенный рудник — на другое месторождение» | восстановление рудника (П10) |
| `tests/unit/ai/RestorationNeed.test.ts` | «штаб не отстраивается» | исключение штаба (П10) |
| `tests/unit/ai/PlannerPlacement.test.ts` | «рудник встаёт на месторождение» | площадка рудника (П9) |
| `tests/unit/ai/PlannerPlacement.test.ts` | «здание рядом с сетью» | свободная клетка у дороги (П9) |
| `tests/unit/ai/PlannerPlacement.test.ts` | «нет места — null» | отказ (П9) |
| `tests/unit/ai/PlannerPlacement.test.ts` | «подъезд ставится к площадке» | `planRoadTo` после постановки (П9) |
| `tests/unit/ai/PlannerPlacement.test.ts` | «порядок площадок детерминирован» | одинаковый выбор на одинаковой карте (П11) |
| `tests/unit/world/WorldMap.test.ts` | «удаление здания освобождает клетки» | `removeBuilding` (П10) |
| `tests/unit/world/WorldMap.test.ts` | «клетка месторождения остаётся занятой» | `releaseBuilding` (П10) |
| `tests/unit/economy/WarehouseNetwork.test.ts` | «склад разрушен — убран из сети» | `removeWarehouse` (П10) |
| `tests/unit/production/ProductionManager.test.ts` | «ключи программы завода» | `getProgramKeys` (П7) |
| `tests/unit/production/ProductionManager.test.ts` | «разрушенный производитель забыт» | `forget` (П10) |
| `tests/unit/core/GameWorld.test.ts` | «планировщик вместо директора» | такт планировщика в `update` (П1, П2) |
| `tests/unit/core/GameWorld.test.ts` | «очистка разрушенного» | `cleanupDestroyed` (П10) |
| `tests/unit/core/GameWorld.test.ts` | «уборка до планировщика» | порядок `update` (П1, П10) |
| `tests/unit/core/GameWorld.test.ts` | «невыполненные заявки» | `getPendingRequests` (П8) |
| `tests/unit/core/GameWorld.test.ts` | «тип разрушенного ждёт восстановления» | `takePendingRebuild` (П10) |
| `tests/unit/core/GameWorld.test.ts` | «площадка ЛЭП через мир» | `planPowerLinesTo` (П4) |
| `tests/unit/config/gameConfig.test.ts` | «числа планировщика» | пороги и лимиты (П1–П11) |
| `tests/unit/config/gameConfig.test.ts` | «секции директора нет» | удаление конфига (П2) |
| `tests/integration/PlannerGrowth.test.ts` | «планировщик строит рудник и добыча идёт» | сквозной рост (П1–П3, П9) |
| `tests/integration/PlannerGrowth.test.ts` | «планировщик ставит АЭС и ЛЭП» | энергия по нехватке (П4) |
| `tests/integration/PlannerGrowth.test.ts` | «разрушенное восстанавливается» | восстановление (П10) |
| `tests/integration/PlannerGrowth.test.ts` | «два мира — одинаковые задачи» | детерминизм (П11) |

## Таблица API

| Класс | Метод | Сигнатура | Возвращает | Побочные эффекты |
| --- | --- | --- | --- | --- |
| `Planner` | `update` | `update(elapsedMs: number): void` | — | копит время, на интервале вызывает `evaluate` |
| `Planner` | `evaluate` | `evaluate(): void` | — | одно решение или пустой такт |
| `PlannerNeed` | `plan` | `plan(): boolean` | принято ли решение | ставит здание, задачу или заказ |
| `PlannerPlacement` | `depositSpot` | `depositSpot(type: ResourceType, definition: BuildingDefinition): Point \| null` | площадка рудника | — |
| `PlannerPlacement` | `freeSpot` | `freeSpot(definition: BuildingDefinition): Point \| null` | площадка здания | — |
| `GameWorld` | `cleanupDestroyed` | `cleanupDestroyed(): void` | — | освобождает клетки, снимает задачи и заявки, забывает склад |
| `GameWorld` | `takePendingRebuild` | `takePendingRebuild(): BuildingType \| null` | тип разрушенного здания | убирает тип из списка |
| `GameWorld` | `getFactoryProgram` | `getFactoryProgram(building: Building): ProductionOrderKey[]` | ключи программы | — |
| `GameWorld` | `planPowerLinesTo` | `planPowerLinesTo(target: Building): boolean` | поставлена ли цепочка | добавляет здания и задачи ЛЭП |
| `GameWorld` | `getStorageTotal` | `getStorageTotal(type: ResourceType): number` | сумма по складам | — |
| `GameWorld` | `getStorageFree` | `getStorageFree(): number` | суммарная свободная ёмкость | — |
| `GameWorld` | `getStorageCapacity` | `getStorageCapacity(): number` | суммарная ёмкость | — |
| `GameWorld` | `canAfford` | `canAfford(cost: BuildingCost): boolean` | хватает ли ресурсов | — |
| `GameWorld` | `getPendingRequests` | `getPendingRequests(): number` | число невыполненных заявок | — |
| `GameWorld` | `getDeposits` | `getDeposits(): Deposit[]` | месторождения карты | — |
| `WorldMap` | `removeBuilding` | `removeBuilding(building: Building): void` | — | освобождает клетки площадки |
| `Tile` | `releaseBuilding` | `releaseBuilding(): void` | — | клетка теряет здание |
| `WarehouseNetwork` | `removeWarehouse` | `removeWarehouse(building: Building): void` | — | убирает запас склада |
| `ProductionManager` | `forget` | `forget(building: Building): void` | — | убирает производителя |
| `ProductionManager` | `getProgramKeys` | `getProgramKeys(building: Building): ProductionOrderKey[]` | ключи программы | — |
| `FactoryProduction` | `getProgramKeys` | `getProgramKeys(): ProductionOrderKey[]` | текущий ключ и очередь | — |
| `Producer` | `getCurrentKey` | `getCurrentKey(): ProductionOrderKey \| null` | ключ текущего заказа | — |

## Схема тика планировщика

```mermaid
%%{init: {'flowchart': {'curve': 'step'}}}%%
flowchart TD
  A[GameWorld.update] --> B[cleanupDestroyed]
  B --> C[Planner.update]
  C --> D{Интервал 2 с}
  D -- нет --> E[syncRequests и остальные подсистемы]
  D -- да --> F{Очередь меньше 10}
  F -- нет --> E
  F -- да --> G[RestorationNeed]
  G -- решил --> E
  G --> H[EnergyNeed]
  H -- решил --> E
  H --> I[MiningNeed]
  I -- решил --> E
  I --> J[RefiningNeed]
  J -- решил --> E
  J --> K[StorageNeed]
  K -- решил --> E
  K --> L[WorkforceNeed]
  L --> E
```

## Open Questions

Нет: спорные места (интервал и «одно решение за такт», пороги, кто отстраивается, где живёт
уборка разрушенного, порядок шагов тика, состав программы и дедупликация) закрыты
подтверждением владельца или решены выше в решениях 1–10.
