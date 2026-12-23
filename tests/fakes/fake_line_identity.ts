import type { LineIdentity } from "../../src/application/ports/line_identity.js";
import { PhoneNumber } from "../../src/domain/phone_number.js";

/** Línea falsa: el número del bot se puede cambiar en la prueba (simula un baneo y un número nuevo). */
export class FakeLineIdentity implements LineIdentity {
  private line: PhoneNumber;

  constructor(digits = "584120000000") {
    this.line = PhoneNumber.fromInternational(digits);
  }

  current(): PhoneNumber {
    return this.line;
  }

  switchTo(digits: string): void {
    this.line = PhoneNumber.fromInternational(digits);
  }
}
