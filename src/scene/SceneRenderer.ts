import gameConfig from "@app/config/gameConfig";
import depositVisual from "@app/scene/depositVisual";
import Point from "@app/core/Point";
import type Deposit from "@app/world/Deposit";
import type WorldMap from "@app/world/WorldMap";
import type Building from "@app/buildings/Building";
import type Unit from "@app/units/Unit";
import type GameWorld from "@app/core/GameWorld";
import type { PathTrace } from "@app/core/GameWorld";

const DIAMOND_VERTICES = 4;
const TRIANGLE_VERTICES = 3;
const MIN_POLYGON_VERTICES = 3;
const START_ANGLE = -Math.PI / 2;
const LABEL_ORIGIN = 0.5;
const UNIT_LABEL_OFFSET = 16;

const UNIT_STATE_LABELS: Partial<Record<string, string>> = {
  loading: "погрузка",
  unloading: "выгрузка",
};

export interface DepositShape {
  setStrokeStyle(width: number, color: number): DepositShape;
  setOrigin(x: number, y: number): DepositShape;
  setPosition?(x: number, y: number): DepositShape;
}

export interface TextLike {
  setText(text: string): TextLike;
  setOrigin(x: number, y: number): TextLike;
  setPosition?(x: number, y: number): TextLike;
}

export interface ShapeFactories {
  circle(x: number, y: number, radius: number, color: number): DepositShape;
  rectangle(x: number, y: number, width: number, height: number, color: number): DepositShape;
  polygon(x: number, y: number, points: { x: number; y: number }[], color: number): DepositShape;
  text(x: number, y: number, text: string): TextLike;
  graphics(): GraphicsLike;
}

export interface GraphicsLike {
  lineStyle(width: number, color: number): GraphicsLike;
  beginPath(): GraphicsLike;
  moveTo(x: number, y: number): GraphicsLike;
  lineTo(x: number, y: number): GraphicsLike;
  strokePath(): GraphicsLike;
  destroy(): void;
}

export interface GridLike {
  setOrigin(x: number, y: number): GridLike;
  setStrokeStyle(width: number, color: number): GridLike;
  setCellPadding(padding: number): GridLike;
}

export interface SceneLike {
  add: ShapeFactories & {
    grid(
      x: number,
      y: number,
      width: number,
      height: number,
      cellWidth: number,
      cellHeight: number
    ): GridLike;
  };
}

export type Drawer = (point: Point, color: number) => DepositShape;

interface BuildingObjects {
  shape: DepositShape;
  label: TextLike;
}

interface UnitObjects {
  shape: DepositShape;
  label: TextLike | null;
}

const SHAPE_DRAWERS = new Map<string, string>([
  ["circle", "drawCircle"],
  ["square", "drawSquare"],
  ["diamond", "drawDiamond"],
  ["triangle", "drawTriangle"],
]);

export default class SceneRenderer {
  scene: SceneLike;

  map: WorldMap;

  shapes: Map<Deposit, DepositShape>;

  selected: Deposit | null;

  buildings: Map<Building, BuildingObjects>;

  units: Map<Unit, UnitObjects>;

  selectedBuilding: Building | null;

  selectedUnit: Unit | null;

  pathGraphics: GraphicsLike | null;

  constructor(scene: SceneLike, map: WorldMap) {
    this.scene = scene;
    this.map = map;
    this.shapes = new Map<Deposit, DepositShape>();
    this.buildings = new Map<Building, BuildingObjects>();
    this.units = new Map<Unit, UnitObjects>();
    this.selected = null;
    this.selectedBuilding = null;
    this.selectedUnit = null;
    this.pathGraphics = null;
  }

  getShape(deposit: Deposit): DepositShape | undefined {
    return this.shapes.get(deposit);
  }

  getSelected(): Deposit | null {
    return this.selected;
  }

  getSelectedBuilding(): Building | null {
    return this.selectedBuilding;
  }

  getSelectedUnit(): Unit | null {
    return this.selectedUnit;
  }

  getBuildingShape(building: Building): DepositShape | undefined {
    return this.buildings.get(building)?.shape;
  }

  getBuildingLabel(building: Building): TextLike | undefined {
    return this.buildings.get(building)?.label;
  }

  getUnitShape(unit: Unit): DepositShape | undefined {
    return this.units.get(unit)?.shape;
  }

  getUnitLabel(unit: Unit): TextLike | undefined {
    return this.units.get(unit)?.label ?? undefined;
  }

  render(world?: GameWorld): void {
    this.drawGrid();
    this.map.getDeposits().forEach((deposit) => this.drawDeposit(deposit));
    this.renderWorld(world);
  }

  renderWorld(world?: GameWorld): void {
    if (!world) {
      return;
    }

    world.getBuildings().forEach((building) => this.drawBuilding(building));
    world.getUnits().forEach((unit) => this.drawUnit(unit));
  }

  select(deposit: Deposit): void {
    this.clearSelection();
    this.selected = deposit;

    const shape = this.getShape(deposit);
    if (!shape) {
      return;
    }

    shape.setStrokeStyle(...selectionStroke());
  }

  selectBuilding(building: Building): void {
    this.clearSelection();
    this.selectedBuilding = building;

    const shape = this.getBuildingShape(building);
    if (!shape) {
      return;
    }

    shape.setStrokeStyle(...selectionStroke());
  }

  selectUnit(unit: Unit): void {
    this.clearSelection();
    this.selectedUnit = unit;

    const shape = this.getUnitShape(unit);
    if (!shape) {
      return;
    }

    shape.setStrokeStyle(...selectionStroke());
  }

  clearSelection(): void {
    this.clearDepositSelection();
    this.clearBuildingSelection();
    this.clearUnitSelection();
  }

  clearDepositSelection(): void {
    if (!this.selected) {
      return;
    }

    const shape = this.getShape(this.selected);
    if (shape) {
      shape.setStrokeStyle(...depositStroke());
    }

    this.selected = null;
  }

  clearBuildingSelection(): void {
    if (!this.selectedBuilding) {
      return;
    }

    const shape = this.getBuildingShape(this.selectedBuilding);
    if (shape) {
      shape.setStrokeStyle(...buildingStroke());
    }

    this.selectedBuilding = null;
  }

  clearUnitSelection(): void {
    if (!this.selectedUnit) {
      return;
    }

    const shape = this.getUnitShape(this.selectedUnit);
    if (shape) {
      shape.setStrokeStyle(...buildingStroke());
    }

    this.selectedUnit = null;
  }

  drawGrid(): void {
    const grid = gameConfig.scene.grid;

    this.scene.add
      .grid(
        0,
        0,
        this.map.getWidthPx(),
        this.map.getHeightPx(),
        gameConfig.world.tileSizePx,
        gameConfig.world.tileSizePx
      )
      .setOrigin(0, 0)
      .setStrokeStyle(grid.strokeWidth, grid.strokeColor)
      .setCellPadding(0);
  }

  drawDeposit(deposit: Deposit): void {
    const point = this.depositPoint(deposit);
    const visual = depositVisual(deposit.getResourceType());

    this.shapes.set(deposit, this.createShape(visual.shape, point, visual.color));
  }

  drawBuilding(building: Building): void {
    if (this.buildings.has(building)) {
      return;
    }

    const config = gameConfig.scene.buildings;
    const bounds = this.buildingPixels(building);
    const shape = this.scene.add
      .rectangle(bounds.x, bounds.y, bounds.width, bounds.height, buildingColor(building))
      .setOrigin(0, 0)
      .setStrokeStyle(config.strokeWidth, config.strokeColor);
    const label = this.drawBuildingLabel(building, bounds);

    this.buildings.set(building, { shape, label });
  }

  drawBuildingLabel(building: Building, bounds: PixelRect): TextLike {
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;

    return this.scene.add
      .text(x, y, buildingLabel(building))
      .setOrigin(LABEL_ORIGIN, LABEL_ORIGIN);
  }

  drawUnit(unit: Unit): void {
    if (this.units.has(unit)) {
      return;
    }

    const point = unit.getPixelPosition();
    const radius = gameConfig.scene.units.radius;
    const shape = this.scene.add
      .circle(point.getX(), point.getY(), radius, unitColor(unit))
      .setStrokeStyle(gameConfig.scene.buildings.strokeWidth, gameConfig.scene.buildings.strokeColor);

    this.units.set(unit, { shape, label: this.drawUnitLabel(unit, point, radius) });
  }

  drawUnitLabel(unit: Unit, point: Point, radius: number): TextLike | null {
    const text = unitLabel(unit);

    if (text === "") {
      return null;
    }

    const y = point.getY() - radius - UNIT_LABEL_OFFSET;

    return this.scene.add.text(point.getX(), y, text).setOrigin(LABEL_ORIGIN, LABEL_ORIGIN);
  }

  refresh(world: GameWorld): void {
    world.getBuildings().forEach((building) => this.updateBuilding(building));
    world.getUnits().forEach((unit) => this.updateUnit(unit));
    this.refreshPath(world);
  }

  refreshPath(world: GameWorld): void {
    const trace = world.getLastPath();

    if (!trace) {
      this.clearPath();
      return;
    }

    this.showPath(trace);
  }

  showPath(trace: PathTrace): void {
    this.clearPath();

    const graphics = this.scene.add.graphics();

    this.pathGraphics = graphics;
    this.drawPathSegments(graphics, trace);
  }

  drawPathSegments(graphics: GraphicsLike, trace: PathTrace): void {
    const config = gameConfig.scene.debug;

    graphics.lineStyle(config.strokeWidth, config.pathColor);
    this.drawPolyline(graphics, trace.cells, 0);

    this.drawRoadSegments(graphics, trace.cells, trace.roadFlags);
  }

  drawRoadSegments(graphics: GraphicsLike, cells: Point[], roadFlags: boolean[]): void {
    cells.forEach((cell, index) => {
      if (!roadFlags[index]) {
        return;
      }

      this.drawRoadSegment(graphics, cells, index);
    });
  }

  drawRoadSegment(graphics: GraphicsLike, cells: Point[], index: number): void {
    const config = gameConfig.scene.debug;
    const start = cells[index]!;
    const next = cells[index + 1];

    graphics.lineStyle(config.strokeWidth, config.roadColor);

    if (!next) {
      return;
    }

    this.strokeSegment(graphics, start, next);
  }

  drawPolyline(graphics: GraphicsLike, cells: Point[], from: number): void {
    cells.slice(from).forEach((cell, index) => {
      const next = cells[from + index + 1];

      if (next) {
        this.strokeSegment(graphics, cell, next);
      }
    });
  }

  strokeSegment(graphics: GraphicsLike, from: Point, to: Point): void {
    const start = this.map.cellToPixels(from.getX(), from.getY());
    const end = this.map.cellToPixels(to.getX(), to.getY());

    graphics.beginPath();
    graphics.moveTo(start.getX(), start.getY());
    graphics.lineTo(end.getX(), end.getY());
    graphics.strokePath();
  }

  clearPath(): void {
    if (!this.pathGraphics) {
      return;
    }

    this.pathGraphics.destroy();
    this.pathGraphics = null;
  }

  updateBuilding(building: Building): void {
    this.drawBuilding(building);

    this.getBuildingLabel(building)!.setText(buildingLabel(building));
  }

  updateUnit(unit: Unit): void {
    this.drawUnit(unit);

    const shape = this.getUnitShape(unit);
    this.moveUnitShape(shape, unit.getPixelPosition());
    this.updateUnitLabel(unit);
  }

  moveUnitShape(shape: DepositShape | undefined, point: Point): void {
    if (!shape?.setPosition) {
      return;
    }

    shape.setPosition(point.getX(), point.getY());
  }

  updateUnitLabel(unit: Unit): void {
    const label = this.getUnitLabel(unit);

    if (label) {
      label.setText(unitLabel(unit));
    }
  }

  buildingPixels(building: Building): PixelRect {
    const tileSize = gameConfig.world.tileSizePx;

    return {
      x: building.getX() * tileSize,
      y: building.getY() * tileSize,
      width: building.getWidth() * tileSize,
      height: building.getHeight() * tileSize,
    };
  }

  depositPoint(deposit: Deposit): Point {
    const cells = deposit.getCells();

    return this.map.cellToPixels(cells[0]!.getX(), cells[0]!.getY());
  }

  createShape(shapeName: string, point: Point, color: number): DepositShape {
    const method = SHAPE_DRAWERS.get(shapeName) ?? SHAPE_DRAWERS.get("circle")!;
    const drawer = this[method as keyof this] as unknown as Drawer;

    return drawer.call(this, point, color);
  }

  drawCircle(point: Point, color: number): DepositShape {
    return this.scene.add
      .circle(point.getX(), point.getY(), depositRadius(), color)
      .setStrokeStyle(...depositStroke());
  }

  drawSquare(point: Point, color: number): DepositShape {
    const size = depositRadius() * 2;

    return this.scene.add
      .rectangle(point.getX(), point.getY(), size, size, color)
      .setStrokeStyle(...depositStroke());
  }

  drawDiamond(point: Point, color: number): DepositShape {
    return this.drawPolygon(point, color, DIAMOND_VERTICES);
  }

  drawTriangle(point: Point, color: number): DepositShape {
    return this.drawPolygon(point, color, TRIANGLE_VERTICES);
  }

  /**
   * Draws a regular polygon from `sides` vertices inscribed in a `2r x 2r` box.
   *
   * The object is anchored by its top-left corner (`setOrigin(0, 0)`) and
   * offset by `-r`, so its display origin is `(0, 0)` and every vertex lands
   * exactly at `position + local point` — i.e. around `point` as the centre.
   *
   * TODO(phaser): drop the origin/`-r` workaround after upgrading past Phaser
   * 4.2.1. `StrokePathWebGL` skips a vertex when its *shifted* position equals
   * the *unshifted* previous one, and with the default centred origin one edge
   * of every polygon (a diamond, for instance) meets that condition, so the
   * stroke is drawn with a vertex missing. Reported in phaserjs/phaser#7361,
   * fixed on master by #7362, not yet released. With `displayOrigin = 0` the
   * broken comparison is harmless and the full outline is stroked.
   */
  drawPolygon(point: Point, color: number, sides: number): DepositShape {
    const radius = depositRadius();
    const points = polygonPoints(sides, radius);

    return this.scene.add
      .polygon(point.getX() - radius, point.getY() - radius, points, color)
      .setOrigin(0, 0)
      .setStrokeStyle(...depositStroke());
  }
}

interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function buildingLabel(building: Building): string {
  return `${building.getType()} ${building.getHp()}/${building.getMaxHp()}`;
}

function buildingColor(building: Building): number {
  const config = gameConfig.scene.buildings;

  return building.getType() === "road" ? config.roadColor : config.defaultColor;
}

function unitColor(unit: Unit): number {
  return unit.getType() === "truck"
    ? gameConfig.scene.units.truckColor
    : gameConfig.scene.units.builderColor;
}

function unitLabel(unit: Unit): string {
  return UNIT_STATE_LABELS[unit.getInfo().state ?? ""] ?? "";
}

function depositRadius(): number {
  return (gameConfig.world.tileSizePx * gameConfig.scene.deposit.sizeRatio) / 2;
}

function depositStroke(): [number, number] {
  const config = gameConfig.scene.deposit;

  return [config.strokeWidth, config.strokeColor];
}

function buildingStroke(): [number, number] {
  const config = gameConfig.scene.buildings;

  return [config.strokeWidth, config.strokeColor];
}

function selectionStroke(): [number, number] {
  const config = gameConfig.scene.deposit;

  return [config.selectionStrokeWidth, config.selectionColor];
}

/**
 * Builds the local vertices of a regular polygon inscribed in a `2r x 2r` box.
 * `sides` is clamped to at least 3: Phaser's Polygon throws on an empty point
 * list and draws nothing for one or two vertices.
 */
function polygonPoints(sides: number, radius: number): { x: number; y: number }[] {
  const vertices = Math.max(sides, MIN_POLYGON_VERTICES);

  return Array.from({ length: vertices }, (unused, index) => {
    const angle = START_ANGLE + (index * 2 * Math.PI) / vertices;

    return {
      x: radius + Math.cos(angle) * radius,
      y: radius + Math.sin(angle) * radius,
    };
  });
}
