/** Ya hay un cliente con ese apodo o ese teléfono en el comercio. */
export class DuplicateCustomer extends Error {
  constructor(readonly field: "nickname" | "phone") {
    super(`Customer with the same ${field} already exists`);
    this.name = new.target.name;
  }
}
