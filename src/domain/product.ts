import { InvalidWholesale } from "./invalid_wholesale.js";
import type { Money } from "./money.js";

const MIN_WHOLESALE_QUANTITY = 2;
import type { ProductName } from "./product_name.js";

export interface ProductProps {
  readonly id: string;
  readonly name: ProductName;
  readonly price: Money;
  // Unidades disponibles; null = sin control de stock (se hace por encargo).
  readonly stock: number | null;
  // false = quitado del catálogo (se conserva por las ventas que lo mencionan).
  readonly active: boolean;
  // Qué es, como la dueña lo cuenta (ingredientes, tamaño…). null = sin descripción: no se inventa.
  readonly description?: string | null;
  // Precio al mayor: se cobra cuando la compra llega a `minQuantity` unidades. Misma moneda que `price`.
  readonly wholesale?: Wholesale | null;
}

export interface Wholesale {
  readonly price: Money;
  readonly minQuantity: number;
}

/** Producto del catálogo de un comercio, con su precio en su moneda y su inventario. */
export class Product {
  readonly id: string;
  readonly name: ProductName;
  readonly price: Money;
  readonly stock: number | null;
  readonly active: boolean;
  readonly description: string | null;
  readonly wholesale: Wholesale | null;

  constructor(props: ProductProps) {
    this.id = props.id;
    this.name = props.name;
    this.price = props.price;
    this.stock = props.stock;
    this.active = props.active;
    this.description = props.description?.trim() || null;
    this.wholesale = props.wholesale ?? null;
    if (this.wholesale && (this.wholesale.price.currency !== this.price.currency || this.wholesale.minQuantity < MIN_WHOLESALE_QUANTITY)) {
      throw new InvalidWholesale();
    }
  }

  /** Precio por unidad para esa cantidad: al mayor si llega al mínimo. */
  unitPriceFor(quantity: number): Money {
    return this.wholesale && quantity >= this.wholesale.minQuantity ? this.wholesale.price : this.price;
  }

  get tracksStock(): boolean {
    return this.stock !== null;
  }

  /** Se puede vender ahora (activo y, si lleva stock, con al menos una unidad). */
  get isAvailable(): boolean {
    return this.active && (this.stock === null || this.stock > 0);
  }

  with(changes: Partial<Omit<ProductProps, "id">>): Product {
    return new Product({ ...this, ...changes });
  }
}
