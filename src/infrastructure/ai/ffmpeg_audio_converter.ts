import { spawn } from "node:child_process";
import { TranscriptionFailed } from "../../application/errors/transcription_failed.js";
import type { AudioConverter } from "./audio_converter.js";

// Mono a 16 kHz: suficiente para voz y lo más liviano de enviar.
const FFMPEG_ARGS = ["-hide_banner", "-loglevel", "error", "-i", "pipe:0", "-ac", "1", "-ar", "16000", "-f", "wav", "pipe:1"];
const MAX_STDERR_CHARS = 200;

/** Conversión con el binario `ffmpeg` (instalado en la imagen de Docker). Sin archivos temporales. */
export class FfmpegAudioConverter implements AudioConverter {
  constructor(private readonly timeoutMs: number) {}

  toWav(audio: Uint8Array): Promise<Uint8Array> {
    return new Promise((resolve, reject) => {
      const ffmpeg = spawn("ffmpeg", FFMPEG_ARGS, { timeout: this.timeoutMs });
      const output: Buffer[] = [];
      let stderr = "";
      ffmpeg.stdout.on("data", (chunk: Buffer) => output.push(chunk));
      ffmpeg.stderr.on("data", (chunk: Buffer) => { stderr += chunk.toString(); });
      ffmpeg.on("error", () => reject(new TranscriptionFailed("ffmpeg is not available")));
      ffmpeg.on("close", (code) => {
        if (code === 0) {
          return resolve(new Uint8Array(Buffer.concat(output)));
        }
        reject(new TranscriptionFailed(`audio conversion failed (${code}): ${stderr.slice(0, MAX_STDERR_CHARS)}`));
      });
      // Un audio dañado puede cerrar ffmpeg antes de terminar de escribirle: ese error ya se informa en "close".
      ffmpeg.stdin.on("error", () => undefined);
      ffmpeg.stdin.end(audio);
    });
  }
}
