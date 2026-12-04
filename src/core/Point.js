export default class Point {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  getX() {
    return this.x;
  }

  getY() {
    return this.y;
  }

  setX(x) {
    this.x = x;
  }

  setY(y) {
    this.y = y;
  }

  equals(other) {
    if (!(other instanceof Point)) {
      return false;
    }

    return this.x === other.getX() && this.y === other.getY();
  }
}
