/**
 * Повторяет шаг мира, пока предикат не сработает или не кончится лимит тиков.
 *
 * Общий помощник для интеграционных тестов: шаг останавливается на первом
 * выполнении предиката, поэтому тесту не нужен собственный цикл с двумя условиями.
 */
export function runTicks(tick: () => void, done: () => boolean, maxTicks: number): boolean {
  ticks(maxTicks).some(() => finishedOrTick(tick, done));

  return done();
}

function finishedOrTick(tick: () => void, done: () => boolean): boolean {
  if (done()) {
    return true;
  }

  tick();

  return false;
}

function ticks(maxTicks: number): number[] {
  return Array.from({ length: maxTicks }, (_, index) => index);
}
