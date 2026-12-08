import FactoryProduction from "@app/production/FactoryProduction";
import FactoryProgram from "@app/production/FactoryProgram";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";
import { makeStubWorld } from "../../helpers/production";
import type Building from "@app/buildings/Building";

const STEEL_MS = gameConfig.production.recipes.steel!.seconds * 1000;

function makeFactory(world?: ReturnType<typeof makeStubWorld>, building?: Building): FactoryProduction {
  return new FactoryProduction(buildingOrFactory(building), worldOrIron(world));
}

function buildingOrFactory(building: Building | undefined): Building {
  return building ?? makeBuilding("factory");
}

function worldOrIron(world: ReturnType<typeof makeStubWorld> | undefined) {
  return world ?? makeStubWorld({ stock: { iron_ore: 5 } });
}

test("цикл стали списывает вход", function () {
  const world = makeStubWorld({ stock: { iron_ore: 5 } });
  const factory = makeFactory(world);
  factory.addOrder("steel");

  factory.update(1);

  expect(world.stock.getAmount("iron_ore")).toBe(3);
  expect(factory.getBuffer().getAmount("steel")).toBe(0);
  expect(factory.getInfo().current).toBe("сталь");
  expect(factory.getInfo().progress).toBeGreaterThan(0);
});

test("цикл завершён — выход в буфер", function () {
  const world = makeStubWorld({ stock: { iron_ore: 5 } });
  const factory = makeFactory(world);
  factory.addOrder("steel");

  factory.update(1);
  factory.update(STEEL_MS);

  expect(factory.getBuffer().getAmount("steel")).toBe(1);
  expect(factory.getProgram().isEmpty()).toBe(true);
  expect(factory.getInfo().current).toBe("");
});

test("выход цикла копится в буфере, а не на складе", function () {
  const world = makeStubWorld({ stock: { iron_ore: 5 } });
  const factory = makeFactory(world);
  factory.addOrder("steel");

  factory.update(STEEL_MS);

  expect(world.stock.getAmount("steel")).toBe(0);
  expect(factory.getBuffer().getAmount("steel")).toBe(1);
});

test("нет входа — цикл не стартует", function () {
  const world = makeStubWorld({ stock: { iron_ore: 1 } });
  const factory = makeFactory(world);
  factory.addOrder("steel");

  factory.update(STEEL_MS);

  expect(world.stock.getAmount("iron_ore")).toBe(1);
  expect(world.takeCalls).toHaveLength(0);
  expect(factory.getProgram().size()).toBe(1);
  expect(factory.getInfo().progress).toBe(0);
});

test("вход появился — заказ тот же", function () {
  const world = makeStubWorld({ stock: { iron_ore: 0 } });
  const factory = makeFactory(world);
  factory.addOrder("steel");
  factory.update(STEEL_MS);

  world.stock.add("iron_ore", 2);
  factory.update(1);

  expect(world.stock.getAmount("iron_ore")).toBe(0);
  expect(factory.getInfo().current).toBe("сталь");
});

test("полный буфер — цикл ждёт", function () {
  const world = makeStubWorld({ stock: { iron_ore: 10 } });
  const factory = makeFactory(world);
  factory.getBuffer().add("steel", gameConfig.production.factory.bufferCapacity);
  factory.addOrder("steel");

  factory.update(STEEL_MS);

  expect(world.stock.getAmount("iron_ore")).toBe(10);
  expect(factory.getBuffer().getAmount("steel")).toBe(
    gameConfig.production.factory.bufferCapacity
  );
});

test("буфер освободился — работа идёт", function () {
  const world = makeStubWorld({ stock: { iron_ore: 10 } });
  const factory = makeFactory(world);
  factory.getBuffer().add("steel", gameConfig.production.factory.bufferCapacity);
  factory.addOrder("steel");
  factory.update(STEEL_MS);

  factory.take("steel", 1);
  factory.update(1);

  expect(world.stock.getAmount("iron_ore")).toBe(8);
  expect(factory.getInfo().current).toBe("сталь");
});

test("завод не активен", function () {
  const world = makeStubWorld({ stock: { iron_ore: 5 } });
  const factory = makeFactory(world, makeBuilding("factory", 10, 10, "planned"));
  factory.addOrder("steel");

  factory.update(STEEL_MS);

  expect(world.stock.getAmount("iron_ore")).toBe(5);
  expect(factory.getInfo().progress).toBe(0);
});

test("пауза и ускорение — прогресс от elapsedMs", function () {
  const world = makeStubWorld({ stock: { iron_ore: 5 } });
  const factory = makeFactory(world);
  factory.addOrder("steel");
  factory.update(1);

  const paused = factory.getInfo().progress;
  factory.update(0);
  expect(factory.getInfo().progress).toBe(paused);

  factory.update(STEEL_MS / 2);
  expect(factory.getInfo().progress).toBeCloseTo(0.5);
});

test("программа из двух заказов идёт по порядку", function () {
  const world = makeStubWorld({ stock: { iron_ore: 4, copper_ore: 2 } });
  const factory = makeFactory(world);
  factory.addOrder("steel");
  factory.addOrder("wire");

  factory.update(STEEL_MS);
  factory.update(1);
  expect(factory.getInfo().current).toBe("провод");
  expect(factory.getInfo().queue).toEqual([]);

  factory.update(gameConfig.production.recipes.wire!.seconds * 1000);
  expect(factory.getBuffer().getAmount("wire")).toBe(1);
});

test("take уменьшает буфер и возвращает фактически взятое", function () {
  const factory = makeFactory();
  factory.getBuffer().add("steel", 3);

  expect(factory.take("steel", 2)).toBe(2);
  expect(factory.getBuffer().getAmount("steel")).toBe(1);
  expect(factory.take("steel", 5)).toBe(1);
});

test("getSupplyTypes — типы с остатком в буфере", function () {
  const factory = makeFactory();
  factory.getBuffer().add("steel", 1);

  expect(factory.getSupplyTypes()).toEqual(["steel"]);
});

test("заказ юнита спавнится на свободной клетке", function () {
  const world = makeStubWorld({ stock: { steel: 10 } });
  const factory = makeFactory(world);
  factory.addOrder("builder");

  factory.update(gameConfig.units.costs.builder.seconds * 1000);

  expect(world.stock.getAmount("steel")).toBe(0);
  expect(world.spawned).toHaveLength(1);
  expect(world.spawned[0]!.type).toBe("builder");
  expect(factory.getProgram().isEmpty()).toBe(true);
});

test("юнит: лимит достигнут", function () {
  const world = makeStubWorld({ stock: { steel: 10 }, limitReached: true });
  const factory = makeFactory(world);
  factory.addOrder("builder");

  factory.update(gameConfig.units.costs.builder.seconds * 1000);

  expect(world.stock.getAmount("steel")).toBe(10);
  expect(world.spawned).toHaveLength(0);
  expect(factory.getProgram().size()).toBe(1);
});

test("юнит: место освободилось — ожидающий заказ стартует", function () {
  const world = makeStubWorld({ stock: { steel: 10 }, limitReached: true });
  const factory = makeFactory(world);
  factory.addOrder("builder");
  factory.update(gameConfig.units.costs.builder.seconds * 1000);

  world.limitReached = false;
  factory.update(1);

  expect(world.stock.getAmount("steel")).toBe(0);
  expect(factory.getInfo().current).toBe("строитель");
  expect(factory.getProgram().size()).toBe(1);
});

test("юнит: нет клетки выхода", function () {
  const world = makeStubWorld({ stock: { steel: 10 }, exitCell: null });
  const factory = makeFactory(world);
  factory.addOrder("builder");

  factory.update(gameConfig.units.costs.builder.seconds * 1000);

  expect(world.stock.getAmount("steel")).toBe(10);
  expect(factory.getProgram().size()).toBe(1);
});

test("юнит: клетка освободилась — заказ стартует", function () {
  const world = makeStubWorld({ stock: { steel: 10 }, exitCell: null });
  const factory = makeFactory(world);
  factory.addOrder("builder");
  factory.update(gameConfig.units.costs.builder.seconds * 1000);

  world.exitCell = new Point(5, 5);
  factory.update(1);

  expect(world.stock.getAmount("steel")).toBe(0);
  expect(factory.getInfo().current).toBe("строитель");
});

test("юнит: лимит достигнут на финише", function () {
  const world = makeStubWorld({ stock: { steel: 10 } });
  const factory = makeFactory(world);
  factory.addOrder("builder");
  factory.update(1);
  world.limitReached = true;

  factory.update(gameConfig.units.costs.builder.seconds * 1000);

  expect(world.spawned).toHaveLength(0);
  expect(world.stock.getAmount("steel")).toBe(0);
  expect(factory.getProgram().size()).toBe(1);
});

test("юнит: клетка занята на финише", function () {
  const world = makeStubWorld({ stock: { steel: 10 } });
  const factory = makeFactory(world);
  factory.addOrder("builder");
  factory.update(1);
  world.exitCell = null;

  factory.update(gameConfig.units.costs.builder.seconds * 1000);

  expect(world.spawned).toHaveLength(0);
  expect(world.stock.getAmount("steel")).toBe(0);
  expect(factory.getProgram().size()).toBe(1);
  expect(world.takeCalls).toHaveLength(1);
});

test("завершённый на финише юнит не списывает сталь повторно", function () {
  const world = makeStubWorld({ stock: { steel: 30 } });
  const factory = makeFactory(world);
  factory.addOrder("builder");
  factory.update(1);
  world.exitCell = null;
  factory.update(gameConfig.units.costs.builder.seconds * 1000);

  world.exitCell = new Point(5, 5);
  factory.update(gameConfig.units.costs.builder.seconds * 1000);

  expect(world.stock.getAmount("steel")).toBe(20);
  expect(world.spawned).toHaveLength(1);
});

test("текущий заказ не дублируется в очереди", function () {
  const world = makeStubWorld({ stock: { iron_ore: 4 } });
  const factory = makeFactory(world);
  factory.addOrder("steel");
  factory.addOrder("wire");

  factory.update(1);

  expect(factory.getInfo().current).toBe("сталь");
  expect(factory.getInfo().queue).toEqual(["провод"]);
});

test("программа по умолчанию пуста", function () {
  const factory = makeFactory();

  expect(factory.getProgram()).toBeInstanceOf(FactoryProgram);
  expect(factory.getProgram().isEmpty()).toBe(true);
});

test("отказ мира при списании входа — цикл не стартует", function () {
  const world = makeStubWorld({ stock: { iron_ore: 5 } });
  world.takeInputs = () => false;
  const factory = makeFactory(world);
  factory.addOrder("steel");

  factory.update(STEEL_MS);

  expect(world.stock.getAmount("iron_ore")).toBe(5);
  expect(factory.getInfo().current).toBe("");
  expect(factory.getProgram().size()).toBe(1);
});

test("завод без питания не стартует", function () {
  const world = makeStubWorld({ stock: { iron_ore: 5 }, powered: false });
  const factory = makeFactory(world);
  factory.addOrder("steel");

  factory.update(STEEL_MS);

  expect(world.stock.getAmount("iron_ore")).toBe(5);
  expect(world.takeCalls).toHaveLength(0);
  expect(factory.getInfo().current).toBe("");
  expect(factory.getProgram().size()).toBe(1);
});

test("питание пропало посреди цикла", function () {
  const world = makeStubWorld({ stock: { iron_ore: 5 } });
  const factory = makeFactory(world);
  factory.addOrder("steel");
  factory.update(1);

  world.powered = false;
  factory.update(1);

  expect(factory.getInfo().current).toBe("");
  expect(factory.getInfo().progress).toBe(0);
  expect(factory.getProgram().size()).toBe(1);
});

test("входы не списываются повторно", function () {
  const world = makeStubWorld({ stock: { iron_ore: 10 } });
  const factory = makeFactory(world);
  factory.addOrder("steel");
  factory.update(1);

  world.powered = false;
  factory.update(1);

  world.powered = true;
  factory.update(1);

  expect(world.stock.getAmount("iron_ore")).toBe(8);
  expect(world.takeCalls).toHaveLength(1);
  expect(factory.getInfo().current).toBe("сталь");
});

test("заказ остаётся первым после сброса", function () {
  const world = makeStubWorld({ stock: { iron_ore: 4, copper_ore: 2 } });
  const factory = makeFactory(world);
  factory.addOrder("steel");
  factory.addOrder("wire");
  factory.update(1);

  world.powered = false;
  factory.update(1);

  expect(factory.getProgram().list()[0]!.key).toBe("steel");
  expect(factory.getProgram().list()[1]!.key).toBe("wire");
});
