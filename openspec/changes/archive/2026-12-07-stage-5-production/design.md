# Design: завод, переработка и юниты (этап 5)

## Context

См. `proposal.md` — Why; `specs/production/spec.md`, `specs/ui-shell/spec.md` — требования.
Текущее состояние, влияющее на подход:

- `src/buildings/MineProduction.ts` уже задаёт образец «производитель + локальный буфер»:
  `update(elapsedMs)`, таймер цикла, `take(amount)` для грузовика, `getBuffer()`.
  Завод и преобразователь повторяют этот образец, но берут входы со склада и имеют выход
  нескольких типов.
- `src/logistics/Dispatcher.ts` на каждом тике перебирает `world.getMines()` и раздаёт
  «предложение»: буфер рудника → заявка или склад. Входы завода приходят со склада, а выход
  завода должен так же вывозиться грузовиком.
- `src/economy/WarehouseNetwork.ts` хранит `ResourceStore` на каждый склад и умеет
  `getTotal(type)`; операций «списать с сети атомарно» и «выбрать ближайший склад» нет.
- `src/core/GameWorld.ts` — оркестратор: порядок `update` фиксирован (DESIGN-DOC 15.1),
  `spawnBuilders`/`spawnTrucks` создают юнитов и кладут их в `builders`/`trucks`/`units`.
- `src/config/gameConfig.ts` уже содержит `production.recipes` (сталь, провод, топливо) и
  `units.costs` (строитель, грузовик) — их используем как источник чисел, новых рецептов нет.
- `src/components/Game.vue` строит карточку из `SelectedInfo`, который формирует `Level`
  из `Building.getInfo()`; `Building` о производстве ничего не знает и знать не должен.
- Правила проекта: домен без Phaser/Vue, ≤ 1 точка ветвления на метод, все числа в конфиге,
  покрытие 100 %, `tests/unit/tooling/LayerBoundaries.test.ts` перечисляет доменные каталоги.

Подтверждено владельцем при планировании: входы списываются прямо со склада (без перевозки);
выход копится в буфере завода и вывозится грузовиками; склад для входа — ближайший к заводу,
при равенстве — с большим остатком; преобразователь — отдельное здание со своим непрерывным
циклом; программу до этапа 7 задаёт сценарный директор; лимит 50 считается по всем юнитам.

## Goals / Non-Goals

**Goals:**

- Доменный слой `src/production/` без Phaser/Vue: программа, рецепты, цикл, буфер, спавн.
- Один контракт `ProductionWorld`, который реализует `GameWorld`; завод и преобразователь
  тестируются на стабе, как это уже сделано для `Dispatcher`.
- Выход завода вывозится существующей логистикой без изменения требований `logistics`.
- Производство идёт только по игровому времени и стоит на паузе без отдельных таймеров.
- Карточка производства в Vue получает данные через снимок, а не через чтение полей.

**Non-Goals:**

- Энергия и ограничение работы завода мощностью (этап 6); стаб допущения 5 остаётся.
- Выбор программы и заказов юнитов ИИ (этап 7): в этапе 5 программу задаёт `DebugDirector`.
- Ремонт и гибель юнитов, военная техника, бой.
- Перевозка входов завода на площадку: входы списываются со склада (решение владельца).

## Decisions

### 1. Заказ производства — отдельный тип, каталог берёт числа из конфига

- `src/production/ProductionOrder.ts`:
  `ProductionOrderKey = "steel" | "wire" | "fuel" | "builder" | "truck"`;
  `ProductionOrder { key, kind: "recipe" | "unit", inputs, output, unitType: UnitType | null, seconds, label }`.
- `src/production/OrderCatalog.ts`: `orderFor(key): ProductionOrder` — для `steel/wire/fuel`
  собирает заказ из `gameConfig.production.recipes[key]`, для `builder/truck` — из
  `gameConfig.units.costs[key]` (вход `steel`, выход — юнит). Неизвестный ключ — исключение
  (ошибка конфигурации, а не пользовательский ввод).
- Почему каталог, а не заказ в конфиге целиком: рецепты и стоимости уже есть в конфиге, дубль
  разошёлся бы при балансировке.

**Альтернатива:** захардкодить заказы в `FactoryProduction`. Отклонена: числа уходят из
`gameConfig`, нарушая сквозное правило проекта.

### 2. `FactoryProgram` — очередь заказов с сохранением позиции

- `src/production/FactoryProgram.ts`: `add(key)`, `peek(): ProductionOrder | null`,
  `shift()`, `list(): ProductionOrder[]`, `size()`, `isEmpty()`. FIFO, без приоритетов:
  программа — это порядок, который задал владелец программы (директор/планировщик).
- Почему не `ConstructionQueue`: у производства нет ни приоритета, ни ремонта, ни сметы;
  общий класс заставил бы тащить неиспользуемые поля и размыл бы оба домена.

**Альтернатива:** переиспользовать `ConstructionQueue` через флаг. Отклонена: смешение
стройки и производства в одной очереди ломает и правило «стройка выше ремонта», и карточки.

### 3. `Producer` — общий цикл, `FactoryProduction` и `ConverterProduction` различаются заказом

- `src/production/Producer.ts` (абстрактный):
  поля `building`, `buffer: ResourceStore`, `elapsedMs`, `current: ProductionOrder | null`;
  `update(elapsedMs)` → `advance`; `advance` → либо `progressCycle`, либо `startNextCycle`;
  `startNextCycle` берёт `nextOrder()`; `progressCycle` завершает цикл по `requiredMs()`;
  `finishCycle` снимает `current`.
- `FactoryProduction` хранит `FactoryProgram`; `nextOrder()` = `program.peek()`; после
  успешного старта цикл не снимается с программы — заказ снимается только по завершении
  (`program.shift()`), поэтому при нехватке входа заказ остаётся первым.
- `ConverterProduction` `nextOrder()` всегда возвращает заказ `fuel` из каталога: очередь не
  нужна, цикл повторяется сам.
- Один цикл держит `current`; входы списываются в `startNextCycle` **до** начисления
  прогресса, поэтому «списано, но не завершено» видно и в тестах.
- Буфер — `ResourceStore` из `economy`: у него уже есть ёмкость и отказ при переполнении,
  как у рудника.

**Альтернатива:** один класс `Factory` с флагом «непрерывный». Отклонена: флаг-режим внутри
одного класса — скрытая ветка поведения; два маленьких класса читаются проще.

### 4. `ProductionWorld` — узкий контракт, реализуемый `GameWorld`

```ts
export interface ProductionWorld {
  hasInputs(inputs: Partial<Record<ResourceType, number>>): boolean;
  takeInputs(building: Building, inputs: Partial<Record<ResourceType, number>>): boolean;
  canSpawnUnit(): boolean;
  spawnCellFor(building: Building): Point | null;
  spawnUnit(type: UnitType, cell: Point): void;
}
```

- `hasInputs`/`takeInputs` работают по сети складов: `hasInputs` — суммарно по всем складам,
  `takeInputs` — атомарно (либо списывает всё, либо ничего), чтобы не «съесть» половину сметы.
- `takeInputs` выбирает склад по порядку: ближайший к заводу склад, у которого хватает остатка
  на нужное количество; при равном расстоянии — с большим остатком этого ресурса; если ни один
  склад не покрывает тип целиком — добирает с ближайших по остатку. Это и есть подтверждённое
  правило «ближайший, при равенстве — больший остаток».
- Расстояние считает `StorePicker` (`src/economy/StorePicker.ts`) через колбэк стоимости, а не
  сам: домен производства не знает про `PathFinder`. `GameWorld` передаёт `travelCost`-функцию.
- `canSpawnUnit` = `units.length < gameConfig.units.limit`; `spawnCellFor` = существующий
  `GameWorld.findApproach(building)` (свободная соседняя клетка footprint);
  `spawnUnit` создаёт `Builder`/`Truck` и кладёт в `builders`/`trucks`/`units`.

**Альтернатива:** дать `ProductionWorld` весь `GameWorld`. Отклонена: циклический импорт
`production → core` и стаб на весь мир в каждом тесте.

### 5. `ProductionManager` — регистрация активных зданий и доступ к программе

- `src/production/ProductionManager.ts`: `syncActive(buildings)` заводит производителя на
  каждый активный `factory`/`converter` один раз (по `Map<Building, Producer>`), `update(ms)`
  тикает всех, `addOrder(building, key): boolean` добавляет заказ в программу завода,
  `getInfo(building): ProductionInfo | null` отдаёт снимок для карточки.
- `syncActive` вызывается из `GameWorld.update` до производства; директор получает менеджер
  через `GameWorld.addProductionOrder(building, key)`.
- Почему менеджер, а не регистрация в `completeTask`: производство нужно и стартовым активным
  зданиям (тесты, будущая загрузка), а `completeTask` отвечает только за стройку.

**Альтернатива:** создавать производителя прямо в `completeTask`. Отклонена: пропускает
стартовые и уже построенные здания и дублирует знание «кто такой производитель».

### 6. Логистика берёт выход из буфера производителя через `getSupplies()`

- В `src/logistics/Dispatcher.ts` контракт `LogisticsWorld` получает
  `getSupplies(): SupplySource[]` вместо `getMines()`; `SupplySource` — интерфейс с
  `getBuilding()`, `getBuffer()` и `getSupplyTypes(): ResourceType[]` (руды и продукты,
  реально лежащие в буфере; у рудника — его единственный тип).
- `MineProduction`, `FactoryProduction`, `ConverterProduction` реализуют `SupplySource`;
  `GameWorld.getSupplies()` собирает рудники, активные заводы и преобразователи.
- `GameWorld.getMines()` остаётся публичным геттером для сцены и тестов, но диспетчер его
  больше не использует: у него один общий путь «предложение из буфера».
- Требования `logistics` не меняются: «сначала заявка, иначе склад» уже описано; меняется
  только перечень источников предложения.

**Альтернатива:** добавить в диспетчер второй цикл `getProducers()` рядом с `getMines()`.
Отклонена: два почти одинаковых цикла и разное поведение для «того же» буфера.

### 7. Спавн юнита: проверка на старте и повторная на завершении

- `Producer.startNextCycle` для заказа-юнита требует `world.canSpawnUnit()` и
  `world.spawnCellFor(building) !== null`; иначе заказ остаётся первым и входы не списываются.
- `Producer.finishCycle` для заказа-юнита ещё раз проверяет оба условия (клетка могла
  заняться, лимит — упереться) и при отказе держит заказ завершённым, не снимая его с
  программы; сталь уже списана и повторно не списывается.
- Почему проверка на старте: подтверждённое правило «заказ не стартует и сталь не списывается».
  Почему повтор на финише: иначе юнит «испарится» при занятой клетке.

**Альтернатива:** спавн в любую свободную клетку карты. Отклонена: ломает правило «выходит
у завода».

### 8. Производство в общем тике и в игровом времени

- `GameWorld.update`: `... tickMines(elapsed)` → `tickProduction(elapsed)`; порядок фиксирован
  и попадает в «Карту механизма».
- Новый юнит появляется после `dispatchTasks`/`dispatcher.update`, поэтому берёт работу на
  следующем тике. Это осознанно: один тик задержки проще, чем повторная раздача внутри тика.
- На паузе `GameWorld.update` не вызывается вовсе, `ProductionManager` не тикает — отдельного
  флага паузы производителю не нужно.

### 9. Карточка производства собирается в `Level`, а не в `Building`

- `BuildingInfo` не меняется; `SelectedInfo` получает для здания поле
  `production: ProductionInfo | null`, которое `Level.getSelectionInfo` берёт из
  `world.getProductionInfo(building)`.
- `ProductionInfo { current: string; progress: number; queue: string[] }` — подписи рецептов
  (`сталь`, `провод`, `топливо`, `строитель`, `грузовик`), прогресс 0…1 и очередь.
- `Game.vue` выводит блок производства только при непустом `production`; при снятом выборе и
  для не-производственных зданий блок скрыт.

**Альтернатива:** `Building.getInfo()` возвращает производство. Отклонена: `Building` начал бы
знать про программу завода, чего у склада и дороги нет.

### 10. Сценарный директор демонстрирует всю цепочку

- `gameConfig.director` получает `buildings: ["mine", "warehouse", "factory", "converter"]`,
  `mining: ["iron_ore", "copper_ore", "uranium_ore"]` и
  `program: { factory: ["steel", "wire", "builder", "truck"] }`.
- `DebugDirector` ставит по руднику на каждый ресурс из `mining` (вместо одного рудника на
  первый найденный), а когда завод/преобразователь становится активным — добавляет программу
  через `GameWorld.addProductionOrder`.
- Этап 7 заменит директора планировщиком; программа и `mining` — адрес временного упрощения.

**Альтернатива:** оставить один рудник. Отклонена: без железной и медной руды демо-сценарий
не покажет ни сталь, ни провод, и приёмка этапа станет ручной настройкой.

## Risks / Trade-offs

- **Атомарное списание нескольких типов по сети складов** → `StorePicker` сначала строит план
  целиком и только потом применяет; тест «второго типа не хватает — первый не списан».
- **Вход и выход делят ёмкость склада** → завод может сам заполнить склад, из которого берёт
  вход; буфер завода ограничен, а переполнение склада уже останавливает вывоз (этап 3).
- **Заказ-юнит, завершённый без клетки** → держится завершённым; тест проверяет, что сталь не
  списывается второй раз и заказ не теряется.
- **Директор ставит четыре здания на старте** → 20 камня + 15 + склады укладываются в 250 камня
  и 80 стали; если директор упрётся в ресурсы, стройка просто ждёт доставку (этап 3).
- **Лимит 50 и стартовые 6** → запас есть; тест на 50 юнитов создаётся программно, без игры.

## Таблица изменений

| Файл | Класс / функция | Метод | Действие | Что меняется | Правило |
| --- | --- | --- | --- | --- | --- |
| `src/production/ProductionOrder.ts` | `ProductionOrder`, `ProductionOrderKey`, `ProductionInfo` | — | добавляется | Тип заказа, ключи и снимок производства | П1, П11 |
| `src/production/OrderCatalog.ts` | `OrderCatalog` | `orderFor(key)` | добавляется | Заказ из рецепта/стоимости юнита | П2, П5, П6 |
| `src/production/FactoryProgram.ts` | `FactoryProgram` | `add`/`peek`/`shift`/`list`/`size`/`isEmpty` | добавляется | FIFO-программа завода | П1 |
| `src/production/Producer.ts` | `Producer` | `update(elapsedMs)`, `getBuffer()`, `getInfo()`, `startNextCycle()`, `progressCycle()`, `finishCycle()` | добавляется | Общий цикл производства | П1–П4, П7, П10 |
| `src/production/FactoryProduction.ts` | `FactoryProduction` | `getProgram()`, `addOrder(key)`, `getSupplyTypes()` | добавляется | Завод по программе | П1–П4, П6–П9 |
| `src/production/ConverterProduction.ts` | `ConverterProduction` | `getSupplyTypes()` | добавляется | Непрерывный цикл топлива | П5 |
| `src/production/ProductionManager.ts` | `ProductionManager` | `syncActive(buildings)`, `update(ms)`, `addOrder(building, key)`, `getInfo(building)` | добавляется | Регистрация и тик производителей | П1, П10, П11 |
| `src/economy/StorePicker.ts` | `StorePicker` | `plan(network, inputs, cost, from)`, `apply(plan)` | добавляется | Выбор складов и атомарное списание | П3 |
| `src/economy/WarehouseNetwork.ts` | `WarehouseNetwork` | `canTake(inputs)` | добавляется | Проверка суммарного наличия | П3 |
| `src/buildings/MineProduction.ts` | `MineProduction` | `getSupplyTypes()` | изменяется | Реализует `SupplySource` | П4 |
| `src/logistics/Dispatcher.ts` | `LogisticsWorld` | `getSupplies(): SupplySource[]` | изменяется | Источники предложения — все буферы | П4 |
| `src/logistics/Dispatcher.ts` | `Dispatcher` | `nextSupply`/`planSupply` | изменяется | Перебор источников × типов | П4 |
| `src/core/GameWorld.ts` | `GameWorld` | `tickProduction(ms)`, `syncProduction()`, `addProductionOrder(building, key)`, `getProductionInfo(building)`, `getSupplies()`, `hasInputs(inputs)`, `takeInputs(building, inputs)`, `canSpawnUnit()`, `spawnCellFor(building)`, `spawnUnit(type, cell)` | добавляется/изменяется | Реализация `ProductionWorld`, тик производства | П3, П4, П7, П8, П9, П11 |
| `src/core/GameWorld.ts` | `GameWorld` | `update(elapsedMs)` | изменяется | `tickProduction` после `tickMines` | П10 |
| `src/construction/DebugDirector.ts` | `DebugDirector` | `enqueueNext`, `enqueueMine`, `applyProgram` | изменяется | Рудники по ресурсам, программа завода | П1, П2, П5, П6 |
| `src/config/gameConfig.ts` | `GameConfig.production` | — | изменяется | Ёмкости буферов завода и преобразователя | П4, П5 |
| `src/config/gameConfig.ts` | `GameConfig.director` | — | изменяется | `buildings`, `mining`, `program` | П1, П2, П5, П6 |
| `src/scene/Level.ts` | `SelectedInfo` | `getSelectionInfo()` | изменяется | Поле `production` у здания | П11 |
| `src/components/Game.vue` | `Game.vue` | блок производства | изменяется | Рецепт, прогресс, очередь | П11 |
| `tests/unit/tooling/LayerBoundaries.test.ts` | `DOMAIN_DIRECTORIES` | — | изменяется | Каталог `production` | — |
| `STEPS.md` | чек-лист этапа 5 | — | изменяется | Отметки 5.1–5.6 | — |
| `DESIGN-DOC.md` | 15 «Текущее состояние кода», «Карта механизма» | — | изменяется | `production`, новый шаг тика | — |
| `AGENTS.md` | раскладка `src/production/` | — | изменяется | Новый каталог | — |

## Таблица тестов

| Файл тестов | Тестовый метод | Что проверяет |
| --- | --- | --- |
| `tests/unit/production/OrderCatalog.test.ts` | «заказ стали из рецепта» | входы, выход, время = конфиг (П2) |
| `tests/unit/production/OrderCatalog.test.ts` | «заказ провода из рецепта» | медь → провод, 3 с (П2) |
| `tests/unit/production/OrderCatalog.test.ts` | «заказ топлива» | уран → топливо, 6 с (П5) |
| `tests/unit/production/OrderCatalog.test.ts` | «заказ строителя из стоимости юнита» | сталь и время из `units.costs` (П6) |
| `tests/unit/production/OrderCatalog.test.ts` | «заказ грузовика из стоимости юнита» | сталь и время из `units.costs` (П6) |
| `tests/unit/production/OrderCatalog.test.ts` | «неизвестный ключ рецепта отклоняется» | исключение (П1) |
| `tests/unit/production/FactoryProgram.test.ts` | «FIFO программы» | `peek` — первый добавленный (П1) |
| `tests/unit/production/FactoryProgram.test.ts` | «снятие после завершения» | `shift` отдаёт первый, остальные сохраняют порядок (П1) |
| `tests/unit/production/FactoryProduction.test.ts` | «цикл стали списывает вход» | 5 руды → 3, прогресс идёт (П3) |
| `tests/unit/production/FactoryProduction.test.ts` | «цикл завершён — выход в буфер» | +1 сталь в буфере, заказ снят (П2, П4) |
| `tests/unit/production/FactoryProduction.test.ts` | «нет входа — цикл не стартует» | остатки не меняются, заказ первый (П3) |
| `tests/unit/production/FactoryProduction.test.ts` | «вход появился — заказ тот же» | позиция программы сохранена (П3) |
| `tests/unit/production/FactoryProduction.test.ts` | «полный буфер — цикл ждёт» | входы не списаны (П4) |
| `tests/unit/production/FactoryProduction.test.ts` | «буфер освободился — работа идёт» | после `take` цикл стартует (П4) |
| `tests/unit/production/FactoryProduction.test.ts` | «завод не активен» | нет списаний и прогресса (П1) |
| `tests/unit/production/FactoryProduction.test.ts` | «юнит: лимит достигнут» | заказ ждёт, сталь не списана (П8) |
| `tests/unit/production/FactoryProduction.test.ts` | «юнит: нет клетки выхода» | заказ ждёт, сталь не списана (П9) |
| `tests/unit/production/FactoryProduction.test.ts` | «юнит: место освободилось — ожидающий заказ стартует» | заказ ждёт и стартует после лимита (П8) |
| `tests/unit/production/FactoryProduction.test.ts` | «юнит: клетка освободилась — заказ стартует» | заказ ждёт и стартует после клетки (П9) |
| `tests/unit/production/FactoryProduction.test.ts` | «юнит: лимит достигнут на финише» | нет спавна и повторного списания (П7, П8) |
| `tests/unit/production/FactoryProduction.test.ts` | «юнит: клетка занята на финише» | заказ не теряется, повторного списания нет (П7, П9) |
| `tests/unit/production/FactoryProduction.test.ts` | «пауза и ускорение» | прогресс от `elapsedMs` (П10) |
| `tests/unit/production/ConverterProduction.test.ts` | «цикл топлива» | 2 урана → 1 топливо (П5) |
| `tests/unit/production/ConverterProduction.test.ts` | «следующий цикл сам» | повтор без заказа (П5) |
| `tests/unit/production/ConverterProduction.test.ts` | «нет урана — стоит» | остатки не меняются (П5) |
| `tests/unit/production/ConverterProduction.test.ts` | «не активен» | цикла нет (П5) |
| `tests/unit/production/ProductionManager.test.ts` | «регистрация активных» | завод и преобразователь один раз (П1, П5) |
| `tests/unit/production/ProductionManager.test.ts` | «заказ в программу» | `addOrder` и снимок `getInfo` (П1, П11) |
| `tests/unit/production/ProductionManager.test.ts` | «уничтоженное здание не тикает и не предлагает буфер» | снимок пуст, источника нет (П1, П4) |
| `tests/unit/economy/StorePicker.test.ts` | «ближайший склад с остатком» | выбор по стоимости пути (П3) |
| `tests/unit/economy/StorePicker.test.ts` | «равное расстояние» | больший остаток (П3) |
| `tests/unit/economy/StorePicker.test.ts` | «суммарно хватает, одного мало» | добор с двух складов (П3) |
| `tests/unit/economy/StorePicker.test.ts` | «суммарно не хватает» | `null`, ничего не списано (П3) |
| `tests/unit/economy/WarehouseNetwork.test.ts` | «canTake по сумме» | наличие только на втором складе (П3) |
| `tests/unit/core/GameWorld.test.ts` | «списание входов атомарно» | второй тип не хватает — первый не списан (П3) |
| `tests/unit/core/GameWorld.test.ts` | «getSupplies включает буферы» | рудник, завод, преобразователь (П4) |
| `tests/unit/core/GameWorld.test.ts` | «спавн юнита добавляет в пул» | строитель в `builders` и `units` (П7) |
| `tests/unit/core/GameWorld.test.ts` | «тик производства после рудников» | порядок `update` (буфер вырос) (П10) |
| `tests/unit/logistics/Dispatcher.test.ts` | «предложение из буфера завода» | выход увозят по заявке (П4) |
| `tests/unit/logistics/Dispatcher.test.ts` | «заявок нет — на склад» | выход едет на склад (П4) |
| `tests/unit/logistics/Dispatcher.test.ts` | «буфер завода полон — не выдано» | ждёт места (П4) |
| `tests/unit/scene/Level.test.ts` | «карточка завода с производством» | `production` в `SelectedInfo` (П11) |
| `tests/unit/scene/Level.test.ts` | «склад без производства» | `production` равен `null` (П11) |
| `tests/unit/config/gameConfig.test.ts` | «буферы и программа директора» | новые числа (П4, П5) |
| `tests/integration/ProductionCycle.test.ts` | «руда → сталь → буфер → склад» | сквозная цепочка завода (П2, П4) |
| `tests/integration/ProductionCycle.test.ts` | «завод выпускает строителя» | новый юнит в пуле и берёт задачу (П6, П7) |
| `tests/integration/ProductionCycle.test.ts` | «преобразователь делает топливо» | топливо в буфере и на складе (П5) |
| `tests/unit/useGame.test.ts` | «production в панели» | реф обновляется снимком (П11) |

## Таблица API

| Класс | Метод | Сигнатура | Возвращает | Побочные эффекты |
| --- | --- | --- | --- | --- |
| `OrderCatalog` | `orderFor` | `orderFor(key: ProductionOrderKey): ProductionOrder` | заказ | бросает на неизвестном ключе |
| `FactoryProgram` | `add` | `add(key: ProductionOrderKey): void` | — | добавляет заказ в конец |
| `FactoryProgram` | `peek` | `peek(): ProductionOrder \| null` | первый заказ | — |
| `FactoryProgram` | `shift` | `shift(): ProductionOrder \| null` | снятый заказ | убирает первый |
| `FactoryProgram` | `list` | `list(): ProductionOrder[]` | копия очереди | — |
| `FactoryProduction` | `addOrder` | `addOrder(key: ProductionOrderKey): boolean` | принят ли | меняет программу |
| `FactoryProduction` | `getProgram` | `getProgram(): FactoryProgram` | программа | — |
| `Producer` | `update` | `update(elapsedMs: number): void` | — | прогресс, старт/финиш цикла |
| `Producer` | `getBuffer` | `getBuffer(): ResourceStore` | буфер | — |
| `Producer` | `take` | `take(type: ResourceType, amount: number): number` | фактически взято | уменьшает буфер |
| `Producer` | `getInfo` | `getInfo(): ProductionInfo` | снимок | — |
| `ProductionManager` | `syncActive` | `syncActive(buildings: Building[]): void` | — | заводит производителей |
| `ProductionManager` | `update` | `update(elapsedMs: number): void` | — | тикает производителей |
| `ProductionManager` | `addOrder` | `addOrder(building: Building, key: ProductionOrderKey): boolean` | принят ли | меняет программу |
| `ProductionManager` | `getInfo` | `getInfo(building: Building): ProductionInfo \| null` | снимок | — |
| `ProductionManager` | `getSupplies` | `getSupplies(): SupplySource[]` | источники | — |
| `StorePicker` | `plan` | `plan(network: WarehouseNetwork, inputs: Inputs, cost: CostFn, from: Building): TakePlan \| null` | план или `null` | — |
| `StorePicker` | `apply` | `apply(network: WarehouseNetwork, plan: TakePlan): void` | — | списывает ресурсы |
| `WarehouseNetwork` | `canTake` | `canTake(inputs: Inputs): boolean` | хватает ли суммарно | — |
| `GameWorld` | `addProductionOrder` | `addProductionOrder(building: Building, key: ProductionOrderKey): boolean` | принят ли | меняет программу |
| `GameWorld` | `getProductionInfo` | `getProductionInfo(building: Building): ProductionInfo \| null` | снимок | — |
| `GameWorld` | `getSupplies` | `getSupplies(): SupplySource[]` | источники | — |
| `GameWorld` | `hasInputs` | `hasInputs(inputs: Inputs): boolean` | хватает ли | — |
| `GameWorld` | `takeInputs` | `takeInputs(building: Building, inputs: Inputs): boolean` | списано ли всё | списывает склады |
| `GameWorld` | `canSpawnUnit` | `canSpawnUnit(): boolean` | есть ли место в лимите | — |
| `GameWorld` | `spawnCellFor` | `spawnCellFor(building: Building): Point \| null` | клетка выхода | — |
| `GameWorld` | `spawnUnit` | `spawnUnit(type: UnitType, cell: Point): void` | — | добавляет юнита в пул |

## Схема тика завода

```mermaid
%%{init: {'flowchart': {'curve': 'step'}}}%%
flowchart TD
  A[ProductionManager.update] --> B{Завод активен}
  B -- нет --> Z[ничего]
  B -- да --> C{Текущий заказ есть}
  C -- да --> D[начислить прогресс]
  C -- нет --> E{Следующий заказ стартует}
  E -- нет --> Z
  E -- да --> F[списать входы со склада]
  F --> D
  D --> G{Цикл завершён}
  G -- нет --> Z
  G -- да --> H{Заказ на юнита}
  H -- да --> I[спавн у завода]
  H -- нет --> J[выход в буфер]
  I --> K[снять заказ с программы]
  J --> K
```

## Open Questions

Нет: спорные места (входы со склада, буфер выхода, выбор склада, лимит по всем юнитам)
закрыты подтверждением владельца и зафиксированы в решениях 3, 4, 7.
