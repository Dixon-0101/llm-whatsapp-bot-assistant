/**
 * Espera antes de actualizar el saldo fijado cuando la dueña anula un pago: si lo restaura en ese rato (fue un
 * error), el cliente no recibe dos mensajes contradictorios. Los demás cambios se fijan al instante.
 */
export const PIN_REFRESH_DELAY_SECONDS = 90;
