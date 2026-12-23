/** El producto no está en el catálogo (o fue quitado). */
export class ProductNotFound extends Error {
  constructor(readonly productName: string) {
    super(`Product not in catalog: ${productName}`);
    this.name = new.target.name;
  }
}
