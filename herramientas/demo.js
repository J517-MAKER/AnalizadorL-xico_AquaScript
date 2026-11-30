// =============================================================================
// demo.js — Ejecuta el analizador léxico en consola sobre un archivo .aqua
// Uso:  node herramientas/demo.js ejemplos/programa_4_1.aqua
// Sirve como evidencia de ejecución (Fase 4) mientras se termina la interfaz.
// =============================================================================

import { readFileSync } from 'node:fs';
import { analizar } from '../src/lexico/escaner.js';

const ruta = process.argv[2];
if (!ruta) {
  console.error('Uso: node herramientas/demo.js <archivo.aqua>');
  process.exit(1);
}

const fuente = readFileSync(ruta, 'utf8');
const { tokens, errores } = analizar(fuente);

console.log(`\nArchivo: ${ruta}`);
console.log(`Tokens reconocidos: ${tokens.length} · Errores léxicos: ${errores.length}\n`);
console.table(
  tokens.map((t) => ({
    Línea: t.linea,
    Col: t.columna,
    Lexema: t.lexema,
    Token: t.codigo,
    Clasificación: t.clasificacion + (t.descartado ? ' (descartado)' : ''),
  })),
);

if (errores.length) {
  console.log('\nErrores léxicos:');
  console.table(
    errores.map((e) => ({ Código: e.codigo, Línea: e.linea, Col: e.columna, Lexema: e.lexema, Tipo: e.tipo })),
  );
  for (const e of errores) console.log(`  ${e.codigo} · ${e.descripcion}\n         Sugerencia: ${e.sugerencia}`);
}
