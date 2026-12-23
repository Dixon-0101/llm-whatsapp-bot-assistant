import { MediaKind } from "./media_attachment.js";

export interface ProductMediaProps {
  readonly id: string;
  readonly productId: string;
  readonly data: Uint8Array;
  readonly mimeType: string;
  readonly createdAt: Date;
  // Mensaje de la dueña del que salió: no se guarda dos veces.
  readonly sourceMessageId: string;
}

/** Foto o video de un producto, para mostrárselo a un cliente que quiera verlo. */
export class ProductMedia {
  readonly id: string;
  readonly productId: string;
  readonly data: Uint8Array;
  readonly mimeType: string;
  readonly createdAt: Date;
  readonly sourceMessageId: string;

  constructor(props: ProductMediaProps) {
    this.id = props.id;
    this.productId = props.productId;
    this.data = props.data;
    this.mimeType = props.mimeType;
    this.createdAt = props.createdAt;
    this.sourceMessageId = props.sourceMessageId;
  }

  /** Foto o video: se deduce del tipo MIME (no se guarda aparte). */
  get kind(): MediaKind {
    return this.mimeType.startsWith("video/") ? MediaKind.VIDEO : MediaKind.IMAGE;
  }
}
