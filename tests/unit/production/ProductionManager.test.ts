import FactoryProduction from "@app/production/FactoryProduction";
import ProductionManager from "@app/production/ProductionManager";
import Producer from "@app/production/Producer";
import { makeBuilding } from "../../helpers/buildings";
import { makeStubWorld } from "../../helpers/production";

function makeManager(world = makeStubWorld({ stock: { iron_ore: 10 } })): ProductionManager {
  return new ProductionManager(world);
}

test("регистрация активных", function () {
  const manager = makeManager();
  const factory = makeBuilding("factory");
  const converter = makeBuilding("converter");
  const planned = makeBuilding("factory", 20, 20, "planned");

  manager.syncActive([factory, converter, planned]);

  expect(manager.getInfo(factory)).not.toBeNull();
  expect(manager.getInfo(converter)).not.toBeNull();
  expect(manager.getInfo(planned)).toBeNull();
  expect(manager.getSupplies()).toHaveLength(2);
});

test("повторная регистрация не дублирует производителя", function () {
  const manager = makeManager();
  const factory = makeBuilding("factory");
  manager.syncActive([factory]);
  manager.syncActive([factory]);

  expect(manager.getSupplies()).toHaveLength(1);
});

test("заказ в программу", function () {
  const manager = makeManager();
  const factory = makeBuilding("factory");
  manager.syncActive([factory]);

  const accepted = manager.addOrder(factory, "steel");

  expect(accepted).toBe(true);
  expect(manager.getInfo(factory)!.queue).toEqual(["сталь"]);
});

test("заказ не-заводу отклоняется", function () {
  const manager = makeManager();
  const converter = makeBuilding("converter");
  manager.syncActive([converter]);

  expect(manager.addOrder(converter, "steel")).toBe(false);
});

test("тик производителей", function () {
  const world = makeStubWorld({ stock: { iron_ore: 5 } });
  const manager = new ProductionManager(world);
  const factory = makeBuilding("factory");
  manager.syncActive([factory]);
  manager.addOrder(factory, "steel");

  manager.update(1);

  expect(world.stock.getAmount("iron_ore")).toBe(3);
});

test("уничтоженное здание не тикает и не предлагает буфер", function () {
  const manager = makeManager();
  const factory = makeBuilding("factory");
  manager.syncActive([factory]);
  factory.setState("destroyed");

  manager.update(1);

  expect(manager.getInfo(factory)!.current).toBe("");
  expect(manager.getSupplies()).toEqual([]);
});

test("информации о не-производителе нет", function () {
  const manager = makeManager();

  expect(manager.getInfo(makeBuilding("warehouse"))).toBeNull();
});

test("производитель — наследник Producer", function () {
  const manager = makeManager();
  const factory = makeBuilding("factory");
  manager.syncActive([factory]);

  expect(manager.getSupplies()[0]).toBeInstanceOf(Producer);
  expect(manager.getSupplies()[0]).toBeInstanceOf(FactoryProduction);
});

test("преобразователь в менеджере", function () {
  const world = makeStubWorld({ stock: { uranium_ore: 2 } });
  const manager = new ProductionManager(world);
  const converter = makeBuilding("converter");
  manager.syncActive([converter]);

  manager.update(1);

  expect(world.stock.getAmount("uranium_ore")).toBe(0);
  expect(manager.getInfo(converter)!.current).toBe("топливо");
});

test("менеджер без зданий пуст", function () {
  const manager = makeManager();

  manager.syncActive([]);

  expect(manager.getSupplies()).toHaveLength(0);
});

test("ключи программы завода", function () {
  const manager = makeManager();
  const factory = makeBuilding("factory");
  manager.syncActive([factory]);
  manager.addOrder(factory, "steel");
  manager.addOrder(factory, "wire");

  expect(manager.getProgramKeys(factory)).toEqual(["steel", "wire"]);
});

test("ключи программы текущего заказа", function () {
  const world = makeStubWorld({ stock: { iron_ore: 10 } });
  const manager = new ProductionManager(world);
  const factory = makeBuilding("factory");
  manager.syncActive([factory]);
  manager.addOrder(factory, "steel");
  manager.update(1);

  expect(manager.getProgramKeys(factory)).toEqual(["steel"]);
});

test("ключи программы не-завода пусты", function () {
  const manager = makeManager();
  const converter = makeBuilding("converter");
  manager.syncActive([converter]);

  expect(manager.getProgramKeys(converter)).toEqual([]);
});

test("разрушенный производитель забыт", function () {
  const manager = makeManager();
  const factory = makeBuilding("factory");
  manager.syncActive([factory]);

  manager.forget(factory);

  expect(manager.getInfo(factory)).toBeNull();
  expect(manager.getSupplies()).toEqual([]);
});
