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
import type { ProductionInfo } from "@app/production/ProductionOrder";

const PAUSE_KEY = " ";
const SPEED_KEYS = gameConfig.clock.speeds.filter((speed) => speed > 0).map(String);
const MS_PER_SECOND = 1000;
const ZERO_VELOCITY = { x: 0, y: 0 };

export interface SimulationInfo {
  paused: boolean;
  speed: number;
}

export type SelectedObject = Deposit | Building | Unit;

export type SelectedInfo =
  | { kind: "deposit"; deposit: DepositInfo }
  | { kind: "building"; building: BuildingInfo; production: ProductionInfo | null }
  | { kind: "unit"; unit: UnitInfo };

export type SelectionChangeHandler = (info: SelectedInfo | null) => void;
export type StoreChangeHandler = (info: ResourceStoreInfo | null) => void;
export type SimulationChangeHandler = (info: SimulationInfo) => void;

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
  clock: GameClock;

  map: WorldMap | null;

  world: GameWorld | null;

  sceneRenderer: SceneRenderer | null;

  cameraController: CameraController | null;

  cursors: Phaser.Types.Input.Keyboard.CursorKeys | null;

  selection: SelectedObject | null;

  selectionChangeHandler: SelectionChangeHandler | null;

  storeChangeHandler: StoreChangeHandler | null;

  simulationChangeHandler: SimulationChangeHandler | null;

  constructor() {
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
  }

  create(): void {
    this.createWorld();
    this.createCamera();
    this.bindInput();
    this.notifyStore();
  }

  createWorld(): void {
    const generated = new MapGenerator(
      new WorldMap(),
      new Random(gameConfig.world.seed)
    ).generate() as WorldMap;

    this.map = generated;
    this.world = new GameWorld(generated);
    this.sceneRenderer = new SceneRenderer(this, generated);
    this.sceneRenderer.render(this.world);
  }

  createCamera(): void {
    const map = this.requireMap();

    this.cameraController = new CameraController(this.cameras.main);
    this.cameraController.setBounds(map.getWidthPx(), map.getHeightPx());
    this.centerCameraOnHeadquarters();
  }

  private centerCameraOnHeadquarters(): void {
    const headquarters = this.findHeadquarters();
    if (!headquarters) {
      return;
    }

    const center = this.requireMap().cellToPixels(
      headquarters.getX() + Math.floor(headquarters.getWidth() / 2),
      headquarters.getY() + Math.floor(headquarters.getHeight() / 2)
    );
    this.requireCamera().centerOn(center.getX(), center.getY());
  }

  private findHeadquarters(): Building | null {
    return (
      this.requireWorld()
        .getBuildings()
        .find((building) => building.getType() === BuildingType.HQ) ?? null
    );
  }

  bindInput(): void {
    const keyboard = this.requireKeyboard();

    this.cursors = keyboard.createCursorKeys();
    this.input.on("pointerdown", this.handlePointerDown, this);
    keyboard.on("keydown", this.handleKeyDown, this);
    this.input.on("wheel", this.handleWheel, this);
    this.events.once("shutdown", this.handleShutdown, this);
  }

  override update(time: number, delta: number): void {
    if (!this.isReady()) {
      return;
    }

    this.tickWorld(delta);
    this.panCamera(delta);
  }

  isReady(): boolean {
    return this.cameraController !== null;
  }

  tickWorld(delta: number): void {
    const elapsed = this.clock.tick(delta);
    if (elapsed <= 0) {
      return;
    }

    this.advanceWorld(elapsed);
  }

  advanceWorld(elapsed: number): void {
    if (!this.world) {
      return;
    }

    this.world.update(elapsed);
    this.requireRenderer().refresh(this.world);
    this.notifyStore();
  }

  panCamera(delta: number): void {
    if (this.clock.isPaused()) {
      return;
    }

    const velocity = this.getPanVelocity(delta);
    this.requireCamera().panBy(velocity.x, velocity.y);
  }

  getPanVelocity(delta: number): Direction {
    const direction = this.getArrowDirection();
    const distance = (gameConfig.camera.panSpeedPxPerSecond * delta) / MS_PER_SECOND;

    return { x: direction.x * distance, y: direction.y * distance };
  }

  getArrowDirection(): Direction {
    if (!this.cursors) {
      return ZERO_VELOCITY;
    }

    return {
      x: this.axisValue(this.cursors.right, this.cursors.left),
      y: this.axisValue(this.cursors.down, this.cursors.up),
    };
  }

  axisValue(positive: { isDown: boolean }, negative: { isDown: boolean }): number {
    return Number(positive.isDown) - Number(negative.isDown);
  }

  handlePointerDown(pointer: PointerLike): void {
    this.selectAt(this.toWorldPoint(pointer));
  }

  selectAt(cell: Point): void {
    this.selectUnitOrFallback(this.requireWorld().getUnitAt(cell.getX(), cell.getY()), cell);
  }

  selectUnitOrFallback(unit: Unit | null, cell: Point): void {
    if (unit) {
      this.selectUnit(unit);
      return;
    }

    this.selectCellObject(cell);
  }

  selectCellObject(cell: Point): void {
    this.selectBuildingOrFallback(
      this.requireMap().getBuildingAt(cell.getX(), cell.getY()),
      cell
    );
  }

  selectBuildingOrFallback(building: Building | null, cell: Point): void {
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
  toWorldPoint(pointer: PointerLike): Point {
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const cell = this.requireMap().pixelsToCell(world.x, world.y);

    return new Point(cell.getX(), cell.getY());
  }

  selectDeposit(deposit: Deposit | null): void {
    this.selection = deposit;

    this.highlightSelection(deposit);
    this.notifySelection();
    this.notifyStore();
  }

  selectBuilding(building: Building | null): void {
    this.selection = building;

    this.highlightSelection(building);
    this.notifySelection();
    this.notifyStore();
  }

  selectUnit(unit: Unit | null): void {
    this.selection = unit;

    this.highlightSelection(unit);
    this.notifySelection();
    this.notifyStore();
  }

  highlightSelection(selection: SelectedObject | null): void {
    if (!selection) {
      this.clearSelectionHighlight();
      return;
    }

    this.highlightObject(selection);
  }

  highlightObject(selection: SelectedObject): void {
    if (isUnit(selection)) {
      this.requireRenderer().selectUnit(selection);
      return;
    }

    this.highlightNonUnit(selection);
  }

  highlightNonUnit(selection: Deposit | Building): void {
    if (isBuilding(selection)) {
      this.requireRenderer().selectBuilding(selection);
      return;
    }

    this.requireRenderer().select(selection);
  }

  setSelectionChangeHandler(handler: SelectionChangeHandler | null): void {
    this.selectionChangeHandler = handler;
  }

  getSelectionInfo(): SelectedInfo | null {
    if (!this.selection) {
      return null;
    }

    return this.toSelectedInfo(this.selection);
  }

  toSelectedInfo(selection: SelectedObject): SelectedInfo {
    if (isUnit(selection)) {
      return { kind: "unit", unit: selection.getInfo() };
    }

    return this.toNonUnitSelectedInfo(selection);
  }

  toNonUnitSelectedInfo(selection: Deposit | Building): SelectedInfo {
    if (isBuilding(selection)) {
      return {
        kind: "building",
        building: selection.getInfo(),
        production: this.requireWorld().getProductionInfo(selection),
      };
    }

    return { kind: "deposit", deposit: selection.getInfo() };
  }

  notifySelection(): void {
    if (!this.selectionChangeHandler) {
      return;
    }

    this.selectionChangeHandler(this.getSelectionInfo());
  }

  setSimulationChangeHandler(handler: SimulationChangeHandler | null): void {
    this.simulationChangeHandler = handler;
  }

  setStoreChangeHandler(handler: StoreChangeHandler | null): void {
    this.storeChangeHandler = handler;
  }

  getStoreInfo(): ResourceStoreInfo | null {
    return this.selectedWarehouseInfo();
  }

  selectedWarehouseInfo(): ResourceStoreInfo | null {
    if (!this.selection || !isBuilding(this.selection)) {
      return null;
    }

    return this.requireWorld().getStoreInfo(this.selection);
  }

  notifyStore(): void {
    if (!this.storeChangeHandler) {
      return;
    }

    this.storeChangeHandler(this.getStoreInfo());
  }

  getSimulationInfo(): SimulationInfo {
    return { paused: this.clock.isPaused(), speed: this.clock.getSpeed() };
  }

  notifySimulation(): void {
    if (!this.simulationChangeHandler) {
      return;
    }

    this.simulationChangeHandler(this.getSimulationInfo());
  }

  handleKeyDown(event: KeyLike): void {
    if (event.key === PAUSE_KEY) {
      this.togglePause();
      return;
    }

    this.applySpeedKey(event.key);
  }

  applySpeedKey(key: string): void {
    if (!SPEED_KEYS.includes(key)) {
      return;
    }

    this.setSpeed(Number(key));
  }

  togglePause(): void {
    if (this.clock.isPaused()) {
      this.clock.resume();
      this.notifySimulation();
      return;
    }

    this.clock.pause();
    this.notifySimulation();
  }

  setSpeed(speed: number): void {
    if (!this.clock.isAllowedSpeed(speed)) {
      return;
    }

    this.clock.setSpeed(speed);
    this.notifySimulation();
  }

  handleWheel(pointer: unknown, objects: unknown[], deltaX: number, deltaY: number): void {
    if (deltaY === 0) {
      return;
    }

    this.applyZoom(deltaY);
  }

  applyZoom(deltaY: number): void {
    if (deltaY < 0) {
      this.requireCamera().zoomIn();
      return;
    }

    this.requireCamera().zoomOut();
  }

  handleShutdown(): void {
    this.selection = null;
    this.world = null;
    this.selectionChangeHandler = null;
    this.storeChangeHandler = null;
    this.simulationChangeHandler = null;
    this.cursors = null;
    this.clearSelectionHighlight();
  }

  clearSelectionHighlight(): void {
    if (!this.sceneRenderer) {
      return;
    }

    this.sceneRenderer.clearSelection();
  }

  requireMap(): WorldMap {
    if (!this.map) {
      throw new Error("карта ещё не создана");
    }

    return this.map;
  }

  requireWorld(): GameWorld {
    if (!this.world) {
      throw new Error("мир ещё не создан");
    }

    return this.world;
  }

  requireRenderer(): SceneRenderer {
    if (!this.sceneRenderer) {
      throw new Error("рендерер ещё не создан");
    }

    return this.sceneRenderer;
  }

  requireCamera(): CameraController {
    if (!this.cameraController) {
      throw new Error("камера ещё не создана");
    }

    return this.cameraController;
  }

  requireKeyboard(): Phaser.Input.Keyboard.KeyboardPlugin {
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
