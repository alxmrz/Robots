import gameConfig from "@app/config/gameConfig";

export default class GameClock {
  speed: number;

  paused: boolean;

  time: number;

  constructor() {
    this.speed = gameConfig.clock.defaultSpeed;
    this.paused = false;
    this.time = 0;
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
  }

  setSpeed(speed: number): void {
    if (this.isAllowedSpeed(speed)) {
      this.speed = speed;
    }
  }

  tick(deltaMs: number): number {
    if (!this.isTickable(deltaMs)) {
      return 0;
    }

    const elapsed = this.scale(deltaMs);
    this.time += elapsed;
    return elapsed;
  }

  getTime(): number {
    return this.time;
  }

  getSpeed(): number {
    return this.speed;
  }

  isPaused(): boolean {
    return this.paused;
  }

  isAllowedSpeed(speed: number): boolean {
    return gameConfig.clock.speeds.includes(speed);
  }

  isTickable(deltaMs: number): boolean {
    return !this.paused && this.speed > 0 && deltaMs > 0;
  }

  scale(deltaMs: number): number {
    return deltaMs * this.speed;
  }
}
