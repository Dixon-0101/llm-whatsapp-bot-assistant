import type { OwnerDirectory } from "../../application/ports/owner_directory.js";
import type { OwnerEntry } from "../../application/ports/owner_entry.js";
import type { PhoneNumber } from "../../domain/phone_number.js";

/** Administradores autorizados según la configuración del comercio (`OWNER_PHONES`). */
export class ConfiguredOwnerDirectory implements OwnerDirectory {
  constructor(private readonly owners: readonly OwnerEntry[]) {}

  isOwner(phone: PhoneNumber | null): boolean {
    return this.find(phone) !== undefined;
  }

  nameOf(phone: PhoneNumber | null): string | null {
    return this.find(phone)?.name ?? null;
  }

  private find(phone: PhoneNumber | null): OwnerEntry | undefined {
    return phone ? this.owners.find((owner) => owner.phone.equals(phone)) : undefined;
  }
}
