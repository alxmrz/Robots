export default class Point {
  private x: number;

  private y: number;

  public constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  public getX(): number {
    return this.x;
  }

  public getY(): number {
    return this.y;
  }

  public setX(x: number): void {
    this.x = x;
  }

  public setY(y: number): void {
    this.y = y;
  }

  public equals(other: unknown): boolean {
    return other instanceof Point && this.sameCoordinates(other);
  }

  private sameCoordinates(other: Point): boolean {
    return this.x === other.getX() && this.y === other.getY();
  }
}
