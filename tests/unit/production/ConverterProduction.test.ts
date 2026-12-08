import ConverterProduction from "@app/production/ConverterProduction";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";
import { makeStubWorld } from "../../helpers/production";

const FUEL_MS = gameConfig.production.recipes.fuel!.seconds * 1000;

function makeConverterWith(
  world?: ReturnType<typeof makeStubWorld>,
  state?: "active" | "planned"
) {
  return new ConverterProduction(
    makeBuilding("converter", 10, 10, stateOrActive(state)),
    worldOrStock(world)
  );
}

function worldOrStock(world: ReturnType<typeof makeStubWorld> | undefined) {
  return world ?? makeStubWorld({ stock: { uranium_ore: 4 } });
}

function stateOrActive(state: "active" | "planned" | undefined): "active" | "planned" {
  return state ?? "active";
}

test("цикл топлива", function () {
  const world = makeStubWorld({ stock: { uranium_ore: 4 } });
  const converter = makeConverterWith(world);

  converter.update(FUEL_MS);

  expect(world.stock.getAmount("uranium_ore")).toBe(2);
  expect(converter.getBuffer().getAmount("fuel")).toBe(1);
  expect(world.takeCalls[0]).toEqual({ uranium_ore: 2 });
});

test("следующий цикл сам", function () {
  const world = makeStubWorld({ stock: { uranium_ore: 4 } });
  const converter = makeConverterWith(world);

  converter.update(FUEL_MS);
  converter.update(FUEL_MS);

  expect(world.stock.getAmount("uranium_ore")).toBe(0);
  expect(converter.getBuffer().getAmount("fuel")).toBe(2);
});

test("нет урана — стоит", function () {
  const world = makeStubWorld({ stock: { uranium_ore: 1 } });
  const converter = makeConverterWith(world);

  converter.update(FUEL_MS);

  expect(world.stock.getAmount("uranium_ore")).toBe(1);
  expect(converter.getBuffer().getAmount("fuel")).toBe(0);
  expect(world.takeCalls).toHaveLength(0);
});

test("не активен", function () {
  const world = makeStubWorld({ stock: { uranium_ore: 4 } });
  const converter = makeConverterWith(world, "planned");

  converter.update(FUEL_MS);

  expect(world.stock.getAmount("uranium_ore")).toBe(4);
  expect(converter.getInfo().progress).toBe(0);
});

test("буфер полон — цикл ждёт", function () {
  const world = makeStubWorld({ stock: { uranium_ore: 4 } });
  const converter = makeConverterWith(world);
  converter.getBuffer().add("fuel", gameConfig.production.converter.bufferCapacity);

  converter.update(FUEL_MS);

  expect(world.stock.getAmount("uranium_ore")).toBe(4);
});

test("getSupplyTypes отдаёт топливо из буфера", function () {
  const converter = makeConverterWith();
  converter.update(FUEL_MS);

  expect(converter.getSupplyTypes()).toEqual(["fuel"]);
});

test("цикл повторяется без программы", function () {
  const world = makeStubWorld({ stock: { uranium_ore: 6 } });
  const converter = makeConverterWith(world);

  converter.update(FUEL_MS);
  converter.update(FUEL_MS);
  converter.update(FUEL_MS);

  expect(converter.getBuffer().getAmount("fuel")).toBe(3);
});

test("преобразователь без питания стоит", function () {
  const world = makeStubWorld({ stock: { uranium_ore: 4 }, powered: false });
  const converter = makeConverterWith(world);

  converter.update(FUEL_MS);

  expect(world.stock.getAmount("uranium_ore")).toBe(4);
  expect(converter.getBuffer().getAmount("fuel")).toBe(0);
  expect(world.takeCalls).toHaveLength(0);
});
