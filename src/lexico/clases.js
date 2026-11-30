// =============================================================================
// clases.js — Funciones auxiliares para clasificar caracteres
// -----------------------------------------------------------------------------
// Los AFD no tienen una transición por cada carácter: agrupan los caracteres en
// "clases" (letra, dígito, punto...). Cada AFD define su propio alfabeto de
// clases en afd.js usando estas funciones.
// `undefined` representa el fin del archivo (EOF).
// =============================================================================

/** Letra del alfabeto de AquaScript: solo A-Z y a-z (sin acentos ni ñ). */
export const esLetra = (c) => c !== undefined && /^[A-Za-z]$/.test(c);

/** Dígito decimal 0-9. */
export const esDigito = (c) => c !== undefined && c >= '0' && c <= '9';

/** Espacios que se ignoran y NO cambian de línea. '\r' se ignora para soportar archivos de Windows (\r\n). */
export const esEspacio = (c) => c === ' ' || c === '\t' || c === '\r';

/** Salto de línea: se ignora pero incrementa el contador de líneas. */
export const esSaltoLinea = (c) => c === '\n';

/** Fin de línea en sentido amplio (incluye '\r' y el fin del archivo). */
export const esFinDeLinea = (c) => c === undefined || c === '\n' || c === '\r';

/** Texto legible de un carácter para la traza y las tablas. */
export function mostrarCaracter(c) {
  if (c === undefined) return 'EOF';
  if (c === '\n') return '\\n';
  if (c === '\r') return '\\r';
  if (c === '\t') return '\\t';
  if (c === ' ') return '␣';
  return c;
}
