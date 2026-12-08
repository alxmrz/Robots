import { definitionFor } from "@app/buildings/BuildingDefinition";
import gameConfig, { type GameConfig } from "@app/config/gameConfig";
import type { BuildingType } from "@app/buildings/BuildingType";

function configWithoutSize(type: BuildingType): GameConfig {
  const config = cloneConfig();

  delete config.buildings.sizes[type];

  return config;
}

function configWithoutHp(type: BuildingType): GameConfig {
  const config = cloneConfig();

  delete config.buildings.hp[type];

  return config;
}

function cloneConfig(): GameConfig {
  return JSON.parse(JSON.stringify(gameConfig)) as GameConfig;
}

test("неизвестный тип здания отклоняется", function () {
  expect(() => definitionFor("hq", configWithoutSize("hq"))).toThrow("нет определения здания");
});

test("пропущенная настройка отклоняется", function () {
  expect(() => definitionFor("hq", configWithoutHp("hq"))).toThrow("нет настройки");
});

test("потребление без записи в конфиге — ноль", function () {
  expect(definitionFor("road", gameConfig).getConsumption()).toBe(0);
});
