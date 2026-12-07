// =============================================================================
// diagnosticos.js — Errores sintácticos (S), semánticos (M) y de ejecución (X)
// -----------------------------------------------------------------------------
// Tienen la misma forma que los errores léxicos (codigo, tipo, linea, columna,
// lexema, descripcion, sugerencia), así el panel de errores los muestra igual.
// Catálogo completo en docs/gramatica.md.
// =============================================================================

export const DIAGNOSTICOS = Object.freeze({
  S01: { tipo: 'Error de sintaxis', sugerencia: 'Revisa el orden de la instrucción contra la gramática (docs/gramatica.md).' },
  S02: { tipo: 'Falta punto y coma', sugerencia: 'Cada declaración, asignación, acción y MOSTRAR termina con ;' },
  S03: { tipo: 'Bloque sin cerrar', sugerencia: 'Cierra cada SI con FIN_SI y cada MIENTRAS con FIN_MIENTRAS.' },
  S04: { tipo: 'Estructura del programa', sugerencia: 'El programa empieza con INICIO y termina con FIN; no hay nada después de FIN.' },
  M01: { tipo: 'Variable no declarada', sugerencia: 'Declárala antes de usarla, p. ej. ENTERO x = 0;' },
  M02: { tipo: 'Variable ya declarada', sugerencia: 'Usa otro nombre o asigna sin repetir el tipo: x = 5;' },
  M03: { tipo: 'Tipos incompatibles', sugerencia: 'ENTERO solo recibe enteros; REAL recibe enteros o reales; CADENA solo cadenas.' },
  X01: { tipo: 'División entre cero', sugerencia: 'Revisa que el divisor no valga 0 antes de dividir.' },
  X02: { tipo: 'Argumento fuera de rango', sugerencia: 'DESCENDER y AVANZAR reciben una potencia de 0 a 10; ESCANEAR, de 0 a 360 grados.' },
  X03: { tipo: 'Demasiados pasos', sugerencia: 'Probable ciclo infinito: revisa que la condición del MIENTRAS llegue a ser falsa.' },
  X04: { tipo: 'Variable sin valor', sugerencia: 'La variable se declara en un bloque que no se ejecutó; declárala fuera del SI/MIENTRAS.' },
});

/** Crea un diagnóstico con la forma de los errores del panel. */
export function crearDiagnostico(codigo, { linea, columna = 1, lexema = '', mensaje }) {
  const def = DIAGNOSTICOS[codigo];
  return {
    codigo,
    tipo: def.tipo,
    linea,
    columna,
    lexema,
    descripcion: `Línea ${linea}, columna ${columna}: ${mensaje}`,
    mensaje,
    sugerencia: def.sugerencia,
  };
}
