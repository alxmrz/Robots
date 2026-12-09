NPM := npm
JEST := npx jest

.PHONY: init up build tests tests-unit tests-coverage contract lint lint-fix

## init: установить зависимости, собрать проект, прогнать тесты и запустить
init: install build tests up

## install: установить зависимости
install:
	$(NPM) install

## up: запустить проект (раздаёт dist/)
up:
	$(NPM) start

## build: собрать проект в dist/
build:
	$(NPM) run build

run: build up

## tests: быстро прогнать все тесты без покрытия
tests:
	$(NPM) run tests

## tests-unit: запустить только модульные тесты
tests-unit:
	$(NPM) run typecheck && $(NPM) run contract && $(NPM) run lint && $(JEST) tests/unit

## tests-coverage: прогнать тесты с отчётом и порогом покрытия
tests-coverage:
	$(NPM) run tests-coverage

## contract: проверить инварианты языка и инструментов
contract:
	$(NPM) run contract

## lint: проверить код линтером
lint:
	$(NPM) run lint

## lint-fix: применить автоисправления линтера
lint-fix:
	$(NPM) run lint:fix
