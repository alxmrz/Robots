import gameConfig from "@app/config/gameConfig";

export default class CameraController {
  constructor(camera) {
    this.camera = camera;
  }

  setBounds(widthPx, heightPx) {
    this.camera.setBounds(0, 0, widthPx, heightPx);
  }

  zoomIn() {
    this.setZoom(this.camera.zoom + gameConfig.camera.zoomStep);
  }

  zoomOut() {
    this.setZoom(this.camera.zoom - gameConfig.camera.zoomStep);
  }

  setZoom(zoom) {
    this.camera.setZoom(this.clamp(zoom));
  }

  clamp(zoom) {
    return Math.min(gameConfig.camera.maxZoom, Math.max(gameConfig.camera.minZoom, zoom));
  }

  panBy(dx, dy) {
    this.camera.scrollX += dx;
    this.camera.scrollY += dy;
  }
}
