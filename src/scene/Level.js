import Phaser from "phaser";
import gameConfig from "@app/config/gameConfig";
import GameClock from "@app/core/GameClock";
import Point from "@app/core/Point";
import Random from "@app/core/Random";
import WorldMap from "@app/world/WorldMap";
import MapGenerator from "@app/world/MapGenerator";
import SceneRenderer from "@app/scene/SceneRenderer";
import CameraController from "@app/scene/CameraController";

const PAUSE_KEY = " ";
const SPEED_KEYS = gameConfig.clock.speeds.filter((speed) => speed > 0).map(String);
const MS_PER_SECOND = 1000;
const ZERO_VELOCITY = { x: 0, y: 0 };

export default class Level extends Phaser.Scene {
  constructor() {
    super();
    this.clock = new GameClock();
    this.map = null;
    this.renderer = null;
    this.cameraController = null;
    this.cursors = null;
    this.selection = null;
    this.selectionChangeHandler = null;
    this.simulationChangeHandler = null;
  }

  create() {
    this.createWorld();
    this.createCamera();
    this.bindInput();
  }

  createWorld() {
    this.map = new MapGenerator(new WorldMap(), new Random(gameConfig.world.seed)).generate();
    this.renderer = new SceneRenderer(this, this.map);
    this.renderer.render();
  }

  createCamera() {
    this.cameraController = new CameraController(this.cameras.main);
    this.cameraController.setBounds(this.map.getWidthPx(), this.map.getHeightPx());
  }

  bindInput() {
    this.cursors = this.input.keyboard.createCursorKeys();
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.keyboard.on("keydown", this.handleKeyDown, this);
    this.input.on("wheel", this.handleWheel, this);
    this.events.once("shutdown", this.handleShutdown, this);
  }

  update(time, delta) {
    if (!this.isReady()) {
      return;
    }

    this.tickClock(delta);
    this.panCamera(delta);
  }

  isReady() {
    return this.cameraController !== null;
  }

  tickClock(delta) {
    this.clock.tick(delta);
  }

  panCamera(delta) {
    if (this.clock.isPaused()) {
      return;
    }

    const velocity = this.getPanVelocity(delta);
    this.cameraController.panBy(velocity.x, velocity.y);
  }

  getPanVelocity(delta) {
    const direction = this.getArrowDirection();
    const distance = (gameConfig.camera.panSpeedPxPerSecond * delta) / MS_PER_SECOND;

    return { x: direction.x * distance, y: direction.y * distance };
  }

  getArrowDirection() {
    if (!this.cursors) {
      return ZERO_VELOCITY;
    }

    return {
      x: this.axisValue(this.cursors.right, this.cursors.left),
      y: this.axisValue(this.cursors.down, this.cursors.up),
    };
  }

  axisValue(positive, negative) {
    return Number(positive.isDown) - Number(negative.isDown);
  }

  handlePointerDown(pointer) {
    const worldPoint = this.toWorldPoint(pointer);
    const deposit = this.map.getDepositAt(worldPoint.getX(), worldPoint.getY());

    this.selectDeposit(deposit);
  }

  /**
   * Phaser gives the pointer in screen space, so it must be converted through
   * the camera before it can be mapped onto map cells.
   */
  toWorldPoint(pointer) {
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const cell = this.map.pixelsToCell(world.x, world.y);

    return new Point(cell.getX(), cell.getY());
  }

  selectDeposit(deposit) {
    this.selection = deposit;

    this.highlightSelection(deposit);
    this.notifySelection();
  }

  highlightSelection(deposit) {
    if (!deposit) {
      this.renderer.clearSelection();
      return;
    }

    this.renderer.select(deposit);
  }

  setSelectionChangeHandler(handler) {
    this.selectionChangeHandler = handler;
  }

  getSelectionInfo() {
    if (!this.selection) {
      return null;
    }

    return this.selection.getInfo();
  }

  notifySelection() {
    if (!this.selectionChangeHandler) {
      return;
    }

    this.selectionChangeHandler(this.getSelectionInfo());
  }

  setSimulationChangeHandler(handler) {
    this.simulationChangeHandler = handler;
  }

  getSimulationInfo() {
    return { paused: this.clock.isPaused(), speed: this.clock.getSpeed() };
  }

  notifySimulation() {
    if (!this.simulationChangeHandler) {
      return;
    }

    this.simulationChangeHandler(this.getSimulationInfo());
  }

  handleKeyDown(event) {
    if (event.key === PAUSE_KEY) {
      this.togglePause();
      return;
    }

    this.applySpeedKey(event.key);
  }

  applySpeedKey(key) {
    if (!SPEED_KEYS.includes(key)) {
      return;
    }

    this.setSpeed(Number(key));
  }

  togglePause() {
    if (this.clock.isPaused()) {
      this.clock.resume();
      this.notifySimulation();
      return;
    }

    this.clock.pause();
    this.notifySimulation();
  }

  setSpeed(speed) {
    if (!this.clock.isAllowedSpeed(speed)) {
      return;
    }

    this.clock.setSpeed(speed);
    this.notifySimulation();
  }

  handleWheel(pointer, objects, deltaX, deltaY) {
    if (deltaY === 0) {
      return;
    }

    this.applyZoom(deltaY);
  }

  applyZoom(deltaY) {
    if (deltaY < 0) {
      this.cameraController.zoomIn();
      return;
    }

    this.cameraController.zoomOut();
  }

  handleShutdown() {
    this.selection = null;
    this.selectionChangeHandler = null;
    this.simulationChangeHandler = null;
    this.cursors = null;
    this.clearSelectionHighlight();
  }

  clearSelectionHighlight() {
    if (!this.renderer) {
      return;
    }

    this.renderer.clearSelection();
  }
}
