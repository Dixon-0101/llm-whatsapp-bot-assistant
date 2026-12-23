/** Lo que el modelo ve de una herramienta: nombre, para qué sirve y qué datos recibe (JSON Schema). */
export interface ToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly parameters: Readonly<Record<string, unknown>>;
}
