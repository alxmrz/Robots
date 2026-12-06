# Tasks

## 1. Завод выполняет программу и делает сталь (Закрывает: П1, П2, П3, П10)

- Демо: на карте появляется завод, в его карточке видно рецепт стали, прогресс цикла и растущий выход.
- [x] 1.1 Создать `src/production/ProductionOrder.ts` (тип заказа, ключи, снимок `ProductionInfo`) и `src/production/OrderCatalog.ts` — `orderFor(key)` собирает заказ из `production.recipes`; зарегистрировать `production` в доменных каталогах `tests/unit/tooling/LayerBoundaries.test.ts`; тест `tests/unit/production/OrderCatalog.test.ts` — «заказ стали из рецепта», «заказ провода из рецепта», «неизвестный ключ отклоняется». Заказы-юниты добавляются в срезе 3.
- [x] 1.2 Создать `src/production/FactoryProgram.ts` — FIFO `add`/`peek`/`shift`/`list`/`size`/`isEmpty`; тест `tests/unit/production/FactoryProgram.test.ts` — «FIFO программы», «снятие после завершения сохраняет порядок».
- [x] 1.3 Создать `src/production/Producer.ts` (цикл по `elapsedMs`, входы при старте, выход в буфер, `take`) и `src/production/FactoryProduction.ts` (программа, `nextOrder` = `peek`, снятие заказа только по завершении), добавить в `src/config/gameConfig.ts` `production.factory.bufferCapacity`; тесты `tests/unit/production/FactoryProduction.test.ts` — «цикл стали списывает вход», «цикл завершён — выход в буфер», «нет входа — цикл не стартует», «завод не активен», «полный буфер — цикл ждёт», «буфер освободился — работа идёт», «пауза и ускорение» (прогресс от `elapsedMs`), тест `tests/unit/config/gameConfig.test.ts` — «ёмкость буфера завода».
- [x] 1.4 Создать `src/economy/StorePicker.ts` (`plan`/`apply`: ближайший склад, при равенстве — больший остаток, добор с нескольких, атомарное списание) и `WarehouseNetwork.canTake`; тесты `tests/unit/economy/StorePicker.test.ts` — «ближайший склад с остатком», «равное расстояние — больший остаток», «суммарно хватает, одного мало», «суммарно не хватает — ничего не списано», тест `tests/unit/economy/WarehouseNetwork.test.ts` — «canTake по сумме».
- [x] 1.5 Создать `src/production/ProductionManager.ts` (`syncActive`, `update`, `addOrder`, `getInfo`) и подключить в `src/core/GameWorld.ts`: `syncProduction()`, `tickProduction(ms)` после `tickMines`, `hasInputs`, `takeInputs`, `getProductionInfo`; тесты `tests/unit/production/ProductionManager.test.ts` — «регистрация активных», «заказ в программу», «уничтоженное здание не тикает», тесты `tests/unit/core/GameWorld.test.ts` — «тик производства после рудников», «списание входов атомарно» (второй тип не хватает — первый не списан).
- [x] 1.6 Дать `src/construction/DebugDirector.ts` постановку завода и программу «сталь»: `gameConfig.director` получает `factory` в `buildings` и `program.factory`; тест `tests/unit/construction/DebugDirector.test.ts` — «директор ставит завод и программу».
- [x] 1.7 Показать производство в карточке: `src/scene/Level.ts` добавляет `production` в `SelectedInfo` из `getProductionInfo`, `src/components/Game.vue` выводит рецепт и прогресс; тесты `tests/unit/scene/Level.test.ts` — «карточка завода с производством», «склад без производства».
- [x] 1.8 Обновить `DESIGN-DOC.md` (раздел 15 и «Карта механизма», шаг `tickProduction`) и `AGENTS.md` (раскладка `src/production/`).
- Проверка: `npm run tests && npm run build`.

## 2. Выход завода увозят грузовики (Закрывает: П4)

- Демо: из буфера завода выезжает грузовик с проводами — под заявку или на склад.
- [x] 2.1 Ввести `SupplySource` (`getBuilding`, `getBuffer`, `getSupplyTypes`) и заменить `LogisticsWorld.getMines()` на `getSupplies()` в `src/logistics/Dispatcher.ts`; `MineProduction.getSupplyTypes()` отдаёт тип месторождения; тест `tests/unit/buildings/MineProduction.test.ts` — «рудник как источник предложения».
- [x] 2.2 Перевести `Dispatcher.nextSupply`/`planSupply` на перебор «источник × тип»; тесты `tests/unit/logistics/Dispatcher.test.ts` — «предложение из буфера завода», «заявок нет — на склад», «буфер завода полон — не выдано».
- [x] 2.3 Собирать источники в `GameWorld.getSupplies()`: рудники, активные заводы, активные преобразователи; тест `tests/unit/core/GameWorld.test.ts` — «getSupplies включает буферы».
- [x] 2.4 Интеграционный тест `tests/integration/ProductionCycle.test.ts` — «руда → сталь → буфер → склад»: завод перерабатывает руду, грузовик увозит сталь, склад пополняется.
- [x] 2.5 Обновить `DESIGN-DOC.md`, «Карта механизма»: строка `Dispatcher` получает источники предложения из буферов, а не только из рудников.
- Проверка: `npm run tests && npm run build`.

## 3. Завод выпускает строителей и грузовиков (Закрывает: П6, П7, П8, П9)

- Демо: у завода появляется новый строитель, идёт к площадке и начинает стройку без вмешательства наблюдателя.
- [x] 3.1 Расширить `OrderCatalog` заказами `builder` и `truck` из `units.costs`; тест `tests/unit/production/OrderCatalog.test.ts` — «заказ строителя и грузовика» (сталь и время из конфига).
- [x] 3.2 Добавить в `Producer` ветку заказа-юнита: проверка `canSpawnUnit()` и `spawnCellFor()` на старте и повторная на финише, повторное списание запрещено; тесты `tests/unit/production/FactoryProduction.test.ts` — «юнит: лимит достигнут», «юнит: нет клетки выхода», «юнит: клетка занята на финише».
- [x] 3.3 Реализовать в `src/core/GameWorld.ts` `canSpawnUnit`, `spawnCellFor`, `spawnUnit` (строитель — в `builders`, грузовик — в `trucks`, оба — в `units`); тесты `tests/unit/core/GameWorld.test.ts` — «спавн юнита добавляет в пул», «предел юнитов».
- [x] 3.4 Добавить заказы на юнитов в демо-программу директора; тест `tests/unit/construction/DebugDirector.test.ts` — «программа с юнитами».
- [x] 3.5 Интеграционный тест `tests/integration/ProductionCycle.test.ts` — «завод выпускает строителя»: строитель появляется и берёт готовую задачу.
- [x] 3.6 Обновить `DESIGN-DOC.md`, «Карта механизма»: строка `production` получает спавн юнитов и лимит поселения.
- Проверка: `npm run tests && npm run build`.

## 4. Преобразователь делает топливо (Закрывает: П5)

- Демо: построенный преобразователь сам копит топливо в буфере, а грузовик увозит его на склад.
- [x] 4.1 Создать `src/production/ConverterProduction.ts` — непрерывный цикл топлива без очереди, `getSupplyTypes()`; добавить `production.converter.bufferCapacity` в конфиг; тесты `tests/unit/production/ConverterProduction.test.ts` — «цикл топлива», «следующий цикл сам», «нет урана — стоит», «не активен».
- [x] 4.2 Заводить преобразователь в `ProductionManager.syncActive` наравне с заводом; тест `tests/unit/production/ProductionManager.test.ts` — «преобразователь в менеджере».
- [x] 4.3 Поставить преобразователь в демо-директор и добавить рудники по ресурсам (`gameConfig.director.mining`); тест `tests/unit/construction/DebugDirector.test.ts` — «рудники по ресурсам демо».
- [x] 4.4 Интеграционный тест `tests/integration/ProductionCycle.test.ts` — «преобразователь делает топливо»: топливо доходит до склада.
- [x] 4.5 Обновить `DESIGN-DOC.md`, «Карта механизма»: преобразователь как производитель без программы.
- Проверка: `npm run tests && npm run build`.

## 5. Карточка производства и итоги этапа (Закрывает: П11)

- Демо: в карточке завода видна вся очередь заказов по порядку, у преобразователя — рецепт топлива; на складе и руднике блока производства нет.
- [x] 5.1 Отдавать в `ProductionInfo` очередь заказов и прогресс 0…1; `src/components/Game.vue` выводит каждый заказ по порядку из снимка, а не из домена; тест `tests/unit/useGame.test.ts` — «production в панели».
- [x] 5.2 Скрыть блок производства для не-производственных зданий и при снятом выборе; тест `tests/unit/scene/Level.test.ts` — «рудник без производства».
- [x] 5.3 Обновить `STEPS.md`: отметить пункты 5.1–5.6 чек-листа этапа 5 и записать, что ограничение по энергии из допущения 5 снимает этап 6.
- [x] 5.4 Обновить `DESIGN-DOC.md`, раздел 15 «Текущее состояние кода»: `production`, `StorePicker`, источники предложения логистики; сверить `AGENTS.md` (раскладка `src/production/`, `src/economy/StorePicker.ts`).
- Проверка: `npm run tests && npm run build && npm start`.

## Workflow follow-up

- Пройти ручную приёмку этапа 5 из `STEPS.md`: завод делает сталь и провод, преобразователь — топливо, из завода выходят строитель и грузовик и сразу включаются в системы.
- Заархивировать изменение после прохождения ревью и проверок.
