# Tasks

## 1. Конфиг и структура каталогов

- [x] 1.1 Создать `src/config/gameConfig.js` со всеми константами из раздела 3 `STEPS.md`
  (размер клетки, карта, ресурсы и месторождения, стартовые ресурсы/юниты, батарея, ёмкости,
  скорости, добыча, энергия и потребление, HP зданий и юнитов, размеры зданий, рецепты,
  стоимости юнитов, интервал планировщика, лимит юнитов, запас нового месторождения,
  приоритеты зданий, допустимые скорости часов). Проверка:
  `node -e "import('./src/config/gameConfig.js').then(m => console.log(Object.keys(m.default)))"`
  выводит все группы, а `npx jest` не падает на импорте.
- [x] 1.2 Создать каталоги `src/core/` и `src/economy/` (пустых модулей не создавать). Проверка:
  `test -d src/core && test -d src/economy` проходит.

## 2. GameClock

- [x] 2.1 Добавить `tests/unit/core/GameClock.test.js` со сценариями из `design.md`
  (скорость по умолчанию, ускорение ×2, пауза и нулевой тик, возобновление, недопустимая
  скорость, нулевая скорость, накопление, отрицательный `delta`). Проверка:
  `npx jest tests/unit/core/GameClock.test.js` — тесты падают, потому что модуля ещё нет.
- [x] 2.2 Реализовать `src/core/GameClock.js`: конструктор, `pause()`, `resume()`,
  `setSpeed()`, `tick(deltaMs)`, `getTime()`, `getSpeed()`, `isPaused()`; допустимые скорости
  из `gameConfig`, одна точка ветвления на метод. Проверка:
  `npx jest tests/unit/core/GameClock.test.js` — все тесты зелёные.

## 3. Random

- [x] 3.1 Добавить `tests/unit/core/Random.test.js` со сценариями из `design.md` (детерминизм,
  разные seed, диапазон `nextInt`, `min === max`, диапазон `nextFloat`). Проверка:
  `npx jest tests/unit/core/Random.test.js` — тесты падают до реализации.
- [x] 3.2 Реализовать `src/core/Random.js` на mulberry32 с `nextFloat()` и `nextInt(min, max)`,
  нормализованным 32-битным seed. Проверка: `npx jest tests/unit/core/Random.test.js` — все
  тесты зелёные, тот же seed даёт тот же ряд.

## 4. ResourceType

- [x] 4.1 Добавить `tests/unit/economy/ResourceType.test.js` со сценариями из `design.md`
  (7 ресурсов, уникальность, `isResourceType` для известного/чужого значения, отсутствие
  электричества). Проверка: `npx jest tests/unit/economy/ResourceType.test.js` — тесты падают
  до реализации.
- [x] 4.2 Реализовать `src/economy/ResourceType.js`: замороженный `ResourceType`,
  `RESOURCE_TYPES`, `isResourceType`. Проверка:
  `npx jest tests/unit/economy/ResourceType.test.js` — все тесты зелёные.

## 5. Документация и приёмка этапа

- [x] 5.1 Обновить `AGENTS.md` (раздел 4 "Layout / wiring"): добавить `config/`, `core/`,
  `economy/`; README — только если команды менялись (в этапе 0 они не меняются). Проверка:
  `grep -n "core/" AGENTS.md` показывает новые каталоги.
- [x] 5.2 Прогнать `npm run tests` и убедиться, что порог покрытия 100 % в `package.json`
  не снижен. Проверка: команда завершается кодом 0, `coverage/coverage-summary.json` (если
  создаётся) без падения порога.
- [x] 5.3 Прогнать `npm run build` и убедиться, что сборка проходит без ошибок. Проверка:
  команда завершается кодом 0, в `dist/` обновлены артефакты.
- [x] 5.4 Отметить выполненные пункты этапа 0 в `STEPS.md` (`[x]`), если пользователь просил
  вести чек-лист в этом файле; иначе оставить `STEPS.md` без изменений по указанию рабочего
  процесса OpenSpec.
- [x] 5.5 Проверить отсутствие прямого доступа к полям объектов в новом клиентском коде: все
  чтения — через геттеры, записи — через методы. Проверка: ревью диффа `src/core`,
  `src/economy`, `src/config`.

## Workflow follow-up

- Заархивировать изменение после прохождения ревью и проверок.
