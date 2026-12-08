import gameConfig from "@app/config/gameConfig";
import Point from "@app/core/Point";
import PowerAllocator from "@app/energy/PowerAllocator";
import HqBattery from "@app/energy/HqBattery";
import PowerPlant from "@app/energy/PowerPlant";
import type {
  PowerConsumer,
  PowerInfo,
  PowerLineZone,
  PowerLinkInfo,
  PowerLinkCell,
} from "@app/energy/PowerInfo";
import type Building from "@app/buildings/Building";
import type PowerLink from "@app/energy/PowerLink";

const ZERO = 0;
const POWER_LINE_TYPE = "powerLine";
const ACTIVE_STATE = "active";

/** Узкий контракт мира для энергосети: здания поселения, топливо АЭС и связи опор. */
export interface PowerWorld {
  getBuildings(): Building[];
  takeFuel(building: Building): boolean;
  getPowerLinks(): PowerLink[];
}

interface GridNode {
  building: Building;
  cell: Point;
}

/**
 * Энергосеть поселения: топология узлов и проводов, зона действия ЛЭП,
 * баланс выработки и потребления, батарея штаба и раздача питания.
 *
 * Топология пересчитывается заново каждый тик: зданий в MVP немного, и полный
 * пересчёт исключает рассинхрон при разрушении, ремонте и появлении линии.
 * Сеть не знает про `core` — мир приходит через `PowerWorld`.
 */
export default class PowerNetwork {
  private plants: Map<Building, PowerPlant>;

  private allocator: PowerAllocator;

  private battery: HqBattery;

  private connectedAt: Map<Building, number>;

  private tick: number;

  private powered: Set<Building>;

  private info: PowerInfo;

  private zones: PowerLineZone[];

  private links: PowerLink[];

  public constructor() {
    this.plants = new Map<Building, PowerPlant>();
    this.allocator = new PowerAllocator();
    this.battery = new HqBattery();
    this.connectedAt = new Map<Building, number>();
    this.tick = ZERO;
    this.powered = new Set<Building>();
    this.info = {
      output: ZERO,
      consumption: ZERO,
      battery: this.battery.getCharge(),
      batteryCapacity: this.battery.getCapacity(),
    };
    this.zones = [];
    this.links = [];
  }

  public update(elapsedMs: number, world: PowerWorld): void {
    this.tick += 1;

    const buildings = world.getBuildings();
    const links = this.linksOf(world.getPowerLinks());
    const grids = this.gridsOf(buildings, links);
    const lines = this.sourcedLines(grids);
    const output = this.updatePlants(buildings, world, elapsedMs);
    const consumers = this.consumersOf(buildings, this.reachOf(lines));

    this.balance(output, consumers, elapsedMs, this.hasHeadquarters(buildings));
    this.zones = lines.map((line) => this.zoneOf(line));
    this.links = links;
  }

  private gridsOf(buildings: Building[], links: PowerLink[]): GridNode[][] {
    const nodes = buildings.filter((building) => this.isNode(building)).map((node) => this.nodeOf(node));
    const visited = new Set<Building>();
    const grids: GridNode[][] = [];

    nodes.forEach((node) => {
      if (!visited.has(node.building)) {
        grids.push(this.componentOf(node, nodes, links, visited));
      }
    });

    return grids;
  }

  private isNode(building: Building): boolean {
    return this.isActive(building) && this.isGridPart(building);
  }

  private isGridPart(building: Building): boolean {
    return building.getDefinition().isEnergySource() || building.getType() === POWER_LINE_TYPE;
  }

  private nodeOf(building: Building): GridNode {
    return {
      building,
      cell: new Point(building.getX(), building.getY()),
    };
  }

  private componentOf(
    start: GridNode,
    nodes: GridNode[],
    links: PowerLink[],
    visited: Set<Building>
  ): GridNode[] {
    const queue = [start];
    const result: GridNode[] = [];

    for (let index = 0; index < queue.length; index += 1) {
      this.consume(queue[index] as GridNode, nodes, links, visited, result, queue);
    }

    return result;
  }

  private consume(
    node: GridNode,
    nodes: GridNode[],
    links: PowerLink[],
    visited: Set<Building>,
    result: GridNode[],
    queue: GridNode[]
  ): void {
    if (!visited.has(node.building)) {
      visited.add(node.building);
      result.push(node);
      queue.push(...this.unvisitedNeighbors(node, nodes, links, visited));
    }
  }

  private unvisitedNeighbors(
    node: GridNode,
    nodes: GridNode[],
    links: PowerLink[],
    visited: Set<Building>
  ): GridNode[] {
    const linked = this.linkedBuildings(node, links);

    return nodes.filter(
      (candidate) => !visited.has(candidate.building) && linked.has(candidate.building)
    );
  }

  private linkedBuildings(node: GridNode, links: PowerLink[]): Set<Building> {
    return new Set(
      links
        .filter((link) => link.connects(node.building))
        .map((link) => link.other(node.building))
    );
  }

  public getPowerLinks(): PowerLinkInfo[] {
    return this.links.map((link) => this.linkInfoOf(link));
  }

  private linkInfoOf(link: PowerLink): PowerLinkInfo {
    return {
      first: this.cellInfoOf(link.getFirst()),
      second: this.cellInfoOf(link.getSecond()),
    };
  }

  private cellInfoOf(building: Building): PowerLinkCell {
    return { x: building.getX(), y: building.getY() };
  }

  private linksOf(links: PowerLink[]): PowerLink[] {
    return links.filter((link) => link.isValid());
  }

  private sourcedLines(grids: GridNode[][]): GridNode[] {
    return grids
      .filter((grid) => grid.some((node) => this.isSource(node)))
      .flatMap((grid) => grid.filter((node) => node.building.getType() === POWER_LINE_TYPE));
  }

  private isSource(node: GridNode): boolean {
    return node.building.getDefinition().isEnergySource();
  }

  private updatePlants(buildings: Building[], world: PowerWorld, elapsedMs: number): number {
    return buildings
      .filter((building) => this.isActivePowerPlant(building))
      .reduce((total, building) => total + this.plantOutput(building, world, elapsedMs), ZERO);
  }

  private isActivePowerPlant(building: Building): boolean {
    return this.isActive(building) && building.getType() === "powerPlant";
  }

  private plantOutput(building: Building, world: PowerWorld, elapsedMs: number): number {
    const plant = this.plantFor(building);
    plant.update(elapsedMs, world);

    return plant.getOutput();
  }

  private plantFor(building: Building): PowerPlant {
    const existing = this.plants.get(building);

    return existing ?? this.registerPlant(building);
  }

  private registerPlant(building: Building): PowerPlant {
    const plant = new PowerPlant(building);
    this.plants.set(building, plant);

    return plant;
  }

  private reachOf(lines: GridNode[]): Set<string> {
    const reach = new Set<string>();

    lines.forEach((line) => this.addZoneKeys(reach, line));

    return reach;
  }

  private addZoneKeys(reach: Set<string>, line: GridNode): void {
    const radius = gameConfig.energy.powerLineRadius;

    for (let dy = -radius; dy <= radius; dy += 1) {
      this.addZoneRow(reach, line.cell, dy, radius);
    }
  }

  private addZoneRow(reach: Set<string>, center: Point, dy: number, radius: number): void {
    const spread = Math.floor(Math.sqrt(radius * radius - dy * dy));

    for (let dx = -spread; dx <= spread; dx += 1) {
      reach.add(`${center.getX() + dx},${center.getY() + dy}`);
    }
  }

  private consumersOf(buildings: Building[], reach: Set<string>): PowerConsumer[] {
    return buildings
      .filter((building) => this.isCoveredConsumer(building, reach))
      .map((building) => this.consumerOf(building));
  }

  private isCoveredConsumer(building: Building, reach: Set<string>): boolean {
    return this.demandsPower(building) && this.touchesReach(building, reach);
  }

  private demandsPower(building: Building): boolean {
    return this.isActive(building) && this.demandOf(building) > ZERO;
  }

  private touchesReach(building: Building, reach: Set<string>): boolean {
    return building.getCells().some((cell) => reach.has(`${cell.getX()},${cell.getY()}`));
  }

  private demandOf(building: Building): number {
    return building.getDefinition().getConsumption();
  }

  private consumerOf(building: Building): PowerConsumer {
    return {
      building,
      consumption: this.demandOf(building),
      priority: building.getDefinition().getPriority(),
      connectedAt: this.connectedTick(building),
    };
  }

  private connectedTick(building: Building): number {
    const existing = this.connectedAt.get(building);

    if (existing !== undefined) {
      return existing;
    }

    this.connectedAt.set(building, this.tick);

    return this.tick;
  }

  private balance(
    output: number,
    consumers: PowerConsumer[],
    elapsedMs: number,
    hasHeadquarters: boolean
  ): void {
    const demand = this.totalDemand(consumers);
    const supply = this.supplyFor(output, demand, elapsedMs, hasHeadquarters);

    this.powered = this.allocator.allocate(consumers, supply);
    this.info = this.snapshot(output, demand, hasHeadquarters);
  }

  private totalDemand(consumers: PowerConsumer[]): number {
    return consumers.reduce((total, consumer) => total + consumer.consumption, ZERO);
  }

  private supplyFor(output: number, demand: number, elapsedMs: number, hasHeadquarters: boolean): number {
    if (!hasHeadquarters) {
      return output;
    }

    return this.surplusOrDeficit(output, demand, elapsedMs);
  }

  private surplusOrDeficit(output: number, demand: number, elapsedMs: number): number {
    return output >= demand
      ? this.chargeSurplus(output, demand, elapsedMs)
      : this.dischargeDeficit(output, demand, elapsedMs);
  }

  private chargeSurplus(output: number, demand: number, elapsedMs: number): number {
    this.battery.charge(output - demand, gameConfig.energy.hqBatteryChargeRate, elapsedMs);

    return output;
  }

  private dischargeDeficit(output: number, demand: number, elapsedMs: number): number {
    const drawn = this.battery.discharge(
      demand - output,
      gameConfig.energy.hqBatteryDischargeRate,
      elapsedMs
    );

    return output + drawn;
  }

  private snapshot(output: number, demand: number, hasHeadquarters: boolean): PowerInfo {
    return {
      output,
      consumption: demand,
      battery: this.batteryLevel(hasHeadquarters),
      batteryCapacity: this.batteryCapacity(hasHeadquarters),
    };
  }

  private batteryLevel(hasHeadquarters: boolean): number {
    return hasHeadquarters ? this.battery.getCharge() : ZERO;
  }

  private batteryCapacity(hasHeadquarters: boolean): number {
    return hasHeadquarters ? this.battery.getCapacity() : ZERO;
  }

  private hasHeadquarters(buildings: Building[]): boolean {
    return buildings.some(
      (building) => this.isActive(building) && building.getType() === "hq"
    );
  }

  private zoneOf(line: GridNode): PowerLineZone {
    return {
      cell: new Point(line.cell.getX(), line.cell.getY()),
      radius: gameConfig.energy.powerLineRadius,
    };
  }

  public isPowered(building: Building): boolean {
    return this.powered.has(building);
  }

  public getInfo(): PowerInfo {
    return { ...this.info };
  }

  public getLineZones(): PowerLineZone[] {
    return this.zones.map((zone) => ({
      cell: new Point(zone.cell.getX(), zone.cell.getY()),
      radius: zone.radius,
    }));
  }

  public getBattery(): HqBattery {
    return this.battery;
  }

  private isActive(building: Building): boolean {
    return building.getState() === ACTIVE_STATE;
  }
}
