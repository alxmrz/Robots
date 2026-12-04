const UINT32_SIZE = 2 ** 32;

export default class Random {
  constructor(seed) {
    this.state = Random.normalizeSeed(seed);
  }

  nextFloat() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;

    let value = this.state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);

    return ((value ^ (value >>> 14)) >>> 0) / UINT32_SIZE;
  }

  nextInt(min, max) {
    if (min === max) {
      return min;
    }

    return min + Math.floor(this.nextFloat() * (max - min + 1));
  }

  static normalizeSeed(seed) {
    return seed >>> 0;
  }
}
