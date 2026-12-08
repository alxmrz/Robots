# Design: Опора и связи ЛЭП (этап 9, часть 1)

## Context

См. `proposal.md` — Why; `specs/energy-network/spec.md`, `specs/ai-planner/spec.md`,
`specs/settlement-growth/spec.md`, `specs/game-runtime/spec.md` — требования. Текущее состояние,
влияющее на подход:

- `src/energy/PowerNetwork.ts` считает топологию из **соседства клеток**: `touches` проверяет
  манхэттенское расстояние 1 между любыми клетками площадок. Узлы — активные штаб, АЭС и ЛЭП.
  Зона покрытия — круг радиусом `energy.powerLineRadius` (5) вокруг активной ЛЭП, входящей в
  компоненту с источником. Баланс, батарея и раздача по приоритету от топологии не зависят.
- `src/construction/PowerLinePlanner.ts` строит дорожку из **свободных клеток** BFS до клетки,
  покрывающей цель радиусом, и режет её по `planner.powerLineBudget` (40). Каждая клетка становится
  отдельной задачей стройки со сметой `{ stone: 5, steel: 1, wire: 1 }`.
- `src/core/GameWorld.ts` — `planPowerLinesTo(target)` перебирает источники сети, зовёт планировщик и
  возвращает `true`, если задач появилось больше нуля. `getLineZones()` отдаёт копию зон.
- `src/ai/EnergyNeed.ts` — ставит АЭС, затем ЛЭП; `hasUnfinishedLine()` считает незавершённой линией
  любую `planned/under_construction` ЛЭП и блокирует новые линии, пока она не достроена. Отсюда и
  вечный тупик: 35 задач ЛЭП в очереди, а до потребителя линия не доходит.
- `src/economy/StorePicker.ts` — план списания по сети складов с учётом расстояния; `apply`
  применяет атомарно. `GameWorld.takeInputs` уже использует его для производственных входов.
- `src/scene/SceneRenderer.ts` — `refreshPowerZones(world)` перерисовывает круги зон из
  `getLineZones()`; тот же `graphics`-приём годится для линий связи.
- Правила проекта: домен без Phaser/Vue, все числа в `gameConfig`, покрытие 100 %, один тик —
  единственная точка изменения мира (`GameWorld.update`).

## Goals / Non-Goals

**Goals:**

- Сеть, у которой связь — явный объект, а не следствие соседства клеток.
- Прокладка связи мгновенная и за провод, без задачи строителю.
- Планировщик собирает линию из опор с пролётами ≤ 10 клеток и доводит её до потребителя.
- Полный сценарий на seed 1 доходит до завода, преобразователя, юнитов и восстановления.

**Non-Goals:**

- Порог покрытия, сложность, инкапсуляция, документация и чек-лист — часть 2.
- Ручной инструмент наблюдателя «соединить опоры мышью»: связь ставит планировщик. Команда есть в
  домене и переиспользуется, UI-панель в эту часть не входит.
- Оптимизация формы линии (минимум опор, обход препятствий с оптимизацией) — линия идёт по
  детерминированной жадной трассе.

## Decisions

### 1. Связь — объект домена, топология считается по связям

```ts
// src/energy/PowerLink.ts
export default class PowerLink {
  public constructor(first: Building, second: Building);
  public getFirst(): Building;
  public getSecond(): Building;
  public connects(building: Building): boolean;   // участвует ли здание в связи
  public other(building: Building): Building;     // второй конец
  public getLengthTiles(): number;                // минимальное расстояние между площадками
  public isValid(): boolean;                      // оба конца активны и длина ≤ предела
}
```

- `PowerWorld` получает `getPowerLinks(): PowerLink[]`, а `PowerNetwork` строит компоненты BFS по
  связям вместо `touches`. `isNode`, зона радиусом 5, баланс, батарея и `PowerAllocator` не меняются.
- Длина связи — минимальное евклидово расстояние между клетками двух площадок; диагональ разрешена.
  **Причина:** у штаба и АЭС площадь 2 × 3, привязка к центру давала бы разную длину для разных пар
  клеток; минимальное расстояние по клеткам не зависит от порядка аргументов.
- **Альтернатива:** связь «до 10 клеток» как отдельная сущность на карте (линия по клеткам).
  Отклонена: это снова возвращает задачу на клетку и не даёт владельцу явной команды «соединить».

### 2. Связь хранится в мире и снимается вместе с опорой

- `GameWorld` держит `powerLinks: PowerLink[]`. Список — единственный источник топологии.
- `cleanupDestroyed` и `removeBuilding` снимают все связи с исчезнувшим зданием: сеть рвётся сразу,
  а после восстановления опоры нужен новый провод на новую связь (П6).
- Невалидные связи (конец не активен) топология пропускает; удаление делает уборка, поэтому
  «висячих» связей в снимке не остаётся.

### 3. `connectPower` — мгновенная команда с атомарным списанием провода

```ts
// GameWorld
public connectPower(first: Building, second: Building): "ok" | "not_node" | "too_far" | "linked" | "no_wire";
```

- Проверки по порядку: оба конца — узлы сети (`isGridPart`: штаб, АЭС или опора) и не разрушены;
  длина ≤ `energy.powerLinkRangeTiles`; связи ещё нет; провод есть на складах. Связь с планируемой
  или строящейся опорой допустима, но топологию она проводит только после активации обоих концов:
  активность проверяет `PowerLink.isValid`.
- Списание — через `StorePicker.plan(network, { wire: 1 }, travelCost, second)` и `apply`, то есть
  атомарно и по ближайшим складам, как производство. При неудаче плана возвращается `"no_wire"` и
  мир не меняется.
- Связь добавляется сразу в том же вызове, без очереди стройки и без `ConstructionTask`.
  **Причина:** владелец попросил мгновенную команду; задача строителя сделала бы её медленной и
  вернула бы очередь, из-за которой этап и встал.
- **Отклонённая альтернатива:** отложенный приказ, как у режима бога. Не нужен: связь не меняет
  занятость клеток и не конфликтует с уборкой, а планировщик зовёт `connectPower` из своего такта
  внутри `update`. Для клика из UI мгновенное применение — осознанное исключение из правила «вне
  тика мир не меняется»; в тике и паузе ничего не ломается, потому что связь ничего не тикает.

### 4. Смета опоры без провода, провод уходит в связь

- `buildings.costs.powerLine` становится `{ stone: 5, steel: 1 }`.
- Новые числа: `energy.powerLinkRangeTiles = 10`, `energy.powerLinkCost = { wire: 1 }`.
- `planner.powerLineBudget` заменяется на `planner.powerPolesPerPlan = 12` — сколько опор линия
  может поставить за один такт. Разница по смыслу: раньше это были клетки дорожки, теперь опоры.
- **Причина:** при старой модели линия до дальнего рудника стоила 45 проводов и 45 задач; теперь —
  4–5 проводов и столько же опор.

### 5. Планировщик линии: жадная трасса от узла к потребителю

```ts
// src/construction/PowerLinkPlanner.ts
public plan(map: PowerLinkMap, queue: ConstructionQueue, from: Point, target: Building, poles: number): Point[];
public stepCells(from: Point, target: Building, range: number): Point[];
```

- Шаг трассы: от текущей опоры к центру цели, длина шага — не больше `range`; точка шага округляется
  к ближайшей **свободной** клетке вдетерминированном порядке (расстояние до центра стартовой зоны,
  затем `y`, затем `x`). Если свободной клетки рядом нет — план останавливается, остаток достраивается
  на следующем такте.
- Опора, которая накрывает цель радиусом 5, — последняя; дальше линия не тянется.
- `GameWorld.planPowerLinesTo(target)` перебирает узлы сети в детерминированном порядке: пробует
  каждый источник, ставит задачи опор через `queue.add` и сразу зовёт `connectPower` для каждой
  соседней пары. Возвращает `true`, если поставил хотя бы одну опору.
- `EnergyNeed.hasUnfinishedLine()` больше не блокирует новые линии навсегда: блокировка действует,
  пока у незавершённой линии есть **непоставленные** шаги, а не пока любая опора в стройке.
- **Альтернатива:** A* по свободным клеткам с шагом 10. Отклонена: линия не обязана быть
  кратчайшей, а A* с «прыжками» сложнее детерминировать и объяснять.

### 6. Отладочный слой рисует и связи

- `SceneRenderer.refreshPowerZones` получает `getPowerLinks()` и рисует каждый пролёт линией между
  центрами площадок тем же `graphics`, что и зоны. Слой по-прежнему перерисовывается целиком.

## Risks / Trade-offs

- [Полный сценарий может упереться в другой дефицит] тупик ЛЭП был главным, но не единственным
  ограничением → интеграционный тест пусть падает с диагностикой (какой ресурс, какие рудники без
  питания), а задача среза включает починку найденного, а не только ЛЭП.
- [Мгновенная связь меняет мир вне тика при клике] осознанно: связь не тикает и не занимает клетки →
  инвариант «вне тика не меняется домен» ослаблен только для списка связей, это записывается в
  «Карту механизма».
- [Жадная трасса может упереться в здания] шаг ищет свободную клетку по порядку → при полном ряду
  линия достраивается позже и может не дойти; тест фиксирует остановку без зацикливания.
- [Связи в списке держат ссылки на здания] уборка обязана их снимать → отдельный тест «снос опоры
  убирает её связи».

## Изменения

| Файл | Класс / модуль | Метод | Действие | Что меняется |
| --- | --- | --- | --- | --- |
| `src/config/gameConfig.ts` | `GameConfig` | `energy.powerLinkRangeTiles`, `energy.powerLinkCost`, `planner.powerPolesPerPlan` | добавляется | предел пролёта 10, стоимость связи — 1 провод, опор за такт 12 |
| `src/config/gameConfig.ts` | `GameConfig` | `buildings.costs.powerLine`, `planner.powerLineBudget` | изменяется | смета опоры без провода; бюджет клеток заменён числом опор |
| `src/energy/PowerLink.ts` | `PowerLink` | конструктор, `getFirst`, `getSecond`, `connects`, `other`, `getLengthTiles`, `isValid` | добавляется | связь двух узлов с проверкой длины и состояния |
| `src/energy/PowerInfo.ts` | `PowerLinkInfo` | — | добавляется | снимок связи для сцены и панели |
| `src/energy/PowerNetwork.ts` | `PowerWorld` | `getPowerLinks` | добавляется | мир отдаёт связи |
| `src/energy/PowerNetwork.ts` | `PowerNetwork` | `gridsOf`, `unvisitedNeighbors` | изменяется | компоненты считаются по связям, а не по соседству |
| `src/energy/PowerNetwork.ts` | `PowerNetwork` | `getPowerLinks` | добавляется | снимок валидных связей |
| `src/core/GameWorld.ts` | `GameWorld` | `connectPower`, `getPowerLinks`, `powerLinkExists`, `spendWire` | добавляется | мгновенная связь, атомарное списание провода, снимок |
| `src/core/GameWorld.ts` | `GameWorld` | `removeBuilding`, `cleanupDestroyed` | изменяется | снимают связи с исчезнувшим зданием |
| `src/core/GameWorld.ts` | `GameWorld` | `planPowerLinesTo` | изменяется | ставит опоры цепочкой и соединяет их связями |
| `src/construction/PowerLinePlanner.ts` | `PowerLinePlanner` | `plan`, `stepCells`, `findPole` | изменяется | трасса опорами с шагом ≤ 10 вместо дорожки из клеток |
| `src/ai/EnergyNeed.ts` | `EnergyNeed` | `hasUnfinishedLine`, `planLine` | изменяется | незавершённость — непоставленные шаги, а не любая опора в стройке |
| `src/ai/PlanningWorld.ts` | `PlanningWorld` | `planPowerLinesTo` | изменяется | контракт прежний, меняется поведение |
| `src/scene/SceneRenderer.ts` | `SceneRenderer` | `refreshPowerZones`, `drawPowerLinks` | изменяется | рисует связи опор |
| `DESIGN-DOC.md` | — | раздел 7, «Карта механизма», «Открытые вопросы», «Текущее состояние кода» | изменяется | модель опор и связей, снятый открытый вопрос |
| `STEPS.md` | — | этап 9 | изменяется | 9.1 отмечен, модель линии в допущениях |
| `AGENTS.md` | — | `src/energy/`, gotchas | изменяется | `PowerLink`, связь за провод и мгновенно |

## API

| Модуль | Метод | Сигнатура | Побочные эффекты / ошибки |
| --- | --- | --- | --- |
| `PowerLink` | конструктор | `(first: Building, second: Building)` | без побочных эффектов |
| `PowerLink` | `connects` | `(building: Building) => boolean` | без побочных эффектов |
| `PowerLink` | `other` | `(building: Building) => Building` | бросает, если здание не в связи |
| `PowerLink` | `getLengthTiles` | `() => number` | минимальное расстояние между площадками |
| `PowerLink` | `isValid` | `() => boolean` | оба конца активны и длина ≤ предела |
| `GameWorld` | `connectPower` | `(first: Building, second: Building) => ConnectResult` | списывает 1 провод, добавляет связь; при отказе мир не меняется |
| `GameWorld` | `getPowerLinks` | `() => PowerLinkInfo[]` | копия снимка, без доменных `Point` |
| `GameWorld` | `planPowerLinesTo` | `(target: Building) => boolean` | ставит опоры, соединяет связи, возвращает «поставил хоть что-то» |
| `PowerLinePlanner` | `plan` | `(map: PowerLineMap, queue: ConstructionQueue, from: Point, target: Building, poles: number) => Point[]` | добавляет задачи опор, возвращает их клетки |
| `PowerLinePlanner` | `stepCells` | `(from: Point, target: Building, range: number) => Point[]` | чистая трасса опор до покрытия цели |
| `PowerNetwork` | `getPowerLinks` | `() => PowerLinkInfo[]` | только валидные связи |

`ConnectResult = "ok" | "not_node" | "too_far" | "linked" | "no_wire"`.

## Тесты

| Файл тестов | Тестовый метод | Что проверяет | Правило |
| --- | --- | --- | --- |
| `tests/unit/energy/PowerLink.test.ts` | «связь в десять клеток допустима» | предел пролёта | П3 |
| `tests/unit/energy/PowerLink.test.ts` | «связь в одиннадцать клеток недопустима» | предел + 1 | П3 |
| `tests/unit/energy/PowerLink.test.ts` | «диагональный пролёт допустим» | диагональ | П3 |
| `tests/unit/energy/PowerLink.test.ts` | «связь с разрушенным концом недействительна» | инвалидация | П6 |
| `tests/unit/energy/PowerNetwork.test.ts` | «соседние опоры без связи не связаны» | явная связь | П2 |
| `tests/unit/energy/PowerNetwork.test.ts` | «связь соединяет опоры в одну сеть» | связь | П2 |
| `tests/unit/energy/PowerNetwork.test.ts` | «цепочка связей транзитивна» | транзитивность | П2 |
| `tests/unit/energy/PowerNetwork.test.ts` | «разрушение опоры рвёт её связи» | разрыв | П6 |
| `tests/unit/core/GameWorld.test.ts` | «connectPower списывает провод» | стоимость | П3, П4 |
| `tests/unit/core/GameWorld.test.ts` | «connectPower без провода отказывает» | отказ без изменений | П4 |
| `tests/unit/core/GameWorld.test.ts` | «connectPower не создаёт задачу стройки» | мгновенность | П4 |
| `tests/unit/core/GameWorld.test.ts` | «повторная связь не тратит провод» | идемпотентность | П4 |
| `tests/unit/core/GameWorld.test.ts` | «connectPower отклоняет пролёт длиннее предела» | валидация | П3 |
| `tests/unit/core/GameWorld.test.ts` | «снос опоры убирает её связи» | очистка | П6 |
| `tests/unit/construction/PowerLinePlanner.test.ts` | «трасса ставит опоры с шагом не больше десяти» | шаг | П5 |
| `tests/unit/construction/PowerLinePlanner.test.ts` | «последняя опора покрывает цель» | завершение | П5 |
| `tests/unit/construction/PowerLinePlanner.test.ts` | «нет свободной клетки — трасса обрывается» | отказ | П5 |
| `tests/unit/construction/PowerLinePlanner.test.ts` | «не больше опор за такт» | бюджет | П5 |
| `tests/unit/core/GameWorld.test.ts` | «planPowerLinesTo соединяет опоры связями» | сквозная линия | П5 |
| `tests/unit/ai/EnergyNeed.test.ts` | «незавершённая линия не блокирует новые шаги» | выход из тупика | П5 |
| `tests/unit/ai/EnergyNeed.test.ts` | «дальний потребитель получает цепочку опор» | дальний пролёт | П5 |
| `tests/unit/scene/SceneRenderer.test.ts` | «связи опор рисуются линиями» | отладочный слой | П2 |
| `tests/unit/scene/SceneRenderer.test.ts` | «разрушенная опора теряет связь» | очистка слоя | П6 |
| `tests/unit/config/gameConfig.test.ts` | «числа связи и опоры» | конфиг | П3, П5 |
| `tests/integration/PowerLinks.test.ts` | «дальний рудник получает питание цепочкой» | сквозной сценарий энергии | П1, П5 |
| `tests/integration/PlannerGrowth.test.ts` | «поселение строит завод и юнитов» | цикл развития | П1 |
| `tests/integration/PlannerGrowth.test.ts` | «метеорит и восстановление не останавливают развитие» | потеря и ремонт | П1, П6 |

## Открытые вопросы

Нет. Ручной UI-инструмент соединения опор вынесен за рамки части.
