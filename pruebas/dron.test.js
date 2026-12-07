// =============================================================================
// dron.test.js — Pruebas de los cálculos de la escena del dron
// Ejecutar:  npm test
// Verifica, sin navegador, cómo se traducen las variables del programa y las
// acciones a posiciones, barras, intensidades y textos de la escena.
// =============================================================================

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  profundidadAY, oscuridadAgua, datosPanel, intensidadAccion, anguloSonar, textoInstruccion,
} from '../src/vistas/dron-calculos.js';

const v = (o) => Object.fromEntries(Object.entries(o).map(([k, [tipo, valor]]) => [k, { tipo, valor }]));

test('profundidad → posición vertical', () => {
  assert.equal(profundidadAY(0), 40); assert.equal(profundidadAY(40), 200);
  assert.equal(profundidadAY(60), 280); assert.equal(profundidadAY(80), 360);
  assert.equal(profundidadAY(100), 360); assert.equal(profundidadAY(-5), 40);
  assert.equal(profundidadAY(undefined), 40);
});

test('oscuridad del agua', () => {
  assert.equal(oscuridadAgua(0), 0); assert.equal(oscuridadAgua(40), 0.5);
  assert.equal(oscuridadAgua(120), 1); assert.equal(oscuridadAgua(undefined), 0);
});

test('panel: batería', () => {
  assert.deepEqual(datosPanel(v({ bateria: ['REAL', 92.5] })).bateria, { texto: '92.5 %', porcentaje: 92.5, estado: 'bien' });
  assert.equal(datosPanel(v({ bateria: ['REAL', 25] })).bateria.estado, 'alerta');
  assert.equal(datosPanel(v({ bateria: ['REAL', 120] })).bateria.porcentaje, 100);
  assert.equal(datosPanel(v({ bateria: ['REAL', -3] })).bateria.porcentaje, 0);
});

test('panel: profundidad', () => {
  assert.deepEqual(datosPanel(v({ profundidad: ['ENTERO', 45] })).profundidad, { texto: '45 m', porcentaje: 56.25, estado: 'normal' });
  // ≥ 60 m es un aviso (ámbar), no un error (rojo): solo es un indicador.
  assert.equal(datosPanel(v({ profundidad: ['ENTERO', 60] })).profundidad.estado, 'aviso');
  assert.deepEqual(datosPanel(v({ profundidad: ['ENTERO', 100] })).profundidad, { texto: '100 m', porcentaje: 100, estado: 'aviso' });
});

test('panel: variables que faltan muestran —', () => {
  const p = datosPanel({});
  assert.deepEqual(p.bateria, { texto: '—', porcentaje: 0, estado: 'sin-dato' });
  assert.deepEqual(p.profundidad, { texto: '—', porcentaje: 0, estado: 'sin-dato' });
  assert.equal(p.potencia.texto, '—'); assert.equal(p.mision.texto, '—');
  assert.equal(datosPanel(undefined).bateria.estado, 'sin-dato');
  assert.equal(datosPanel(v({ bateria: ['CADENA', 'llena'] })).bateria.estado, 'sin-dato');
});

test('panel: potencia y misión', () => {
  const p = datosPanel(v({ potencia: ['ENTERO', 6], mision: ['CADENA', 'Inspeccion arrecife'] }));
  assert.equal(p.potencia.texto, '6'); assert.equal(p.mision.texto, 'Inspeccion arrecife');
});

test('intensidad de las acciones', () => {
  assert.equal(intensidadAccion('DESCENDER', [6]), 0.6);
  assert.equal(intensidadAccion('AVANZAR', [15]), 1);
  assert.equal(intensidadAccion('AVANZAR', [-2]), 0);
  assert.equal(intensidadAccion('AVANZAR', ['seis']), 0);
  assert.equal(intensidadAccion('ASCENDER', []), 0.5);
  assert.equal(intensidadAccion('FLOTAR', []), 0.5);
  assert.equal(intensidadAccion('ESCANEAR', [90]), 0.25);
});

test('ángulo del sonar acotado', () => {
  assert.equal(anguloSonar(90), 90); assert.equal(anguloSonar(500), 360);
  assert.equal(anguloSonar(-10), 0); assert.equal(anguloSonar('x'), 0);
});

test('texto de la instrucción en curso', () => {
  const base = { variables: {}, accion: null, condicion: null, salida: null, error: null };
  assert.equal(textoInstruccion({ ...base, tipo: 'instruccion', linea: 21, instruccion: 'ESCANEAR(90)' }), 'Línea 21: ESCANEAR(90)');
  assert.equal(textoInstruccion({ ...base, tipo: 'instruccion', linea: 20, instruccion: 'MIENTRAS (profundidad < 60)', condicion: { texto: 'profundidad < 60', valor: false } }), 'Línea 20: MIENTRAS (profundidad < 60) → falso');
  assert.equal(textoInstruccion({ ...base, tipo: 'instruccion', linea: 12, instruccion: 'SI (bateria > 25)', condicion: { texto: 'bateria > 25', valor: true } }), 'Línea 12: SI (bateria > 25) → verdadero');
  assert.equal(textoInstruccion({ ...base, tipo: 'salida', linea: 9, instruccion: 'MOSTRAR("Mision: " + mision)' }), 'Línea 9: MOSTRAR("Mision: " + mision)');
  assert.equal(textoInstruccion({ ...base, tipo: 'error_ejecucion', linea: 7, instruccion: 'x = 1 / 0', error: { linea: 7, descripcion: 'división entre cero' } }), 'Línea 7: división entre cero');
  assert.equal(textoInstruccion({ ...base, tipo: 'fin_ejecucion', linea: 33, instruccion: 'FIN' }), 'Programa terminado');
});
