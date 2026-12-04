# Tasks

## 1. Фундамент: конфиг, границы слоёв, стабы

- [x] 1.1 Добавить в `src/config/gameConfig.ts` ключи из design §10: `buildings.costs`,
  `buildings.buildSeconds`, `buildings.requiresDeposit`, `buildings.energySources`, группу
  `director` (`intervalMs`, `buildings`) и визуалы `scene.buildings` / `scene.units`.
  Файлы: `src/config/gameConfig.ts`, `tests/unit/config/gameConfig.test.ts`.
  Зависит от: нет.
  Закрывает сценарии: «Определение здания из реестра» (стоимость, время, флаги).
  Тесты: `gameConfig.test::стоимость и время постройки из конфига`,
  `gameConfig.test::флаги зданий и директор`.
  Проверка: `npx jest tests/unit/config/gameConfig.test.ts` зелёный.
- [x] 1.2 Добавить `buildings`, `construction`, `units` в `DOMAIN_DIRECTORIES` проверки слоёв.
  Файлы: `tests/unit/tooling/LayerBoundaries.test.ts`.
  Зависит от: нет.
  Закрывает сценарии: (границы слоёв, не сценарий спеки).
  Тесты: существующие тесты `LayerBoundaries`.
  Проверка: `npx jest tests/unit/tooling/LayerBoundaries.test.ts` зелёный; новый каталог с
  импортом Phaser (временно) валит тест.
- [x] 1.3 Расширить `tests/helpers/scene.ts` стабами для зданий, юнитов и обновления подписей
  (`rectangle` уже есть; добавить то, чего не хватает `SceneRenderer`/`Level`).
  Файлы: `tests/helpers/scene.ts`.
  Зависит от: нет.
  Закрывает сценарии: (тестовая инфраструктура).
  Тесты: существующие тесты `scene/*` и `useGame`.
  Проверка: `npx jest tests/unit/scene tests/unit/useGame.test.ts` зелёные до переключения
  сцены.

## 2. `buildings`: определения, здание, размещение

- [x] 2.1 Добавить `src/buildings/BuildingType.ts` (8 типов) и тест.
  Файлы: `src/buildings/BuildingType.ts`, `tests/unit/buildings/BuildingType.test.ts`.
  Зависит от: 1.1.
  Закрывает сценарии: «Создание здания по типу», «Реестр покрывает все здания MVP».
  Тесты: `BuildingType.test::все типы зданий перечислены`,
  `BuildingType.test::проверка принадлежности`.
  Проверка: `npx jest tests/unit/buildings/BuildingType.test.ts` зелёный.
- [x] 2.2 Добавить `src/buildings/BuildingRegistry.ts` и тест.
  Файлы: `src/buildings/BuildingRegistry.ts`, `tests/unit/buildings/BuildingRegistry.test.ts`.
  Зависит от: 2.1, 1.1.
  Закрывает сценарии: «Определение здания из реестра».
  Тесты: `BuildingRegistry.test::определения покрывают все типы`,
  `BuildingRegistry.test::стоимость и время из конфига`,
  `BuildingRegistry.test::флаги зданий`, `BuildingRegistry.test::неизвестный тип`.
  Проверка: `npx jest tests/unit/buildings/BuildingRegistry.test.ts` зелёный.
- [x] 2.3 Добавить `src/buildings/Building.ts` и тест.
  Файлы: `src/buildings/Building.ts`, `tests/unit/buildings/Building.test.ts`.
  Зависит от: 2.2.
  Закрывает сценарии: «Размер и позиция здания», «Прочность здания», «Состояния здания»,
  «Снимок данных здания».
  Тесты: `Building.test::новое здание активно и целое`,
  `Building.test::клетки footprint 2 × 2`, `Building.test::клетки штаба 3 × 3`,
  `Building.test::урон уменьшает прочность`, `Building.test::урон больше прочности`,
  `Building.test::отрицательный урон игнорируется`,
  `Building.test::ремонт не выше максимума`, `Building.test::ремонт целого здания`,
  `Building.test::снимок getInfo`.
  Проверка: `npx jest tests/unit/buildings/Building.test.ts` зелёный.
- [x] 2.4 Добавить `src/buildings/BuildingPlacement.ts` и тест.
  Файлы: `src/buildings/BuildingPlacement.ts`, `tests/unit/buildings/BuildingPlacement.test.ts`.
  Зависит от: 2.3.
  Закрывает сценарии: «Правила размещения здания».
  Тесты: `BuildingPlacement.test::свободное место разрешено`,
  `BuildingPlacement.test::выход за границу`, `BuildingPlacement.test::наложение на здание`,
  `BuildingPlacement.test::наложение на месторождение`,
  `BuildingPlacement.test::рудник вне месторождения`,
  `BuildingPlacement.test::рудник на месторождении`.
  Проверка: `npx jest tests/unit/buildings/BuildingPlacement.test.ts` зелёный.

## 3. `world-map`: здания на карте

- [x] 3.1 Добавить в `Tile` ссылку на здание (`getBuilding`/`setBuilding`/`hasBuilding`) и тест.
  Файлы: `src/world/Tile.ts`, `tests/unit/world/Tile.test.ts`.
  Зависит от: 2.3.
  Закрывает сценарии: «Учёт зданий на карте».
  Тесты: `Tile.test::привязка здания к клетке`.
  Проверка: `npx jest tests/unit/world/Tile.test.ts` зелёный.
- [x] 3.2 Добавить в `WorldMap` `addBuilding`, `getBuildings`, `getBuildingAt` и тесты.
  Файлы: `src/world/WorldMap.ts`, `tests/unit/world/WorldMap.test.ts`.
  Зависит от: 3.1.
  Закрывает сценарии: «Учёт зданий на карте».
  Тесты: `WorldMap.test::addBuilding занимает footprint`,
  `WorldMap.test::getBuildingAt`, `WorldMap.test::getBuildings порядок`.
  Проверка: `npx jest tests/unit/world/WorldMap.test.ts` зелёный.

## 4. `resource-storage`: склад

- [x] 4.1 Добавить `src/economy/ResourceStore.ts` и тест.
  Файлы: `src/economy/ResourceStore.ts`, `tests/unit/economy/ResourceStore.test.ts`.
  Зависит от: 1.1.
  Закрывает сценарии: «Учёт ресурсов на складе», «Ограниченная ёмкость»,
  «Списание ресурсов», «Снимок склада для интерфейса».
  Тесты: `ResourceStore.test::пустой склад`,
  `ResourceStore.test::добавление в пределах ёмкости`,
  `ResourceStore.test::переполнение отклоняется`, `ResourceStore.test::ровно до ёмкости`,
  `ResourceStore.test::списание при достатке`, `ResourceStore.test::списание при нехватке`,
  `ResourceStore.test::нулевые и отрицательные`, `ResourceStore.test::снимок getInfo`.
  Проверка: `npx jest tests/unit/economy/ResourceStore.test.ts` зелёный.

## 5. `units`: юнит и строитель

- [x] 5.1 Добавить `src/units/Unit.ts` и тест.
  Файлы: `src/units/Unit.ts`, `tests/unit/units/Unit.test.ts`.
  Зависит от: 1.1, 3.2.
  Закрывает сценарии: «Прочность юнита», «Положение юнита», «Движение по пути»,
  «Снимок данных юнита».
  Тесты: `Unit.test::начальная позиция и HP`, `Unit.test::движение по пути`,
  `Unit.test::достижение конца пути`, `Unit.test::без пути не двигается`,
  `Unit.test::урон и уничтожение`, `Unit.test::снимок getInfo`.
  Проверка: `npx jest tests/unit/units/Unit.test.ts` зелёный.
- [x] 5.2 Добавить `src/units/Builder.ts` и тест.
  Файлы: `src/units/Builder.ts`, `tests/unit/units/Builder.test.ts`.
  Зависит от: 5.1, 6.1.
  Закрывает сценарии: «Команды строителя».
  Тесты: `Builder.test::свободный строитель берёт задачу`,
  `Builder.test::занятый не берёт вторую`, `Builder.test::startWork и clearTask`.
  Проверка: `npx jest tests/unit/units/Builder.test.ts` зелёный.

## 6. `construction`: задачи, очередь, директор

- [x] 6.1 Добавить `src/construction/ConstructionTask.ts` и тест.
  Файлы: `src/construction/ConstructionTask.ts`, `tests/unit/construction/ConstructionTask.test.ts`.
  Зависит от: 2.3.
  Закрывает сценарии: «Задача на постройку», «Ремонт пропорционален урону».
  Тесты: `ConstructionTask.test::смета новой задачи`,
  `ConstructionTask.test::готовность после deliver`,
  `ConstructionTask.test::прогресс до завершения`,
  `ConstructionTask.test::завершение активирует здание`,
  `ConstructionTask.test::ремонт пропорционален урону`,
  `ConstructionTask.test::полный ремонт равен постройке`,
  `ConstructionTask.test::ремонт восстанавливает максимум`.
  Проверка: `npx jest tests/unit/construction/ConstructionTask.test.ts` зелёный.
- [x] 6.2 Добавить `src/construction/ConstructionQueue.ts` и тест.
  Файлы: `src/construction/ConstructionQueue.ts`, `tests/unit/construction/ConstructionQueue.test.ts`.
  Зависит от: 6.1.
  Закрывает сценарии: «Очередь задач», «Текущая стройка не прерывается ремонтом».
  Тесты: `ConstructionQueue.test::стройка раньше ремонта`,
  `ConstructionQueue.test::приоритет здания`, `ConstructionQueue.test::равный приоритет FIFO`,
  `ConstructionQueue.test::пустая очередь`, `ConstructionQueue.test::remove`.
  Проверка: `npx jest tests/unit/construction/ConstructionQueue.test.ts` зелёный.
- [x] 6.3 Добавить `src/construction/DebugDirector.ts` и тест.
  Файлы: `src/construction/DebugDirector.ts`, `tests/unit/construction/DebugDirector.test.ts`.
  Зависит от: 6.2, 2.4.
  Закрывает сценарии: «Сценарный директор».
  Тесты: `DebugDirector.test::интервал ставит задачи`,
  `DebugDirector.test::до интервала — тишина`, `DebugDirector.test::нет дублей`.
  Проверка: `npx jest tests/unit/construction/DebugDirector.test.ts` зелёный.

## 7. `resource-extraction`: добыча рудника

- [x] 7.1 Добавить `src/buildings/MineProduction.ts` и тест.
  Файлы: `src/buildings/MineProduction.ts`, `tests/unit/buildings/MineProduction.test.ts`.
  Зависит от: 2.3, 4.1, 3.2.
  Закрывает сценарии: «Периодическая добыча рудника», «Остановка при исчерпании»,
  «Неактивный рудник не добывает».
  Тесты: `MineProduction.test::добыча за интервал`,
  `MineProduction.test::несколько интервалов`,
  `MineProduction.test::исчерпание останавливает добычу`,
  `MineProduction.test::добыча идёт по одной единице за интервал`,
  `MineProduction.test::неактивный рудник не добывает`,
  `MineProduction.test::полный склад пропускает добычу`.
  Проверка: `npx jest tests/unit/buildings/MineProduction.test.ts` зелёный.

## 8. `core/GameWorld`: стартовая сцена и тик

- [x] 8.1 Добавить `src/core/GameWorld.ts` со стартовой расстановкой и тест.
  Файлы: `src/core/GameWorld.ts`, `tests/unit/core/GameWorld.test.ts`.
  Зависит от: 3.2, 4.1, 5.2, 6.3, 7.1.
  Закрывает сценарии: «Стартовая расстановка».
  Тесты: `GameWorld.test::стартовая сцена`.
  Проверка: `npx jest tests/unit/core/GameWorld.test.ts` зелёный.
- [x] 8.2 Добавить тик `GameWorld`: выдача задачи, списание сметы, движение и завершение
  стройки, ремонт, добыча; тест на каждый путь.
  Файлы: `src/core/GameWorld.ts`, `tests/unit/core/GameWorld.test.ts`.
  Зависит от: 8.1.
  Закрывает сценарии: «Смета списывается при старте задачи», «Работа строителя на площадке»,
  «Выдача задач свободным строителям».
  Тесты: `GameWorld.test::тик идёт на паузе только по elapsed`,
  `GameWorld.test::выдача задачи свободному строителю`,
  `GameWorld.test::нет ресурсов — задача ждёт`,
  `GameWorld.test::стройка завершается`, `GameWorld.test::рудник добывает после активации`.
  Проверка: `npx jest tests/unit/core/GameWorld.test.ts` зелёный.
- [x] 8.3 Добавить интеграционный тест полного цикла.
  Файлы: `tests/integration/BuildAndMine.test.ts`.
  Зависит от: 8.2.
  Закрывает сценарии: «Директор ставит задачи», «Периодическая добыча рудника»,
  «Смета списывается при старте задачи».
  Тесты: `BuildAndMine.test::директор → стройка → добыча`,
  `BuildAndMine.test::нехватка ресурсов останавливает стройку`.
  Проверка: `npx jest tests/integration/BuildAndMine.test.ts` зелёный.

## 9. Сцена и Vue: рендер, выбор, тик

- [x] 9.1 Добавить в `SceneRenderer` отрисовку и обновление зданий и юнитов; обновить тест.
  Файлы: `src/scene/SceneRenderer.ts`, `tests/unit/scene/SceneRenderer.test.ts`.
  Зависит от: 8.1, 1.3.
  Закрывает сценарии: «Отображение зданий и юнитов».
  Тесты: `SceneRenderer.test::render рисует сетку и месторождения`,
  `SceneRenderer.test::здание — прямоугольник, подпись и HP`,
  `SceneRenderer.test::юнит — круг`, `SceneRenderer.test::refresh обновляет HP`.
  Проверка: `npx jest tests/unit/scene/SceneRenderer.test.ts` зелёный.
- [x] 9.2 Переключить `Level` на `GameWorld`, составной выбор и тик; обновить тест.
  Файлы: `src/scene/Level.ts`, `tests/unit/scene/Level.test.ts`.
  Зависит от: 9.1.
  Закрывает сценарии: «Выбор здания кликом», «Выбор юнита кликом», «Продвижение симуляции».
  Тесты: `Level.test::create строит мир и рендерит`,
  `Level.test::клик по зданию выбирает его`, `Level.test::клик по месторождению`,
  `Level.test::клик по пустой клетке сбрасывает`, `Level.test::update тикает мир`,
  `Level.test::пауза останавливает мир`.
  Проверка: `npx jest tests/unit/scene/Level.test.ts` зелёный.
- [x] 9.3 Пробросить составной выбор в `useGame` и карточку в `Game.vue`; обновить тест.
  Файлы: `src/components/composables/useGame.ts`, `src/components/Game.vue`,
  `tests/unit/useGame.test.ts`.
  Зависит от: 9.2.
  Закрывает сценарии: «Панель информации о выбранном объекте».
  Тесты: `useGame.test::mounted создаёт игру и подписки`,
  `useGame.test::selectionInfo получает снимок`.
  Проверка: `npx jest tests/unit/useGame.test.ts` зелёный и `npm run typecheck` проходит.

- [x] 9.4 Добавить выбор юнита кликом в `Level`, `SceneRenderer` и карточку в `Game.vue`;
  обновить тесты.
  Файлы: `src/scene/Level.ts`, `src/scene/SceneRenderer.ts`, `src/core/GameWorld.ts`,
  `src/components/Game.vue`, `tests/unit/scene/Level.test.ts`,
  `tests/unit/scene/SceneRenderer.test.ts`, `tests/unit/useGame.test.ts`,
  `tests/unit/core/GameWorld.test.ts`.
  Зависит от: 9.1, 9.2, 9.3.
  Закрывает сценарии: «Выбор юнита кликом», «Выбранный юнит».
  Тесты: `Level.test::клик по юниту выбирает его`,
  `Level.test::клик по юниту подсвечивает его`, `Level.test::клик по зданию снимает выбор юнита`,
  `SceneRenderer.test::selectUnit подсвечивает юнита`,
  `GameWorld.test::getUnitAt находит юнита по клетке`,
  `useGame.test::selectionInfo получает снимок юнита`.
  Проверка: `npx jest tests/unit/scene`, `npx jest tests/unit/core/GameWorld.test.ts` зелёные.

- [x] 9.5 Показывать в панели запасы только выбранного склада; каждый склад — отдельное
  хранилище, общие операции этапа 2 работают по сети складов.
  Файлы: `src/economy/WarehouseNetwork.ts`, `src/core/GameWorld.ts`,
  `src/buildings/MineProduction.ts`, `src/scene/Level.ts`,
  `src/components/composables/useGame.ts`, `src/components/Game.vue`,
  `tests/unit/economy/WarehouseNetwork.test.ts`, `tests/unit/scene/Level.test.ts`,
  `tests/unit/useGame.test.ts`, `tests/unit/buildings/MineProduction.test.ts`,
  `tests/unit/core/GameWorld.test.ts`, `tests/integration/BuildAndMine.test.ts`.
  Зависит от: 9.3.
  Закрывает сценарии: «Склад в панели информации», «Раздельные склады».
  Тесты: `Level.test::create не отдаёт склад, пока объект не выбран`,
  `Level.test::клик по складу отдаёт снимок его запасов`,
  `Level.test::клик по штабу не отдаёт склад`, `Level.test::клик по юниту не отдаёт склад`,
  `Level.test::тик обновляет снимок выбранного склада`,
  `Level.test::снимок склада без подписчика не падает`,
  `Level.test::advanceWorld без мира не падает`,
  `WarehouseNetwork.test::запасы складов не смешиваются`,
  `WarehouseNetwork.test::оплата списывает из складов по порядку`,
  `MineProduction.test::добыча уходит в первый склад со свободным местом`,
  `useGame.test::store updates are exposed through a reactive ref`,
  `useGame.test::снятие выбора обнуляет снимок склада`,
  `useGame.test::storeInfo начинается без выбранного склада`.
  Проверка: `npx jest tests/unit/scene/Level.test.ts tests/unit/useGame.test.ts
  tests/unit/economy/WarehouseNetwork.test.ts` зелёный, `npm run typecheck` проходит.

## 10. Интеграция и приёмка этапа

- [x] 10.1 Прогнать `npm run tests` с покрытием и убедиться в 100 % по всем `src/**`.
  Файлы: (без правок кода, только исправления найденных пробелов в тестах).
  Зависит от: 2–9.
  Закрывает сценарии: все.
  Тесты: полный набор.
  Проверка: `npm run tests` завершается кодом 0, таблица покрытия без непокрытых строк.
- [x] 10.2 Проверить `npm run build`.
  Файлы: (без правок).
  Зависит от: 10.1.
  Проверка: `npm run build` проходит без ошибок типов и сборки.
- [x] 10.3 Ревью инкапсуляции и конфига: клиентский код читает только геттерами, в домене нет
  Phaser/Vue, все новые числа — в `gameConfig`, методы ≤ 2 точек ветвления.
  Файлы: (ревью диффа `src/buildings`, `src/construction`, `src/units`, `src/core`, `src/scene`).
  Зависит от: 10.1.
  Проверка: `npx jest tests/unit/tooling/LayerBoundaries.test.ts` зелёный; ручное ревью диффа.
- [x] 10.4 Отметить выполненные пункты этапа 2 (`[ ]` → `[x]`) в `STEPS.md` и обновить
  критерии, если фактические имена разошлись с планом.
  Файлы: `STEPS.md`.
  Зависит от: 10.1–10.3.
  Проверка: `grep -n "\[x\] 2\." STEPS.md` показывает отмеченные пункты 2.1–2.13.
- [x] 10.5 Обновить `AGENTS.md` (раздел 4: `buildings/`, `construction/`, `units/`,
  `core/GameWorld`) и `DESIGN-DOC.md` (раздел 15 «Текущее состояние кода»).
  Файлы: `AGENTS.md`, `DESIGN-DOC.md`.
  Зависит от: 10.1.
  Проверка: `grep -n "buildings/" AGENTS.md` и `grep -n "GameWorld" DESIGN-DOC.md` находят
  записи.
- [x] 10.6 Ручная проверка приёмки: директор ставит рудник и склад, строитель идёт и строит,
  ресурсы списываются, рудник добывает, карточки показывают HP и статус, панель показывает
  запасы только выбранного склада.
  Файлы: (ручной прогон).
  Зависит от: 10.1–10.5.
  Проверка: сценарий воспроизводится на собранном билде; клик по зданию и месторождению
  показывает разные карточки; у выбранного склада видны его запасы, у остальных объектов —
  «Склад не выбран».

## Workflow follow-up

- Заархивировать изменение после ревью и зелёных проверок.
