import gameConfig from "@app/config/gameConfig";

export default class GameClock {
  private speed: number;

  private paused: boolean;

  private time: number;

  public constructor() {
    this.speed = gameConfig.clock.defaultSpeed;
    this.paused = false;
    this.time = 0;
  }

  public pause(): void {
    this.paused = true;
  }

  public resume(): void {
    this.paused = false;
  }

  public setSpeed(speed: number): void {
    if (this.isAllowedSpeed(speed)) {
      this.speed = speed;
    }
  }

  public tick(deltaMs: number): number {
    if (!this.isTickable(deltaMs)) {
      return 0;
    }

    const elapsed = this.scale(deltaMs);
    this.time += elapsed;
    return elapsed;
  }

  public getTime(): number {
    return this.time;
  }

  public getSpeed(): number {
    return this.speed;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public isAllowedSpeed(speed: number): boolean {
    return gameConfig.clock.speeds.includes(speed);
  }

  private isTickable(deltaMs: number): boolean {
    return !this.paused && this.hasSpeed(deltaMs);
  }

  private hasSpeed(deltaMs: number): boolean {
    return this.speed > 0 && deltaMs > 0;
  }

  private scale(deltaMs: number): number {
    return deltaMs * this.speed;
  }
}
