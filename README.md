# Robots
[![check](https://img.shields.io/github/actions/workflow/status/alxmrz/Robots/ci.yml?branch=master&job=check&label=check)](https://github.com/alxmrz/Robots/actions/workflows/ci.yml)
[![coverage](https://img.shields.io/badge/coverage-100%25-brightgreen)](https://github.com/alxmrz/Robots/actions/workflows/ci.yml)

Демка, где компьютер-робот создает свою базу, добывает ресурсы и делает всякое. Можно ему мешать и смотреть что будет.

### Основные команды

- `make init` — сборка, проверка и запуск проекта.
- `make up` — запустить проект.
- `make build` — собрать проект.
- `make run` — собрать и запустить проект.
- `make tests` — быстро прогнать все тесты (без покрытия).
- `make tests-unit` — только модульные тесты (с проверкой типов и линтером).
- `make tests-coverage` — тесты с отчётом о покрытии (`coverage/`) и проверкой порога 100 %.
- `make lint` — проверить код линтером.
- `make lint-fix` — применить автоисправления линтера.

После запуска проект доступен по адресу `http://127.0.0.1:8080/`.

## Stack

- [Phaser 4](https://phaser.io/) — игровой движок, сцена и аркадная физика.
- Vue 3 - для отрисовки внешнего интерфейса
- TypeScript 5.9
