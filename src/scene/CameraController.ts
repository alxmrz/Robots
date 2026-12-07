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
  private camera: CameraPort;

  public constructor(camera: CameraPort) {
    this.camera = camera;
  }

  public setBounds(widthPx: number, heightPx: number): void {
    this.camera.setBounds(0, 0, widthPx, heightPx);
  }

  public zoomIn(): void {
    this.setZoom(this.camera.zoom + gameConfig.camera.zoomStep);
  }

  public zoomOut(): void {
    this.setZoom(this.camera.zoom - gameConfig.camera.zoomStep);
  }

  private setZoom(zoom: number): void {
    this.camera.setZoom(this.clamp(zoom));
  }

  private clamp(zoom: number): number {
    return Math.min(gameConfig.camera.maxZoom, Math.max(gameConfig.camera.minZoom, zoom));
  }

  public panBy(dx: number, dy: number): void {
    this.camera.scrollX += dx;
    this.camera.scrollY += dy;
  }

  public centerOn(x: number, y: number): void {
    this.camera.scrollX = x - this.camera.width / 2;
    this.camera.scrollY = y - this.camera.height / 2;
  }
}
