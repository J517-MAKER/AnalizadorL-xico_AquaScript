// =============================================================================
// tokens.js — Especificación léxica oficial de AquaScript (versión revisada 4.2)
// -----------------------------------------------------------------------------
// Única fuente de verdad para: palabras reservadas, tabla de tokens T01–T12 y
// catálogo de errores léxicos E01–E06. El escáner, las vistas y la
// documentación leen de aquí; si algo cambia, se cambia SOLO en este archivo.
// =============================================================================

/** Las 18 palabras reservadas definidas en la Actividad 4.1 (sensibles a mayúsculas). */
export const GRUPOS_RESERVADAS = Object.freeze({
  estructura: ['INICIO', 'FIN'],
  tipos: ['ENTERO', 'REAL', 'CADENA'],
  control: ['SI', 'ENTONCES', 'SINO', 'FIN_SI', 'MIENTRAS', 'HACER', 'FIN_MIENTRAS'],
  acciones: ['MOSTRAR', 'DESCENDER', 'ASCENDER', 'AVANZAR', 'FLOTAR', 'ESCANEAR'],
});

/** Conjunto (tabla hash) para buscar en O(1) si un lexema es palabra reservada. */
export const PALABRAS_RESERVADAS = new Set(Object.values(GRUPOS_RESERVADAS).flat());

/** Devuelve el grupo de una palabra reservada (útil para el resaltado del editor). */
export function grupoDeReservada(lexema) {
  for (const [grupo, palabras] of Object.entries(GRUPOS_RESERVADAS)) {
    if (palabras.includes(lexema)) return grupo;
  }
  return null;
}

/**
 * Tabla de tokens oficial.
 * - patron: expresión regular (o regla) que describe la categoría.
 * - descartado: el token se reconoce y se muestra, pero NO pasa al parser.
 */
export const TOKENS = Object.freeze({
  T01: { codigo: 'T01', clasificacion: 'Palabra reservada', patron: 'Identificador que coincide con una de las 18 palabras reservadas' },
  T02: { codigo: 'T02', clasificacion: 'Identificador', patron: '[A-Za-z_][A-Za-z0-9_]*' },
  T03: { codigo: 'T03', clasificacion: 'Constante entera', patron: '[0-9]+' },
  T04: { codigo: 'T04', clasificacion: 'Constante real', patron: '[0-9]+\\.[0-9]+' },
  T05: { codigo: 'T05', clasificacion: 'Cadena de caracteres', patron: '"[^"\\n]*"' },
  T06: { codigo: 'T06', clasificacion: 'Operador aritmético', patron: '[+\\-*/]' },
  T07: { codigo: 'T07', clasificacion: 'Operador relacional', patron: '<=|>=|==|!=|<|>' },
  T08: { codigo: 'T08', clasificacion: 'Operador de asignación', patron: '=' },
  T09: { codigo: 'T09', clasificacion: 'Paréntesis de apertura', patron: '\\(' },
  T10: { codigo: 'T10', clasificacion: 'Paréntesis de cierre', patron: '\\)' },
  T11: { codigo: 'T11', clasificacion: 'Fin de instrucción', patron: ';' },
  T12: { codigo: 'T12', clasificacion: 'Comentario', patron: '//[^\\n]*', descartado: true },
});

/**
 * Catálogo de errores léxicos. Cada error nace en un estado concreto de un AFD
 * (ver afd.js, propiedad `error` de los estados), excepto E01, que ocurre
 * cuando ningún AFD acepta el primer carácter.
 */
export const ERRORES = Object.freeze({
  E01: {
    codigo: 'E01',
    tipo: 'Carácter inválido',
    descripcion: (lx) => `carácter no reconocido '${lx}'`,
    sugerencia: 'Elimina el carácter. Fuera de cadenas y comentarios solo se permiten letras sin acento, dígitos, _ y los símbolos + - * / < > = ! ( ) ; "',
    recuperacion: 'Se descarta ese único carácter y se continúa con el siguiente.',
  },
  E02: {
    codigo: 'E02',
    tipo: 'Número incompleto',
    descripcion: (lx) => `número incompleto '${lx}', se esperaba un dígito después del punto`,
    sugerencia: 'Agrega al menos un dígito después del punto (45.0) o quita el punto (45).',
    recuperacion: 'Se consume el número hasta el punto y se continúa con el siguiente carácter.',
  },
  E03: {
    codigo: 'E03',
    tipo: 'Cadena sin cerrar',
    descripcion: (lx) => `cadena sin cerrar ${lx}, falta la comilla de cierre '"'`,
    sugerencia: 'Cierra la cadena con " antes del fin de la línea.',
    recuperacion: 'Se consume hasta el fin de la línea y se reanuda en la siguiente.',
  },
  E04: {
    codigo: 'E04',
    tipo: 'Identificador mal formado',
    descripcion: (lx) => `identificador inválido '${lx}', no puede iniciar con dígito`,
    sugerencia: 'Inicia el nombre con una letra o guion bajo (bateria9, _9bateria).',
    recuperacion: 'Se consume el lexema completo (dígitos, letras y _) y se continúa.',
  },
  E05: {
    codigo: 'E05',
    tipo: 'Número mal formado',
    descripcion: (lx) => `número mal formado '${lx}', tiene más de un punto decimal`,
    sugerencia: 'Un número real lleva un solo punto decimal (3.45).',
    recuperacion: 'Se consume el lexema completo y se continúa.',
  },
  E06: {
    codigo: 'E06',
    tipo: 'Operador no definido',
    descripcion: (lx) => `operador no reconocido '${lx}'`,
    sugerencia: 'AquaScript no tiene operadores lógicos; para comparar usa < > <= >= == !=.',
    recuperacion: 'Se descarta el símbolo y se continúa.',
  },
});

/** Crea el objeto Token que se guarda en la lista de tokens. */
export function crearToken(codigo, lexema, linea, columna) {
  const def = TOKENS[codigo];
  return {
    codigo,
    clasificacion: def.clasificacion,
    lexema,
    linea,
    columna,
    patron: def.patron,
    descartado: Boolean(def.descartado),
  };
}

/** Crea el objeto Error que se guarda en la lista de errores. */
export function crearError(codigo, lexema, linea, columna) {
  const def = ERRORES[codigo];
  return {
    codigo,
    tipo: def.tipo,
    linea,
    columna,
    lexema,
    descripcion: `Línea ${linea}, columna ${columna}: ${def.descripcion(lexema)}`,
    sugerencia: def.sugerencia,
  };
}
