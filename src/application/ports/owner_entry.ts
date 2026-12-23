import type { PhoneNumber } from "../../domain/phone_number.js";

/** Un teléfono autorizado para administrar el negocio, con su nombre si se configuró. */
export interface OwnerEntry {
  readonly phone: PhoneNumber;
  readonly name: string | null;
}
