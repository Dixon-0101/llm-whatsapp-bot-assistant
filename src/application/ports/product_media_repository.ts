import type { ProductMedia } from "../../domain/product_media.js";

/** Fotos y videos de los productos de UN comercio. */
export interface ProductMediaRepository {
  /** Guarda el archivo. false si ya existía (el mismo mensaje procesado dos veces). */
  add(media: ProductMedia): Promise<boolean>;
  /** Del más viejo al más nuevo. */
  listFor(productId: string): Promise<ProductMedia[]>;
  /** Cuántos archivos tiene cada producto (los que no tienen, no aparecen). */
  countByProduct(): Promise<Map<string, number>>;
  /** Borra todos los de un producto; devuelve cuántos. */
  removeAllFor(productId: string): Promise<number>;
}
