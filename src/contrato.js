// =============================================================================
// contrato.js — Estructura de intercambio back-end -> front-end (JSON de estado)
// -----------------------------------------------------------------------------
// Acuerdo técnico entre el motor (Juan) y la interfaz (Carlos). La descripción
// completa, con ejemplos, está en docs/contrato-json.md. Si se cambia un campo
// aquí, se actualiza también ese documento.
// =============================================================================

/** Tipos de evento que emite el escáner en cada paso. */
export const TIPO_EVENTO = Object.freeze({
  INICIO: 'inicio',         // antes de leer el primer carácter
  ESPACIO: 'espacio',       // se ignoró un espacio, tabulador o salto de línea
  TRANSICION: 'transicion', // un AFD consumió un carácter: estadoAnterior -> estadoActual
  TOKEN: 'token',           // el AFD se detuvo en un estado de aceptación
  ERROR: 'error',           // error léxico (estado de error o carácter inválido)
  FIN: 'fin',               // se terminó el archivo
});

/**
 * @typedef {Object} Posicion
 * @property {number} indice  Índice del carácter en el código fuente (base 0).
 * @property {number} linea   Línea (base 1).
 * @property {number} columna Columna (base 1).
 */

/**
 * @typedef {Object} Token
 * @property {string} codigo         'T01'…'T12'
 * @property {string} clasificacion  p. ej. 'Palabra reservada'
 * @property {string} lexema
 * @property {number} linea
 * @property {number} columna
 * @property {string} patron         Expresión regular aplicada
 * @property {boolean} descartado    true para comentarios (no pasan al parser)
 */

/**
 * @typedef {Object} ErrorLexico
 * @property {string} codigo       'E01'…'E06'
 * @property {string} tipo         p. ej. 'Cadena sin cerrar'
 * @property {number} linea
 * @property {number} columna
 * @property {string} lexema
 * @property {string} descripcion  Mensaje listo para mostrar
 * @property {string} sugerencia   Cómo corregirlo
 */

/**
 * @typedef {Object} EventoLexico
 * @property {number} paso                 Número consecutivo del paso (1, 2, 3…)
 * @property {string} tipo                 Uno de TIPO_EVENTO
 * @property {Posicion} posicion           Posición del carácter procesado en este paso
 * @property {string|null} caracter        Carácter leído (o de anticipación en token/error); null = EOF
 * @property {string|null} clase           Clase del carácter en el alfabeto del AFD (columna de δ)
 * @property {string|null} afd             'identificador' | 'numero' | 'cadena' | 'operador'
 * @property {string|null} estadoAnterior  Estado antes del paso (fila de δ)
 * @property {string|null} estadoActual    Estado después del paso (estado a iluminar)
 * @property {string} lexemaParcial        Lexema reconocido hasta este paso
 * @property {Token|null} token            Solo en eventos 'token'
 * @property {ErrorLexico|null} error      Solo en eventos 'error'
 * @property {Token[]} tokens              Lista acumulada de tokens
 * @property {ErrorLexico[]} errores       Lista acumulada de errores
 */

// -----------------------------------------------------------------------------
// Eventos de ejecución (parser + intérprete). Propuesta de Carlos, pendiente de
// acuerdo con Juan: ver docs/contrato-json.md, sección 4. Por ahora los produce
// la demostración provisional src/dron/demo.js; los consume src/vistas/dron.js.
// -----------------------------------------------------------------------------

/** Tipos de evento que emitirá el intérprete en cada paso. */
export const TIPO_EJECUCION = Object.freeze({
  INSTRUCCION: 'instruccion',  // se ejecutó una instrucción o se evaluó una condición
  SALIDA: 'salida',            // MOSTRAR(...) imprimió un texto
  ERROR: 'error_ejecucion',    // error que detiene la ejecución
  FIN: 'fin_ejecucion',        // el programa terminó
});

/**
 * @typedef {Object} EventoEjecucion
 * @property {number} paso                     Número de paso (base 1)
 * @property {string} tipo                     Un valor de TIPO_EJECUCION
 * @property {number} linea                    Línea que se ejecuta (base 1)
 * @property {string} instruccion              Texto corto, p. ej. 'ESCANEAR(90)'
 * @property {{nombre: string, argumentos: any[]}|null} accion    Acción del dron, con argumentos ya evaluados
 * @property {{texto: string, valor: boolean}|null} condicion     Condición evaluada de SI / MIENTRAS
 * @property {Object<string, {tipo: string, valor: any}>} variables  Variables declaradas hasta este paso
 * @property {string|null} salida              Texto de MOSTRAR (solo en 'salida')
 * @property {{linea: number, descripcion: string}|null} error     Solo en 'error_ejecucion'
 */
