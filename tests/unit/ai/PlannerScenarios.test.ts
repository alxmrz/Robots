import Planner from "@app/ai/Planner";
import PlannerPlacement from "@app/ai/PlannerPlacement";
import RestorationNeed from "@app/ai/RestorationNeed";
import EnergyNeed from "@app/ai/EnergyNeed";
import MiningNeed from "@app/ai/MiningNeed";
import RefiningNeed from "@app/ai/RefiningNeed";
import StorageNeed from "@app/ai/StorageNeed";
import WorkforceNeed from "@app/ai/WorkforceNeed";
import ConstructionTask from "@app/construction/ConstructionTask";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";
import { makeStubPlannerWorld } from "../../helpers/planner";
import type { PlannerStubWorld } from "../../helpers/planner";
import type { PlannerNeed } from "@app/ai/PlannerNeed";
import type Building from "@app/buildings/Building";
import type Builder from "@app/units/Builder";
import type Truck from "@app/units/Truck";

/**
 * Сценарии дословно из `specs/ai-planner/spec.md`: имя теста совпадает с именем
 * сценария, чтобы каждое правило П1…П11 было закрыто проверкой с тем же названием.
 */

function placementFor(world: PlannerStubWorld): PlannerPlacement {
  return new PlannerPlacement(world.map, world.placement, world.registry);
}

function allNeeds(world: PlannerStubWorld): PlannerNeed[] {
  const placement = placementFor(world);

  return [
    new RestorationNeed(world, placement),
    new EnergyNeed(world, placement),
    new MiningNeed(world, placement),
    new RefiningNeed(world, placement),
    new StorageNeed(world, placement),
    new WorkforceNeed(world),
  ];
}

function addBuilding(
  world: PlannerStubWorld,
  type: Parameters<PlannerStubWorld["registry"]["get"]>[0],
  x: number,
  y: number,
  state: Parameters<typeof makeBuilding>[3] = "active"
): Building {
  const building = makeBuilding(type, x, y, state);

  world.map.addBuilding(building);

  return building;
}

function consumer(world: PlannerStubWorld): Building {
  return addBuilding(world, "mine", 40, 40, "active");
}

function coverWithLine(world: PlannerStubWorld, covered: boolean): void {
  world.getLineZones = () => (covered ? [{ cell: new Point(0, 0), radius: 1000 }] : []);
}

function records(): { need: PlannerNeed; calls: () => number } {
  let calls = 0;
  const need: PlannerNeed = {
    plan: () => {
      calls += 1;
      return false;
    },
  };

  return { need, calls: () => calls };
}

// --- П1. Такт планировщика по игровому времени ---

test("Первый такт", function () {
  const world = makeStubPlannerWorld();
  const planner = new Planner(world, allNeeds(world));
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));

  planner.update(gameConfig.planner.intervalMs);

  expect(world.queue.size()).toBeGreaterThan(0);
});

test("Пауза", function () {
  const world = makeStubPlannerWorld();
  const planner = new Planner(world, allNeeds(world));
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));

  planner.update(0);

  expect(world.queue.isEmpty()).toBe(true);
});

test("Интервал не истёк", function () {
  const world = makeStubPlannerWorld();
  const planner = new Planner(world, allNeeds(world));
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));

  planner.update(gameConfig.planner.intervalMs - 1);

  expect(world.queue.isEmpty()).toBe(true);
});

// --- П2. Одно решение за такт в фиксированном порядке ---

test("Ремонт сильнее энергии", function () {
  const world = makeStubPlannerWorld();
  const plant = addBuilding(world, "powerPlant", 44, 40, "active");
  plant.damage(100);
  consumer(world);
  coverWithLine(world, false);

  new RestorationNeed(world, placementFor(world)).plan();
  const queued = world.queue.list();

  expect(queued).toHaveLength(1);
  expect(queued[0]!.getKind()).toBe("repair");
});

test("Потребность энергии сильнее добычи", function () {
  const world = makeStubPlannerWorld();
  addBuilding(world, "factory", 40, 40, "active");
  coverWithLine(world, false);
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(42, 42)]));
  const planner = new Planner(world, allNeeds(world));

  planner.evaluate();

  const types = world.map.getBuildings().map((building) => building.getType());
  expect(types).toContain("powerPlant");
  expect(types).not.toContain("mine");
});

test("Мир в порядке", function () {
  const world = makeStubPlannerWorld({ stock: { iron_ore: 1000, steel: 1000, wire: 1000 } });
  addBuilding(world, "factory", 40, 40, "active");
  coverWithLine(world, true);
  const planner = new Planner(world, allNeeds(world));
  const before = world.map.getBuildings().length;

  planner.evaluate();

  expect(world.map.getBuildings()).toHaveLength(before);
});

// --- П3. Рудник под дефицит ресурса ---

test("Нет железной руды", function () {
  const world = makeStubPlannerWorld();
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));

  expect(new MiningNeed(world, placementFor(world)).plan()).toBe(true);
});

test("Рудник исчерпал месторождение", function () {
  const world = makeStubPlannerWorld();
  world.map.addDeposit(new Deposit("iron_ore", 0, [new Point(40, 40)]));
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(42, 42)]));
  addBuilding(world, "mine", 40, 40, "active");

  expect(new MiningNeed(world, placementFor(world)).plan()).toBe(true);
});

test("Запас выше порога", function () {
  const world = makeStubPlannerWorld({ stock: { iron_ore: gameConfig.planner.resourceThreshold } });
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));
  addBuilding(world, "mine", 40, 40, "active");

  expect(new MiningNeed(world, placementFor(world)).plan()).toBe(false);
});

// --- П4. Энергия по нехватке питания ---

test("Нет АЭС", function () {
  const world = makeStubPlannerWorld();
  consumer(world);
  coverWithLine(world, false);

  expect(new EnergyNeed(world, placementFor(world)).plan()).toBe(true);
  expect(world.map.getBuildings().some((building) => building.getType() === "powerPlant")).toBe(
    true
  );
});

test("Есть АЭС, нет линии", function () {
  const world = makeStubPlannerWorld();
  const mine = consumer(world);
  addBuilding(world, "powerPlant", 44, 40, "active");
  coverWithLine(world, false);
  const planPowerLinesTo = jest.fn(() => true);
  world.planPowerLinesTo = planPowerLinesTo;

  expect(new EnergyNeed(world, placementFor(world)).plan()).toBe(true);
  expect(planPowerLinesTo).toHaveBeenCalledWith(mine);
});

test("Энергии хватает", function () {
  const world = makeStubPlannerWorld();
  consumer(world);
  coverWithLine(world, true);
  addBuilding(world, "powerPlant", 44, 40, "active");

  expect(new EnergyNeed(world, placementFor(world)).plan()).toBe(false);
});

// --- П5. Переработка открывается сырьём ---

test("Есть железная руда", function () {
  const world = makeStubPlannerWorld({ stock: { iron_ore: 10 } });

  expect(new RefiningNeed(world, placementFor(world)).plan()).toBe(true);
  expect(world.map.getBuildings().some((building) => building.getType() === "factory")).toBe(
    true
  );
});

test("Нет урана", function () {
  const world = makeStubPlannerWorld({ stock: { steel: 1000 } });
  addBuilding(world, "factory", 48, 48, "active");

  expect(new RefiningNeed(world, placementFor(world)).plan()).toBe(false);
  expect(world.map.getBuildings().some((building) => building.getType() === "converter")).toBe(
    false
  );
});

// --- П6. Склад строится по заполнению ёмкости ---

test("Склады почти полны", function () {
  const world = makeStubPlannerWorld({ capacity: 100, stock: { stone: 85, steel: 100 } });

  expect(new StorageNeed(world, placementFor(world)).plan()).toBe(true);
});

test("Ёмкости достаточно", function () {
  const world = makeStubPlannerWorld({ capacity: 100, stock: { stone: 50 } });

  expect(new StorageNeed(world, placementFor(world)).plan()).toBe(false);
});

test("Нечем платить", function () {
  const world = makeStubPlannerWorld({ capacity: 100, stock: { stone: 85 } });

  expect(new StorageNeed(world, placementFor(world)).plan()).toBe(false);
});

// --- П7. Программа завода собирается из потребностей ---

test("Мало стали", function () {
  const world = makeStubPlannerWorld({ stock: { iron_ore: 10 } });
  const factory = addBuilding(world, "factory", 48, 48, "active");

  expect(new RefiningNeed(world, placementFor(world)).plan()).toBe(true);
  expect(world.getFactoryProgram(factory)).toEqual(["steel"]);
});

test("Заказ уже стоит", function () {
  const world = makeStubPlannerWorld({ stock: { iron_ore: 10 } });
  const factory = addBuilding(world, "factory", 48, 48, "active");
  world.programs.set(factory, ["steel"]);

  expect(new RefiningNeed(world, placementFor(world)).plan()).toBe(false);
  expect(world.getFactoryProgram(factory)).toEqual(["steel"]);
});

test("Нет сырья", function () {
  const world = makeStubPlannerWorld({ stock: { steel: 0 } });
  const factory = addBuilding(world, "factory", 48, 48, "active");

  expect(new RefiningNeed(world, placementFor(world)).plan()).toBe(false);
  expect(world.getFactoryProgram(factory)).toEqual([]);
});

// --- П8. Юнит заказывается под нагрузку ---

test("Строителей не хватает", function () {
  const world = makeStubPlannerWorld({ builders: [] });
  const factory = addBuilding(world, "factory", 48, 48, "active");

  expect(new WorkforceNeed(world).plan()).toBe(true);
  expect(world.getFactoryProgram(factory)).toEqual(["builder"]);
});

test("Грузовиков не хватает", function () {
  const world = makeStubPlannerWorld({
    builders: [fakeBuilder(), fakeBuilder()],
    trucks: [fakeTruck()],
    pendingRequests: 3,
  });
  const factory = addBuilding(world, "factory", 48, 48, "active");

  expect(new WorkforceNeed(world).plan()).toBe(true);
  expect(world.getFactoryProgram(factory)).toEqual(["truck"]);
});

test("Лимит юнитов", function () {
  const world = makeStubPlannerWorld({ builders: [], canSpawn: false });
  const factory = addBuilding(world, "factory", 48, 48, "active");

  expect(new WorkforceNeed(world).plan()).toBe(false);
  expect(world.getFactoryProgram(factory)).toEqual([]);
});

// --- П9. Место и подъезд для новой постройки ---

test("Место рядом с базой", function () {
  const world = makeStubPlannerWorld({ capacity: 100, stock: { stone: 85, steel: 100 } });
  const hq = addBuilding(world, "hq", 48, 48, "active");
  const placement = placementFor(world);
  const spot = placement.freeSpot(world.registry.get("warehouse"));

  expect(spot).not.toBeNull();
  placement.place(world, { type: "warehouse", spot: spot! });
  expect(world.routes).toHaveLength(1);
  expect(touchesFootprint(spot!, world.registry.get("warehouse"), hq)).toBe(true);
});

test("Месторождение занято", function () {
  const world = makeStubPlannerWorld();
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));
  addBuilding(world, "mine", 40, 40, "active");

  expect(new MiningNeed(world, placementFor(world)).plan()).toBe(false);
});

// --- П10. Ремонт и восстановление разрушенного ---

test("Повреждённая АЭС", function () {
  const world = makeStubPlannerWorld();
  const plant = addBuilding(world, "powerPlant", 48, 48, "active");
  plant.damage(100);

  expect(new RestorationNeed(world, placementFor(world)).plan()).toBe(true);
  expect(world.queue.list()[0]!.getKind()).toBe("repair");
});

test("Разрушенный склад", function () {
  const world = makeStubPlannerWorld({ rebuilds: ["warehouse"] });

  expect(new RestorationNeed(world, placementFor(world)).plan()).toBe(true);
  expect(world.map.getBuildings().some((building) => building.getType() === "warehouse")).toBe(
    true
  );
});

test("Разрушенный рудник", function () {
  const world = makeStubPlannerWorld({ rebuilds: ["mine"] });
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));

  expect(new RestorationNeed(world, placementFor(world)).plan()).toBe(true);
  expect(world.map.getBuildings().some((building) => building.getType() === "mine")).toBe(true);
});

// --- П11. Защита от дублей, лимит очереди и воспроизводимость ---

test("Дубль по потребности", function () {
  const world = makeStubPlannerWorld({ capacity: 100, stock: { stone: 85, steel: 100 } });
  addBuilding(world, "warehouse", 48, 48, "planned");

  expect(new StorageNeed(world, placementFor(world)).plan()).toBe(false);
  expect(world.map.getBuildings().filter((building) => building.getType() === "warehouse")).toHaveLength(
    1
  );
});

test("Очередь переполнена", function () {
  const recording = records();
  const world = makeStubPlannerWorld();
  const planner = new Planner(world, [recording.need]);
  const definition = world.registry.get("warehouse");
  const task = ConstructionTask.forBuild(definition, makeBuilding("warehouse", 10, 10));

  for (let index = 0; index < gameConfig.planner.queueLimit; index += 1) {
    world.queue.add(task);
  }

  planner.evaluate();

  expect(recording.calls()).toBe(0);
});

test("Программа завода переполнена", function () {
  const world = makeStubPlannerWorld({ stock: { iron_ore: 10 } });
  const factory = addBuilding(world, "factory", 48, 48, "active");
  world.programs.set(factory, ["steel", "wire", "truck"]);

  expect(new RefiningNeed(world, placementFor(world)).plan()).toBe(false);
});

test("Одинаковый seed", function () {
  expect(firstMineSpot()).toEqual(firstMineSpot());
});

function firstMineSpot(): Point | null {
  const world = makeStubPlannerWorld();
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(40, 40)]));
  new MiningNeed(world, placementFor(world)).plan();
  const mine = world.map.getBuildings().find((building) => building.getType() === "mine");

  return mine ? new Point(mine.getX(), mine.getY()) : null;
}

function fakeBuilder(): Builder {
  return { isBusy: () => false } as unknown as Builder;
}

function fakeTruck(): Truck {
  return { isBusy: () => false } as unknown as Truck;
}

function touchesFootprint(
  spot: Point,
  definition: { getWidth(): number; getHeight(): number },
  building: Building
): boolean {
  const cells = footprint(spot, definition);

  return cells.some((cell) =>
    building
      .getCells()
      .some(
        (other) =>
          Math.abs(cell.getX() - other.getX()) + Math.abs(cell.getY() - other.getY()) === 1
      )
  );
}

function footprint(spot: Point, definition: { getWidth(): number; getHeight(): number }): Point[] {
  const cells: Point[] = [];

  for (let dy = 0; dy < definition.getHeight(); dy += 1) {
    for (let dx = 0; dx < definition.getWidth(); dx += 1) {
      cells.push(new Point(spot.getX() + dx, spot.getY() + dy));
    }
  }

  return cells;
}
