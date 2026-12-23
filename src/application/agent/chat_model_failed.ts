/** El modelo no dio una respuesta usable (error de la API, bloqueo, respuesta vacía, demasiadas vueltas). */
export class ChatModelFailed extends Error {
  constructor(reason: string) {
    super(`Chat model failed: ${reason}`);
    this.name = new.target.name;
  }
}
