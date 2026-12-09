import gameConfig, { type ResourceVisual } from "@app/config/gameConfig";
import { type ResourceType } from "@app/economy/ResourceType";

function visualOf(resource: ResourceType): ResourceVisual {
  const visual = gameConfig.resources.visuals[resource];

  if (!visual) {
    throw new Error(`нет визуала для ресурса ${resource}`);
  }

  return visual;
}

test("world содержит seed и размеры стартовой зоны", function () {
  expect(gameConfig.world.seed).toBe(1);
  expect(gameConfig.world.startZoneSizeTiles).toBe(12);
  expect(gameConfig.world.depositShapeRadius).toBe(1);
  expect(gameConfig.world.depositPlacementAttempts).toBe(200);
});

test("economy.minableResources — фиксированный порядок добываемых ресурсов", function () {
  expect(gameConfig.economy.minableResources).toEqual([
    "stone",
    "iron_ore",
    "copper_ore",
    "uranium_ore",
  ]);
});

test("camera содержит пределы зумы и шаг панорамирования", function () {
  expect(gameConfig.camera.minZoom).toBe(0.25);
  expect(gameConfig.camera.maxZoom).toBe(2);
  expect(gameConfig.camera.zoomStep).toBe(0.1);
  expect(gameConfig.camera.panSpeedPxPerSecond).toBe(600);
});

test("стоимость клетки и дороги остаётся для Tile и A*", function () {
  expect(gameConfig.world.defaultTileCost).toBe(3);
  expect(gameConfig.world.roadTileCost).toBe(1);
});

test("у каждого добываемого ресурса своя фигура", function () {
  const shapes = gameConfig.economy.minableResources.map(
    (resource) => visualOf(resource).shape
  );

  expect(shapes).toEqual(["circle", "square", "diamond", "triangle"]);
});

test("визуалы покрывают все добываемые ресурсы", function () {
  gameConfig.economy.minableResources.forEach((resource) => {
    expect(gameConfig.resources.visuals[resource]).toBeDefined();
    expect(typeof visualOf(resource).color).toBe("number");
  });
});

test("цвета дороги и отладки", function () {
  expect(gameConfig.scene.buildings.roadColor).not.toBe(
    gameConfig.scene.buildings.defaultColor
  );
  expect(gameConfig.scene.debug.pathColor).not.toBe(gameConfig.scene.deposit.selectionColor);
  expect(gameConfig.scene.debug.strokeWidth).toBe(2);
  expect(gameConfig.scene.debug.roadColor).not.toBe(gameConfig.scene.debug.pathColor);
});

test("цвет подсветки выбора зарезервирован и не используется в отрисовке", function () {
  const { selectionColor } = gameConfig.scene.deposit;
  const displayColors = [
    gameConfig.scene.grid.strokeColor,
    gameConfig.scene.deposit.strokeColor,
    gameConfig.scene.deposit.defaultColor,
    gameConfig.scene.buildings.strokeColor,
    gameConfig.scene.buildings.defaultColor,
    gameConfig.scene.buildings.roadColor,
    gameConfig.scene.units.builderColor,
    gameConfig.scene.units.truckColor,
    ...Object.values(gameConfig.resources.visuals).map((visual) => visual.color),
  ];

  expect(selectionColor).toBe(0x90ee90);
  expect(displayColors).not.toContain(selectionColor);
});

test("стоимость и время постройки из конфига", function () {
  expect(gameConfig.buildings.costs.warehouse).toEqual({ stone: 50, steel: 20 });
  expect(gameConfig.buildings.costs.mine).toEqual({ stone: 10, steel: 5 });
  expect(gameConfig.buildings.costs.hq).toEqual({ stone: 1500, steel: 1000 });
  expect(gameConfig.buildings.buildSeconds.warehouse).toBe(15);
  expect(gameConfig.buildings.buildSeconds.mine).toBe(10);
});

test("добыча рудника — 1 единица в секунду", function () {
  expect(gameConfig.production.mine.amount).toBe(1);
  expect(gameConfig.production.mine.seconds).toBe(1);
});

test("приоритет дороги", function () {
  expect(gameConfig.buildings.priorities.road).toBe(4);
});

test("время демонтажа в конфиге", function () {
  expect(gameConfig.buildings.demolishSeconds).toBe(8);
});

test("время погрузки/выгрузки и буфер рудника", function () {
  expect(gameConfig.units.truckLoadSeconds).toBe(1);
  expect(gameConfig.units.truckUnloadSeconds).toBe(1);
  expect(gameConfig.production.mine.bufferCapacity).toBe(50);
});

test("ёмкость буфера завода", function () {
  expect(gameConfig.production.factory.bufferCapacity).toBe(50);
  expect(gameConfig.production.converter.bufferCapacity).toBe(50);
});

test("флаги зданий", function () {
  expect(gameConfig.buildings.requiresDeposit).toEqual(["mine"]);
  expect(gameConfig.buildings.energySources).toEqual(["hq", "powerPlant"]);
  expect(gameConfig.buildings.passable).toEqual(["road", "powerLine"]);
  expect(typeof gameConfig.scene.buildings.defaultColor).toBe("number");
  expect(typeof gameConfig.scene.buildings.strokeWidth).toBe("number");
  expect(typeof gameConfig.scene.units.radius).toBe("number");
  expect(typeof gameConfig.scene.units.builderColor).toBe("number");
  expect(typeof gameConfig.scene.units.truckColor).toBe("number");
});

test("секции директора нет", function () {
  expect("director" in gameConfig).toBe(false);
});

test("числа планировщика", function () {
  expect(gameConfig.planner.intervalMs).toBe(2000);
  expect(gameConfig.planner.queueLimit).toBe(10);
  expect(gameConfig.planner.programLimit).toBe(3);
  expect(gameConfig.planner.resourceThreshold).toBe(100);
  expect(gameConfig.planner.freeCapacityRatio).toBe(0.2);
  expect(gameConfig.planner.freeBuildersMinimum).toBe(2);
  expect(gameConfig.planner.powerPolesPerPlan).toBe(12);
});

test("смета опоры без провода", function () {
  expect(gameConfig.buildings.costs.powerLine).toEqual({ stone: 5, steel: 1 });
});

test("радиус и скорости батареи", function () {
  expect(gameConfig.energy.powerLineRadius).toBe(5);
  expect(gameConfig.energy.hqBatteryChargeRate).toBe(100);
  expect(gameConfig.energy.hqBatteryDischargeRate).toBe(100);
});

test("числа связи и опоры", function () {
  expect(gameConfig.energy.powerLinkRangeTiles).toBe(10);
  expect(gameConfig.energy.powerLinkCost).toEqual({ wire: 1 });
});

test("стартовые провод и топливо", function () {
  expect(gameConfig.resources.starting.wire).toBe(140);
  expect(gameConfig.resources.starting.fuel).toBe(110);
});

test("цвет зоны ЛЭП", function () {
  expect(typeof gameConfig.scene.debug.powerZoneColor).toBe("number");
  expect(gameConfig.scene.debug.powerZoneColor).not.toBe(gameConfig.scene.debug.pathColor);
});

test("бюджет кадра в конфиге", function () {
  expect(gameConfig.performance.frameBudgetMs).toBe(16);
});

test("числа режима бога", function () {
  expect(gameConfig.god.meteorRadiusTiles).toBe(5);
  expect(gameConfig.god.meteorFlightSeconds).toBe(5);
  expect(gameConfig.god.meteorDamage).toBe(1000);
  expect(gameConfig.god.meteorGuaranteedFraction).toBe(0.8);
  expect(gameConfig.scene.god.targetColor).not.toBe(gameConfig.scene.god.allowedCellColor);
  expect(gameConfig.scene.god.allowedCellColor).not.toBe(
    gameConfig.scene.god.forbiddenCellColor
  );
  expect(typeof gameConfig.scene.god.targetStrokeWidth).toBe("number");
});

test("числа подписи и слоя", function () {
  expect(typeof gameConfig.scene.deposit.labelOffset).toBe("number");
  expect(gameConfig.scene.deposit.labelOffset).toBeGreaterThan(0);
  expect(gameConfig.scene.debug.layerDefault).toBe(true);
});
