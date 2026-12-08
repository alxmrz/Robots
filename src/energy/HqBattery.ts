import gameConfig from "@app/config/gameConfig";

const MS_PER_SECOND = 1000;
const ZERO = 0;

/**
 * Батарея штаба: буфер заряда с ограниченной скоростью приёма и отдачи.
 *
 * Заряд не превышает ёмкость и не опускается ниже нуля; скорость задаётся
 * в единицах мощности за игровую секунду и масштабируется игровым временем.
 */
export default class HqBattery {
  private chargeValue: number;

  private capacityValue: number;

  public constructor(
    capacity?: number,
    start?: number
  ) {
    this.capacityValue = this.valueOr(capacity, gameConfig.energy.hqBatteryCapacity);
    this.chargeValue = this.initialCharge(start);
  }

  private valueOr(value: number | undefined, fallback: number): number {
    return value ?? fallback;
  }

  private initialCharge(start: number | undefined): number {
    return this.clamp(this.valueOr(start, gameConfig.energy.hqBatteryStart));
  }

  private clamp(value: number): number {
    return Math.min(Math.max(value, ZERO), this.capacityValue);
  }

  public charge(amount: number, rate: number, elapsedMs: number): number {
    const accepted = Math.min(amount, this.limit(rate, elapsedMs), this.free());

    this.chargeValue += accepted;

    return accepted;
  }

  public discharge(amount: number, rate: number, elapsedMs: number): number {
    const delivered = Math.min(amount, this.limit(rate, elapsedMs), this.chargeValue);

    this.chargeValue -= delivered;

    return delivered;
  }

  private limit(rate: number, elapsedMs: number): number {
    return (rate * elapsedMs) / MS_PER_SECOND;
  }

  private free(): number {
    return this.capacityValue - this.chargeValue;
  }

  public getCharge(): number {
    return this.chargeValue;
  }

  public getCapacity(): number {
    return this.capacityValue;
  }
}
