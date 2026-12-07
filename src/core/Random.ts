const UINT32_SIZE = 2 ** 32;

export default class Random {
  private state: number;

  public constructor(seed: number) {
    this.state = Random.normalizeSeed(seed);
  }

  public nextFloat(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;

    let value = this.state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);

    return ((value ^ (value >>> 14)) >>> 0) / UINT32_SIZE;
  }

  public nextInt(min: number, max: number): number {
    if (min === max) {
      return min;
    }

    return min + Math.floor(this.nextFloat() * (max - min + 1));
  }

  private static normalizeSeed(seed: number): number {
    return seed >>> 0;
  }
}
