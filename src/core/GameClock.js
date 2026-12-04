import gameConfig from "@app/config/gameConfig";

export default class GameClock {
  constructor() {
    this.speed = gameConfig.clock.defaultSpeed;
    this.paused = false;
    this.time = 0;
  }

  pause() {
    this.paused = true;
  }

  resume() {
    this.paused = false;
  }

  setSpeed(speed) {
    if (this.isAllowedSpeed(speed)) {
      this.speed = speed;
    }
  }

  tick(deltaMs) {
    if (!this.isTickable(deltaMs)) {
      return 0;
    }

    const elapsed = this.scale(deltaMs);
    this.time += elapsed;
    return elapsed;
  }

  getTime() {
    return this.time;
  }

  getSpeed() {
    return this.speed;
  }

  isPaused() {
    return this.paused;
  }

  isAllowedSpeed(speed) {
    return gameConfig.clock.speeds.includes(speed);
  }

  isTickable(deltaMs) {
    return !this.paused && this.speed > 0 && deltaMs > 0;
  }

  scale(deltaMs) {
    return deltaMs * this.speed;
  }
}
