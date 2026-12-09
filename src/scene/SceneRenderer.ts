import gameConfig from "@app/config/gameConfig";
import Point from "@app/core/Point";
import depositVisual from "@app/scene/depositVisual";
import type Deposit from "@app/world/Deposit";
import type WorldMap from "@app/world/WorldMap";
import type Building from "@app/buildings/Building";
import type Unit from "@app/units/Unit";
import type GameWorld from "@app/core/GameWorld";
import type { PathTrace } from "@app/core/GameWorld";
import type { PowerLinkInfo } from "@app/energy/PowerInfo";

const DIAMOND_VERTICES = 4;
const TRIANGLE_VERTICES = 3;
const MIN_POLYGON_VERTICES = 3;
const START_ANGLE = -Math.PI / 2;
const LABEL_ORIGIN = 0.5;
const UNIT_LABEL_OFFSET = 16;
const ZONE_CIRCLE_STEPS = 48;

const UNIT_STATE_LABELS: Partial<Record<string, string>> = {
  loading: "погрузка",
  unloading: "выгрузка",
};

export interface DepositShape {
  setStrokeStyle(width: number, color: number): DepositShape;
  setOrigin(x: number, y: number): DepositShape;
  setPosition?(x: number, y: number): DepositShape;
  destroy?(): void;
}

export interface TextLike {
  text: string;
  setText(text: string): TextLike;
  setOrigin(x: number, y: number): TextLike;
  setPosition?(x: number, y: number): TextLike;
  destroy?(): void;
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

export interface PowerZone {
  cell: Point;
  radius: number;
}

export interface PowerZoneSource {
  getLineZones(): PowerZone[];
  getPowerLinks(): PowerLinkInfo[];
}

export interface GridLike {
  setOrigin(x: number, y: number): GridLike;
  setStrokeStyle(width: number, color: number): GridLike;
  setCellPadding(padding: number): GridLike;
  destroy(): void;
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

const DEFAULT_SHAPE = "drawCircle";

const SHAPE_DRAWERS = new Map<string, string>([
  ["circle", "drawCircle"],
  ["square", "drawSquare"],
  ["diamond", "drawDiamond"],
  ["triangle", "drawTriangle"],
]);

export default class SceneRenderer {
  private scene: SceneLike;

  private map: WorldMap;

  private shapes: Map<Deposit, DepositShape>;

  private depositLabels: Map<Deposit, TextLike>;

  private grid: GridLike | null;

  private selected: Deposit | null;

  private buildings: Map<Building, BuildingObjects>;

  private units: Map<Unit, UnitObjects>;

  private selectedBuilding: Building | null;

  private selectedUnit: Unit | null;

  public pathGraphics: GraphicsLike | null;

  private zoneGraphics: GraphicsLike[];

  private targetGraphics: GraphicsLike[];

  private highlightGraphics: GraphicsLike | null;

  private debugEnabled: boolean;

  public constructor(scene: SceneLike, map: WorldMap) {
    this.scene = scene;
    this.map = map;
    this.shapes = new Map<Deposit, DepositShape>();
    this.depositLabels = new Map<Deposit, TextLike>();
    this.grid = null;
    this.buildings = new Map<Building, BuildingObjects>();
    this.units = new Map<Unit, UnitObjects>();
    this.selected = null;
    this.selectedBuilding = null;
    this.selectedUnit = null;
    this.pathGraphics = null;
    this.zoneGraphics = [];
    this.targetGraphics = [];
    this.highlightGraphics = null;
    this.debugEnabled = gameConfig.scene.debug.layerDefault;
  }

  public getShape(deposit: Deposit): DepositShape | undefined {
    return this.shapes.get(deposit);
  }

  public getSelected(): Deposit | null {
    return this.selected;
  }

  public getSelectedBuilding(): Building | null {
    return this.selectedBuilding;
  }

  public getSelectedUnit(): Unit | null {
    return this.selectedUnit;
  }

  public getBuildingShape(building: Building): DepositShape | undefined {
    return this.buildings.get(building)?.shape;
  }

  public getBuildingLabel(building: Building): TextLike | undefined {
    return this.buildings.get(building)?.label;
  }

  public getUnitShape(unit: Unit): DepositShape | undefined {
    return this.units.get(unit)?.shape;
  }

  public getUnitLabel(unit: Unit): TextLike | undefined {
    const objects = this.units.get(unit);

    return objects === undefined ? undefined : this.labelOrUndefined(objects.label);
  }

  private labelOrUndefined(label: TextLike | null): TextLike | undefined {
    return label ?? undefined;
  }

  public render(world?: GameWorld): void {
    this.drawGridIfEnabled();
    this.map.getDeposits().forEach((deposit) => this.drawDeposit(deposit));
    this.renderWorld(world);
  }

  private drawGridIfEnabled(): void {
    if (this.debugEnabled) {
      this.drawGrid();
    }
  }

  private renderWorld(world?: GameWorld): void {
    if (!world) {
      return;
    }

    this.syncDeposits(world.getDeposits());
    this.syncBuildings(world.getBuildings());
    this.syncUnits(world.getUnits());
  }

  public select(deposit: Deposit): void {
    this.clearSelection();
    this.selected = deposit;

    const shape = this.getShape(deposit);
    if (!shape) {
      return;
    }

    shape.setStrokeStyle(...selectionStroke());
  }

  public selectBuilding(building: Building): void {
    this.clearSelection();
    this.selectedBuilding = building;

    const shape = this.getBuildingShape(building);
    if (!shape) {
      return;
    }

    shape.setStrokeStyle(...selectionStroke());
  }

  public selectUnit(unit: Unit): void {
    this.clearSelection();
    this.selectedUnit = unit;

    const shape = this.getUnitShape(unit);
    if (!shape) {
      return;
    }

    shape.setStrokeStyle(...selectionStroke());
  }

  public clearSelection(): void {
    this.clearDepositSelection();
    this.clearBuildingSelection();
    this.clearUnitSelection();
  }

  private clearDepositSelection(): void {
    const selected = this.selected;

    this.restoreDepositStroke(selected);
    this.selected = null;
  }

  private restoreDepositStroke(selected: Deposit | null): void {
    const shape = selected ? this.getShape(selected) : null;

    this.applyStroke(shape, depositStroke());
  }

  private clearBuildingSelection(): void {
    const selected = this.selectedBuilding;

    this.restoreBuildingStroke(selected);
    this.selectedBuilding = null;
  }

  private restoreBuildingStroke(selected: Building | null): void {
    const shape = selected ? this.getBuildingShape(selected) : null;

    this.applyStroke(shape, buildingStroke());
  }

  private clearUnitSelection(): void {
    const selected = this.selectedUnit;

    this.restoreUnitStroke(selected);
    this.selectedUnit = null;
  }

  private restoreUnitStroke(selected: Unit | null): void {
    const shape = selected ? this.getUnitShape(selected) : null;

    this.applyStroke(shape, buildingStroke());
  }

  private applyStroke(shape: DepositShape | null | undefined, stroke: [number, number]): void {
    if (shape) {
      shape.setStrokeStyle(...stroke);
    }
  }

  private drawGrid(): void {
    const grid = gameConfig.scene.grid;

    this.grid = this.scene.add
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

  private drawDeposit(deposit: Deposit): void {
    const point = this.depositPoint(deposit);
    const visual = depositVisual(deposit.getResourceType());

    this.shapes.set(deposit, this.createShape(visual.shape, point, visual.color));
    this.depositLabels.set(deposit, this.drawDepositLabel(deposit, point));
  }

  private drawDepositLabel(deposit: Deposit, point: Point): TextLike {
    const y = point.getY() - gameConfig.scene.deposit.labelOffset;

    return this.scene.add
      .text(point.getX(), y, depositLabel(deposit))
      .setOrigin(LABEL_ORIGIN, LABEL_ORIGIN);
  }

  public updateDepositLabel(deposit: Deposit): void {
    const label = this.depositLabels.get(deposit);

    if (label) {
      this.setTextIfChanged(label, depositLabel(deposit));
    }
  }

  private setTextIfChanged(label: TextLike, text: string): void {
    if (label.text !== text) {
      label.setText(text);
    }
  }

  public drawBuilding(building: Building): void {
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

  private drawBuildingLabel(building: Building, bounds: PixelRect): TextLike {
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;

    return this.scene.add
      .text(x, y, buildingLabel(building))
      .setOrigin(LABEL_ORIGIN, LABEL_ORIGIN);
  }

  public drawUnit(unit: Unit): void {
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

  private drawUnitLabel(unit: Unit, point: Point, radius: number): TextLike | null {
    const text = unitLabel(unit);

    if (text === "") {
      return null;
    }

    const y = point.getY() - radius - UNIT_LABEL_OFFSET;

    return this.scene.add.text(point.getX(), y, text).setOrigin(LABEL_ORIGIN, LABEL_ORIGIN);
  }

  public refresh(world: GameWorld): void {
    this.syncDeposits(world.getDeposits());
    this.syncBuildings(world.getBuildings());
    this.syncUnits(world.getUnits());
    this.refreshDebugLayer(world);
    this.refreshMeteorTargets(world.getGodInfo().meteorTargets);
  }

  private refreshDebugLayer(world: GameWorld): void {
    if (this.debugEnabled) {
      this.refreshPath(world);
      this.refreshPowerZones(world);
      return;
    }

    this.clearDebug();
  }

  public setDebugEnabled(enabled: boolean): void {
    if (this.debugEnabled === enabled) {
      return;
    }

    this.debugEnabled = enabled;
    this.applyDebugLayer();
  }

  public isDebugEnabled(): boolean {
    return this.debugEnabled;
  }

  private applyDebugLayer(): void {
    if (this.debugEnabled) {
      this.drawGrid();
      return;
    }

    this.clearDebug();
  }

  private clearDebug(): void {
    this.clearGrid();
    this.clearPath();
    this.clearPowerZones();
  }

  private clearGrid(): void {
    if (this.grid === null) {
      return;
    }

    this.grid.destroy();
    this.grid = null;
  }

  /**
   * Дорисовывает месторождения, появившиеся в мире после старта сцены, и
   * обновляет подписи уже известных месторождений, потому что их остаток
   * меняется по мере добычи.
   */
  private syncDeposits(deposits: Deposit[]): void {
    deposits.forEach((deposit) => this.syncDeposit(deposit));
  }

  private syncDeposit(deposit: Deposit): void {
    if (this.shapes.has(deposit)) {
      this.updateDepositLabel(deposit);
      return;
    }

    this.drawDeposit(deposit);
  }

  /**
   * Приводит слой зданий к живому списку мира: рисует новые и удаляет
   * исчезнувшие, чтобы снесённое или разрушенное здание не оставалось на карте.
   */
  private syncBuildings(buildings: Building[]): void {
    this.removeMissingBuildings(buildings);
    buildings.forEach((building) => this.updateBuilding(building));
  }

  private removeMissingBuildings(buildings: Building[]): void {
    const alive = new Set(buildings);

    this.buildings.forEach((objects, building) =>
      this.removeBuildingIfMissing(building, objects, alive)
    );
  }

  private removeBuildingIfMissing(
    building: Building,
    objects: BuildingObjects,
    alive: Set<Building>
  ): void {
    if (!alive.has(building)) {
      this.destroyBuildingObjects(objects);
      this.buildings.delete(building);
    }
  }

  private destroyBuildingObjects(objects: BuildingObjects): void {
    this.destroyShape(objects.shape);
    this.destroyShape(objects.label);
  }

  /**
   * Приводит слой юнитов к живому списку мира: рисует новых, двигает живых и
   * удаляет погибших, чтобы уничтоженный юнит не оставался на карте.
   */
  private syncUnits(units: Unit[]): void {
    this.removeMissingUnits(units);
    units.forEach((unit) => this.updateUnit(unit));
  }

  private removeMissingUnits(units: Unit[]): void {
    const alive = new Set(units);

    this.units.forEach((objects, unit) => this.removeUnitIfMissing(unit, objects, alive));
  }

  private removeUnitIfMissing(
    unit: Unit,
    objects: UnitObjects,
    alive: Set<Unit>
  ): void {
    if (!alive.has(unit)) {
      this.destroyUnitObjects(objects);
      this.units.delete(unit);
    }
  }

  private destroyUnitObjects(objects: UnitObjects): void {
    this.destroyShape(objects.shape);
    this.destroyShape(objects.label);
  }

  private destroyShape(shape: DepositShape | TextLike | null): void {
    if (this.hasDestroy(shape)) {
      this.callDestroy(shape as DepositShape);
    }
  }

  private hasDestroy(shape: DepositShape | TextLike | null): boolean {
    return shape !== null && shape.destroy !== undefined;
  }

  private callDestroy(shape: DepositShape): void {
    shape.destroy?.();
  }

  /**
   * Перерисовывает мишени летящих метеоритов. Слой полностью заменяется,
   * поэтому после удара мишень исчезает на следующем тике.
   */
  public refreshMeteorTargets(targets: Point[]): void {
    this.clearMeteorTargets();
    targets.forEach((target) => this.targetGraphics.push(this.drawMeteorTarget(target)));
  }

  private drawMeteorTarget(target: Point): GraphicsLike {
    const graphics = this.scene.add.graphics();
    const center = this.map.cellToPixels(target.getX(), target.getY());
    const radius = gameConfig.god.meteorRadiusTiles * gameConfig.world.tileSizePx;

    graphics.lineStyle(
      gameConfig.scene.god.targetStrokeWidth,
      gameConfig.scene.god.targetColor
    );
    graphics.beginPath();
    graphics.moveTo(center.getX() + radius, center.getY());
    this.circlePoints(center, radius).forEach((point) =>
      graphics.lineTo(point.getX(), point.getY())
    );
    graphics.strokePath();

    return graphics;
  }

  private clearMeteorTargets(): void {
    this.targetGraphics.forEach((graphics) => graphics.destroy());
    this.targetGraphics = [];
  }

  /**
   * Подсвечивает область под указателем цветом допустимости: разрешённая
   * клетка рисуется одним цветом, запрещённая — другим. Для метеорита
   * подсвечивается граница радиуса поражения, для остальных инструментов —
   * сама клетка. Проверку допустимости делает домен.
   */
  public showGodHighlight(cell: Point, allowed: boolean, meteor = false): void {
    this.hideGodHighlight();

    const graphics = this.scene.add.graphics();
    const color = this.highlightColor(allowed);

    this.drawHighlight(graphics, cell, color, meteor);

    this.highlightGraphics = graphics;
  }

  private drawHighlight(
    graphics: GraphicsLike,
    cell: Point,
    color: number,
    meteor: boolean
  ): void {
    if (meteor) {
      this.drawMeteorHighlight(graphics, cell, color);
      return;
    }

    this.drawCellHighlight(graphics, cell, color);
  }

  private drawMeteorHighlight(graphics: GraphicsLike, cell: Point, color: number): void {
    const center = this.map.cellToPixels(cell.getX(), cell.getY());
    const radius = gameConfig.god.meteorRadiusTiles * gameConfig.world.tileSizePx;

    this.strokeCircle(graphics, center, radius, color);
  }

  private drawCellHighlight(graphics: GraphicsLike, cell: Point, color: number): void {
    const rect = this.cellRect(cell);

    graphics.lineStyle(gameConfig.scene.god.targetStrokeWidth, color);
    graphics.beginPath();
    graphics.moveTo(rect.x, rect.y);
    graphics.lineTo(rect.x + rect.width, rect.y);
    graphics.lineTo(rect.x + rect.width, rect.y + rect.height);
    graphics.lineTo(rect.x, rect.y + rect.height);
    graphics.lineTo(rect.x, rect.y);
    graphics.strokePath();
  }

  private strokeCircle(
    graphics: GraphicsLike,
    center: Point,
    radius: number,
    color: number
  ): void {
    graphics.lineStyle(gameConfig.scene.god.targetStrokeWidth, color);
    graphics.beginPath();
    graphics.moveTo(center.getX() + radius, center.getY());
    this.circlePoints(center, radius).forEach((point) =>
      graphics.lineTo(point.getX(), point.getY())
    );
    graphics.strokePath();
  }

  public hideGodHighlight(): void {
    if (!this.highlightGraphics) {
      return;
    }

    this.highlightGraphics.destroy();
    this.highlightGraphics = null;
  }

  private highlightColor(allowed: boolean): number {
    return allowed
      ? gameConfig.scene.god.allowedCellColor
      : gameConfig.scene.god.forbiddenCellColor;
  }

  private cellRect(cell: Point): PixelRect {
    const tileSize = gameConfig.world.tileSizePx;

    return {
      x: cell.getX() * tileSize,
      y: cell.getY() * tileSize,
      width: tileSize,
      height: tileSize,
    };
  }

  /**
   * Перерисовывает круги зоны действия активных ЛЭП и линии связей. Слой
   * заменяется целиком, поэтому разрушенная опора теряет подсветку и связи на
   * следующем тике.
   */
  public refreshPowerZones(world: PowerZoneSource): void {
    this.clearPowerZones();

    const zones = world.getLineZones().map((zone) => this.drawPowerZone(zone));
    const links = world.getPowerLinks().map((link) => this.drawPowerLink(link));

    this.zoneGraphics = [...zones, ...links];
  }

  private drawPowerZone(zone: PowerZone): GraphicsLike {
    const graphics = this.scene.add.graphics();
    const center = this.map.cellToPixels(zone.cell.getX(), zone.cell.getY());
    const radius = zone.radius * gameConfig.world.tileSizePx;

    graphics.lineStyle(
      gameConfig.scene.debug.strokeWidth,
      gameConfig.scene.debug.powerZoneColor
    );
    graphics.beginPath();
    graphics.moveTo(center.getX() + radius, center.getY());
    this.circlePoints(center, radius).forEach((point) =>
      graphics.lineTo(point.getX(), point.getY())
    );
    graphics.strokePath();

    return graphics;
  }

  private drawPowerLink(link: PowerLinkInfo): GraphicsLike {
    const graphics = this.scene.add.graphics();
    const first = this.map.cellToPixels(link.first.x, link.first.y);
    const second = this.map.cellToPixels(link.second.x, link.second.y);

    graphics.lineStyle(
      gameConfig.scene.debug.strokeWidth,
      gameConfig.scene.debug.powerZoneColor
    );
    graphics.beginPath();
    graphics.moveTo(first.getX(), first.getY());
    graphics.lineTo(second.getX(), second.getY());
    graphics.strokePath();

    return graphics;
  }

  private circlePoints(center: Point, radius: number): Point[] {
    const steps = ZONE_CIRCLE_STEPS;
    const points: Point[] = [];

    for (let index = 0; index <= steps; index += 1) {
      const angle = (index * 2 * Math.PI) / steps;

      points.push(
        new Point(center.getX() + Math.cos(angle) * radius, center.getY() + Math.sin(angle) * radius)
      );
    }

    return points;
  }

  private clearPowerZones(): void {
    this.zoneGraphics.forEach((graphics) => graphics.destroy());
    this.zoneGraphics = [];
  }

  public refreshPath(world: GameWorld): void {
    const trace = world.getLastPath();

    if (!trace) {
      this.clearPath();
      return;
    }

    this.showPath(trace);
  }

  public showPath(trace: PathTrace): void {
    this.clearPath();

    const graphics = this.scene.add.graphics();

    this.pathGraphics = graphics;
    this.drawPathSegments(graphics, trace);
  }

  private drawPathSegments(graphics: GraphicsLike, trace: PathTrace): void {
    const config = gameConfig.scene.debug;

    graphics.lineStyle(config.strokeWidth, config.pathColor);
    this.drawPolyline(graphics, trace.cells, 0);

    this.drawRoadSegments(graphics, trace.cells, trace.roadFlags);
  }

  private drawRoadSegments(graphics: GraphicsLike, cells: Point[], roadFlags: boolean[]): void {
    cells.forEach((cell, index) => {
      if (!roadFlags[index]) {
        return;
      }

      this.drawRoadSegment(graphics, cells, index);
    });
  }

  private drawRoadSegment(graphics: GraphicsLike, cells: Point[], index: number): void {
    const start = cells[index];
    const next = cells[index + 1];

    graphics.lineStyle(gameConfig.scene.debug.strokeWidth, gameConfig.scene.debug.roadColor);

    this.strokeIfPresent(graphics, start, next);
  }

  private strokeIfPresent(graphics: GraphicsLike, start: Point | undefined, next: Point | undefined): void {
    if (this.hasPair(start, next)) {
      this.strokeSegment(graphics, start as Point, next as Point);
    }
  }

  private hasPair(start: Point | undefined, next: Point | undefined): boolean {
    return start !== undefined && next !== undefined;
  }

  private drawPolyline(graphics: GraphicsLike, cells: Point[], from: number): void {
    cells.slice(from).forEach((cell, index) => {
      const next = cells[from + index + 1];

      if (next) {
        this.strokeSegment(graphics, cell, next);
      }
    });
  }

  private strokeSegment(graphics: GraphicsLike, from: Point, to: Point): void {
    const start = this.map.cellToPixels(from.getX(), from.getY());
    const end = this.map.cellToPixels(to.getX(), to.getY());

    graphics.beginPath();
    graphics.moveTo(start.getX(), start.getY());
    graphics.lineTo(end.getX(), end.getY());
    graphics.strokePath();
  }

  private clearPath(): void {
    if (!this.pathGraphics) {
      return;
    }

    this.pathGraphics.destroy();
    this.pathGraphics = null;
  }

  private updateBuilding(building: Building): void {
    this.drawBuilding(building);

    this.getBuildingLabel(building)?.setText(buildingLabel(building));
  }

  public updateUnit(unit: Unit): void {
    this.drawUnit(unit);

    const shape = this.getUnitShape(unit) as DepositShape;
    this.moveUnitShape(shape, unit.getPixelPosition());
    this.updateUnitLabel(unit);
  }

  private moveUnitShape(shape: DepositShape, point: Point): void {
    this.positionShape(shape, point);
  }

  private positionShape(shape: DepositShape, point: Point): void {
    if (shape.setPosition) {
      shape.setPosition(point.getX(), point.getY());
    }
  }

  private updateUnitLabel(unit: Unit): void {
    const label = this.getUnitLabel(unit);

    if (label) {
      label.setText(unitLabel(unit));
    }
  }

  private buildingPixels(building: Building): PixelRect {
    const tileSize = gameConfig.world.tileSizePx;

    return {
      x: building.getX() * tileSize,
      y: building.getY() * tileSize,
      width: building.getWidth() * tileSize,
      height: building.getHeight() * tileSize,
    };
  }

  private depositPoint(deposit: Deposit): Point {
    const first = deposit.getCells()[0] as Point;

    return this.map.cellToPixels(first.getX(), first.getY());
  }

  public createShape(shapeName: string, point: Point, color: number): DepositShape {
    const method = SHAPE_DRAWERS.get(shapeName) ?? DEFAULT_SHAPE;

    return this.runDrawer(method, point, color);
  }

  private runDrawer(method: string, point: Point, color: number): DepositShape {
    const drawer = this[method as keyof this] as unknown as Drawer;

    return drawer.call(this, point, color);
  }

  private drawCircle(point: Point, color: number): DepositShape {
    return this.scene.add
      .circle(point.getX(), point.getY(), depositRadius(), color)
      .setStrokeStyle(...depositStroke());
  }

  private drawSquare(point: Point, color: number): DepositShape {
    const size = depositRadius() * 2;

    return this.scene.add
      .rectangle(point.getX(), point.getY(), size, size, color)
      .setStrokeStyle(...depositStroke());
  }

  private drawDiamond(point: Point, color: number): DepositShape {
    return this.drawPolygon(point, color, DIAMOND_VERTICES);
  }

  private drawTriangle(point: Point, color: number): DepositShape {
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
  public drawPolygon(point: Point, color: number, sides: number): DepositShape {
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
  return building.getType();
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
  return UNIT_STATE_LABELS[labelState(unit)] ?? "";
}

function labelState(unit: Unit): string {
  return unit.getInfo().state ?? "";
}

function depositRadius(): number {
  return (gameConfig.world.tileSizePx * gameConfig.scene.deposit.sizeRatio) / 2;
}

function depositLabel(deposit: Deposit): string {
  return `${deposit.getResourceType()}: ${deposit.getAmount()}`;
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
