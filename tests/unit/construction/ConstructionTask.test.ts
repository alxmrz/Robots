import ConstructionTask, { damageFraction, scaleCost } from "@app/construction/ConstructionTask";
import gameConfig from "@app/config/gameConfig";
import { definition, makeBuilding } from "../../helpers/buildings";

function makeBuildTask(): ConstructionTask {
  const building = makeBuilding("warehouse", 10, 10, "planned");

  return ConstructionTask.forBuild(definition("warehouse"), building);
}

test("смета новой задачи", function () {
  const task = makeBuildTask();

  expect(task.getKind()).toBe("build");
  expect(task.getCost()).toEqual({ stone: 50, steel: 20 });
  expect(task.getDelivered()).toStrictEqual({});
  expect(task.getRequiredMs()).toBe(15000);
  expect(task.getProgressMs()).toBe(0);
  expect(task.getPriority()).toBe(10);
  expect(task.isReady()).toBe(false);
  expect(task.isComplete()).toBe(false);
});

test("частичная доставка не готова", function () {
  const task = makeBuildTask();

  expect(task.deliver("stone", 20)).toBe(20);
  expect(task.getDelivered().stone).toBe(20);
  expect(task.getRemaining("stone")).toBe(30);
  expect(task.isReady()).toBe(false);
});

test("полная доставка готова", function () {
  const task = makeBuildTask();

  task.deliver("stone", 50);
  task.deliver("steel", 20);

  expect(task.isReady()).toBe(true);
  expect(task.getRemaining("stone")).toBe(0);
  expect(task.getDelivered().stone).toBe(50);
});

test("доставка сверх сметы принимается только до сметы", function () {
  const task = makeBuildTask();

  expect(task.deliver("stone", 70)).toBe(50);
  expect(task.getDelivered().stone).toBe(50);
  expect(task.getRemaining("stone")).toBe(0);
});

test("прогресс до завершения", function () {
  const task = makeBuildTask();

  task.addProgress(0);
  expect(task.isComplete()).toBe(false);

  task.addProgress(14000);
  expect(task.isComplete()).toBe(false);

  task.addProgress(1000);
  expect(task.isComplete()).toBe(true);
});

test("завершение активирует здание", function () {
  const task = makeBuildTask();

  task.complete();

  expect(task.getBuilding().getState()).toBe("active");
});

test("ремонт пропорционален урону", function () {
  const building = makeBuilding("warehouse", 10, 10, "active");
  building.damage(building.getMaxHp() / 2);

  expect(damageFraction(building)).toBe(0.5);

  const task = ConstructionTask.forRepair(building);

  expect(task.getKind()).toBe("repair");
  expect(task.getCost()).toEqual({ stone: 25, steel: 10 });
  expect(task.getRequiredMs()).toBe(7500);
});

test("полный ремонт равен постройке", function () {
  const building = makeBuilding("warehouse", 10, 10, "active");
  building.damage(building.getMaxHp());
  building.setState("active");

  const task = ConstructionTask.forRepair(building);

  expect(task.getCost()).toEqual({ stone: 50, steel: 20 });
  expect(task.getRequiredMs()).toBe(15000);
});

test("ремонт восстанавливает максимум", function () {
  const building = makeBuilding("warehouse", 10, 10, "active");
  building.damage(400);
  const task = ConstructionTask.forRepair(building);

  task.complete();

  expect(building.getHp()).toBe(building.getMaxHp());
  expect(building.getState()).toBe("active");
});

test("scaleCost округляет вверх", function () {
  expect(scaleCost({ stone: 15, steel: 5 }, 0.5)).toEqual({ stone: 8, steel: 3 });
});

test("задача только с одним ресурсом", function () {
  const building = makeBuilding("road", 10, 10, "planned");
  const task = ConstructionTask.forBuild(definition("road"), building);

  task.deliver("stone", 1);

  expect(task.getCost()).toEqual({ stone: 1 });
  expect(task.isReady()).toBe(true);
});

test("остаток по отсутствующему в смете типу — ноль", function () {
  const task = makeBuildTask();

  expect(task.getRemaining("iron_ore")).toBe(0);
});

test("смета опоры не ждёт провод", function () {
  const building = makeBuilding("powerLine", 10, 10, "planned");
  const task = ConstructionTask.forBuild(definition("powerLine"), building);

  task.deliver("stone", 5);
  task.deliver("steel", 1);

  expect(task.isReady()).toBe(true);
});

test("смета демонтажа пуста", function () {
  const building = makeBuilding("mine", 10, 10, "active");
  const task = ConstructionTask.forDemolish(building);

  expect(task.getKind()).toBe("demolish");
  expect(task.getCost()).toEqual({});
  expect(task.isReady()).toBe(true);
  expect(task.getPriority()).toBe(definition("mine").getPriority());
});

test("демонтаж идёт время из конфига", function () {
  const building = makeBuilding("mine", 10, 10, "active");
  const task = ConstructionTask.forDemolish(building);

  expect(task.getRequiredMs()).toBe(gameConfig.buildings.demolishSeconds * 1000);
});

test("завершение демонтажа не меняет состояние здания", function () {
  const building = makeBuilding("mine", 10, 10, "active");
  const task = ConstructionTask.forDemolish(building);

  task.complete();

  expect(building.getState()).toBe("active");
});

