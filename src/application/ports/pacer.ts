/** Controla el ritmo de las respuestas (pausas entre envíos). */
export interface Pacer {
  waitBeforeReply(): Promise<void>;
}
