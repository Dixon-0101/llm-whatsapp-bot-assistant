import { describe, expect, it, vi } from "vitest";
import { latestWaWebVersion } from "../../src/infrastructure/whatsapp/baileys_socket_factory.js";

const VERSION = (patch: number): [number, number, number] => [2, 3000, patch];

describe("latestWaWebVersion", () => {
  it("prefiere la revisión viva de WhatsApp cuando está disponible", async () => {
    const live = vi.fn().mockResolvedValue({ version: VERSION(200), isLatest: true });
    const bundled = vi.fn().mockResolvedValue({ version: VERSION(100), isLatest: true });

    await expect(latestWaWebVersion(live, bundled)).resolves.toEqual(VERSION(200));
    expect(bundled).not.toHaveBeenCalled();
  });

  it("cae a la constante del paquete si sw.js no trae revisión", async () => {
    const live = vi.fn().mockResolvedValue({ version: VERSION(100), isLatest: false });
    const bundled = vi.fn().mockResolvedValue({ version: VERSION(300), isLatest: false });

    await expect(latestWaWebVersion(live, bundled)).resolves.toEqual(VERSION(300));
  });

  it("cae a la constante del paquete si sw.js falla", async () => {
    const live = vi.fn().mockRejectedValue(new Error("offline"));
    const bundled = vi.fn().mockResolvedValue({ version: VERSION(400), isLatest: false });

    await expect(latestWaWebVersion(live, bundled)).resolves.toEqual(VERSION(400));
  });
});
