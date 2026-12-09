# Design: Панель поселения — ресурсы и население (этап 10, часть C)

## Context

См. `proposal.md` — Why; `specs/ui-shell/spec.md` — требования. Текущее состояние:

- `GameWorld` уже отдаёт `getStorageTotal(type)`, `getStorageFree()`, `getStorageCapacity()`,
  `getUnits()`; суммарный запас по ресурсу считается по сети складов (`WarehouseNetwork.getTotal`).
- `useGame` держит снимки `selectionInfo`, `storeInfo`, `simulation`, `power`, `godInfo`; каждый
  приходит из `Level` через свой колбэк после тика.
- `Level.notifyStore()` и соседние уведомления вызываются из `advanceWorld` после `refresh`; снимок
  паузы и скорости — `getSimulationInfo()`.
- `GameView.vue` — панель с блоками «Информация по объекту», «Энергосеть», складом, производством и
  режимом бога.
- `economy.minableResources` — список добываемых ресурсов; полный перечень ресурсов берётся из
  `ResourceType`.
- Правила проекта: панель читает только геттеры, домен без Vue; числа не в UI-логике.

## Goals / Non-Goals

**Goals:**

- Один снимок «поселение» (ресурсы, население, время) в `useGame`, который обновляется в том же
  темпе, что и остальные снимки.
- Никакого доступа к полям мира из компонента.

**Non-Goals:**

- Управление поселением, кнопки стройки, выбор юнитов из панели.
- Графики и история ресурсов.
- Отладочный слой и подписи месторождений — часть 10.B.

## Decisions

### 1. Новый снимок `SettlementInfo` рядом с прочими

```ts
export interface SettlementInfo {
  resources: ResourceStoreSnapshot;
  population: number;
  paused: boolean;
  speed: number;
}
```

- Собирается в `Level.getSettlementInfo()` из `world` и `clock`, уходит в Vue тем же способом, что
  `PowerInfo`.
- Почему отдельный снимок, а не поля в `SimulationInfo`: пауза и скорость уже есть в
  `SimulationInfo`, но ресурсы и население к времени не относятся; склеивать разные подсистемы в один
  тип значит ломать существующие тесты паузы и добавлять им лишние поля.
- Отвергнутая альтернатива: считать суммы в компоненте по `world.getStores()`. Компонент не имеет
  мира, а `getStores()` — утечка внутреннего списка; правило проекта прямо запрещает цепочки.

### 2. Суммы считает мир, а не панель

`GameWorld.getSettlementResources(): ResourceStoreSnapshot` перебирает перечень ресурсов и отдаёт
`getStorageTotal` по каждому.

- Почему в мире: вопрос «сколько всего камня в поселении» — доменный, и ответ уже есть в
  `WarehouseNetwork.getTotal`. Панель только отображает.
- Отвергнутая альтернатива: отдавать `getStores()` в снимок. Это тот же «паровозик» наружу.

### 3. Обновление в общем тике

`Level.notifySettlement()` вызывается рядом с `notifyStore()` в `advanceWorld`, а также при смене
паузы и скорости (`setSpeed`, `togglePause`).

- Почему не отдельный таймер: всё остальное обновляется по игровому времени, панель должна совпадать
  с миром; отдельный `setInterval` нарушил бы правило «время — только игровое».
- На паузе тик не идёт, но `notifySimulation` уже вызывается — рядом добавляется отгрузка снимка,
  чтобы пауза и скорость были видны сразу.

## Risks / Trade-offs

- [Лишние вызовы на каждом тике] снимок собирается каждый тик → стоимость — обход 7 ресурсов и
  массива юнитов; уже так работает `notifyStore`.
- [Дублирование паузы в двух снимках] `SimulationInfo` и `SettlementInfo` несут одно и то же → на
  доработке `SimulationInfo` остаётся источником для индикатора, `SettlementInfo` — для блока
  поселения; тест держит согласованность.
- [Компонент растёт] блок панели добавляется в существующий шаблон → держим его отдельным списком,
  без новых обёрток.

## Изменения

| Файл | Класс / модуль | Метод | Действие | Что меняется |
| --- | --- | --- | --- | --- |
| `src/core/GameWorld.ts` | `GameWorld` | `getSettlementResources`, `getPopulation` | добавляется | суммарные остатки и число юнитов |
| `src/scene/Level.ts` | `Level` | `SettlementInfo`, `getSettlementInfo`, `setSettlementChangeHandler`, `notifySettlement` | добавляется | снимок поселения для панели |
| `src/scene/Level.ts` | `Level` | `advanceWorld`, `togglePause`, `setSpeed` | изменяется | отгрузка снимка поселения |
| `src/components/composables/useGame.ts` | `useGame` | `settlement`, `handleSettlementChange` | добавляется | мост снимка в Vue |
| `src/components/GameView.vue` | `GameView` | блок «Поселение» | добавляется | ресурсы, население, скорость |
| `DESIGN-DOC.md` | — | §12 | изменяется | состав панели совпадает с кодом |
| `STEPS.md` | — | этап 10, пункт 10.8 | изменяется | пункт отмечен `[x]` |

## API

| Модуль | Метод | Сигнатура | Побочные эффекты / ошибки |
| --- | --- | --- | --- |
| `GameWorld` | `getSettlementResources` | `() => ResourceStoreSnapshot` | копия сумм, без доменных объектов |
| `GameWorld` | `getPopulation` | `() => number` | длина списка юнитов |
| `Level` | `getSettlementInfo` | `() => SettlementInfo` | снимок ресурсов, населения, паузы и скорости |
| `Level` | `setSettlementChangeHandler` | `(handler: SettlementChangeHandler \| null) => void` | без побочных эффектов |
| `useGame` | `settlement` | `Ref<SettlementInfo>` | обновляется из сцены |

## Тесты

| Файл тестов | Тестовый метод | Что проверяет | Правило |
| --- | --- | --- | --- |
| `tests/unit/useGame.test.ts` | «панель получает суммарные ресурсы и население» | снимок поселения | П8 |
| `tests/unit/useGame.test.ts` | «на паузе и при смене скорости снимок обновляется» | время в снимке | П8 |
| `tests/unit/core/GameWorld.test.ts` | «суммарные ресурсы по двум складам» | сеть складов | П8 |
| `tests/unit/scene/Level.test.ts` | «снимок поселения отдаёт ресурсы и население» | мост сцены | П8 |
