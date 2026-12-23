import type { PhoneNumber } from "../../domain/phone_number.js";

/** Sabe qué teléfonos pueden administrar el negocio (la dueña y quien ella autorice) y cómo se llaman. */
export interface OwnerDirectory {
  isOwner(phone: PhoneNumber | null): boolean;
  /** Nombre configurado para ese teléfono; null si no tiene nombre o no es administrador. */
  nameOf(phone: PhoneNumber | null): string | null;
}
