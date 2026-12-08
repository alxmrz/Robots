# Tasks

## 1. Порог производительности тика (Закрывает: П1)

- Демо: мир на 50 юнитов и 100+ зданий не роняет частоту кадров, а тест ловит регресс производительности.
- [ ] 1.1 Добавить `performance.frameBudgetMs = 16` в `src/config/gameConfig.ts`; тест `tests/unit/config/gameConfig.test.ts` — «бюджет кадра в конфиге».
- [ ] 1.2 Добавить `tests/integration/RuntimePerformance.test.ts` с миром на 50 юнитов и 123 здания и проверкой среднего и p95 ≤ 16 мс; тест проходит.
- Проверка: `npm run tests && npm run build`.

## 2. Покрытие 100 % (Закрывает: П2)

- Демо: `npm run tests-coverage` снова зелёный на 100 % по всем метрикам.
- [ ] 2.1 Закрыть тестами `src/buildings/BuildingDefinition.ts` (60, 82), `src/construction/ConstructionQueue.ts` (81), `src/construction/ConstructionTask.ts` (103, 138), `src/construction/RoadPlanner.ts` (166); тесты — «неизвестный тип здания отклоняется», «сравнение без разницы в ключах», «пустая смета и пустая доставка», «ключ точки без готовых координат».
- [ ] 2.2 Закрыть тестами `src/core/GameWorld.ts` (305, 370), `src/libs/PriorityQueue.ts` (120), `src/logistics/Dispatcher.ts` (400, 422, 453); тесты — «уборка без разрушенного и без юнитов», «сосед без узла в куче», «выгрузка без рейса и без источника».
- [ ] 2.3 Закрыть тестами `src/pathfinding/PathFinder.ts` (94, 151, 183, 211), `src/scene/Level.ts` (158, 170, 298, 362, 521), `src/scene/SceneRenderer.ts` (695); тесты — «старт на препятствии и пустой путь», «тик без карты и без мира», «отрисовка без фабрики фигуры».
- [ ] 2.4 Закрыть тестами `src/units/Unit.ts` (128), `src/world/WorldMap.ts` (86); тесты — «шаг без пути», «месторождение вне стартовой зоны».
- [ ] 2.5 Обновить контракт покрытия в `tests/unit/tooling/ProjectLanguage.test.ts`; тест — «порог покрытия не ниже 100».
- Проверка: `npm run tests-coverage && npm run build`.

## 3. Сложность методов и инкапсуляция домена (Закрывает: П3, П4)

- Демо: линтер разрешает одну точку ветвления на метод, а планировщик и режим бога больше не получают карту.
- [ ] 3.1 Поставить `COMPLEXITY_LIMIT = 2` в `eslint.config.mjs`; тест `tests/unit/tooling/ProjectLanguage.test.ts` — «предел сложности 2 в линтере».
- [ ] 3.2 Разложить методы со сложностью 3 в `src/components`, `src/scene`, `src/core`, `src/ai`, `src/construction`; поведение подтверждают существующие тесты.
- [ ] 3.3 Разложить методы со сложностью 3 в `src/logistics`, `src/world`, `src/energy`, `src/god`, `src/buildings`, `src/units`, `src/production`, `src/libs`, `src/economy`; поведение подтверждают существующие тесты.
- [ ] 3.4 Добавить `depositUnder`, `isCellFree` в `PlanningWorld` и `buildingAt`, `depositAt`, `inBounds` в `GodWorld`, убрать `getMap()` из обоих контрактов; тесты `tests/unit/ai/MiningNeed.test.ts` — «месторождение под зданием через запрос мира», `tests/unit/god/GodTools.test.ts` — «инструмент спрашивает мир о клетке».
- [ ] 3.5 Расширить `tests/unit/tooling/LayerBoundaries.test.ts` запретом `getMap()` в `src/ai` и `src/god`; тест — «домен не запрашивает карту».
- [ ] 3.6 Подстроить `tests/helpers/planner.ts` под новый контракт без `getMap`.
- Проверка: `npm run tests && npm run build`.

## 4. Документация и чек-лист этапа (Закрывает: П5, П6)

- Демо: документы описывают текущий код, а чек-лист этапа 9 отмечен и подтверждён ручным прогоном.
- [ ] 4.1 Обновить `DESIGN-DOC.md`: «Текущее состояние кода» (`PowerLink`, узкие контракты), «Карта механизма» и «Открытые вопросы»; сверить с кодом.
- [ ] 4.2 Обновить `README.md` (команды, 100 % покрытия в `tests-coverage`) и `AGENTS.md` (предел сложности 2, `PowerLink`, инкапсуляция).
- [ ] 4.3 Отметить в `STEPS.md` пункты 9.2–9.5 и раздел 7, записать результат ручного прохода сценария на `npm start`.
- Проверка: `npm run tests && npm run build && npm start` (ручной прогон сценария).
