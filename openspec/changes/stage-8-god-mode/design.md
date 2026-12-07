# Design: Режим бога (этап 8)

## Context

См. `proposal.md` — Why; `specs/god-mode/spec.md`, `specs/units/spec.md`, `specs/game-runtime/spec.md`,
`specs/ui-shell/spec.md` — требования. Текущее состояние, влияющее на подход:

- `src/core/GameWorld.ts` — оркестратор; порядок `update` зафиксирован (DESIGN-DOC 15.1).
  `cleanupDestroyed()` уже убирает разрушенные здания, снимает задачи и заявки, освобождает клетки
  (`WorldMap.removeBuilding`), забывает склад/производителя и запоминает тип для `RestorationNeed`.
  Штаб не отстраивается — ветка поражения сейчас отсутствует.
- `src/buildings/Building.damage(amount)` уже переводит здание в `destroyed` при нуле прочности и
  возвращает фактически нанесённый урон; `getMaxHp()` есть.
- `src/units/Unit.damage(amount)` уменьшает HP и `isDestroyed()` = `hp === 0`, но **никто не удаляет**
  уничтоженных юнитов: `GameWorld.units` копит их, `canSpawnUnit()` уже считает только живых.
- `src/units/Builder.clearTask()` снимает задачу; задача при этом теряется. `ConstructionQueue.add`
  возвращает её в очередь.
- `src/logistics/Dispatcher.abort(truck, job, world)` возвращает груз на склад источника и освобождает
  резерв заявки; `Truck.clearJob()` обнуляет рейс и груз. Отдельного «груз теряется» пути нет.
- `src/world/WorldMap.ts` — `addDeposit`, `getDepositAt`, `isFree`, `isInBounds`, `removeBuilding`;
  `Deposit` принимает `cells`, запас задаётся конструктором.
- `src/world/Tile.ts` — `releaseBuilding()` уже отдаёт занятость месторождению и сбрасывает
  стоимость/скорость; клетка месторождения остаётся занятой и непроходимой.
- `src/energy/PowerNetwork.ts` — покрытие радиусом считается кругом `dy ∈ [-r, r]`,
  `spread = floor(sqrt(r² − dy²))`; тот же способ годится для радиуса удара.
- `src/scene/Level.ts` — единственный вход в мир: `handlePointerDown` → выбор. `SceneRenderer` рисует
  зоны ЛЭП тем же приёмом «graphics + circlePoints», который годится для мишени.
- `src/components/composables/useGame.ts` — мост сцены в Vue: колбэки `selection/store/simulation/power`.
- `src/ai/Planner.update` — единственный источник новых задач стройки/производства/юнитов.
- Правила проекта: домен без Phaser/Vue, ≤ 1 точка ветвления на метод, числа в `gameConfig`,
  покрытие 100 %, `tests/unit/tooling/LayerBoundaries.test.ts` перечисляет доменные каталоги.

Подтверждено владельцем при планировании: урон = `max(1000, 80 % maxHp)` для целей прочнее 1000;
время инструментов игровое; погибший юнит исчезает и теряет незавершённую работу; радиус — по клеткам,
попадание — если хотя бы одна клетка footprint в круге; поражение не останавливает игровое время, но
прекращает новые задачи.

## Goals / Non-Goals

**Goals:**

- Доменный каталог `src/god/` без Phaser/Vue. Урон, полёт и команды проверяются обычным Jest.
- Один фиксированный шаг инструментов в тике `GameWorld`, чтобы пауза и ускорение действовали
  на них так же, как на остальной мир.
- Все три инструмента идут через существующий путь разрушения/уборки: отдельного «второго мира»
  после вмешательства не появляется.
- Поражение — состояние мира, а не отдельная ветка в UI: интерфейс только читает флаг.

**Non-Goals:**

- Приёмка, баланс и производительность — этап 9.
- Ремонт юнитов и восполнение потерь — открытый вопрос DESIGN-DOC; юнит после гибели не возвращается.
- Отмена/перезапуск игры после поражения, рестарт сцены — вне этапа: «поселение пало» терминально
  до перезагрузки страницы.
- Ограничения на режим бога (стоимость, кулдаун, лимит) — их нет по дизайну.

## Decisions

### 1. Тик инструментов стоит первым, до уборки разрушенного

```
GameWorld.update(elapsed)
  ├─ god.update(elapsed)          // полёт метеоритов, применение отложенных приказов, урон
  ├─ cleanupDestroyed()           // здания, ставшие destroyed (в т.ч. от удара)
  ├─ cleanupDestroyedUnits()      // гибель юнитов: удаление из мира, снятие/возврат работы
  ├─ planner.update(elapsed)      // гейт по поражению
  └─ … существующий порядок
```

- Удар и снос применяются **до** уборки, поэтому `RestorationNeed` в этом же такте видит уже
  освобождённые клетки и не тратит такт впустую.
- **Снос и добавление месторождения — отложенные приказы.** Команда кладётся в очередь
  `GodTools.pending`, а применяется на ближайшем тике. На паузе тиков нет, поэтому эффект ждёт
  снятия паузы; при ускорении применяется в том же игровом такте, что и остальное. Приказ без
  задержки (кулдауна и «времени сноса» нет) — задержка нужна только чтобы не менять мир вне тика.
- **Альтернатива:** применять снос прямо из обработчика клика. Отклонена: на паузе клик менял бы мир,
  а инвариант «вне `GameWorld.update` мир не меняется» держит детерминизм и тесты.

### 2. Метеорит — таймер в домене, мишень — снимок таймера

```ts
export default class MeteorStrike {
  public constructor(target: Point, flightMs: number);
  public tick(elapsedMs: number): boolean;  // true — удар наступил в этом тике
  public getTarget(): Point;
  public getRemainingMs(): number;
}
```

- `GodTools.update(elapsedMs)` уменьшает остаток каждой мишени; при `remaining <= 0` применяет урон и
  удаляет мишень. Остаток отдаётся сцене (`getMeteorTargets()`), поэтому на паузе круг виден, а таймер
  не идёт — `GameWorld.update` не вызывается вовсе при `elapsed <= 0`.
- Время полёта — `gameConfig.god.meteorFlightSeconds × 1000`, а не `Date.now()`.
- Пока мишень летит, её клетка не блокируется: второй метеорит в ту же точку разрешён, удары
  применяются независимо.
- **Альтернатива:** хранить метеорит в сцене и ждать `scene.time`. Отклонена: таймер в адаптере
  сломал бы ускорение и паузу и не тестировался бы доменно.

### 3. Урон — чистая формула, равная для зданий и юнитов

```ts
export function meteorDamage(maxHp: number): number;
// maxHp > 1000 → Math.max(baseDamage, Math.ceil(maxHp * fraction)), иначе baseDamage
```

- `baseDamage = god.meteorDamage` (1000), `fraction = god.meteorGuaranteedFraction` (0.8).
- `Math.ceil` гарантирует «не меньше 80 %»: при текущей таблице прочности доля играет только для штаба
  (5000 → 4000), у АЭС (1100 → 880) побеждает база.
- Радиус: попадание, если `hypot(dx, dy) <= god.meteorRadiusTiles` по центрам клеток; у здания
  достаточно одной клетки footprint. Единица измерения — клетки, не пиксели.
- **Альтернатива:** доля от **текущей** прочности («не меньше 80 % того, что осталось»). Отклонена:
  тогда повреждённую цель нельзя добить, а дизайн говорит о 80 % максимальной.

### 4. Гибель юнита — отдельная уборка, груз не возвращается

```ts
// GameWorld
private cleanupDestroyedUnits(): void;
private removeDestroyedUnit(unit: Unit): void;   // ветка: строитель / грузовик
// Dispatcher
public discard(truck: Truck): void;               // рейс снят, резерв заявки освобождён, груз потерян
```

- Строитель: если у него была задача — `ConstructionQueue.add(task)` и `clearTask()`.
  Задача возвращается в очередь, а не снимается, поэтому стройка продолжится другим строителем.
- Грузовик: `Dispatcher.discard` освобождает резерв заявки и вызывает `clearJob()` **без**
  `returnCargo`, поэтому груз исчезает вместе с юнитом. Существующий `abort` не переиспользуется:
  он возвращает груз на склад источника, а это другое правило.
- Удаление из `units`, `builders`, `trucks` идёт одним проходом по массиву в обратном порядке,
  чтобы не сбить индексы.
- **Альтернатива:** держать уничтоженных в массиве с флагом. Отклонена: рендер и диспетчер обязаны
  фильтровать их в каждом месте, а `getUnitAt` продолжал бы выбирать труп.

### 5. Поражение — флаг мира, планировщик гейтится в `GameWorld`

```ts
// GameWorld
public isDefeated(): boolean;      // однажды вычисленный флаг
private detectDefeat(): void;      // нет здания типа hq в карте → defeat = true
```

- Флаг выставляется после уборки разрушенного и больше не снимается: «поселение пало» терминально.
- `GameWorld.update` пропускает `planner.update`, когда `defeat`; производство и логистика продолжают
  существующие заказы — новых задач не появляется, но начатое доделывается.
- `RestorationNeed` уже не отстраивает штаб; второй защиты не добавляем.
- **Альтернатива:** останавливать весь `update` при поражении. Отклонена: мишени, полёт уже
  запущенного метеорита и осмотр мира должны оставаться живыми, а сценарий приёмки этапа 9 смотрит
  на восстановление после удара.

### 6. Добавление месторождения — одна клетка, тип из `minableResources`

- `WorldMap.addDeposit` уже занимает клетку и ставит месторождение; нового способа хранения не нужно.
- Валидация: `isInBounds` и `isFree` обе истинны. Стартовая зона разрешена: правило говорит только о
  свободных клетках, а сгенерированные месторождения её избегают по другой причине (не мешать старту).
- Запас — `gameConfig.world.newDepositAmount` (300), уже есть в конфиге с этапа 1.
- Тип проверяется по `gameConfig.economy.minableResources`; сталь/провод/топливо отклоняются.
- **Альтернатива:** добавлять месторождение ромбом радиусом 1, как генератор. Отклонена: клик по
  клетке должен давать предсказуемый результат, а ромб занимает 5 клеток и может залезть на здание.

### 7. Инструменты — один доменный фасад, сцена и UI только передают намерение

```ts
export default class GodTools {
  public strike(target: Point): boolean;                 // принят ли метеорит
  public demolish(target: Point): DemolishResult;        // что произошло с клеткой
  public placeDeposit(target: Point, type: ResourceType): boolean;
  public update(elapsedMs: number): void;
  public getMeteorTargets(): Point[];
  public getMessages(): ...
}
```

- `GodTools` не знает про Phaser/Vue и не рисует; `GameWorld` реализует узкий контракт `GodWorld`
  (`getMap`, `getBuildings`, `getUnits`, `damageBuilding`, `damageUnit`, `queueDemolish`).
- Сцена вызывает `Level.applyGodTool(cell)`; `Level` переводит клик в клетку и держит выбранный
  инструмент и тип месторождения — это состояние адаптера, а не мира.
- Снос отдаёт результат-перечисление (`"ok" | "empty" | "deposit"`), чтобы панель сказала причину,
  не читая карту повторно.

### 8. Подсветка и мишень — слой `SceneRenderer`

- Мишени рисуются существующим приёмом `graphics` + `circlePoints` (как зоны ЛЭП), цвет и толщина —
  в `scene.god`. Слой полностью перерисовывается каждый тик из `getMeteorTargets()`.
- Допустимая клетка под указателем — один прямоугольник `scene.god.allowedCellColor` /
  `forbiddenCellColor`; проверка допустимости — тот же доменный метод `GodTools.canStrike/canPlace`,
  чтобы подсветка не расходилась с поведением.
- Сцена запоминает клетку под указателем в `pointermove`; при смене инструмента подсветка стирается.

## Risks / Trade-offs

- [Два источника правды о допустимости клетки] подсветка и клик могут разойтись → обе ветки идут
  через одни и те же `GodTools.canStrike/canPlace`, сцена только передаёт клетку.
- [Уборка юнитов меняет индексы массивов] `units`, `builders`, `trucks` фильтруются вместе →
  удаление делает один метод `removeDestroyedUnit`, массивы пересобираются фильтром.
- [Отложенный снос на паузе] пользователь может не увидеть эффект сразу → панель сообщает «применится
  после снятия паузы», а тест фиксирует поведение.
- [Поражение как терминальный флаг] нет перезапуска → это осознанно: рестарт — этап 9 и далее; флаг
  документируется в DESIGN-DOC.
- [Урон по площади и «хотя бы одна клетка»] большой footprint у края круга получает урон, хотя центр
  здания вне радиуса → правило закреплено спекой и тестом.

## Изменения

| Файл | Класс / модуль | Метод | Действие | Что меняется |
| --- | --- | --- | --- | --- |
| `src/config/gameConfig.ts` | `GameConfig` | секции `god`, `scene.god` | добавляется | радиус 5, полёт 5 с, урон 1000, доля 0.8, цвета мишени и подсветки |
| `src/god/GodWorld.ts` | `GodWorld` (интерфейс) | — | добавляется | узкий контракт мира для инструментов |
| `src/god/MeteorStrike.ts` | `MeteorStrike` | конструктор, `tick`, `getTarget`, `getRemainingMs` | добавляется | полёт по игровому времени |
| `src/god/MeteorDamage.ts` | `meteorDamage` | — | добавляется | формула урона с базой и долей максимальной прочности |
| `src/god/GodTools.ts` | `GodTools` | `strike`, `demolish`, `placeDeposit`, `update`, `getMeteorTargets`, `canStrike`, `canPlace`, `getMessages` | добавляется | очередь приказов, валидация, применение урона и создание месторождения |
| `src/god/GodTool.ts` | `GodTool` (тип), `DemolishResult` | — | добавляется | идентификаторы инструментов и результат сноса |
| `src/core/GameWorld.ts` | `GameWorld` | `update` | изменяется | вызывает `god.update`, `cleanupDestroyedUnits`, гейт планировщика по поражению |
| `src/core/GameWorld.ts` | `GameWorld` | `damageBuilding`, `damageUnit`, `applyDemolish`, `applyDeposit`, `getGodInfo` | добавляется | реализация `GodWorld` для инструментов |
| `src/core/GameWorld.ts` | `GameWorld` | `cleanupDestroyedUnits`, `removeDestroyedUnit`, `isDefeated`, `detectDefeat` | добавляется | удаление погибших юнитов, снятие работы, флаг поражения |
| `src/core/GameWorld.ts` | `GameWorld` | `canSpawnUnit`, `getUnits`, `getUnitAt` | изменяется | работают только с живыми юнитами |
| `src/logistics/Dispatcher.ts` | `Dispatcher` | `discard` | добавляется | отмена рейса без возврата груза, освобождение резерва заявки |
| `src/scene/Level.ts` | `Level` | `setGodTool`, `applyGodTool`, `handlePointerMove`, `handlePointerDown` | изменяется | режим прицеливания перехватывает клик и не меняет выбор; уведомление панели |
| `src/scene/Level.ts` | `Level` | `getGodInfo`, `setGodChangeHandler` | добавляется | снимок инструмента, сообщений и поражения |
| `src/scene/SceneRenderer.ts` | `SceneRenderer` | `refreshMeteorTargets`, `drawMeteorTarget`, `showGodHighlight`, `hideGodHighlight` | добавляется | мишень и подсветка допустимых клеток |
| `src/scene/SceneRenderer.ts` | `SceneRenderer` | `refresh` | изменяется | перерисовывает мишени из мира |
| `src/components/composables/useGame.ts` | `useGame` | `god`, `setGodTool`, `setDepositType`, `cancelGodTool` | добавляется | реактивный снимок панели и команды сцене |
| `src/components/GameView.vue` | `GameView` | шаблон панели, `defeatText`, `godMessage` | изменяется | панель режима бога и статус поражения |
| `tests/unit/tooling/LayerBoundaries.test.ts` | — | список доменных каталогов | изменяется | добавляется `god` |
| `DESIGN-DOC.md` | — | раздел 11, «Текущее состояние кода», «Карта механизма» | изменяется | поведение инструментов, порядок тика, строка `GodTools`, точки отладки |
| `STEPS.md` | — | этап 8 | изменяется | отметки 8.1–8.7, `src/god/` в структуре, допущение о поражении |
| `AGENTS.md` | — | раскладка `src/` | изменяется | каталог `src/god/` |

## API

| Модуль | Метод | Сигнатура | Побочные эффекты / ошибки |
| --- | --- | --- | --- |
| `GodTools` | `strike` | `(target: Point) => boolean` | добавляет мишень в полёт; `false` — точка вне карты |
| `GodTools` | `demolish` | `(target: Point) => DemolishResult` | ставит отложенный снос; `"empty"` — здания нет, `"deposit"` — месторождение |
| `GodTools` | `placeDeposit` | `(target: Point, type: ResourceType) => boolean` | ставит отложенное создание; `false` — клетка занята, вне карты или тип не добывается |
| `GodTools` | `update` | `(elapsedMs: number) => void` | тикает мишени, применяет приказы, наносит урон |
| `GodTools` | `getMeteorTargets` | `() => Point[]` | снимок для сцены, копия |
| `GodTools` | `canStrike` / `canPlace` | `(target: Point, type?: ResourceType) => boolean` | без побочных эффектов, та же проверка, что при применении |
| `MeteorStrike` | `tick` | `(elapsedMs: number) => boolean` | `true` ровно один раз — в тике удара |
| `MeteorStrike` | `getRemainingMs` | `() => number` | не уходит в минус |
| `GameWorld` | `damageBuilding` | `(building: Building, amount: number) => number` | уменьшает HP, переводит в `destroyed` |
| `GameWorld` | `damageUnit` | `(unit: Unit, amount: number) => number` | уменьшает HP; удаление делает уборка |
| `GameWorld` | `isDefeated` | `() => boolean` | без побочных эффектов |
| `GameWorld` | `getGodInfo` | `() => GodInfo` | снимок инструментов, сообщений и поражения |
| `Dispatcher` | `discard` | `(truck: Truck) => void` | снимает рейс, освобождает резерв заявки, груз теряется |
| `Level` | `setGodTool` | `(tool: GodTool \| null) => void` | включает/выключает режим прицеливания |
| `Level` | `setDepositType` | `(type: ResourceType) => void` | тип нового месторождения для режима добавления |
| `SceneRenderer` | `refreshMeteorTargets` | `(targets: Point[]) => void` | слой мишеней перерисовывается целиком |

## Тесты

| Файл тестов | Тестовый метод | Что проверяет | Правило |
| --- | --- | --- | --- |
| `tests/unit/god/MeteorDamage.test.ts` | «урон не выше базы для цели 1000» | граница 1000 ровно | П2 |
| `tests/unit/god/MeteorDamage.test.ts` | «прочность 800 получает 1000» | слабая цель | П2 |
| `tests/unit/god/MeteorDamage.test.ts` | «АЭС 1100 получает 1000» | доля не побеждает базу | П2 |
| `tests/unit/god/MeteorDamage.test.ts` | «штаб 5000 получает 4000» | доля 80 % | П2 |
| `tests/unit/god/MeteorStrike.test.ts` | «полёт длится пять игровых секунд» | таймер | П1 |
| `tests/unit/god/MeteorStrike.test.ts` | «удар наступает один раз» | `tick` после нуля | П1 |
| `tests/unit/god/MeteorStrike.test.ts` | «ускорение сокращает остаток вдвое» | крупный `elapsed` | П4 |
| `tests/unit/god/MeteorStrike.test.ts` | «нулевое время не двигает полёт» | пауза | П1, П4 |
| `tests/unit/god/GodTools.test.ts` | «метеорит бьёт здания в радиусе» | попадание по площади | П1, П2 |
| `tests/unit/god/GodTools.test.ts` | «цель за радиусом не получает урон» | граница радиуса | П2 |
| `tests/unit/god/GodTools.test.ts` | «здание краем footprint в радиусе получает урон» | «хотя бы одна клетка» | П2 |
| `tests/unit/god/GodTools.test.ts` | «юнит в радиусе погибает» | урон по юнитам | П2, П3 |
| `tests/unit/god/GodTools.test.ts` | «снос встаёт в очередь и применяется на тике» | отложенный приказ | П4, П5 |
| `tests/unit/god/GodTools.test.ts` | «до тика мир не меняется» | пауза | П4 |
| `tests/unit/god/GodTools.test.ts` | «снос пустой клетки отклонён» | валидация | П5 |
| `tests/unit/god/GodTools.test.ts` | «снос месторождения отклонён» | неуязвимость | П8 |
| `tests/unit/god/GodTools.test.ts` | «добавление на свободную клетку» | запас 300 и тип | П7 |
| `tests/unit/god/GodTools.test.ts` | «добавление на занятую клетку отклонено» | валидация | П7, П8 |
| `tests/unit/god/GodTools.test.ts` | «недобываемый тип отклонён» | сталь/провод/топливо | П7 |
| `tests/unit/god/GodTools.test.ts` | «метеорит не убирает месторождение» | неуязвимость | П8 |
| `tests/unit/god/GodTools.test.ts` | «инструмент не трогает ресурсы поселения» | бесплатность | П9 |
| `tests/unit/god/GodTools.test.ts` | «повторные удары применяются оба» | без кулдауна | П9 |
| `tests/unit/core/GameWorld.test.ts` | «стройка освобождает клетку разрушенного» | уборка после удара | П3, П5 |
| `tests/unit/core/GameWorld.test.ts` | «погибший строитель возвращает задачу» | возврат задачи | П3 |
| `tests/unit/core/GameWorld.test.ts` | «погибший строитель без задачи» | нет задачи — нет возврата | П3 |
| `tests/unit/core/GameWorld.test.ts` | «погибший грузовик исчезает из мира» | удаление из массивов | П3 |
| `tests/unit/core/GameWorld.test.ts` | «погибший юнит не входит в лимит» | `canSpawnUnit` | П3 |
| `tests/unit/logistics/Dispatcher.test.ts` | «discard отменяет рейс без возврата груза» | груз теряется | П3 |
| `tests/unit/logistics/Dispatcher.test.ts` | «discard освобождает резерв заявки» | заявка не ждёт мертвеца | П3 |
| `tests/unit/core/GameWorld.test.ts` | «поражение при разрушенном штабе» | флаг | П6 |
| `tests/unit/core/GameWorld.test.ts` | «после поражения планировщик молчит» | нет новых задач | П6 |
| `tests/unit/core/GameWorld.test.ts` | «после поражения мир тикает» | логистика жива | П6 |
| `tests/unit/core/GameWorld.test.ts` | «снесённый склад восстанавливается планировщиком» | реакция ИИ | П5, П10 |
| `tests/unit/core/GameWorld.test.ts` | «повреждённая АЭС получает ремонт» | реакция ИИ | П2, П10 |
| `tests/unit/core/GameWorld.test.ts` | «добавленное месторождение становится источником» | рудник на новом месте | П7, П10 |
| `tests/unit/ai/RestorationNeed.test.ts` | «штаб после поражения не отстраивается» | регресс правила | П6, П10 |
| `tests/unit/scene/Level.test.ts` | «клик в режиме инструмента применяет, а не выбирает» | режим прицеливания | П9 |
| `tests/unit/scene/Level.test.ts` | «отмена инструмента возвращает выбор» | выход из режима | П9 |
| `tests/unit/scene/Level.test.ts` | «снимок инструмента и поражения» | данные для панели | П6, П9 |
| `tests/unit/scene/SceneRenderer.test.ts` | «мишень рисуется из снимка мира» | слой мишеней | П1 |
| `tests/unit/scene/SceneRenderer.test.ts` | «мишень исчезает после удара» | очистка слоя | П1 |
| `tests/unit/scene/SceneRenderer.test.ts` | «подсветка допустимой и запрещённой клетки» | цвет по валидности | П9 |
| `tests/unit/config/gameConfig.test.ts` | «числа режима бога» | конфиг | П1, П2, П7 |
| `tests/unit/useGame.test.ts` | «панель получает снимок режима бога» | мост в Vue | П9 |
| `tests/integration/GodMode.test.ts` | «метеорит разрушает и ИИ восстанавливает» | сквозной сценарий | П1–П3, П10 |
| `tests/integration/GodMode.test.ts` | «снос штаба завершает игру» | поражение | П5, П6 |
| `tests/integration/GodMode.test.ts` | «новая шахта на добавленном месторождении» | добыча | П7, П10 |

## Открытые вопросы

Нет. Все развилки, влияющие на поведение, закрыты выше; рестарт после поражения и ремонт юнитов
вынесены за рамки этапа.
