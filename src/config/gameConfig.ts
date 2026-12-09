import { ResourceType } from "@app/economy/ResourceType";

export interface WorldSize {
  width: number;
  height: number;
}

export interface ViewportSize {
  widthPx: number;
  heightPx: number;
}

export interface ResourceVisual {
  shape: string;
  color: number;
}

export interface Recipe {
  inputs: Partial<Record<ResourceType, number>>;
  output: Partial<Record<ResourceType, number>>;
  seconds: number;
}

export interface UnitCost {
  steel: number;
  seconds: number;
}

export interface BuildingVisual {
  defaultColor: number;
  strokeColor: number;
  strokeWidth: number;
  labelColor: number;
  roadColor: number;
}

export interface UnitVisual {
  radius: number;
  builderColor: number;
  truckColor: number;
}

export interface DebugVisual {
  pathColor: number;
  roadColor: number;
  powerZoneColor: number;
  strokeWidth: number;
  layerDefault: boolean;
}

export interface GodVisual {
  targetColor: number;
  targetStrokeWidth: number;
  allowedCellColor: number;
  forbiddenCellColor: number;
}

export interface GameConfig {
  world: {
    seed: number;
    tileSizePx: number;
    widthTiles: number;
    heightTiles: number;
    widthPx: number;
    heightPx: number;
    startZoneSizeTiles: number;
    resourcesPerTypeTotal: number;
    depositsPerResource: number;
    depositAmount: number;
    newDepositAmount: number;
    depositShapeRadius: number;
    depositPlacementAttempts: number;
    defaultTileCost: number;
    roadTileCost: number;
    roadSpeedMultiplier: number;
  };
  camera: {
    minZoom: number;
    maxZoom: number;
    zoomStep: number;
    panSpeedPxPerSecond: number;
  };
  viewport: ViewportSize;
  resources: {
    starting: {
      stone: number;
      steel: number;
      wire: number;
      fuel: number;
    };
    visuals: Partial<Record<ResourceType, ResourceVisual>>;
  };
  scene: {
    grid: {
      strokeWidth: number;
      strokeColor: number;
    };
    deposit: {
      sizeRatio: number;
      strokeWidth: number;
      strokeColor: number;
      defaultColor: number;
      selectionColor: number;
      selectionStrokeWidth: number;
      labelOffset: number;
    };
    buildings: BuildingVisual;
    units: UnitVisual;
    debug: DebugVisual;
    god: GodVisual;
  };
  units: {
    starting: {
      builder: number;
      truck: number;
    };
    limit: number;
    speedPxPerSecond: number;
    truckCapacity: number;
    truckLoadSeconds: number;
    truckUnloadSeconds: number;
    hp: {
      tank: number;
      truck: number;
      combatRobot: number;
      builder: number;
      scout: number;
    };
    costs: {
      builder: UnitCost;
      truck: UnitCost;
    };
  };
  buildings: {
    sizes: Record<string, WorldSize>;
    hp: Record<string, number>;
    priorities: Record<string, number>;
    costs: Record<string, Partial<Record<ResourceType, number>>>;
    buildSeconds: Record<string, number>;
    demolishSeconds: number;
    requiresDeposit: string[];
    energySources: string[];
    passable: string[];
  };
  economy: {
    storageCapacity: number;
    minableResources: ResourceType[];
  };
  energy: {
    hqBatteryCapacity: number;
    hqBatteryStart: number;
    hqBatteryChargeRate: number;
    hqBatteryDischargeRate: number;
    powerPlantOutput: number;
    powerPlantFuelAmount: number;
    powerPlantFuelIntervalSeconds: number;
    powerLineRadius: number;
    powerLinkRangeTiles: number;
    powerLinkCost: Partial<Record<ResourceType, number>>;
    consumption: Record<string, number>;
  };
  production: {
    mine: {
      amount: number;
      seconds: number;
      bufferCapacity: number;
    };
    factory: {
      bufferCapacity: number;
    };
    converter: {
      bufferCapacity: number;
    };
    recipes: Partial<Record<ResourceType, Recipe>>;
  };
  planner: {
    intervalMs: number;
    queueLimit: number;
    programLimit: number;
    resourceThreshold: number;
    freeCapacityRatio: number;
    freeBuildersMinimum: number;
    powerPolesPerPlan: number;
  };
  god: {
    meteorRadiusTiles: number;
    meteorFlightSeconds: number;
    meteorDamage: number;
    meteorGuaranteedFraction: number;
  };
  clock: {
    defaultSpeed: number;
    speeds: number[];
  };
  performance: {
    frameBudgetMs: number;
  };
}

const gameConfig: GameConfig = {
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
      stone: 350,
      steel: 250,
      wire: 140,
      fuel: 110,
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
      // highlight never blends in; guarded by a test in gameConfig.test.ts.
      selectionColor: 0x90ee90,
      selectionStrokeWidth: 3,
      labelOffset: 16,
    },
    buildings: {
      defaultColor: 0x78909c,
      roadColor: 0x5c6bc0,
      strokeColor: 0x000000,
      strokeWidth: 2,
      labelColor: 0xffffff,
    },
    units: {
      radius: 12,
      builderColor: 0x42a5f5,
      truckColor: 0xffa726,
    },
    debug: {
      pathColor: 0xff7043,
      roadColor: 0xffffff,
      powerZoneColor: 0x00e5ff,
      strokeWidth: 2,
      layerDefault: true,
    },
    god: {
      targetColor: 0xff1744,
      targetStrokeWidth: 2,
      allowedCellColor: 0x76ff03,
      forbiddenCellColor: 0xd50000,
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
    truckLoadSeconds: 1,
    truckUnloadSeconds: 1,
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
      road: 4,
      powerLine: 3,
    },
    costs: {
      hq: { stone: 1500, steel: 1000 },
      warehouse: { stone: 50, steel: 20 },
      mine: { stone: 10, steel: 5 },
      factory: { stone: 20, steel: 10 },
      converter: { stone: 15, steel: 15 },
      powerPlant: { stone: 50, steel: 50 },
      powerLine: { stone: 5, steel: 1 },
      road: { stone: 1 },
    },
    buildSeconds: {
      hq: 30,
      warehouse: 15,
      mine: 10,
      factory: 20,
      converter: 15,
      powerPlant: 20,
      powerLine: 5,
      road: 3,
    },
    demolishSeconds: 8,
    requiresDeposit: ["mine"],
    energySources: ["hq", "powerPlant"],
    passable: ["road", "powerLine"],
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
    hqBatteryChargeRate: 100,
    hqBatteryDischargeRate: 100,
    powerPlantOutput: 1000,
    powerPlantFuelAmount: 1,
    powerPlantFuelIntervalSeconds: 60,
    powerLineRadius: 5,
    powerLinkRangeTiles: 10,
    powerLinkCost: { wire: 1 },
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
      amount: 1,
      seconds: 1,
      bufferCapacity: 50,
    },
    factory: {
      bufferCapacity: 50,
    },
    converter: {
      bufferCapacity: 50,
    },
    recipes: {
      steel: { inputs: { iron_ore: 2 }, output: { steel: 1 }, seconds: 4 },
      wire: { inputs: { copper_ore: 2 }, output: { wire: 1 }, seconds: 3 },
      fuel: { inputs: { uranium_ore: 2 }, output: { fuel: 1 }, seconds: 6 },
    },
  },
  planner: {
    intervalMs: 2000,
    queueLimit: 10,
    programLimit: 3,
    resourceThreshold: 100,
    freeCapacityRatio: 0.2,
    freeBuildersMinimum: 2,
    powerPolesPerPlan: 12,
  },
  god: {
    meteorRadiusTiles: 5,
    meteorFlightSeconds: 5,
    meteorDamage: 1000,
    meteorGuaranteedFraction: 0.8,
  },
  clock: {
    defaultSpeed: 1,
    speeds: [0, 1, 2, 4],
  },
  performance: {
    frameBudgetMs: 16,
  },
};

export default gameConfig;
