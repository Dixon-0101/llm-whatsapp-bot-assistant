import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Archivos de fotos y videos en disco (en producción, un volumen de Docker). Cada archivo se llama como el uuid de su
 * fila en `product_media`: la ruta no se guarda en la base porque se deduce del id.
 */
export class MediaFileStore {
  constructor(private readonly directory: string) {}

  async write(id: string, data: Uint8Array): Promise<void> {
    await mkdir(this.directory, { recursive: true });
    // Primero a un temporal y luego se renombra: nunca queda un archivo a medio escribir con el nombre final.
    const temporary = `${this.pathOf(id)}.tmp`;
    await writeFile(temporary, data);
    await rename(temporary, this.pathOf(id));
  }

  /** null si el archivo no está (p. ej. el volumen se recreó sin respaldo). */
  async read(id: string): Promise<Uint8Array | null> {
    try {
      return new Uint8Array(await readFile(this.pathOf(id)));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return null;
      }
      throw error;
    }
  }

  private pathOf(id: string): string {
    if (!UUID.test(id)) {
      throw new Error("Invalid media id");
    }
    return path.join(this.directory, id);
  }
}
