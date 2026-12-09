import gameConfig from "@app/config/gameConfig";
import type Building from "@app/buildings/Building";
import { costTypes } from "@app/buildings/BuildingDefinition";
import type { BuildingDefinition } from "@app/buildings/BuildingDefinition";
import type { BuildingCost } from "@app/buildings/BuildingDefinition";
import type { ResourceType } from "@app/economy/ResourceType";

const MS_PER_SECOND = 1000;

export type ConstructionKind = "build" | "repair" | "demolish";

export default class ConstructionTask {
  private kind: ConstructionKind;

  private building: Building;

  private cost: BuildingCost;

  private delivered: BuildingCost;

  private requiredMs: number;

  private progressMs: number;

  private priority: number;

  public constructor(
    kind: ConstructionKind,
    building: Building,
    cost: BuildingCost,
    requiredMs: number,
    priority: number
  ) {
    this.kind = kind;
    this.building = building;
    this.cost = { ...cost };
    this.delivered = {};
    this.requiredMs = requiredMs;
    this.progressMs = 0;
    this.priority = priority;
  }

  public static forBuild(definition: BuildingDefinition, building: Building): ConstructionTask {
    return new ConstructionTask(
      "build",
      building,
      definition.getCost(),
      definition.getBuildSeconds() * MS_PER_SECOND,
      definition.getPriority()
    );
  }

  public static forRepair(building: Building): ConstructionTask {
    const definition = building.getDefinition();
    const fraction = damageFraction(building);
    const cost = scaleCost(definition.getCost(), fraction);
    const requiredMs = definition.getBuildSeconds() * MS_PER_SECOND * fraction;

    return new ConstructionTask("repair", building, cost, requiredMs, definition.getPriority());
  }

  public static forDemolish(building: Building): ConstructionTask {
    const definition = building.getDefinition();

    return new ConstructionTask(
      "demolish",
      building,
      {},
      gameConfig.buildings.demolishSeconds * MS_PER_SECOND,
      definition.getPriority()
    );
  }

  public getKind(): ConstructionKind {
    return this.kind;
  }

  public getBuilding(): Building {
    return this.building;
  }

  public getCost(): BuildingCost {
    return { ...this.cost };
  }

  public getDelivered(): BuildingCost {
    return { ...this.delivered };
  }

  public getRequiredMs(): number {
    return this.requiredMs;
  }

  public getProgressMs(): number {
    return this.progressMs;
  }

  public getPriority(): number {
    return this.priority;
  }

  public deliver(type: ResourceType, amount: number): number {
    const accepted = Math.max(0, Math.min(amount, this.getRemaining(type)));

    this.delivered[type] = (this.delivered[type] ?? 0) + accepted;

    return accepted;
  }

  public getRemaining(type: ResourceType): number {
    return Math.max(0, this.required(type) - this.deliveredAmount(type));
  }

  private required(type: ResourceType): number {
    return this.cost[type] ?? 0;
  }

  private deliveredAmount(type: ResourceType): number {
    return this.delivered[type] ?? 0;
  }

  public isReady(): boolean {
    return costTypes(this.cost).every((type) => this.isDelivered(type));
  }

  private isDelivered(type: ResourceType): boolean {
    return this.deliveredAmount(type) >= this.required(type);
  }

  public addProgress(elapsedMs: number): void {
    if (elapsedMs <= 0) {
      return;
    }

    this.progressMs += elapsedMs;
  }

  public isComplete(): boolean {
    return this.progressMs >= this.requiredMs;
  }

  public complete(): void {
    if (this.kind === "build") {
      this.building.setState("active");
      return;
    }

    this.completeNonBuild();
  }

  private completeNonBuild(): void {
    if (this.kind === "repair") {
      this.repairBuilding();
    }
  }

  private repairBuilding(): void {
    this.building.repair(this.building.getMaxHp());
    this.building.setState("active");
  }
}

export function damageFraction(building: Building): number {
  return (building.getMaxHp() - building.getHp()) / building.getMaxHp();
}

export function scaleCost(cost: BuildingCost, fraction: number): BuildingCost {
  const entries = Object.entries(cost) as [ResourceType, number][];

  return Object.fromEntries(
    entries.map(([type, amount]) => [type, Math.ceil(amount * fraction)])
  ) as BuildingCost;
}
