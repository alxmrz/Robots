import { ResourceType } from "@app/economy/ResourceType";

const gameConfig = {
  world: {
    seed: 1,
    tileSizePx: 50,
    widthTiles: 100,
    heightTiles: 100,
    widthPx: 5000,
    heightPx: 5000,
    startZoneSizeTiles: 12,
    resourcesPerTypeTotal: 3000,
    depositsPerResource: 5,
    depositAmount: 600,
    newDepositAmount: 300,
    depositShapeRadius: 1,
    depositPlacementAttempts: 200,
    defaultTileCost: 3,
    roadTileCost: 1,
    roadSpeedMultiplier: 3,
  },
  camera: {
    minZoom: 0.25,
    maxZoom: 2,
    zoomStep: 0.1,
    panSpeedPxPerSecond: 600,
  },
  viewport: {
    widthPx: 1075,
    heightPx: 625,
  },
  resources: {
    starting: {
      stone: 250,
      steel: 80,
    },
    visuals: {
      [ResourceType.STONE]: { shape: "circle", color: 0x9e9e9e },
      [ResourceType.IRON_ORE]: { shape: "square", color: 0x8fa6b8 },
      [ResourceType.COPPER_ORE]: { shape: "diamond", color: 0xc86a3c },
      [ResourceType.URANIUM_ORE]: { shape: "triangle", color: 0x7fc34a },
    },
  },
  scene: {
    grid: {
      strokeWidth: 1,
      strokeColor: 0x000000,
    },
    deposit: {
      sizeRatio: 0.8,
      strokeWidth: 2,
      strokeColor: 0x000000,
      defaultColor: 0xffcc00,
      // Reserved for the selected deposit outline only. Must stay unique across
      // every rendered colour (resources, grid, default stroke) so the
      // highlight never blends in; guarded by a test in gameConfig.test.js.
      selectionColor: 0x90ee90,
      selectionStrokeWidth: 3,
    },
  },
  units: {
    starting: {
      builder: 4,
      truck: 2,
    },
    limit: 50,
    speedPxPerSecond: 200,
    truckCapacity: 50,
    hp: {
      tank: 500,
      truck: 400,
      combatRobot: 350,
      builder: 300,
      scout: 200,
    },
    costs: {
      builder: { steel: 10, seconds: 5 },
      truck: { steel: 15, seconds: 8 },
    },
  },
  buildings: {
    sizes: {
      hq: { width: 3, height: 3 },
      warehouse: { width: 2, height: 2 },
      factory: { width: 2, height: 2 },
      converter: { width: 2, height: 2 },
      powerPlant: { width: 2, height: 2 },
      mine: { width: 1, height: 1 },
      powerLine: { width: 1, height: 1 },
      road: { width: 1, height: 1 },
    },
    hp: {
      hq: 5000,
      powerPlant: 1100,
      factory: 900,
      warehouse: 800,
      converter: 600,
      mine: 500,
      powerLine: 200,
      road: 100,
    },
    priorities: {
      hq: 10,
      warehouse: 10,
      factory: 7,
      powerPlant: 6,
      mine: 5,
      converter: 5,
      powerLine: 3,
    },
  },
  economy: {
    storageCapacity: 1000,
    minableResources: [
      ResourceType.STONE,
      ResourceType.IRON_ORE,
      ResourceType.COPPER_ORE,
      ResourceType.URANIUM_ORE,
    ],
  },
  energy: {
    hqBatteryCapacity: 500,
    hqBatteryStart: 500,
    powerPlantOutput: 1000,
    powerPlantFuelAmount: 1,
    powerPlantFuelIntervalSeconds: 60,
    consumption: {
      warehouse: 5,
      mine: 20,
      factory: 50,
      converter: 30,
      powerLine: 0,
    },
  },
  production: {
    mine: {
      amount: 10,
      seconds: 10,
    },
    recipes: {
      steel: { inputs: { iron_ore: 2 }, output: { steel: 1 }, seconds: 4 },
      wire: { inputs: { copper_ore: 2 }, output: { wire: 1 }, seconds: 3 },
      fuel: { inputs: { uranium_ore: 2 }, output: { fuel: 1 }, seconds: 6 },
    },
  },
  planner: {
    intervalMs: 2000,
  },
  clock: {
    defaultSpeed: 1,
    speeds: [0, 1, 2, 4],
  },
};

export default gameConfig;
