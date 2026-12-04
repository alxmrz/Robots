import Phaser from "phaser";
import gameConfig from "@app/config/gameConfig";
import GameClock from "@app/core/GameClock";
import Point from "@app/core/Point";
import Random from "@app/core/Random";
import WorldMap from "@app/world/WorldMap";
import MapGenerator from "@app/world/MapGenerator";
import SceneRenderer from "@app/scene/SceneRenderer";
import CameraController from "@app/scene/CameraController";
import type Deposit from "@app/world/Deposit";
import type { DepositInfo } from "@app/world/Deposit";

const PAUSE_KEY = " ";
const SPEED_KEYS = gameConfig.clock.speeds.filter((speed) => speed > 0).map(String);
const MS_PER_SECOND = 1000;
const ZERO_VELOCITY = { x: 0, y: 0 };

export interface SimulationInfo {
  paused: boolean;
  speed: number;
}

export type SelectionChangeHandler = (info: DepositInfo | null) => void;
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

  sceneRenderer: SceneRenderer | null;

  cameraController: CameraController | null;

  cursors: Phaser.Types.Input.Keyboard.CursorKeys | null;

  selection: Deposit | null;

  selectionChangeHandler: SelectionChangeHandler | null;

  simulationChangeHandler: SimulationChangeHandler | null;

  constructor() {
    super();
    this.clock = new GameClock();
    this.map = null;
    this.sceneRenderer = null;
    this.cameraController = null;
    this.cursors = null;
    this.selection = null;
    this.selectionChangeHandler = null;
    this.simulationChangeHandler = null;
  }

  create(): void {
    this.createWorld();
    this.createCamera();
    this.bindInput();
  }

  createWorld(): void {
    const generated = new MapGenerator(
      new WorldMap(),
      new Random(gameConfig.world.seed)
    ).generate() as WorldMap;

    this.map = generated;
    this.sceneRenderer = new SceneRenderer(this, generated);
    this.sceneRenderer.render();
  }

  createCamera(): void {
    const map = this.requireMap();

    this.cameraController = new CameraController(this.cameras.main);
    this.cameraController.setBounds(map.getWidthPx(), map.getHeightPx());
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

    this.tickClock(delta);
    this.panCamera(delta);
  }

  isReady(): boolean {
    return this.cameraController !== null;
  }

  tickClock(delta: number): void {
    this.clock.tick(delta);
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
    const worldPoint = this.toWorldPoint(pointer);
    const deposit = this.requireMap().getDepositAt(worldPoint.getX(), worldPoint.getY());

    this.selectDeposit(deposit);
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
  }

  highlightSelection(deposit: Deposit | null): void {
    if (!deposit) {
      this.requireRenderer().clearSelection();
      return;
    }

    this.requireRenderer().select(deposit);
  }

  setSelectionChangeHandler(handler: SelectionChangeHandler | null): void {
    this.selectionChangeHandler = handler;
  }

  getSelectionInfo(): DepositInfo | null {
    if (!this.selection) {
      return null;
    }

    return this.selection.getInfo();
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
    this.selectionChangeHandler = null;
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
