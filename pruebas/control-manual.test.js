// =============================================================================
// control-manual.test.js — Pruebas del control manual del dron y del
// deslizador de potencia (sin navegador).
// Ejecutar:  npm test
// =============================================================================

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerPotencia, cambiarPotencia, rangoPotencia, sinValorDePotencia } from '../src/dron/potencia-codigo.js';
import { accionManual, GASTO_BATERIA } from '../src/dron/manual.js';
import { DemoEjecucion, mismoProgramaQueLaDemo } from '../src/dron/demo.js';
import { textoInstruccion } from '../src/vistas/dron-calculos.js';

const PROGRAMA = 'INICIO\n// ENTERO potencia = 1;\nENTERO potencia = 6;\nENTERO profundidad = 40;\nFIN\n';

// --- Deslizador: leer y reescribir la potencia en el código -------------------

test('leerPotencia: primera declaración no comentada', () => {
  assert.equal(leerPotencia(PROGRAMA), 6);
  assert.equal(leerPotencia('ENTERO   potencia=12 ;'), 12);
  assert.equal(leerPotencia('  ENTERO potencia = 3;\nENTERO potencia = 9;'), 3);
  assert.equal(leerPotencia('INICIO\nREAL bateria = 1.5;\nFIN'), null);
  assert.equal(leerPotencia('// ENTERO potencia = 4;'), null);
  assert.equal(leerPotencia('ENTERO potencias = 4;'), null);
  assert.equal(leerPotencia(''), null);
});

test('cambiarPotencia: solo cambia el número y conserva lo demás', () => {
  assert.equal(cambiarPotencia(PROGRAMA, 8), PROGRAMA.replace('ENTERO potencia = 6;', 'ENTERO potencia = 8;'));
  assert.equal(cambiarPotencia('ENTERO   potencia=12 ;', 0), 'ENTERO   potencia=0 ;');
  const crlf = PROGRAMA.replace(/\n/g, '\r\n');
  assert.equal(cambiarPotencia(crlf, 2), crlf.replace('= 6;', '= 2;'));
  assert.equal(cambiarPotencia('INICIO\nFIN', 5), null);
});

test('rangoPotencia: posición exacta del número (para reemplazarlo con deshacer)', () => {
  const r = rangoPotencia(PROGRAMA);
  assert.deepEqual(r, { desde: PROGRAMA.indexOf('= 6;') + 2, hasta: PROGRAMA.indexOf('= 6;') + 3 });
  assert.equal(PROGRAMA.slice(r.desde, r.hasta), '6');
  const doble = 'ENTERO potencia = 12;';
  assert.equal(doble.slice(rangoPotencia(doble).desde, rangoPotencia(doble).hasta), '12');
  assert.equal(rangoPotencia('INICIO\nFIN'), null);
});

test('sinValorDePotencia: la misma regla que el deslizador (para comparar con la demo)', () => {
  assert.equal(sinValorDePotencia(PROGRAMA), PROGRAMA.replace('ENTERO potencia = 6;', 'ENTERO potencia = #;'));
  assert.equal(sinValorDePotencia('// ENTERO potencia = 4;'), '// ENTERO potencia = 4;');
  assert.equal(sinValorDePotencia('REAL potencia = 4.5;'), 'REAL potencia = 4.5;');
});

// --- La demo usa la potencia del editor ---------------------------------------

const todos = (d) => { const r = []; let e; while ((e = d.paso())) r.push(e); return r; };

test('la demo usa la potencia configurada', () => {
  const ev = todos(new DemoEjecucion({ potencia: 8 }));
  assert.equal(ev.length, 45);
  assert.equal(ev[0].instruccion, 'ENTERO potencia = 8');
  assert.deepEqual(ev[0].variables.potencia, { tipo: 'ENTERO', valor: 8 });
  const acciones = ev.filter((e) => e.accion && e.accion.nombre !== 'ESCANEAR');
  assert.ok(acciones.every((e) => e.accion.argumentos[0] === 8));
  assert.equal(todos(new DemoEjecucion())[0].instruccion, 'ENTERO potencia = 6');
});

test('con otra potencia el código sigue siendo el programa de la demo', () => {
  const demo = 'INICIO\nENTERO potencia = 6;\nENTERO profundidad = 40;\nFIN\n';
  assert.equal(mismoProgramaQueLaDemo(demo.replace('= 6;', '= 9;'), demo), true);
  assert.equal(mismoProgramaQueLaDemo(demo.replace('= 40;', '= 41;'), demo), false);
});

// --- Botones manuales ------------------------------------------------------------

const v = (o) => Object.fromEntries(Object.entries(o).map(([k, [tipo, valor]]) => [k, { tipo, valor }]));

test('DESCENDER baja tantos metros como la potencia y gasta batería', () => {
  const e = accionManual('DESCENDER', 6, v({ profundidad: ['ENTERO', 40], bateria: ['REAL', 92.5] }), 3);
  assert.equal(e.paso, 3); assert.equal(e.tipo, 'instruccion'); assert.equal(e.linea, null);
  assert.equal(e.instruccion, 'DESCENDER(6)');
  assert.deepEqual(e.accion, { nombre: 'DESCENDER', argumentos: [6] });
  assert.equal(e.variables.profundidad.valor, 46);
  assert.equal(e.variables.bateria.valor, 89.5);
  assert.deepEqual(e.variables.potencia, { tipo: 'ENTERO', valor: 6 });
  assert.equal(e.condicion, null); assert.equal(e.salida, null); assert.equal(e.error, null);
});

test('sin variables previas: empieza en la superficie con batería llena', () => {
  const e = accionManual('DESCENDER', 4, {}, 1);
  assert.equal(e.variables.profundidad.valor, 4);
  assert.equal(e.variables.bateria.valor, 98);
  assert.equal(e.variables.mision.valor, 'Control manual');
});

test('ASCENDER sube la potencia en metros sin pasar de la superficie', () => {
  const e = accionManual('ASCENDER', 6, v({ profundidad: ['ENTERO', 4], bateria: ['REAL', 50] }), 1);
  assert.equal(e.instruccion, 'ASCENDER()');
  assert.deepEqual(e.accion, { nombre: 'ASCENDER', argumentos: [] });
  assert.equal(e.variables.profundidad.valor, 0);
  assert.equal(e.variables.bateria.valor, 47);
});

test('DESCENDER no pasa del fondo (80 m)', () => {
  assert.equal(accionManual('DESCENDER', 10, v({ profundidad: ['ENTERO', 75] }), 1).variables.profundidad.valor, 80);
});

test('AVANZAR, FLOTAR y ESCANEAR no cambian la profundidad', () => {
  const base = v({ profundidad: ['ENTERO', 20], bateria: ['REAL', 50], mision: ['CADENA', 'Arrecife'] });
  const a = accionManual('AVANZAR', 6, base, 1);
  assert.deepEqual(a.accion, { nombre: 'AVANZAR', argumentos: [6] });
  assert.equal(a.variables.profundidad.valor, 20); assert.equal(a.variables.bateria.valor, 47);
  assert.equal(a.variables.mision.valor, 'Arrecife');
  const f = accionManual('FLOTAR', 6, base, 1);
  assert.equal(f.instruccion, 'FLOTAR()'); assert.equal(f.variables.bateria.valor, 49.5);
  const s = accionManual('ESCANEAR', 6, base, 1);
  assert.equal(s.instruccion, 'ESCANEAR(90)');
  assert.deepEqual(s.accion, { nombre: 'ESCANEAR', argumentos: [90] });
  assert.equal(s.variables.bateria.valor, 49);
  assert.deepEqual(GASTO_BATERIA, { porPotencia: 0.5, FLOTAR: 0.5, ESCANEAR: 1 });
});

test('la batería no baja de 0 y sin batería la acción es un error', () => {
  const casi = accionManual('AVANZAR', 10, v({ bateria: ['REAL', 2] }), 1);
  assert.equal(casi.variables.bateria.valor, 0);
  const sin = accionManual('DESCENDER', 6, v({ profundidad: ['ENTERO', 30], bateria: ['REAL', 0] }), 2);
  assert.equal(sin.tipo, 'error_ejecucion');
  assert.equal(sin.accion, null);
  assert.equal(sin.variables.profundidad.valor, 30);
  assert.deepEqual(sin.error, { linea: null, descripcion: 'Batería agotada: usa «Detener» para recargar.' });
});

test('sin errores de redondeo en la batería', () => {
  let vars = v({ bateria: ['REAL', 100] });
  for (let i = 0; i < 10; i += 1) vars = accionManual('ESCANEAR', 3, vars, i).variables;
  assert.equal(accionManual('AVANZAR', 3, vars, 11).variables.bateria.valor, 88.5);
});

test('texto de la instrucción manual', () => {
  const e = accionManual('DESCENDER', 6, {}, 1);
  assert.equal(textoInstruccion(e), 'Manual: DESCENDER(6)');
  const sin = accionManual('FLOTAR', 6, v({ bateria: ['REAL', 0] }), 2);
  assert.equal(textoInstruccion(sin), 'Manual: Batería agotada: usa «Detener» para recargar.');
});
