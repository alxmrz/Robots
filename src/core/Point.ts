export default class Point {
  x: number;

  y: number;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  getX(): number {
    return this.x;
  }

  getY(): number {
    return this.y;
  }

  setX(x: number): void {
    this.x = x;
  }

  setY(y: number): void {
    this.y = y;
  }

  equals(other: unknown): boolean {
    if (!(other instanceof Point)) {
      return false;
    }

    return this.x === other.getX() && this.y === other.getY();
  }
}
