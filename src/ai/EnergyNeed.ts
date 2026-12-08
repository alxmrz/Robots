import gameConfig from "@app/config/gameConfig";
import type { PlanningWorld } from "@app/ai/PlanningWorld";
import type { PlannerNeed } from "@app/ai/PlannerNeed";
import type PlannerPlacement from "@app/ai/PlannerPlacement";
import type Building from "@app/buildings/Building";
import type Deposit from "@app/world/Deposit";
import type Point from "@app/core/Point";
import type { PowerLineZone } from "@app/energy/PowerInfo";
import type { ResourceType } from "@app/economy/ResourceType";

const POWER_PLANT_TYPE = "powerPlant";
const ACTIVE_STATE = "active";
const DESTROYED_STATE = "destroyed";

/**
 * Энергия по нехватке питания.
 *
 * Пока есть активный потребитель без питания, планировщик сначала ставит АЭС,
 * если её нет; затем добирает АЭС, когда выработки не хватает на спрос; и только
 * после этого тянет линию опор от узла сети к первому непокрытому потребителю.
 * Недостроенная линия не блокирует новые шаги: линия достраивается порциями на
 * следующих тактах, пока не дотянется до потребителя.
 */
export default class EnergyNeed implements PlannerNeed {
  private world: PlanningWorld;

  private placement: PlannerPlacement;

  public constructor(world: PlanningWorld, placement: PlannerPlacement) {
    this.world = world;
    this.placement = placement;
  }

  public plan(): boolean {
    const uncovered = this.uncoveredConsumers();

    return uncovered.length > 0 && this.planFor(uncovered);
  }

  private planFor(uncovered: Building[]): boolean {
    if (!this.hasPlant()) {
      return this.placePlant();
    }

    return this.planWithPlant(uncovered);
  }

  private planWithPlant(uncovered: Building[]): boolean {
    if (!this.hasActivePlant()) {
      return false;
    }

    return this.planWithActivePlant(uncovered);
  }

  private planWithActivePlant(uncovered: Building[]): boolean {
    if (this.needsAnotherPlant()) {
      return this.placePlant();
    }

    return this.planLine(uncovered[0] as Building);
  }

  private planLine(target: Building): boolean {
    return this.world.planPowerLinesTo(target);
  }

  private needsAnotherPlant(): boolean {
    const info = this.world.getPowerInfo();

    return info.consumption > info.output && this.plantCount() < this.requiredPlants(info.consumption);
  }

  private requiredPlants(consumption: number): number {
    return Math.ceil(consumption / gameConfig.energy.powerPlantOutput);
  }

  private uncoveredConsumers(): Building[] {
    const uncovered = this.world
      .getBuildings()
      .filter((building) => this.isUncovered(building));

    return [...uncovered].sort((first, second) => this.compareConsumers(first, second));
  }

  /**
   * Сначала — рудник дефицитного ресурса (например, камня), иначе линия к нему
   * строится последней и тратит ресурс, который уже нечем восполнить. При равном
   * приоритете порядок детерминированный: по `y`, затем по `x`.
   */
  private compareConsumers(first: Building, second: Building): number {
    return this.priorityOf(first) - this.priorityOf(second) || this.compareAxis(first, second);
  }

  private priorityOf(building: Building): number {
    const deposit = this.world.depositUnder(building);

    return this.isScarceDeposit(deposit) ? 0 : 1;
  }

  private isScarceDeposit(deposit: Deposit | null): boolean {
    return deposit !== null && this.isScarce(deposit.getResourceType());
  }

  private isScarce(type: ResourceType): boolean {
    return this.world.getStorageTotal(type) < gameConfig.planner.resourceThreshold;
  }

  private compareAxis(first: Building, second: Building): number {
    return first.getY() - second.getY() || first.getX() - second.getX();
  }

  private isUncovered(building: Building): boolean {
    return this.isConsumer(building) && !this.inLineZone(building);
  }

  private isConsumer(building: Building): boolean {
    return building.getState() === ACTIVE_STATE && building.getDefinition().getConsumption() > 0;
  }

  /**
   * Покрытие зоной действия ЛЭП, а не фактическим питанием: потребитель в зоне
   * без питания из-за нехватки выработки лечится новой АЭС, а не параллельной
   * линией; повторная линия к той же цели зациклила бы такт.
   */
  private inLineZone(building: Building): boolean {
    const zones = this.world.getLineZones();

    return building.getCells().some((cell) =>
      zones.some((zone) => this.isInZone(cell, zone))
    );
  }

  private isInZone(cell: Point, zone: PowerLineZone): boolean {
    const dx = cell.getX() - zone.cell.getX();
    const dy = cell.getY() - zone.cell.getY();

    return Math.hypot(dx, dy) <= zone.radius;
  }

  private hasPlant(): boolean {
    return this.plantCount() > 0;
  }

  private plantCount(): number {
    return this.world
      .getBuildings()
      .filter((building) => this.isPlant(building))
      .length;
  }

  private isPlant(building: Building): boolean {
    return building.getType() === POWER_PLANT_TYPE && building.getState() !== DESTROYED_STATE;
  }

  private hasActivePlant(): boolean {
    return this.world
      .getBuildings()
      .some((building) => this.isPlant(building) && building.getState() === ACTIVE_STATE);
  }

  private placePlant(): boolean {
    const spot = this.placement.freeSpot(this.world.getRegistry().get(POWER_PLANT_TYPE));

    if (!spot) {
      return false;
    }

    this.placement.place(this.world, { type: POWER_PLANT_TYPE, spot });

    return true;
  }
}
