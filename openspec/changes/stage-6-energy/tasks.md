# Tasks

## 1. Сеть оживает: АЭС на базе и первый потребитель (Закрывает: П1, П2, П3, П8)

- Демо: рядом с базой стоит АЭС и одна ЛЭП, рудник в её радиусе начинает добывать, а рудник за радиусом стоит.
- [ ] 1.1 Создать `src/energy/PowerInfo.ts` (`PowerInfo`, `PowerLineZone`, тип питаемого здания) и зарегистрировать `energy` в `tests/unit/tooling/LayerBoundaries.test.ts`; тест `tests/unit/energy/PowerInfo.test.ts` — «снимок пустой сети нулевой».
- [ ] 1.2 Создать `src/energy/PowerPlant.ts` — таймер топлива 1 ед. / 60 игровых секунд, выработка 1000 при топливе и 0 без него, списание через `PowerWorld.takeFuel`; тесты `tests/unit/energy/PowerPlant.test.ts` — «АЭС с топливом даёт 1000», «1 топливо за 60 с», «АЭС без топлива — 0», «топливо закончилось по ходу».
- [ ] 1.3 Создать `src/energy/PowerNetwork.ts`: сбор узлов (активные штаб, АЭС, ЛЭП), связь только по стороне клетки, компоненты связности, покрытие потребителя радиусом 5 от активной ЛЭП, признак питания; добавить в `src/config/gameConfig.ts` `energy.powerLineRadius`; тесты `tests/unit/energy/PowerNetwork.test.ts` — «две линии по стороне связаны», «диагональ не связывает», «строящаяся линия не связывает», «разрушение линии рвёт сеть», «потребитель в радиусе получает питание», «потребитель за радиусом», «линия без источника не питает», «зона только у ЛЭП».
- [ ] 1.4 Считать баланс сети: выработка АЭС, спрос активных покрытых потребителей из `getConsumption`, ЛЭП и дорога не потребляют; тесты `tests/unit/energy/PowerNetwork.test.ts` — «выработка и спрос сети», «ЛЭП и дорога не потребляют», «строка в состоянии стройки не в спросе».
- [ ] 1.5 Подключить сеть в `src/core/GameWorld.ts`: реализовать `PowerWorld` (`getBuildings`, `takeFuel`), добавить `tickPower`, `isPowered`, `getPowerInfo`; вызвать `tickPower` между `tickBuilders` и `tickMines`; тесты `tests/unit/core/GameWorld.test.ts` — «tickPower до добычи», «isPowered для потребителя», «takeFuel списывает топливо», «getPowerInfo — снимок».
- [ ] 1.6 Поставить в `src/construction/DebugDirector.ts` АЭС и одну ЛЭП у базы по конфигу `director.buildings`; тест `tests/unit/construction/DebugDirector.test.ts` — «директор ставит АЭС и линию».
- [ ] 1.7 Обновить `DESIGN-DOC.md` (раздел 7 и «Карта механизма», шаг `tickPower`) и `AGENTS.md` (раскладка `src/energy/`).
- Проверка: `npm run tests && npm run build`.

## 2. Без питания работа стоит (Закрывает: П6, П7)

- Демо: рудник и завод вне зоны ЛЭП стоят, хотя исправны и снабжены ресурсами; после подключения они оживают.
- [ ] 2.1 Изменить `src/buildings/MineProduction.ts`: `update(elapsedMs, powered)` не двигает интервал и не добывает без питания; тесты `tests/unit/buildings/MineProduction.test.ts` — «рудник без питания не добывает», «питание появилось — добыча идёт».
- [ ] 2.2 Изменить `src/production/Producer.ts`: `canAdvance` учитывает `PowerWorld.isPowered`, потеря питания во время цикла сбрасывает `current` и `elapsedMs`, заказ остаётся в программе; добавить `isPowered(building)` в `ProductionWorld`; тесты `tests/unit/production/FactoryProduction.test.ts` — «завод без питания не стартует», «питание пропало посреди цикла», «входы не списываются повторно».
- [ ] 2.3 Проверить преобразователь без питания; тест `tests/unit/production/ConverterProduction.test.ts` — «преобразователь без питания стоит».
- [ ] 2.4 Передавать питание в производителей и рудники из `GameWorld.tickMines`/`tickProduction` по признаку `isPowered`; тест `tests/unit/core/GameWorld.test.ts` — «производство получает питание из сети».
- [ ] 2.5 Обновить `DESIGN-DOC.md`, «Карта механизма»: строки `Producer` и `MineProduction` получают гейт питания.
- Проверка: `npm run tests && npm run build`.

## 3. Батарея и приоритетное отключение (Закрывает: П4, П5)

- Демо: при отключении АЭС рудники встают первыми, завод работает ещё секунды, заряд батареи штаба падает на глазах.
- [ ] 3.1 Создать `src/energy/HqBattery.ts` — заряд и разряд с ограничением скорости, кламп на 0 и ёмкость; добавить `energy.batteryChargeRate`, `energy.batteryDischargeRate`; тесты `tests/unit/energy/HqBattery.test.ts` — «заряд излишком до предела», «разряд закрывает недостачу», «пустая батарея».
- [ ] 3.2 Создать `src/energy/PowerAllocator.ts` — раздача по приоритету, при равенстве по `connectedAt`, отключение слабых; вести `connectedAt` в `PowerNetwork`; тесты `tests/unit/energy/PowerAllocator.test.ts` — «слабый приоритет отключается первым», «равный приоритет — раньше подключённый», «мощности хватает — никто не отключён».
- [ ] 3.3 Встроить батарею и раздачу в `PowerNetwork.update`: излишек в заряд, недостача из заряда, отключение по приоритету; тесты `tests/unit/energy/PowerNetwork.test.ts` — «излишек заряжает батарею», «дефицит разряжает батарею», «питание вернулось».
- [ ] 3.4 Учесть разрушение штаба: батареи нет, заряд нулевой; тест `tests/unit/energy/PowerNetwork.test.ts` — «штаб разрушен — батареи нет».
- [ ] 3.5 Обновить `DESIGN-DOC.md`, «Карта механизма»: строка `PowerNetwork` описывает заряд, разряд и отключение.
- Проверка: `npm run tests && npm run build`.

## 4. ЛЭП строят из провода, директор тянет линии (Закрывает: П9)

- Демо: от базы к руднику вырастает цепочка ЛЭП, каждая клетка съедает провод со склада, рудник подключается и добывает; без провода линия не строится.
- [ ] 4.1 Создать `src/construction/PowerLinePlanner.ts` — ортогональная цепочка от узла к цели в пределах радиуса и бюджета, обход занятых клеток; тесты `tests/unit/construction/PowerLinePlanner.test.ts` — «цепочка ортогональна и связна», «линия ставится в пределах бюджета», «занятые клетки обходятся», «цель достигнута в радиусе».
- [ ] 4.2 Добавить `wire: 1` в `buildings.costs.powerLine`, `resources.starting.wire: 40`, `resources.starting.fuel: 10`; тесты `tests/unit/buildings/BuildingRegistry.test.ts` — «смета ЛЭП с проводом», `tests/unit/config/gameConfig.test.ts` — «стартовые провод и топливо».
- [ ] 4.3 Вызывать `PowerLinePlanner` из `src/construction/DebugDirector.ts` до рудников по конфигу `director.powerLines` и `powerLineBudget`; тест `tests/unit/construction/DebugDirector.test.ts` — «директор тянет линию до рудника».
- [ ] 4.4 Проверить, что стройка ЛЭП ждёт провод: задача не готова без него; тест `tests/unit/construction/ConstructionTask.test.ts` — «смета ЛЭП ждёт провод».
- [ ] 4.5 Интеграционный тест `tests/integration/EnergyGrid.test.ts` — «АЭС → ЛЭП → рудник»: АЭС и линия строятся, рудник добывает.
- [ ] 4.6 Обновить `DESIGN-DOC.md`, «Карта механизма»: строка `PowerLinePlanner`, смета ЛЭП.
- Проверка: `npm run tests && npm run build`.

## 5. Баланс и отладочная зона в интерфейсе (Закрывает: П10, П11)

- Демо: в панели видно выработку, потребление и заряд батареи, а вокруг ЛЭП — круг её зоны действия.
- [ ] 5.1 Отдавать `PowerInfo` в `src/scene/Level.ts` через `setPowerChangeHandler` и признак питания здания в `SelectedInfo`; тест `tests/unit/scene/Level.test.ts` — «карточка здания с питанием».
- [ ] 5.2 Вывести баланс в `src/components/composables/useGame.ts` (`power`) и `src/components/GameView.vue` (выработка, потребление, батарея, «нет питания» у выбранного здания); тест `tests/unit/useGame.test.ts` — «power в панели».
- [ ] 5.3 Нарисовать зону действия ЛЭП в `src/scene/SceneRenderer.ts` отладочным слоем, убрать при разрушении; добавить `scene.debug.powerZoneColor`; тесты `tests/unit/scene/SceneRenderer.test.ts` — «зона ЛЭП нарисована», «разрушенная ЛЭП без зоны».
- [ ] 5.4 Интеграционные тесты `tests/integration/EnergyGrid.test.ts` — «дефицит останавливает рудник, завод работает», «без топлива сеть на батарее».
- [ ] 5.5 Проверить игровое время сети: пауза и ускорение; тесты `tests/unit/energy/PowerNetwork.test.ts` — «пауза не меняет заряд и топливо», «ускорение ускоряет расход».
- [ ] 5.6 Обновить `DESIGN-DOC.md` (разделы 7 и 12, «Карта механизма») и `AGENTS.md`, если раскладка уточнилась.
- Проверка: `npm run tests && npm run build`.

## 6. Чек-лист этапа и итоги (Закрывает: П1–П11)

- Демо: приёмка этапа 6 воспроизводится по `STEPS.md` без ручной настройки экономики.
- [ ] 6.1 Обновить `STEPS.md`: отметить пункты 6.1–6.7 чек-листа этапа 6, записать в разделе 4, что допущение 5 (`PowerNetwork`) снято, и уточнить примечание о стартовом запасе провода в разделе 9.
- [ ] 6.2 Сверить, что каждое правило П1…П11 закрыто тестом, и заполнить раздел «Текущее состояние кода» в `DESIGN-DOC.md` строками `src/energy/`, `PowerLinePlanner`.
- [ ] 6.3 Пройти ручную приёмку этапа 6: без энергии рудник и завод стоят; с АЭС и ЛЭП работают; батарея заряжается и разряжается; панель показывает баланс.
- Проверка: `npm run tests && npm run build && npm start`.

## Workflow follow-up

- Заархивировать изменение после прохождения ревью и проверок.
