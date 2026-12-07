import gameConfig from "@app/config/gameConfig";

export interface CameraPort {
  zoom: number;
  scrollX: number;
  scrollY: number;
  width: number;
  height: number;
  setBounds(x: number, y: number, width: number, height: number): unknown;
  setZoom(zoom: number): unknown;
}

export default class CameraController {
  camera: CameraPort;

  constructor(camera: CameraPort) {
    this.camera = camera;
  }

  setBounds(widthPx: number, heightPx: number): void {
    this.camera.setBounds(0, 0, widthPx, heightPx);
  }

  zoomIn(): void {
    this.setZoom(this.camera.zoom + gameConfig.camera.zoomStep);
  }

  zoomOut(): void {
    this.setZoom(this.camera.zoom - gameConfig.camera.zoomStep);
  }

  setZoom(zoom: number): void {
    this.camera.setZoom(this.clamp(zoom));
  }

  clamp(zoom: number): number {
    return Math.min(gameConfig.camera.maxZoom, Math.max(gameConfig.camera.minZoom, zoom));
  }

  panBy(dx: number, dy: number): void {
    this.camera.scrollX += dx;
    this.camera.scrollY += dy;
  }

  public centerOn(x: number, y: number): void {
    this.camera.scrollX = x - this.camera.width / 2;
    this.camera.scrollY = y - this.camera.height / 2;
  }
}
