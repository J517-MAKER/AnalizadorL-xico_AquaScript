// =============================================================================
// generar-tablas.js — Regenera las tablas δ de docs/especificacion-lexica.md
// a partir de los AFD de src/lexico/afd.js, para que la documentación y el
// código nunca se contradigan.
// Uso:  node herramientas/generar-tablas.js
// =============================================================================

import { readFileSync, writeFileSync } from 'node:fs';
import { AUTOMATAS, tablaDelta } from '../src/lexico/afd.js';

const RUTA = new URL('../docs/especificacion-lexica.md', import.meta.url);
const INICIO = '<!-- inicio-tablas-delta (generado con: node herramientas/generar-tablas.js) -->';
const FIN = '<!-- fin-tablas-delta -->';

const escapar = (s) => String(s).replace(/\|/g, '\\|');

function tablaMarkdown(afd) {
  const { columnas, filas } = tablaDelta(afd);
  const lineas = [
    `### ${afd.nombre} (\`${afd.id}\`)`,
    '',
    `Expresión regular: \`${escapar(afd.expresion)}\``,
    '',
    `| Estado | Significado | ${columnas.map((c) => '`' + escapar(c.etiqueta) + '`').join(' | ')} | Al detenerse |`,
    `|${'---|'.repeat(columnas.length + 3)}`,
  ];
  for (const f of filas) {
    const nombre = f.estado === afd.inicial ? `→ ${f.estado}` : f.acepta ? `\\*${f.estado}` : f.estado;
    const fin = f.acepta ? `acepta **${f.acepta}**` : f.error ? `error **${f.error}**` : '—';
    lineas.push(`| ${nombre} | ${escapar(f.etiqueta)} | ${f.celdas.map((c) => c ?? '—').join(' | ')} | ${fin} |`);
  }
  return lineas.join('\n');
}

const documento = readFileSync(RUTA, 'utf8');
const i = documento.indexOf(INICIO);
const j = documento.indexOf(FIN);
if (i === -1 || j === -1) {
  console.error('No se encontraron los marcadores de las tablas δ en el documento.');
  process.exit(1);
}
const generado = AUTOMATAS.map(tablaMarkdown).join('\n\n');
writeFileSync(RUTA, `${documento.slice(0, i + INICIO.length)}\n\n${generado}\n\n${documento.slice(j)}`);
console.log(`Tablas δ actualizadas para ${AUTOMATAS.length} autómatas.`);
