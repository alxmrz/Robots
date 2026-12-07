# Tasks

## 1. Планировщик думает и ставит первый рудник (Закрывает: П1, П2, П3, П9, П11)

- Демо: через пару секунд после старта поселение само ставит рудник на месторождение и прокладывает к нему дорогу; на паузе новых задач нет.
- [x] 1.1 Создать `src/ai/PlanningWorld.ts` (узкий контракт), `src/ai/PlannerNeed.ts`, `src/ai/PlannerTypes.ts` (`PlannedSolution`) и `src/ai/Planner.ts` с тактом `planner.intervalMs` и «одним решением за такт»; добавить `ai` в `tests/unit/tooling/LayerBoundaries.test.ts`; тесты `tests/unit/ai/Planner.test.ts` — «до интервала — тишина», «нулевое время ничего не делает», «мир в порядке — решений нет».
- [x] 1.2 Создать `src/ai/PlannerPlacement.ts`: рудник — только на месторождение нужного типа с запасом, прочие — свободная клетка рядом с сетью; обход детерминирован по расстоянию до стартовой зоны; тесты `tests/unit/ai/PlannerPlacement.test.ts` — «рудник встаёт на месторождение», «здание рядом с сетью», «нет места — null», «порядок площадок детерминирован».
- [x] 1.3 Создать `src/ai/MiningNeed.ts`: порог `planner.resourceThreshold`, исчерпанное месторождение, отказ без свободного места; тесты `tests/unit/ai/MiningNeed.test.ts` — «нет руды — рудник ставится», «запас выше порога — тишина», «рудник исчерпан — новый», «месторождений нет — решение отложено».
- [x] 1.4 Расширить `src/config/gameConfig.ts` секцией `planner` (`intervalMs`, `queueLimit`, `programLimit`, `resourceThreshold`, `freeCapacityRatio`, `freeBuildersMinimum`, `powerLineBudget`); тест `tests/unit/config/gameConfig.test.ts` — «числа планировщика».
- [x] 1.5 Подключить `Planner` в `src/core/GameWorld.ts`: реализовать `PlanningWorld`, заменить вызов директора на `planner.update`, добавить геттеры склада и `canAfford`; тест `tests/unit/core/GameWorld.test.ts` — «планировщик вместо директора».
- [x] 1.6 Ограничить постановку лимитом очереди `planner.queueLimit` и дедупликацией по присутствию здания; тесты `tests/unit/ai/Planner.test.ts` — «очередь переполнена — тишина», «одно решение за такт», `tests/unit/ai/MiningNeed.test.ts` — «дубль рудника не ставится».
- [x] 1.7 Интеграционный тест `tests/integration/PlannerGrowth.test.ts` — «планировщик строит рудник и добыча идёт»; обновить `tests/helpers/planner.ts` стабом мира.
- Проверка: `npm run tests && npm run build`.

## 2. Энергия по нехватке питания (Закрывает: П4)

- Демо: как только рудник построен и не получает энергии, планировщик ставит АЭС и тянет к руднику цепочку ЛЭП, после чего рудник начинает добывать.
- [x] 2.1 Создать `src/ai/EnergyNeed.ts`: нет АЭС — поставить АЭС; мало выработки — вторая АЭС по расчёту `consumption / powerPlantOutput`; иначе ЛЭП до первого непокрытого потребителя; тесты `tests/unit/ai/EnergyNeed.test.ts` — «без АЭС ставится АЭС», «АЭС есть — тянется линия», «энергии хватает — тишина», «мощности мало — вторая АЭС».
- [x] 2.2 Добавить `GameWorld.planPowerLinesTo(target)` поверх `PowerLinePlanner` с бюджетом `planner.powerLineBudget`; тест `tests/unit/core/GameWorld.test.ts` — «площадка ЛЭП через мир».
- [x] 2.3 Не планировать линию при незавершённой ЛЭП; тесты `tests/unit/ai/EnergyNeed.test.ts` — «незавершённая линия — тишина».
- [x] 2.4 Интеграционный тест `tests/integration/PlannerGrowth.test.ts` — «планировщик ставит АЭС и ЛЭП».
- [x] 2.5 Обновить `DESIGN-DOC.md`, «Карта механизма»: шаг `planner.update` и строку `Planner`.
- Проверка: `npm run tests && npm run build`.

## 3. Переработка, ёмкость, юниты (Закрывает: П5, П6, П7, П8, П11)

- Демо: поселение само ставит завод, преобразователь и склад по заполнению склада, а завод получает заказы на сталь, провод и юнитов по нагрузке.
- [x] 3.1 Добавить `Producer.getCurrentKey()` и `FactoryProduction.getProgramKeys()`, `ProductionManager.getProgramKeys()` и `GameWorld.getFactoryProgram()`; тесты `tests/unit/production/ProductionManager.test.ts` — «ключи программы завода».
- [x] 3.2 Создать `src/ai/RefiningNeed.ts` — завод и преобразователь по сырью, программа завода по порогам, без дублей и сверх `planner.programLimit`; тесты `tests/unit/ai/RefiningNeed.test.ts` — «руда есть — завод ставится», «урана нет — преобразователя нет», «мало стали — заказ в программу», «заказ уже стоит — дубля нет», «программа переполнена», «нет сырья — заказа нет».
- [x] 3.3 Создать `src/ai/StorageNeed.ts` — склад при свободной ёмкости ниже `planner.freeCapacityRatio`, с проверкой сметы; тесты `tests/unit/ai/StorageNeed.test.ts` — «склады почти полны — новый склад», «ёмкости хватает — тишина», «нечем платить — задача не ставится», «склад строится — дубля нет».
- [x] 3.4 Создать `src/ai/WorkforceNeed.ts` — строитель при свободных меньше `planner.freeBuildersMinimum`, грузовик по заявкам, лимит 50; тесты `tests/unit/ai/WorkforceNeed.test.ts` — «строителей мало — заказ строителя», «заявок больше грузовиков — заказ грузовика», «лимит юнитов».
- [x] 3.5 Добавить `GameWorld.getPendingRequests()` из `RequestQueue`; тест `tests/unit/core/GameWorld.test.ts` — «невыполненные заявки».
- Проверка: `npm run tests && npm run build`.

## 4. Восстановление разрушенного и уборка клеток (Закрывает: П10)

- Демо: после разрушения склада его клетка освобождается, а планировщик ставит новый склад; у повреждённой АЭС появляется задача ремонта ниже стройки.
- [x] 4.1 Добавить `Tile.releaseBuilding()` и `WorldMap.removeBuilding()` — клетка теряет здание, занятость переходит к месторождению, стоимость и скорость сбрасываются; тесты `tests/unit/world/WorldMap.test.ts` — «удаление здания освобождает клетки», «клетка месторождения остаётся занятой».
- [x] 4.2 Добавить `WarehouseNetwork.removeWarehouse()` и `ProductionManager.forget()`; тесты `tests/unit/economy/WarehouseNetwork.test.ts` — «склад разрушен — убран из сети», `tests/unit/production/ProductionManager.test.ts` — «разрушенный производитель забыт».
- [x] 4.3 Добавить `GameWorld.cleanupDestroyed()` и `takePendingRebuild()`: снять задачи и заявки разрушенного, освободить клетки, запомнить тип кроме штаба; тесты `tests/unit/core/GameWorld.test.ts` — «очистка разрушенного», «тип разрушенного ждёт восстановления».
- [x] 4.4 Создать `src/ai/RestorationNeed.ts` — ремонт повреждённого без дубля, новая постройка разрушенного (рудник — на другое месторождение), штаб не отстраивается; тесты `tests/unit/ai/RestorationNeed.test.ts` — «повреждённое здание — ремонт», «ремонт не дублируется», «разрушенный склад — новый склад», «разрушенный рудник — на другое месторождение», «штаб не отстраивается».
- [x] 4.5 Поставить `cleanupDestroyed` перед `planner.update` в `GameWorld.update`; тест `tests/unit/core/GameWorld.test.ts` — «уборка до планировщика».
- [x] 4.6 Интеграционный тест `tests/integration/PlannerGrowth.test.ts` — «разрушенное восстанавливается».
- Проверка: `npm run tests && npm run build`.

## 5. Сценарный директор удалён, мир воспроизводим (Закрывает: П2, П11)

- Демо: поселение развивается только решениями планировщика; два запуска с одним seed дают одинаковый набор задач.
- [x] 5.1 Удалить `src/construction/DebugDirector.ts`, `tests/unit/construction/DebugDirector.test.ts` и секцию `director` из `src/config/gameConfig.ts`; тест `tests/unit/config/gameConfig.test.ts` — «секции директора нет».
- [x] 5.2 Переписать `tests/integration/BuildAndMine.test.ts` на планировщик; в `tests/integration/EnergyGrid.test.ts` и `tests/integration/ProductionCycle.test.ts` отключать `planner` вместо директора.
- [x] 5.3 Проверить детерминизм: два мира с одним seed и одинаковыми тактами ставят одинаковые задачи; тесты `tests/unit/ai/Planner.test.ts` — «одинаковый мир — одинаковые решения», `tests/integration/PlannerGrowth.test.ts` — «два мира — одинаковые задачи».
- [x] 5.4 Обновить `DESIGN-DOC.md` (раздел 10, «Текущее состояние кода», «Карта механизма») и `AGENTS.md` (раскладка `src/ai/`, удаление `DebugDirector`).
- Проверка: `npm run tests && npm run build`.

## 6. Чек-лист этапа и приёмка (Закрывает: П1–П11)

- Демо: приёмка этапа 7 воспроизводится по `STEPS.md` без ручного вмешательства в экономику.
- [x] 6.1 Обновить `STEPS.md`: отметить пункты 7.1–7.6 чек-листа этапа 7, убрать из раздела 2 упоминание `DebugDirector` и записать в разделе 4 снятие сценарного директора.
- [x] 6.2 Сверить, что каждое правило П1…П11 закрыто тестом с дословным именем сценария из `specs/ai-planner/spec.md`.
- [ ] 6.3 Пройти ручную приёмку: без вмешательства наблюдателя поселение добывает, строит склады, завод, АЭС, ЛЭП, дороги и юнитов; после сноса здания планировщик отстраивает его. **Частично**: скриптовый прогон на seed 1 (10 000 тиков) подтверждает постановку АЭС, первой ЛЭП, рудников, дорог и восстановление разрушенного, но упирается в задокументированный риск «энергетический тупик без провода»: линия до дальнего потребителя не влезает в `planner.powerLineBudget` и остаётся в `planned`, после чего экономика встаёт. Требует отдельного решения по бюджету/достройке линии (см. DESIGN-DOC, «Открытые вопросы»).
- Проверка: `npm run tests && npm run build && npm start`.

## Workflow follow-up

- Заархивировать изменение после прохождения ревью и проверок.
