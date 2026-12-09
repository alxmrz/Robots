# Robots
[![check](https://img.shields.io/github/actions/workflow/status/alxmrz/Robots/ci.yml?branch=master&job=check&label=check)](https://github.com/alxmrz/Robots/actions/workflows/ci.yml)
[![coverage](https://img.shields.io/badge/coverage-100%25-brightgreen)](https://github.com/alxmrz/Robots/actions/workflows/ci.yml)
Robot's city...will be in the future :)

Download the code and run *dist/index.html* to watch it in action or run command `$ npm run build` in root directory to compile the code to dist/ folder.
Also you can watch the demo here: http://i98535xh.bget.ru/robots/ (not always current version of the code)

## Stack

- [Phaser 4](https://phaser.io/) (`phaser` `^4.2.1`) — игровой движок, сцена и аркадная физика.
- Vue 3 (`vue` `^3.5`) — обёртка интерфейса на Composition API; SFC собираются
  `vue-loader` 17 + `@vue/compiler-sfc`, стили инжектятся `style-loader`.
- TypeScript 5.9 (`typescript` `~5.9.3`) — весь `src/` и `tests/` на `.ts`, Vue SFC
  на `<script setup lang="ts">`; типы проверяет `vue-tsc`.

## Commands

1. `npm install`
2. `npm run typecheck` — проверить типы (`vue-tsc --noEmit`); `npm run typecheck:watch` — в режиме наблюдения.
3. `npm run lint` — проверить код ESLint (`eslint .`); `npm run lint:fix` — применить автоисправления.
4. `npm run build` — проверить типы, прогнать линтер и собрать бандл в `dist/`.
5. `npm run tests` — проверить типы, прогнать линтер и запустить тесты (Jest) без покрытия.
6. `npm run tests-coverage` — то же плюс отчёт о покрытии (`coverage/`); порог 100 % по
   statements, branches, functions и lines задан в секции `jest` файла `package.json`,
   поэтому регресс покрытия роняет команду.
7. `npm start` — поднять `dist/` локально.
8. Open `dist/index.html` (или адрес из `npm start`).

`build`, `tests` и `tests-coverage` сначала запускают `typecheck` и `lint`: Babel удаляет
типы, но не проверяет их, поэтому без явной проверки типовая ошибка прошла бы в бандл,
а замечания линтера — в коммит.

## Ограничения MVP

- Мир 100 × 100 клеток, армии, боя, исследований, бесконечной карты, сохранения и
  Electron вне MVP.
- Энергосеть собирается по явным связям-кабелям `PowerLink` (пролёт ≤ 10 клеток):
  соседние опоры без связи ток не проводят, а связь ставится мгновенно за один провод.
- Метрика качества — порог покрытия 100 % в `npm run tests-coverage` и предел
  сложности методов 2 в линтере (`eslint.config.mjs`), единый с правилами проекта.
- Домен не отдаёт наружу карту: планировщик и режим бога спрашивают мир о клетке и
  месторождении узкими запросами, а не читают `WorldMap` сами.

### Makefile

- `make init` — установить зависимости, собрать, прогнать тесты и запустить.
- `make up` — запустить проект.
- `make build` — собрать проект.
- `make tests` — быстро прогнать все тесты (без покрытия).
- `make tests-unit` — только модульные тесты (с проверкой типов и линтером).
- `make tests-coverage` — тесты с отчётом о покрытии (`coverage/`) и проверкой порога 100 %.
- `make lint` — проверить код линтером.
- `make lint-fix` — применить автоисправления линтера.
