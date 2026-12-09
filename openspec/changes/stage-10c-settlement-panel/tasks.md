# Tasks

## 1. Снимок поселения из мира (Закрывает: П8)

- Демо: панель показывает суммарный запас каждого ресурса по всем складам и число юнитов.
- [ ] 1.1 Добавить в `src/core/GameWorld.ts` `getSettlementResources()` и `getPopulation()` только на геттерах; тест `tests/unit/core/GameWorld.test.ts` — «суммарные ресурсы по двум складам» и «население — число юнитов».
- [ ] 1.2 Добавить в `src/scene/Level.ts` тип `SettlementInfo`, `getSettlementInfo`, `setSettlementChangeHandler`; тест `tests/unit/scene/Level.test.ts` — «снимок поселения отдаёт ресурсы и население».
- [ ] 1.3 Отгружать снимок в `advanceWorld`, `togglePause` и `setSpeed`, чтобы пауза и скорость были видны сразу.
- Проверка: `npm run tests -- tests/unit/core/GameWorld.test.ts tests/unit/scene/Level.test.ts`.

## 2. Мост в Vue и блок панели (Закрывает: П8)

- Демо: блок «Поселение» в панели показывает ресурсы, население и скорость, значения меняются по ходу игры.
- [ ] 2.1 Добавить в `src/components/composables/useGame.ts` `settlement` и обработчик снимка, подключить в `onMounted`/`onBeforeUnmount`.
- [ ] 2.2 Вывести блок в `src/components/GameView.vue`: ресурсы по каждому типу, население, скорость или пауза.
- [ ] 2.3 Закрепить поведение тестами `tests/unit/useGame.test.ts` — «панель получает суммарные ресурсы и население», «на паузе и при смене скорости снимок обновляется».
- [ ] 2.4 Отметить `[x]` пункт 10.8 в `STEPS.md` и привести `DESIGN-DOC.md` §12 в соответствие с составом панели.
- Проверка: `npm run tests -- tests/unit/useGame.test.ts`.

## 3. Проверка этапа части C

- Демо: наблюдатель оценивает развитие поселения, не кликая по складам.
- [ ] 3.1 Прогнать полный набор с покрытием и сборку; убедиться, что порог 100 % держится.
- Проверка: `npm run tests-coverage && npm run build`.

## Workflow follow-up

- Заархивировать change после подтверждения правил и ревью.
