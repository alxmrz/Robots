import gameConfig from "@app/config/gameConfig";
import type { Recipe } from "@app/config/gameConfig";
import type { ResourceType } from "@app/economy/ResourceType";
import type { UnitType } from "@app/units/Unit";
import type {
  ProductionOrder,
  ProductionOrderKey,
  UnitOrder,
} from "@app/production/ProductionOrder";

const ORDER_LABELS: Record<ProductionOrderKey, string> = {
  steel: "сталь",
  wire: "провод",
  fuel: "топливо",
  builder: "строитель",
  truck: "грузовик",
};

/**
 * Собирает заказ производства из чисел конфига.
 *
 * Заказы-рецепты берут входы, выход и время из `production.recipes`, заказы-юниты —
 * стоимость стали и время из `units.costs`. Каталог — единственное место, где
 * ключ заказа превращается в числа, поэтому балансировка идёт только через конфиг.
 */
export default class OrderCatalog {
  public orderFor(key: ProductionOrderKey): ProductionOrder {
    return this.isUnitKey(key) ? this.unitOrder(key) : this.recipeOrder(key);
  }

  private isUnitKey(key: ProductionOrderKey): boolean {
    return key === "builder" || key === "truck";
  }

  private recipeOrder(key: ProductionOrderKey): ProductionOrder {
    const recipe = this.recipeFor(key);

    return {
      key,
      kind: "recipe",
      inputs: { ...recipe.inputs },
      output: { ...recipe.output },
      seconds: recipe.seconds,
      label: ORDER_LABELS[key],
    };
  }

  private recipeFor(key: ProductionOrderKey): Recipe {
    const recipe = gameConfig.production.recipes[key as ResourceType];

    if (!recipe) {
      throw new Error(`нет рецепта производства: ${key}`);
    }

    return recipe;
  }

  private unitOrder(key: ProductionOrderKey): UnitOrder {
    const unitType = key as UnitType;
    const cost = gameConfig.units.costs[unitType as "builder" | "truck"];

    return {
      key,
      kind: "unit",
      inputs: { steel: cost.steel },
      output: {},
      unitType,
      seconds: cost.seconds,
      label: ORDER_LABELS[key],
    };
  }
}
