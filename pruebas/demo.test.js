// =============================================================================
// demo.test.js — Pruebas de la demostración provisional de ejecución
// Ejecutar:  npm test
// PROVISIONAL: se borra junto con src/dron/demo.js cuando exista el intérprete
// de Juan. Verifica que la demo produzca los eventos de ejecución del programa
// de la Actividad 4.1 con la forma del contrato (sección 4).
// =============================================================================

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DemoEjecucion, mismoProgramaQueLaDemo, ARCHIVO_DEMO } from '../src/dron/demo.js';
import { TIPO_EJECUCION } from '../src/contrato.js';

const todos = (d) => { const r = []; let e; while ((e = d.paso())) r.push(e); return r; };

test('45 eventos numerados y luego null', () => {
  const d = new DemoEjecucion(); const ev = todos(d);
  assert.equal(ev.length, 45);
  assert.deepEqual(ev.map((e) => e.paso), Array.from({ length: 45 }, (_, i) => i + 1));
  assert.equal(d.paso(), null); assert.equal(d.terminado, true); assert.equal(d.esDemo, true);
});

test('primer evento: declaración de potencia', () => {
  const [e] = todos(new DemoEjecucion());
  assert.equal(e.tipo, 'instruccion'); assert.equal(e.linea, 4);
  assert.equal(e.instruccion, 'ENTERO potencia = 6');
  assert.deepEqual(e.variables, { potencia: { tipo: 'ENTERO', valor: 6 } });
});

test('salidas de MOSTRAR', () => {
  const s = todos(new DemoEjecucion()).filter((e) => e.tipo === 'salida').map((e) => [e.linea, e.salida]);
  assert.deepEqual(s, [[9, 'Mision: Inspeccion arrecife'], [10, 'Iniciando exploracion']]);
});

test('acciones con argumentos evaluados', () => {
  const a = todos(new DemoEjecucion()).filter((e) => e.accion).map((e) => [e.linea, e.accion.nombre, e.accion.argumentos]);
  assert.equal(a.length, 17);
  assert.deepEqual(a[0], [13, 'DESCENDER', [6]]);
  assert.deepEqual(a.slice(1, 3), [[21, 'ESCANEAR', [90]], [22, 'AVANZAR', [6]]]);
});

test('condiciones: SI verdadero, 8 vueltas, SI falso', () => {
  const c = todos(new DemoEjecucion()).filter((e) => e.condicion).map((e) => [e.linea, e.condicion.valor]);
  assert.deepEqual(c, [[12, true], ...Array(8).fill([20, true]), [20, false], [28, false]]);
});

test('fin con los valores finales', () => {
  const e = todos(new DemoEjecucion()).at(-1);
  assert.equal(e.tipo, 'fin_ejecucion'); assert.equal(e.linea, 33);
  assert.equal(e.variables.profundidad.valor, 61); assert.equal(e.variables.bateria.valor, 80);
});

test('cada evento tiene su propia copia de las variables', () => {
  const ev = todos(new DemoEjecucion());
  ev[4].variables.potencia.valor = 999;
  assert.equal(ev[5].variables.potencia.valor, 6);
});

test('campos que no aplican van en null', () => {
  for (const e of todos(new DemoEjecucion())) {
    assert.equal(e.error, null);
    if (e.tipo !== 'salida') assert.equal(e.salida, null);
    if (!e.instruccion.startsWith('SI') && !e.instruccion.startsWith('MIENTRAS')) assert.equal(e.condicion, null);
    if (!/^(DESCENDER|ASCENDER|AVANZAR|FLOTAR|ESCANEAR)\(/.test(e.instruccion)) assert.equal(e.accion, null);
  }
});

test('reiniciar vuelve al principio', () => {
  const d = new DemoEjecucion(); todos(d); d.reiniciar();
  assert.equal(d.terminado, false);
  const e = d.paso(); assert.equal(e.paso, 1); assert.equal(e.linea, 4);
});

test('TIPO_EJECUCION del contrato', () => {
  assert.deepEqual({ ...TIPO_EJECUCION }, { INSTRUCCION: 'instruccion', SALIDA: 'salida', ERROR: 'error_ejecucion', FIN: 'fin_ejecucion' });
});

test('quitar la demo: toda línea de app.js que la usa está marcada QUITAR-DEMO', async () => {
  const { readFile } = await import('node:fs/promises');
  const app = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');
  const lineas = app.split(/\r?\n/).filter((l) => /demo\.js|DemoEjecucion/.test(l));
  assert.ok(lineas.length >= 2);
  for (const l of lineas) assert.match(l, /QUITAR-DEMO/, l);
});

test('la línea se marca en el editor solo si el código es el del programa 4.1', async () => {
  const { readFile } = await import('node:fs/promises');
  assert.equal(ARCHIVO_DEMO, 'ejemplos/programa_4_1.aqua');
  const demo = await readFile(new URL(`../${ARCHIVO_DEMO}`, import.meta.url), 'utf8');
  const lf = demo.replace(/\r\n/g, '\n');
  assert.equal(mismoProgramaQueLaDemo(lf, demo), true);                       // mismo texto, otro fin de línea
  assert.equal(mismoProgramaQueLaDemo(lf.replace(/\n*$/, '\n\n'), demo), true); // solo saltos de línea al final
  assert.equal(mismoProgramaQueLaDemo(lf.replace('ESCANEAR(90)', 'ESCANEAR(45)'), demo), false);
  assert.equal(mismoProgramaQueLaDemo(`\n${lf}`, demo), false);               // una línea más arriba: ya no coinciden
  assert.equal(mismoProgramaQueLaDemo('', demo), false);
  assert.equal(mismoProgramaQueLaDemo(lf, null), false);                      // aún no se cargó el archivo
});
