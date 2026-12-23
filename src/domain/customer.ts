import type { Nickname } from "./nickname.js";
import type { PhoneNumber } from "./phone_number.js";

export interface CustomerProps {
  readonly id: string;
  readonly nickname: Nickname;
  readonly phone: PhoneNumber;
  // Número del bot desde el que la asistente se presentó (null: aún no se presentó).
  readonly introducedLine: PhoneNumber | null;
}

/**
 * Cliente de un comercio. La presentación de la asistente depende del número del bot: si el número
 * cambia (p. ej. por un baneo), desde el nuevo hay que presentarse otra vez.
 */
export class Customer {
  readonly id: string;
  readonly nickname: Nickname;
  readonly phone: PhoneNumber;
  private line: PhoneNumber | null;

  constructor(props: CustomerProps) {
    this.id = props.id;
    this.nickname = props.nickname;
    this.phone = props.phone;
    this.line = props.introducedLine;
  }

  get introducedLine(): PhoneNumber | null {
    return this.line;
  }

  wasIntroducedOn(line: PhoneNumber): boolean {
    return this.line?.equals(line) ?? false;
  }

  markIntroducedOn(line: PhoneNumber): void {
    this.line = line;
  }
}
