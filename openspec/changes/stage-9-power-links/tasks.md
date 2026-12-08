# Tasks

## 1. Связь опор и топология сети (Закрывает: П2, П3, П6)

- Демо: две опоры без связи не питают потребителя, а после связи — питают; в отладочном слое между опорами видна линия.
- [x] 1.1 Добавить в `src/config/gameConfig.ts` `energy.powerLinkRangeTiles = 10` и `energy.powerLinkCost = { wire: 1 }`; тест `tests/unit/config/gameConfig.test.ts` — «числа связи и опоры».
- [x] 1.2 Создать `src/energy/PowerLink.ts` с `getFirst`, `getSecond`, `connects`, `other`, `getLengthTiles`, `isValid`; тесты `tests/unit/energy/PowerLink.test.ts` — «связь в десять клеток допустима», «связь в одиннадцать клеток недопустима», «диагональный пролёт допустим», «связь с разрушенным концом недействительна».
- [x] 1.3 Добавить `PowerLinkInfo` в `src/energy/PowerInfo.ts` и `getPowerLinks` в контракт `PowerWorld` (`src/energy/PowerNetwork.ts`); тест `tests/unit/energy/PowerNetwork.test.ts` — «снимок связей отдаётся копией».
- [x] 1.4 Переписать `PowerNetwork.gridsOf` и `unvisitedNeighbors` на компоненты по связям вместо `touches`; тесты `tests/unit/energy/PowerNetwork.test.ts` — «соседние опоры без связи не связаны», «связь соединяет опоры в одну сеть», «цепочка связей транзитивна», «разрушение опоры рвёт её связи»; удалить тесты «две линии по стороне связаны», «диагональ не связывает».
- [x] 1.5 Добавить в `src/core/GameWorld.ts` хранение связей, `connectPower(first, second)` и `getPowerLinks()`; тесты `tests/unit/core/GameWorld.test.ts` — «connectPower списывает провод», «connectPower без провода отказывает», «connectPower отклоняет пролёт длиннее предела», «повторная связь не тратит провод».
- [x] 1.6 Снимать связи с исчезнувшим зданием в `removeBuilding`/`cleanupDestroyed`; тест `tests/unit/core/GameWorld.test.ts` — «снос опоры убирает её связи».
- [x] 1.7 Рисовать связи в `SceneRenderer.refreshPowerZones`; тесты `tests/unit/scene/SceneRenderer.test.ts` — «связи опор рисуются линиями», «разрушенная опора теряет связь».
- Проверка: `npm run tests && npm run build`.

## 2. Цепочка опор планировщика и выход из тупика (Закрывает: П1, П5)

- Демо: дальний рудник без питания получает линию из нескольких опор со связями, и добыча у него идёт.
- [x] 2.1 Заменить `buildings.costs.powerLine` на `{ stone: 5, steel: 1 }` и `planner.powerLineBudget` на `planner.powerPolesPerPlan = 12`; тест `tests/unit/config/gameConfig.test.ts` — «смета опоры без провода».
- [x] 2.2 Переписать `src/construction/PowerLinePlanner.ts`: `stepCells(from, target, range)` и `plan(...)` ставят опоры с шагом ≤ 10 и останавливаются на покрывающей цель; тесты `tests/unit/construction/PowerLinePlanner.test.ts` — «трасса ставит опоры с шагом не больше десяти», «последняя опора покрывает цель», «нет свободной клетки — трасса обрывается», «не больше опор за такт».
- [x] 2.3 Переписать `GameWorld.planPowerLinesTo` на опоры со связями через `connectPower`; тест `tests/unit/core/GameWorld.test.ts` — «planPowerLinesTo соединяет опоры связями».
- [x] 2.4 Снять вечную блокировку в `EnergyNeed.hasUnfinishedLine`: мешает только непоставленный шаг; тесты `tests/unit/ai/EnergyNeed.test.ts` — «незавершённая линия не блокирует новые шаги», «дальний потребитель получает цепочку опор».
- [x] 2.5 Интеграционный тест `tests/integration/PowerLinks.test.ts` — «дальний рудник получает питание цепочкой».
- Проверка: `npm run tests && npm run build`.

## 3. Полный цикл развития (Закрывает: П1)

- Демо: без вмешательства в экономику появляются завод, преобразователь и новый юнит, а после метеорита поселение отстраивается.
- [x] 3.1 Прогнать полный сценарий на seed 1 и починить найденные после ЛЭП ограничения (ресурс, рудник, очередь) в `src/ai/` и `src/core/GameWorld.ts`; тест `tests/integration/PlannerGrowth.test.ts` — «поселение строит завод и юнитов».
- [x] 3.2 Добавить сценарий потери и восстановления; тест `tests/integration/PlannerGrowth.test.ts` — «метеорит и восстановление не останавливают развитие».
- [x] 3.3 Обновить `DESIGN-DOC.md` (раздел 7, «Карта механизма» с `PowerLink`, «Открытые вопросы» без тупика ЛЭП, «Текущее состояние кода»), `AGENTS.md` (`src/energy/PowerLink.ts`, gotchas) и `STEPS.md` (9.1, допущение о модели линии).
- Проверка: `npm run tests && npm run build`.
