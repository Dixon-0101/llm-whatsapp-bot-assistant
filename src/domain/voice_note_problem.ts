/** Por qué no se pudo usar una nota de voz. */
export enum VoiceNoteProblem {
  // Más larga de lo que se transcribe (límite del servicio y del costo).
  TOO_LONG = "too_long",
  // No se pudo descargar o transcribir, o salió vacía.
  UNREADABLE = "unreadable",
  // La transcripción no está configurada.
  DISABLED = "disabled",
}
