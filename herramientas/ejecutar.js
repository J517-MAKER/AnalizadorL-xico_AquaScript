// =============================================================================
// ejecutar.js — Compila y ejecuta un programa AquaScript en consola
// Uso:  node herramientas/ejecutar.js ejemplos/programa_4_1.aqua
// Muestra los errores (léxicos, sintácticos y semánticos) o la ejecución paso
// a paso: evidencia de las Actividades 5.1 y 5.2 sin abrir el navegador.
// =============================================================================

import { readFileSync } from 'node:fs';
import { Interprete } from '../src/sintactico/interprete.js';

const ruta = process.argv[2];
if (!ruta) {
  console.error('Uso: node herramientas/ejecutar.js <archivo.aqua>');
  process.exit(1);
}

const interprete = new Interprete(readFileSync(ruta, 'utf8'));
const { lexicos, sintacticos, semanticos, errores } = interprete.compilacion;
console.log(`\nArchivo: ${ruta}`);
console.log(`Errores: ${lexicos.length} léxicos, ${sintacticos.length} sintácticos, ${semanticos.length} semánticos\n`);

if (errores.length) {
  for (const e of errores) console.log(`  ${e.codigo} ${e.tipo} · ${e.descripcion}\n      Sugerencia: ${e.sugerencia}`);
  process.exit(1);
}

for (const e of interprete.ejecutarTodo()) {
  const detalle = e.condicion
    ? ` → ${e.condicion.valor ? 'verdadero' : 'falso'}`
    : e.accion ? `   [dron: ${e.accion.nombre}(${e.accion.argumentos.join(', ')})]` : '';
  if (e.tipo === 'salida') console.log(`${String(e.paso).padStart(3)}  L${e.linea}  ${e.instruccion}\n       > ${e.salida}`);
  else if (e.tipo === 'error_ejecucion') console.log(`${String(e.paso).padStart(3)}  L${e.linea}  ERROR ${e.error.codigo}: ${e.error.descripcion}`);
  else console.log(`${String(e.paso).padStart(3)}  L${e.linea}  ${e.instruccion}${detalle}`);
}
