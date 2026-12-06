import OrderCatalog from "@app/production/OrderCatalog";
import gameConfig from "@app/config/gameConfig";

const catalog = new OrderCatalog();

test("заказ стали из рецепта", function () {
  const order = catalog.orderFor("steel");

  expect(order.kind).toBe("recipe");
  expect(order.inputs).toEqual({ iron_ore: 2 });
  expect(order.output).toEqual({ steel: 1 });
  expect(order.seconds).toBe(gameConfig.production.recipes.steel!.seconds);
  expect(order.label).toBe("сталь");
});

test("заказ провода из рецепта", function () {
  const order = catalog.orderFor("wire");

  expect(order.kind).toBe("recipe");
  expect(order.inputs).toEqual({ copper_ore: 2 });
  expect(order.output).toEqual({ wire: 1 });
  expect(order.seconds).toBe(3);
  expect(order.label).toBe("провод");
});

test("заказ топлива из рецепта", function () {
  const order = catalog.orderFor("fuel");

  expect(order.inputs).toEqual({ uranium_ore: 2 });
  expect(order.output).toEqual({ fuel: 1 });
  expect(order.seconds).toBe(6);
  expect(order.label).toBe("топливо");
});

test("неизвестный ключ рецепта отклоняется", function () {
  // Ключ вне конфига приходит извне типа: проверяем рантайм-защиту.
  expect(() => catalog.orderFor("gold" as never)).toThrow("нет рецепта производства: gold");
});

test("заказ строителя из стоимости юнита", function () {
  const order = catalog.orderFor("builder");

  expect(order.kind).toBe("unit");
  expect(order.inputs).toEqual({ steel: gameConfig.units.costs.builder.steel });
  expect(order.output).toEqual({});
  expect(order.seconds).toBe(gameConfig.units.costs.builder.seconds);
  expect(order.label).toBe("строитель");
});

test("заказ грузовика из стоимости юнита", function () {
  const order = catalog.orderFor("truck");

  expect(order.kind).toBe("unit");
  expect(order.inputs).toEqual({ steel: gameConfig.units.costs.truck.steel });
  expect(order.seconds).toBe(gameConfig.units.costs.truck.seconds);
  expect(order.label).toBe("грузовик");
});
