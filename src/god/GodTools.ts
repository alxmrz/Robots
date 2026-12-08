import gameConfig from "@app/config/gameConfig";
import type Point from "@app/core/Point";
import MeteorStrike from "@app/god/MeteorStrike";
import { meteorDamage } from "@app/god/MeteorDamage";
import type { GodWorld } from "@app/god/GodWorld";
import type { DemolishResult, GodMessage } from "@app/god/GodTool";
import type { ResourceType } from "@app/economy/ResourceType";
import type Building from "@app/buildings/Building";
import type Unit from "@app/units/Unit";

const MS_PER_SECOND = 1000;

/**
 * Инструменты наблюдателя: метеорит, снос здания и добавление месторождения.
 *
 * `GodTools` не знает про Phaser и Vue. Он хранит летящие метеориты и очередь
 * отложенных приказов, применяет их в `update` по игровому времени, поэтому пауза
 * и скорость действуют на вмешательства так же, как на остальной мир. Урон и
 * радиус берутся из `gameConfig.god`.
 */
export default class GodTools {
  private world: GodWorld;

  private strikes: MeteorStrike[];

  private demolitions: Building[];

  private deposits: DepositRequest[];

  private message: GodMessage | null;

  public constructor(world: GodWorld) {
    this.world = world;
    this.strikes = [];
    this.demolitions = [];
    this.deposits = [];
    this.message = null;
  }

  public strike(target: Point): boolean {
    if (!this.canStrike(target)) {
      this.message = "out_of_bounds";
      return false;
    }

    this.strikes.push(new MeteorStrike(target, this.flightMs()));
    this.message = "ok";

    return true;
  }

  public canStrike(target: Point): boolean {
    return this.world.inBounds(target.getX(), target.getY());
  }

  /**
   * Ставит отложенный снос здания под клеткой. Приказ применяется на ближайшем
   * тике, поэтому на паузе мир не меняется.
   */
  public demolish(target: Point): DemolishResult {
    const building = this.buildingAt(target);
    const result = this.demolishResult(target, building);

    this.acceptDemolition(building, result);
    this.message = result;

    return result;
  }

  private acceptDemolition(building: Building | null, result: DemolishResult): void {
    if (this.isDemolishable(building, result)) {
      this.demolitions.push(building as Building);
    }
  }

  private isDemolishable(building: Building | null, result: DemolishResult): boolean {
    return building !== null && result === "ok";
  }

  private demolishResult(target: Point, building: Building | null): DemolishResult {
    return this.isDepositCell(target) ? "deposit" : this.presentResult(building);
  }

  private presentResult(building: Building | null): DemolishResult {
    return building ? "ok" : "empty";
  }

  private buildingAt(target: Point): Building | null {
    return this.world.buildingAt(target.getX(), target.getY());
  }

  private isDepositCell(target: Point): boolean {
    return this.world.depositAt(target.getX(), target.getY()) !== null;
  }

  public canDemolish(target: Point): boolean {
    return this.buildingAt(target) !== null && !this.isDepositCell(target);
  }

  /**
   * Ставит отложенное создание месторождения: только свободная клетка внутри
   * карты и только добываемый ресурс. Возвращает `false`, если клетка занята,
   * вне карты или тип не добывается.
   */
  public placeDeposit(target: Point, type: ResourceType): boolean {
    const reason = this.placeFailure(target, type);

    if (reason) {
      this.message = reason;
      return false;
    }

    this.deposits.push({ target, type });
    this.message = "ok";

    return true;
  }

  private placeFailure(target: Point, type: ResourceType): GodMessage | null {
    return this.typeFailure(type) ?? this.cellFailure(target);
  }

  private typeFailure(type: ResourceType): GodMessage | null {
    return this.isMinable(type) ? null : "not_minable";
  }

  private cellFailure(target: Point): GodMessage | null {
    if (!this.world.inBounds(target.getX(), target.getY())) {
      return "out_of_bounds";
    }

    return this.freeCellFailure(target);
  }

  private freeCellFailure(target: Point): GodMessage | null {
    return this.world.isCellFree(target.getX(), target.getY()) ? null : "occupied";
  }

  public canPlace(target: Point, type: ResourceType): boolean {
    return this.placeFailure(target, type) === null;
  }

  private isMinable(type: ResourceType): boolean {
    return gameConfig.economy.minableResources.includes(type);
  }

  private applyDeposits(): void {
    this.deposits.forEach((request) => this.world.addDeposit(request.target, request.type));
    this.deposits = [];
  }

  public update(elapsedMs: number): void {
    if (elapsedMs <= 0) {
      return;
    }

    this.strikes = this.strikes.filter((strike) => !this.tickStrike(strike, elapsedMs));
    this.applyDemolitions();
    this.applyDeposits();
  }

  private applyDemolitions(): void {
    this.demolitions.forEach((building) => this.world.applyDemolish(building));
    this.demolitions = [];
  }

  private tickStrike(strike: MeteorStrike, elapsedMs: number): boolean {
    if (!strike.tick(elapsedMs)) {
      return false;
    }

    this.applyStrike(strike.getTarget());

    return true;
  }

  private applyStrike(target: Point): void {
    this.world.getBuildings().forEach((building) => this.damageBuildingAt(building, target));
    this.world.getUnits().forEach((unit) => this.damageUnitAt(unit, target));
  }

  private damageBuildingAt(building: Building, target: Point): void {
    if (this.hitsCells(target, building.getCells())) {
      this.world.damageBuilding(building, meteorDamage(building.getMaxHp()));
    }
  }

  private damageUnitAt(unit: Unit, target: Point): void {
    if (this.hitsCells(target, [unit.getPosition()])) {
      this.world.damageUnit(unit, meteorDamage(unit.getMaxHp()));
    }
  }

  private hitsCells(target: Point, cells: Point[]): boolean {
    return cells.some((cell) => this.isInRadius(target, cell));
  }

  private isInRadius(target: Point, cell: Point): boolean {
    const distance = Math.hypot(cell.getX() - target.getX(), cell.getY() - target.getY());

    return distance <= gameConfig.god.meteorRadiusTiles;
  }

  public getMeteorTargets(): Point[] {
    return this.strikes.map((strike) => strike.getTarget());
  }

  public getMessage(): GodMessage | null {
    return this.message;
  }

  /**
   * Помечает принятый приказ как отложенный: на паузе эффект применится только
   * после снятия паузы, и панель должна сказать об этом.
   */
  public markPaused(): void {
    if (this.message === "ok") {
      this.message = "paused";
    }
  }

  public clearMessage(): void {
    this.message = null;
  }

  private flightMs(): number {
    return gameConfig.god.meteorFlightSeconds * MS_PER_SECOND;
  }
}

interface DepositRequest {
  target: Point;
  type: ResourceType;
}
