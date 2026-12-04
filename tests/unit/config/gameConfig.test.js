import gameConfig from "@app/config/gameConfig";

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
    (resource) => gameConfig.resources.visuals[resource].shape
  );

  expect(shapes).toEqual(["circle", "square", "diamond", "triangle"]);
});

test("визуалы покрывают все добываемые ресурсы", function () {
  gameConfig.economy.minableResources.forEach((resource) => {
    expect(gameConfig.resources.visuals[resource]).toBeDefined();
    expect(typeof gameConfig.resources.visuals[resource].color).toBe("number");
  });
});

test("цвет подсветки выбора зарезервирован и не используется в отрисовке", function () {
  const { selectionColor } = gameConfig.scene.deposit;
  const displayColors = [
    gameConfig.scene.grid.strokeColor,
    gameConfig.scene.deposit.strokeColor,
    gameConfig.scene.deposit.defaultColor,
    ...Object.values(gameConfig.resources.visuals).map((visual) => visual.color),
  ];

  expect(selectionColor).toBe(0x90ee90);
  expect(displayColors).not.toContain(selectionColor);
});
