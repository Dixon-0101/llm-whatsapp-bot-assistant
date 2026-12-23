import type { WAMessageKey } from "baileys";
import { MessageRef } from "../../domain/message_ref.js";

interface StoredKey {
  readonly remoteJid: string;
  readonly id: string;
  readonly fromMe: boolean;
}

/** Convierte la clave de un mensaje de Baileys en una `MessageRef` opaca y viceversa. */
export class BaileysMessageRefCodec {
  encode(key: WAMessageKey): MessageRef {
    if (!key.remoteJid || !key.id) {
      throw new Error("Message key without remoteJid or id");
    }
    const stored: StoredKey = { remoteJid: key.remoteJid, id: key.id, fromMe: key.fromMe ?? true };
    return new MessageRef(JSON.stringify(stored));
  }

  decode(ref: MessageRef): StoredKey {
    return JSON.parse(ref.value) as StoredKey;
  }
}
