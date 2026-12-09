import Phaser from "phaser";
import gameConfig from "@app/config/gameConfig";
import GameClock from "@app/core/GameClock";
import GameWorld from "@app/core/GameWorld";
import Point from "@app/core/Point";
import Random from "@app/core/Random";
import WorldMap from "@app/world/WorldMap";
import MapGenerator from "@app/world/MapGenerator";
import SceneRenderer from "@app/scene/SceneRenderer";
import CameraController from "@app/scene/CameraController";
import { BuildingType } from "@app/buildings/BuildingType";
import type Deposit from "@app/world/Deposit";
import type { DepositInfo } from "@app/world/Deposit";
import type Building from "@app/buildings/Building";
import type { BuildingInfo } from "@app/buildings/Building";
import type Unit from "@app/units/Unit";
import type { UnitInfo } from "@app/units/Unit";
import type { ResourceStoreInfo } from "@app/economy/ResourceStore";
import { emptyStoreSnapshot } from "@app/economy/ResourceStore";
import type { ResourceStoreSnapshot } from "@app/economy/ResourceStore";
import type { ResourceType } from "@app/economy/ResourceType";
import type { ProductionInfo } from "@app/production/ProductionOrder";
import type { PowerInfo } from "@app/energy/PowerInfo";
import type { GodTool, GodMessage } from "@app/god/GodTool";
import type GodTools from "@app/god/GodTools";

const PAUSE_KEY = " ";
const SPEED_KEYS = gameConfig.clock.speeds.filter((speed) => speed > 0).map(String);
const MS_PER_SECOND = 1000;
const ZERO_VELOCITY = { x: 0, y: 0 };

export interface SimulationInfo {
  paused: boolean;
  speed: number;
}

/** Снимок поселения для панели: суммарные запасы, население и время. */
export interface SettlementInfo {
  resources: ResourceStoreSnapshot;
  population: number;
  paused: boolean;
  speed: number;
}

/** Снимок отладочного слоя для панели интерфейса. */
export interface DebugInfo {
  enabled: boolean;
}

export type SelectedObject = Deposit | Building | Unit;

export type SelectedInfo =
  | { kind: "deposit"; deposit: DepositInfo }
  | {
      kind: "building";
      building: BuildingInfo;
      production: ProductionInfo | null;
      powered: boolean | null;
    }
  | { kind: "unit"; unit: UnitInfo };

export type SelectionChangeHandler = (info: SelectedInfo | null) => void;
export type StoreChangeHandler = (info: ResourceStoreInfo | null) => void;
export type SimulationChangeHandler = (info: SimulationInfo) => void;
export type SettlementChangeHandler = (info: SettlementInfo) => void;
export type PowerChangeHandler = (info: PowerInfo) => void;
export type GodChangeHandler = (info: GodPanelInfo) => void;
export type DebugChangeHandler = (info: DebugInfo) => void;

/** Снимок режима бога для панели интерфейса: выбранный инструмент и мишени. */
export interface GodPanelInfo {
  tool: GodTool | null;
  meteorTargets: GodCell[];
  message: GodMessage | null;
  defeated: boolean;
}

/** Клетка снимка для Vue: без доменного `Point`. */
export interface GodCell {
  x: number;
  y: number;
}

export interface PointerLike {
  x: number;
  y: number;
}

export interface KeyLike {
  key: string;
}

export interface Direction {
  x: number;
  y: number;
}

export default class Level extends Phaser.Scene {
  public clock: GameClock;

  private map: WorldMap | null;

  public world: GameWorld | null;

  public sceneRenderer: SceneRenderer | null;

  private cameraController: CameraController | null;

  public cursors: Phaser.Types.Input.Keyboard.CursorKeys | null;

  public selection: SelectedObject | null;

  private selectionChangeHandler: SelectionChangeHandler | null;

  private storeChangeHandler: StoreChangeHandler | null;

  private simulationChangeHandler: SimulationChangeHandler | null;

  private settlementChangeHandler: SettlementChangeHandler | null;

  private powerChangeHandler: PowerChangeHandler | null;

  private godChangeHandler: GodChangeHandler | null;

  private debugChangeHandler: DebugChangeHandler | null;

  private godTool: GodTool | null;

  private depositType: ResourceType;

  public constructor() {
    super();
    this.clock = new GameClock();
    this.map = null;
    this.world = null;
    this.sceneRenderer = null;
    this.cameraController = null;
    this.cursors = null;
    this.selection = null;
    this.selectionChangeHandler = null;
    this.storeChangeHandler = null;
    this.simulationChangeHandler = null;
    this.settlementChangeHandler = null;
    this.powerChangeHandler = null;
    this.godChangeHandler = null;
    this.debugChangeHandler = null;
    this.godTool = null;
    this.depositType = "stone";
  }

  public create(): void {
    this.createWorld();
    this.createCamera();
    this.bindInput();
    this.notifyStore();
    this.notifyPower();
    this.notifySettlement();
  }

  private createWorld(): void {
    const generated = new MapGenerator(
      new WorldMap(),
      new Random(gameConfig.world.seed)
    ).generate() as WorldMap;

    this.map = generated;
    this.world = new GameWorld(generated);
    this.sceneRenderer = new SceneRenderer(this, generated);
    this.sceneRenderer.render(this.world);
  }

  private createCamera(): void {
    const map = this.requireMap();

    this.cameraController = new CameraController(this.cameras.main);
    this.cameraController.setBounds(map.getWidthPx(), map.getHeightPx());
    this.centerCameraOnHeadquarters();
  }

  private centerCameraOnHeadquarters(): void {
    const headquarters = this.findHeadquarters();

    const center = this.requireMap().cellToPixels(
      headquarters.getX() + Math.floor(headquarters.getWidth() / 2),
      headquarters.getY() + Math.floor(headquarters.getHeight() / 2)
    );
    this.requireCamera().centerOn(center.getX(), center.getY());
  }

  /**
   * Мир создаётся вместе со штабом, поэтому он есть к моменту центрирования.
   */
  private findHeadquarters(): Building {
    return this.requireWorld()
      .getBuildings()
      .find((building) => building.getType() === BuildingType.HQ) as Building;
  }

  private bindInput(): void {
    const keyboard = this.requireKeyboard();

    this.cursors = keyboard.createCursorKeys();
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    keyboard.on("keydown", this.handleKeyDown, this);
    this.input.on("wheel", this.handleWheel, this);
    this.events.once("shutdown", this.handleShutdown, this);
  }

  public override update(time: number, delta: number): void {
    if (!this.isReady()) {
      return;
    }

    this.tickWorld(delta);
    this.panCamera(delta);
  }

  private isReady(): boolean {
    return this.cameraController !== null;
  }

  private tickWorld(delta: number): void {
    const elapsed = this.clock.tick(delta);
    if (elapsed <= 0) {
      return;
    }

    this.advanceWorld(elapsed);
  }

  public advanceWorld(elapsed: number): void {
    if (!this.world) {
      return;
    }

    this.world.update(elapsed);
    this.requireRenderer().refresh(this.world);
    this.notifyStore();
    this.notifyPower();
    this.notifySelection();
    this.notifyGod();
    this.notifySettlement();
  }

  private panCamera(delta: number): void {
    if (this.clock.isPaused()) {
      return;
    }

    const velocity = this.getPanVelocity(delta);
    this.requireCamera().panBy(velocity.x, velocity.y);
  }

  private getPanVelocity(delta: number): Direction {
    const direction = this.getArrowDirection();
    const distance = (gameConfig.camera.panSpeedPxPerSecond * delta) / MS_PER_SECOND;

    return { x: direction.x * distance, y: direction.y * distance };
  }

  public getArrowDirection(): Direction {
    if (!this.cursors) {
      return ZERO_VELOCITY;
    }

    return {
      x: this.axisValue(this.cursors.right, this.cursors.left),
      y: this.axisValue(this.cursors.down, this.cursors.up),
    };
  }

  private axisValue(positive: { isDown: boolean }, negative: { isDown: boolean }): number {
    return Number(positive.isDown) - Number(negative.isDown);
  }

  public handlePointerDown(pointer: PointerLike): void {
    const cell = this.toWorldPoint(pointer);

    if (this.godTool) {
      this.applyGodTool(cell);
      this.hideGodHighlight();
      return;
    }

    this.selectAt(cell);
  }

  /**
   * Запоминает клетку под указателем и обновляет подсветку допустимости, чтобы
   * она совпадала с доменной проверкой инструмента.
   */
  public handlePointerMove(pointer: PointerLike): void {
    if (!this.godTool) {
      return;
    }

    const cell = this.toWorldPoint(pointer);

    this.requireRenderer().showGodHighlight(cell, this.canApplyGodTool(cell), this.isMeteorTool());
  }

  private canApplyGodTool(cell: Point): boolean {
    return this.toolAccepts(this.requireWorld().getGodTools(), cell);
  }

  private toolAccepts(tools: GodTools, cell: Point): boolean {
    return this.isMeteorTool() ? tools.canStrike(cell) : this.otherToolAccepts(tools, cell);
  }

  private isMeteorTool(): boolean {
    return this.godTool === "meteor";
  }

  private otherToolAccepts(tools: GodTools, cell: Point): boolean {
    return this.isDemolishTool() ? tools.canDemolish(cell) : tools.canPlace(cell, this.depositType);
  }

  private isDemolishTool(): boolean {
    return this.godTool === "demolish";
  }

  /**
   * Применяет выбранный инструмент к клетке. В режиме прицеливания клик не
   * меняет выбранный объект: сцена только передаёт намерение миру.
   */
  public applyGodTool(cell: Point): void {
    if (this.godTool) {
      this.applyTool(this.godTool, cell);
      this.markPausedIfNeeded();
    }

    this.refreshGod();
  }

  private markPausedIfNeeded(): void {
    if (this.clock.isPaused()) {
      this.requireWorld().getGodTools().markPaused();
    }
  }

  private applyTool(tool: GodTool, cell: Point): void {
    const handlers: Record<GodTool, (target: Point) => void> = {
      meteor: (target) => this.requireWorld().getGodTools().strike(target),
      demolish: (target) => this.requireWorld().getGodTools().demolish(target),
      deposit: (target) => this.requireWorld().getGodTools().placeDeposit(target, this.depositType),
    };

    handlers[tool](cell);
  }

  public setGodTool(tool: GodTool | null): void {
    this.godTool = tool;
    this.hideGodHighlight();
    this.notifyGod();
  }

  private hideGodHighlight(): void {
    this.sceneRenderer?.hideGodHighlight();
  }

  public setDepositType(type: ResourceType): void {
    this.depositType = type;
  }

  public setGodChangeHandler(handler: GodChangeHandler | null): void {
    this.godChangeHandler = handler;
  }

  public getGodInfo(): GodPanelInfo {
    const info = this.world
      ? this.world.getGodInfo()
      : { meteorTargets: [], message: null, defeated: false };

    return {
      tool: this.godTool,
      meteorTargets: info.meteorTargets.map((target) => ({ x: target.getX(), y: target.getY() })),
      message: info.message,
      defeated: info.defeated,
    };
  }

  private notifyGod(): void {
    if (!this.godChangeHandler) {
      return;
    }

    this.godChangeHandler(this.getGodInfo());
  }

  private refreshGod(): void {
    if (this.world) {
      this.requireRenderer().refreshMeteorTargets(this.world.getGodInfo().meteorTargets);
    }
    this.notifyGod();
  }

  private selectAt(cell: Point): void {
    this.selectUnitOrFallback(this.requireWorld().getUnitAt(cell.getX(), cell.getY()), cell);
  }

  private selectUnitOrFallback(unit: Unit | null, cell: Point): void {
    if (unit) {
      this.selectUnit(unit);
      return;
    }

    this.selectCellObject(cell);
  }

  private selectCellObject(cell: Point): void {
    this.selectBuildingOrFallback(
      this.requireMap().getBuildingAt(cell.getX(), cell.getY()),
      cell
    );
  }

  private selectBuildingOrFallback(building: Building | null, cell: Point): void {
    if (building) {
      this.selectBuilding(building);
      return;
    }

    this.selectDeposit(this.requireMap().getDepositAt(cell.getX(), cell.getY()));
  }

  /**
   * Phaser gives the pointer in screen space, so it must be converted through
   * the camera before it can be mapped onto map cells.
   */
  private toWorldPoint(pointer: PointerLike): Point {
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const cell = this.requireMap().pixelsToCell(world.x, world.y);

    return new Point(cell.getX(), cell.getY());
  }

  private selectDeposit(deposit: Deposit | null): void {
    this.selection = deposit;

    this.highlightSelection(deposit);
    this.notifySelection();
    this.notifyStore();
  }

  private selectBuilding(building: Building | null): void {
    this.selection = building;

    this.highlightSelection(building);
    this.notifySelection();
    this.notifyStore();
  }

  private selectUnit(unit: Unit | null): void {
    this.selection = unit;

    this.highlightSelection(unit);
    this.notifySelection();
    this.notifyStore();
  }

  public highlightSelection(selection: SelectedObject | null): void {
    if (!selection) {
      this.clearSelectionHighlight();
      return;
    }

    this.highlightObject(selection);
  }

  private highlightObject(selection: SelectedObject): void {
    if (isUnit(selection)) {
      this.requireRenderer().selectUnit(selection);
      return;
    }

    this.highlightNonUnit(selection);
  }

  private highlightNonUnit(selection: Deposit | Building): void {
    if (isBuilding(selection)) {
      this.requireRenderer().selectBuilding(selection);
      return;
    }

    this.requireRenderer().select(selection);
  }

  public setSelectionChangeHandler(handler: SelectionChangeHandler | null): void {
    this.selectionChangeHandler = handler;
  }

  public getSelectionInfo(): SelectedInfo | null {
    if (!this.selection) {
      return null;
    }

    return this.toSelectedInfo(this.selection);
  }

  private toSelectedInfo(selection: SelectedObject): SelectedInfo {
    if (isUnit(selection)) {
      return { kind: "unit", unit: selection.getInfo() };
    }

    return this.toNonUnitSelectedInfo(selection);
  }

  private toNonUnitSelectedInfo(selection: Deposit | Building): SelectedInfo {
    if (isBuilding(selection)) {
      return {
        kind: "building",
        building: selection.getInfo(),
        production: this.requireWorld().getProductionInfo(selection),
        powered: this.poweredState(selection),
      };
    }

    return { kind: "deposit", deposit: selection.getInfo() };
  }

  private poweredState(building: Building): boolean | null {
    const consumption = building.getDefinition().getConsumption();

    return consumption > 0 ? this.requireWorld().isPowered(building) : null;
  }

  private notifySelection(): void {
    if (!this.selectionChangeHandler) {
      return;
    }

    this.selectionChangeHandler(this.getSelectionInfo());
  }

  public setPowerChangeHandler(handler: PowerChangeHandler | null): void {
    this.powerChangeHandler = handler;
  }

  public getPowerInfo(): PowerInfo | null {
    return this.world ? this.world.getPowerInfo() : null;
  }

  public notifyPower(): void {
    const handler = this.powerChangeHandler;
    const info = this.getPowerInfo();

    this.reportPower(handler, info);
  }

  private reportPower(handler: PowerChangeHandler | null, info: PowerInfo | null): void {
    if (this.canReport(handler, info)) {
      (handler as PowerChangeHandler)(info as PowerInfo);
    }
  }

  private canReport(handler: PowerChangeHandler | null, info: PowerInfo | null): boolean {
    return handler !== null && info !== null;
  }

  public setSimulationChangeHandler(handler: SimulationChangeHandler | null): void {
    this.simulationChangeHandler = handler;
  }

  public setStoreChangeHandler(handler: StoreChangeHandler | null): void {
    this.storeChangeHandler = handler;
  }

  public getStoreInfo(): ResourceStoreInfo | null {
    return this.selectedWarehouseInfo();
  }

  private selectedWarehouseInfo(): ResourceStoreInfo | null {
    if (!this.selectedBuilding()) {
      return null;
    }

    return this.requireWorld().getStoreInfo(this.selectedBuilding() as Building);
  }

  private selectedBuilding(): Building | null {
    return this.isSelectedBuilding() ? (this.selection as Building) : null;
  }

  private isSelectedBuilding(): boolean {
    return this.selection !== null && isBuilding(this.selection);
  }

  public notifyStore(): void {
    if (!this.storeChangeHandler) {
      return;
    }

    this.storeChangeHandler(this.getStoreInfo());
  }

  public getSimulationInfo(): SimulationInfo {
    return { paused: this.clock.isPaused(), speed: this.clock.getSpeed() };
  }

  private notifySimulation(): void {
    if (!this.simulationChangeHandler) {
      return;
    }

    this.simulationChangeHandler(this.getSimulationInfo());
  }

  public setSettlementChangeHandler(handler: SettlementChangeHandler | null): void {
    this.settlementChangeHandler = handler;
  }

  public getSettlementInfo(): SettlementInfo {
    return {
      resources: this.settlementResources(),
      population: this.settlementPopulation(),
      paused: this.clock.isPaused(),
      speed: this.clock.getSpeed(),
    };
  }

  private settlementResources(): ResourceStoreSnapshot {
    return this.world ? this.world.getSettlementResources() : emptyStoreSnapshot();
  }

  private settlementPopulation(): number {
    return this.world ? this.world.getPopulation() : 0;
  }

  public notifySettlement(): void {
    if (!this.settlementChangeHandler) {
      return;
    }

    this.settlementChangeHandler(this.getSettlementInfo());
  }

  public setDebugChangeHandler(handler: DebugChangeHandler | null): void {
    this.debugChangeHandler = handler;
  }

  public getDebugInfo(): DebugInfo {
    return { enabled: this.rendererDebugEnabled() };
  }

  private rendererDebugEnabled(): boolean {
    const renderer = this.sceneRenderer;

    return renderer ? renderer.isDebugEnabled() : gameConfig.scene.debug.layerDefault;
  }

  public toggleDebugLayer(): void {
    const renderer = this.sceneRenderer;

    if (!renderer) {
      return;
    }

    renderer.setDebugEnabled(!renderer.isDebugEnabled());
    this.notifyDebug();
  }

  private notifyDebug(): void {
    if (!this.debugChangeHandler) {
      return;
    }

    this.debugChangeHandler(this.getDebugInfo());
  }

  public handleKeyDown(event: KeyLike): void {
    if (event.key === PAUSE_KEY) {
      this.togglePause();
      return;
    }

    this.applySpeedKey(event.key);
  }

  private applySpeedKey(key: string): void {
    if (!SPEED_KEYS.includes(key)) {
      return;
    }

    this.setSpeed(Number(key));
  }

  private togglePause(): void {
    if (this.clock.isPaused()) {
      this.clock.resume();
      this.notifyTimeChange();
      return;
    }

    this.clock.pause();
    this.notifyTimeChange();
  }

  public setSpeed(speed: number): void {
    if (!this.clock.isAllowedSpeed(speed)) {
      return;
    }

    this.clock.setSpeed(speed);
    this.notifyTimeChange();
  }

  private notifyTimeChange(): void {
    this.notifySimulation();
    this.notifySettlement();
  }

  public handleWheel(pointer: unknown, objects: unknown[], deltaX: number, deltaY: number): void {
    if (deltaY === 0) {
      return;
    }

    this.applyZoom(deltaY);
  }

  private applyZoom(deltaY: number): void {
    if (deltaY < 0) {
      this.requireCamera().zoomIn();
      return;
    }

    this.requireCamera().zoomOut();
  }

  public handleShutdown(): void {
    this.selection = null;
    this.world = null;
    this.selectionChangeHandler = null;
    this.storeChangeHandler = null;
    this.simulationChangeHandler = null;
    this.settlementChangeHandler = null;
    this.powerChangeHandler = null;
    this.godChangeHandler = null;
    this.debugChangeHandler = null;
    this.godTool = null;
    this.depositType = "stone";
    this.cursors = null;
    this.clearSelectionHighlight();
  }

  private clearSelectionHighlight(): void {
    if (!this.sceneRenderer) {
      return;
    }

    this.sceneRenderer.clearSelection();
  }

  public requireMap(): WorldMap {
    if (!this.map) {
      throw new Error("карта ещё не создана");
    }

    return this.map;
  }

  public requireWorld(): GameWorld {
    if (!this.world) {
      throw new Error("мир ещё не создан");
    }

    return this.world;
  }

  public requireRenderer(): SceneRenderer {
    if (!this.sceneRenderer) {
      throw new Error("рендерер ещё не создан");
    }

    return this.sceneRenderer;
  }

  public requireCamera(): CameraController {
    if (!this.cameraController) {
      throw new Error("камера ещё не создана");
    }

    return this.cameraController;
  }

  public requireKeyboard(): Phaser.Input.Keyboard.KeyboardPlugin {
    if (!this.input.keyboard) {
      throw new Error("клавиатура недоступна");
    }

    return this.input.keyboard;
  }
}

function isUnit(selection: SelectedObject): selection is Unit {
  return typeof (selection as Unit).getPixelPosition === "function";
}

function isBuilding(selection: SelectedObject): selection is Building {
  return typeof (selection as Building).getState === "function";
}
