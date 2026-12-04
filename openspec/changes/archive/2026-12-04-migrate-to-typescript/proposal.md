# Proposal

## Why

Код проекта намеренно оставался на JavaScript до конца MVP, но к концу этапа 1 домен
(карта, месторождения, A*, часы, генератор) стабилизировался, а интерфейсы между
слоями держатся только на соглашении: `gameConfig` нигде не типизирован, `getInfo()`
возвращает «бесформенный» объект, `Level` принимает и раздаёт колбэки без контракта.
Ошибки вида «поле переименовали, а потребитель остался» и опечатки в именах ресурсов
ловит только тест на 100 % покрытии. Пора зафиксировать контракты компилятором —
пока объём кода не вырос на этапах 2–5.

## What Changes

- Весь `src/` переводится на TypeScript: модули, точка входа, конфиг, домен, сцена
  Phaser, composable и Vue SFC (`<script setup lang="ts">`).
- Тесты (`tests/unit`, `tests/integration`, хелперы, моки) переводятся на `*.test.ts`,
  чтобы проверяемый код и проверки типизировались вместе.
- Добавляется `tsconfig.json` со `strict: true` (и `noUncheckedIndexedAccess`,
  `noImplicitOverride`, `noFallthroughCasesInSwitch`, `isolatedModules`), включающий
  `src/` и `tests/`, но не `node_modules`.
- Сборка: `babel-loader` получает `@babel/preset-typescript` и правило для `.ts`;
  `resolve.extensions` дополняется `.ts`. Vue SFC собираются `vue-loader` без
  `ts-loader` — типы удаляет Babel.
- Тесты: `babel-jest` через `@babel/preset-typescript`; `moduleFileExtensions`
  дополняется `ts`, `moduleNameMapper` алиас `^@app(.*)$` остаётся, покрытие
  считается по `src/**/*.ts` (и `*.vue`), пороги 100 % сохраняются.
- Новые npm-скрипты: `typecheck` (`tsc --noEmit`) и `typecheck:watch`
  (`tsc --noEmit --watch`); `npm run build` и `npm run tests` дополняются проверкой
  типов, чтобы CI-эквивалент не пропускал типовые ошибки.
- Публичные контракты получают явные типы: `Info`-снимки (`DepositInfo`,
  `SimulationInfo`), колбэки сцены (`SelectionChangeHandler`, `SimulationChangeHandler`),
  дескрипторы ресурсов/визуалов в `gameConfig`, тип результата поиска пути.
- Максимально сужаются доменные строковые литералы: `ResourceType` становится
  union-типом, `RESOURCE_TYPES` типизирован как `readonly ResourceType[]`,
  фабрики и `getResourceType()` возвращают `ResourceType`; неизвестная строка
  (потенциальный `"gold"`) на вход рендера допускается отдельной функцией.
- Документация приводится в соответствие: `STEPS.md` (снять «TypeScript не вводим»,
  описать TS-правила), `DESIGN-DOC.md` (стек и «Текущее состояние кода»),
  `AGENTS.md` (стек, команды, gotchas), `README.md` (стек и команды).
- **BREAKING** для будущих правок, не для пользователя: новые файлы создаются только
  на TypeScript; `.js` в `src/` и `tests/` больше нет.

## Capabilities

### New Capabilities

- `typescript-build`: контракт сборки и проверки типов — исходники и тесты только на
  TypeScript, строгая проверка типов проходит, SFC на `lang="ts"`, сборка и тесты
  работают через один конвейер, покрытие не снижается, доменный слой остаётся
  свободным от Phaser и Vue.

### Modified Capabilities

Нет: наблюдаемое поведение игры, часы, карта, A* и UI не меняются. Существующие спеки
(`game-runtime`, `ui-shell`, `world-map` и т. д.) остаются в силе и служат регрессионным
контрактом миграции.

## Impact

- `src/**/*.js` → `src/**/*.ts` (20 модулей), `src/components/**/*.vue` — `lang="ts"`.
- `tests/**/*.js` → `tests/**/*.test.ts`, `tests/helpers/scene.ts`,
  `tests/mocks/*.ts`.
- Конфиги: `tsconfig.json` (новый), `webpack.config.js`, `babel.config.js`,
  `package.json` (scripts, jest, devDependencies).
- Зависимости (dev): `typescript`, `@babel/preset-typescript`, `@types/jest`;
  `vue-tsc` — для проверки типов внутри SFC.
- Документы: `STEPS.md`, `DESIGN-DOC.md`, `AGENTS.md`, `README.md`.
- Риски: Phaser-типы не описывают `scene.add.grid()` как v3-совместимую сетку без
  приведения типов; «дыры» в типах придётся закрывать узкими адаптерами, а не `any`.
