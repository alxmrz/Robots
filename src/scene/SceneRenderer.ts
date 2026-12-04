import gameConfig from "@app/config/gameConfig";
import depositVisual from "@app/scene/depositVisual";
import Point from "@app/core/Point";
import type Deposit from "@app/world/Deposit";
import type WorldMap from "@app/world/WorldMap";

const DIAMOND_VERTICES = 4;
const TRIANGLE_VERTICES = 3;
const MIN_POLYGON_VERTICES = 3;
const START_ANGLE = -Math.PI / 2;

export interface DepositShape {
  setStrokeStyle(width: number, color: number): DepositShape;
  setOrigin(x: number, y: number): DepositShape;
}

export interface ShapeFactories {
  circle(x: number, y: number, radius: number, color: number): DepositShape;
  rectangle(x: number, y: number, width: number, height: number, color: number): DepositShape;
  polygon(x: number, y: number, points: { x: number; y: number }[], color: number): DepositShape;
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

  constructor(scene: SceneLike, map: WorldMap) {
    this.scene = scene;
    this.map = map;
    this.shapes = new Map<Deposit, DepositShape>();
    this.selected = null;
  }

  getShape(deposit: Deposit): DepositShape | undefined {
    return this.shapes.get(deposit);
  }

  getSelected(): Deposit | null {
    return this.selected;
  }

  render(): void {
    this.drawGrid();
    this.map.getDeposits().forEach((deposit) => this.drawDeposit(deposit));
  }

  /**
   * Outlines the given deposit in the dedicated selection colour and resets
   * the previous one. The colour is reserved for selection only (see config).
   */
  select(deposit: Deposit): void {
    this.clearSelection();
    this.selected = deposit;

    const shape = this.getShape(deposit);
    if (!shape) {
      return;
    }

    const config = gameConfig.scene.deposit;
    shape.setStrokeStyle(config.selectionStrokeWidth, config.selectionColor);
  }

  clearSelection(): void {
    if (!this.selected) {
      return;
    }

    const shape = this.getShape(this.selected);
    if (shape) {
      shape.setStrokeStyle(...depositStroke());
    }

    this.selected = null;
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

function depositRadius(): number {
  return (gameConfig.world.tileSizePx * gameConfig.scene.deposit.sizeRatio) / 2;
}

function depositStroke(): [number, number] {
  const config = gameConfig.scene.deposit;

  return [config.strokeWidth, config.strokeColor];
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
