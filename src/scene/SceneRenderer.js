import gameConfig from "@app/config/gameConfig";
import depositVisual from "@app/scene/depositVisual";

const DIAMOND_VERTICES = 4;
const TRIANGLE_VERTICES = 3;
const MIN_POLYGON_VERTICES = 3;
const START_ANGLE = -Math.PI / 2;
const SHAPE_METHODS = {
  circle: "drawCircle",
  square: "drawSquare",
  diamond: "drawDiamond",
  triangle: "drawTriangle",
};

export default class SceneRenderer {
  constructor(scene, map) {
    this.scene = scene;
    this.map = map;
    this.shapes = new Map();
    this.selected = null;
  }

  getShape(deposit) {
    return this.shapes.get(deposit);
  }

  getSelected() {
    return this.selected;
  }

  render() {
    this.drawGrid();
    this.map.getDeposits().forEach((deposit) => this.drawDeposit(deposit));
  }

  /**
   * Outlines the given deposit in the dedicated selection colour and resets
   * the previous one. The colour is reserved for selection only (see config).
   */
  select(deposit) {
    this.clearSelection();
    this.selected = deposit;

    const shape = this.getShape(deposit);
    if (!shape) {
      return;
    }

    const config = gameConfig.scene.deposit;
    shape.setStrokeStyle(config.selectionStrokeWidth, config.selectionColor);
  }

  clearSelection() {
    if (!this.selected) {
      return;
    }

    const shape = this.getShape(this.selected);
    if (shape) {
      shape.setStrokeStyle(...depositStroke());
    }

    this.selected = null;
  }

  drawGrid() {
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

  drawDeposit(deposit) {
    const point = this.depositPoint(deposit);
    const visual = depositVisual(deposit.getResourceType());

    this.shapes.set(deposit, this.createShape(visual.shape, point, visual.color));
  }

  depositPoint(deposit) {
    return this.map.cellToPixels(
      deposit.getCells()[0].getX(),
      deposit.getCells()[0].getY()
    );
  }

  createShape(shapeName, point, color) {
    const method = Object.prototype.hasOwnProperty.call(SHAPE_METHODS, shapeName)
      ? SHAPE_METHODS[shapeName]
      : SHAPE_METHODS.circle;

    return this[method](point, color);
  }

  drawCircle(point, color) {
    return this.scene.add
      .circle(point.getX(), point.getY(), depositRadius(), color)
      .setStrokeStyle(...depositStroke());
  }

  drawSquare(point, color) {
    const size = depositRadius() * 2;

    return this.scene.add
      .rectangle(point.getX(), point.getY(), size, size, color)
      .setStrokeStyle(...depositStroke());
  }

  drawDiamond(point, color) {
    return this.drawPolygon(point, color, DIAMOND_VERTICES);
  }

  drawTriangle(point, color) {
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
  drawPolygon(point, color, sides) {
    const radius = depositRadius();
    const points = polygonPoints(sides, radius);

    return this.scene.add
      .polygon(point.getX() - radius, point.getY() - radius, points, color)
      .setOrigin(0, 0)
      .setStrokeStyle(...depositStroke());
  }
}

function depositRadius() {
  return (gameConfig.world.tileSizePx * gameConfig.scene.deposit.sizeRatio) / 2;
}

function depositStroke() {
  const config = gameConfig.scene.deposit;

  return [config.strokeWidth, config.strokeColor];
}

/**
 * Builds the local vertices of a regular polygon inscribed in a `2r x 2r` box.
 * `sides` is clamped to at least 3: Phaser's Polygon throws on an empty point
 * list and draws nothing for one or two vertices.
 */
function polygonPoints(sides, radius) {
  const vertices = Math.max(sides, MIN_POLYGON_VERTICES);

  return Array.from({ length: vertices }, (unused, index) => {
    const angle = START_ANGLE + (index * 2 * Math.PI) / vertices;

    return {
      x: radius + Math.cos(angle) * radius,
      y: radius + Math.sin(angle) * radius,
    };
  });
}
