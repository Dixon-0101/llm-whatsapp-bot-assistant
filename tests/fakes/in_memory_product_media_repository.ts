import type { ProductMediaRepository } from "../../src/application/ports/product_media_repository.js";
import type { ProductMedia } from "../../src/domain/product_media.js";

/** Fotos y videos en memoria, idempotentes por mensaje como en la base. */
export class InMemoryProductMediaRepository implements ProductMediaRepository {
  readonly media: ProductMedia[] = [];

  async add(media: ProductMedia): Promise<boolean> {
    if (this.media.some((other) => other.sourceMessageId === media.sourceMessageId)) {
      return false;
    }
    this.media.push(media);
    return true;
  }

  async listFor(productId: string): Promise<ProductMedia[]> {
    return this.media.filter((media) => media.productId === productId);
  }

  async countByProduct(): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    this.media.forEach((media) => counts.set(media.productId, (counts.get(media.productId) ?? 0) + 1));
    return counts;
  }

  async removeAllFor(productId: string): Promise<number> {
    const before = this.media.length;
    this.media.splice(0, this.media.length, ...this.media.filter((media) => media.productId !== productId));
    return before - this.media.length;
  }
}
