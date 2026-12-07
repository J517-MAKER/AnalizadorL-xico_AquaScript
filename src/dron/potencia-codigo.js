// =============================================================================
// potencia-codigo.js — Leer y reescribir «ENTERO potencia = N;» en el código
// -----------------------------------------------------------------------------
// El deslizador de potencia de la pestaña Dron no cambia una variable a
// escondidas: reescribe la declaración en el editor, para que lo que ejecuta
// el dron siempre coincida con el código. Se usa la PRIMERA declaración que
// empieza la línea (las comentadas con // no cuentan).
// =============================================================================

const DECLARACION = /^([ \t]*ENTERO[ \t]+potencia[ \t]*=[ \t]*)(-?\d+)([ \t]*;)/m;

/** Valor de la primera «ENTERO potencia = N;», o null si no hay. */
export function leerPotencia(texto) {
  const m = DECLARACION.exec(texto ?? '');
  return m ? Number(m[2]) : null;
}

/**
 * Posición del número de la primera «ENTERO potencia = N;» ({ desde, hasta },
 * como en slice), o null. El editor la usa para reemplazar solo el número de
 * forma que Ctrl+Z pueda deshacerlo.
 */
export function rangoPotencia(texto) {
  const m = DECLARACION.exec(texto ?? '');
  if (!m) return null;
  const desde = m.index + m[1].length;
  return { desde, hasta: desde + m[2].length };
}

/**
 * El código con el número de la potencia cambiado por «#». La demo lo usa para
 * reconocer el programa 4.1 con cualquier potencia (misma regla que el deslizador).
 */
export function sinValorDePotencia(texto) {
  return texto.replace(DECLARACION, (_, antes, _n, despues) => `${antes}#${despues}`);
}

/** El mismo código con la potencia cambiada a `valor`, o null si no se declara. */
export function cambiarPotencia(texto, valor) {
  if (leerPotencia(texto) === null) return null;
  return texto.replace(DECLARACION, (_, antes, _n, despues) => `${antes}${Math.trunc(valor)}${despues}`);
}
