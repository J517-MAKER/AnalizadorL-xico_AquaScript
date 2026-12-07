// =============================================================================
// tramos.test.js — Pruebas de la lógica de resaltado del editor
// Ejecutar:  npm test
// Verifica que texto + tokens + errores + posición de lectura se conviertan en
// tramos con las clases CSS correctas, sin depender del navegador.
// =============================================================================

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analizar, Analizador } from '../src/lexico/escaner.js';
import { calcularTramos, estadoLectura, claseDeToken } from '../src/vistas/tramos.js';

const leer = (nombre) => readFileSync(new URL(`../ejemplos/${nombre}`, import.meta.url), 'utf8');
const texto = (tramos) => tramos.filter((t) => !t.sintetico).map((t) => t.texto).join('');
const tramoDe = (tramos, lexema) => tramos.find((t) => t.texto === lexema);
const colorear = (fuente) => calcularTramos(fuente, analizar(fuente));
const ordenadas = (clases) => [...clases].sort();

// -----------------------------------------------------------------------------
describe('Resaltado del código completo', () => {
  test('los tramos reconstruyen el texto exacto', () => {
    for (const f of ['programa_4_1.aqua', 'errores_lexicos.aqua', 'operadores.aqua']) {
      const fuente = leer(f);
      assert.equal(texto(colorear(fuente)), fuente, f);
    }
  });

  test('clases por categoría', () => {
    const t = colorear('INICIO ENTERO potencia = 6; REAL b = 92.5; SI (b <= 2) "Hola" // nota');
    assert.deepEqual(tramoDe(t, 'INICIO').clases, ['tk-reservada', 'tk-estructura']);
    assert.deepEqual(tramoDe(t, 'ENTERO').clases, ['tk-reservada', 'tk-tipos']);
    assert.deepEqual(tramoDe(t, 'SI').clases, ['tk-reservada', 'tk-control']);
    assert.deepEqual(tramoDe(t, 'potencia').clases, ['tk-identificador']);
    assert.deepEqual(tramoDe(t, '92.5').clases, ['tk-numero']);
    assert.deepEqual(tramoDe(t, '"Hola"').clases, ['tk-cadena']);
    assert.deepEqual(tramoDe(t, '<=').clases, ['tk-operador']);
    assert.deepEqual(tramoDe(t, ';').clases, ['tk-delimitador']);
    assert.deepEqual(tramoDe(t, '// nota').clases, ['tk-comentario']);
    assert.equal(tramoDe(t, '<=').titulo, 'T07 · Operador relacional');
  });

  test('acciones del dron', () => {
    assert.deepEqual(tramoDe(colorear('DESCENDER(6);'), 'DESCENDER').clases, ['tk-reservada', 'tk-acciones']);
  });

  test('claseDeToken de un entero', () => {
    assert.deepEqual(claseDeToken({ codigo: 'T03', lexema: '6' }), ['tk-numero']);
  });

  test('errores: clase tk-error y título con código y tipo', () => {
    const t = colorear('x = 3.4.5;');
    assert.deepEqual(tramoDe(t, '3.4.5').clases, ['tk-error']);
    assert.equal(tramoDe(t, '3.4.5').titulo, 'E05 · Número mal formado');
  });

  test('E03 al final del archivo sin salto de línea', () => {
    const t = colorear('MOSTRAR("Hola');
    assert.equal(tramoDe(t, '"Hola').titulo, 'E03 · Cadena sin cerrar');
  });

  test('acentos: dentro de cadena es T05, fuera es E01', () => {
    const t = colorear('"Misión" á');
    assert.deepEqual(tramoDe(t, '"Misión"').clases, ['tk-cadena']);
    assert.deepEqual(tramoDe(t, 'á').clases, ['tk-error']);
  });

  test('finales de línea \\r\\n: índices correctos', () => {
    const t = colorear('ENTERO x;\r\nREAL y;');
    assert.equal(tramoDe(t, 'REAL').desde, 11);
  });

  test('texto vacío', () => {
    assert.deepEqual(colorear(''), []);
    const t = calcularTramos('', { tokens: [], errores: [], lectura: { leidoHasta: 0, lexema: null, cursor: 0 } });
    assert.deepEqual(t.map((x) => [x.texto, x.clases, x.sintetico]), [[' ', ['cursor'], true]]);
  });
});

// -----------------------------------------------------------------------------
describe('Posición de lectura a partir de los eventos', () => {
  const eventos = new Analizador('x <= 2.5;').ejecutarTodo();

  test('inicio', () => {
    assert.deepEqual(estadoLectura(eventos.find((e) => e.tipo === 'inicio')), { leidoHasta: 0, lexema: null, cursor: 0 });
  });

  test('espacio', () => {
    const e = eventos.find((x) => x.tipo === 'espacio' && x.posicion.indice === 1);
    assert.deepEqual(estadoLectura(e), { leidoHasta: 2, lexema: null, cursor: 1 });
  });

  test('transición a mitad de un lexema', () => {
    const e = eventos.find((x) => x.tipo === 'transicion' && x.lexemaParcial === '<');
    assert.deepEqual(estadoLectura(e), { leidoHasta: 3, lexema: { desde: 2, hasta: 3 }, cursor: 2 });
  });

  test('token aceptado: el carácter de anticipación no se consumió', () => {
    const e = eventos.find((x) => x.tipo === 'token' && x.token.lexema === '<=');
    assert.deepEqual(estadoLectura(e), { leidoHasta: 4, lexema: null, cursor: 4 });
  });

  test('fin: sin lectura parcial', () => {
    assert.equal(estadoLectura(eventos.at(-1)), null);
  });

  test('error E01: el carácter inválido sí se consume', () => {
    const e = new Analizador('@x').ejecutarTodo().find((x) => x.tipo === 'error');
    assert.deepEqual(estadoLectura(e), { leidoHasta: 1, lexema: null, cursor: 0 });
  });
});

// -----------------------------------------------------------------------------
describe('Análisis parcial', () => {
  test('gris lo no leído, recuadro del lexema y cursor', () => {
    const t = calcularTramos('ab cd', {
      tokens: [], errores: [], lectura: { leidoHasta: 3, lexema: { desde: 3, hasta: 4 }, cursor: 3 },
    });
    assert.equal(texto(t), 'ab cd');
    for (const x of t.filter((x) => x.desde < 3)) assert.ok(!x.clases.includes('no-leido'));
    assert.deepEqual(ordenadas(tramoDe(t, 'c').clases), ['cursor', 'en-lexema', 'lexema-fin', 'lexema-inicio', 'no-leido']);
    assert.deepEqual(tramoDe(t, 'd').clases, ['no-leido']);
  });

  test('el recuadro del lexema marca su inicio y su fin aunque el cursor lo parta', () => {
    // 'abc' en construcción, leído hasta la 'c' (el cursor está en la 'c').
    const t = calcularTramos('abc d', {
      tokens: [], errores: [], lectura: { leidoHasta: 3, lexema: { desde: 0, hasta: 3 }, cursor: 2 },
    });
    const conLexema = t.filter((x) => x.clases.includes('en-lexema'));
    assert.equal(conLexema.map((x) => x.texto).join(''), 'abc');
    assert.ok(conLexema[0].clases.includes('lexema-inicio'));
    assert.ok(conLexema.at(-1).clases.includes('lexema-fin'));
    assert.equal(t.filter((x) => x.clases.includes('lexema-inicio')).length, 1);
    assert.equal(t.filter((x) => x.clases.includes('lexema-fin')).length, 1);
  });

  test('sin analizar (tras «Reiniciar»): todo gris y sin cursor', () => {
    const sinLeer = { leidoHasta: 0, lexema: null, cursor: null };
    const t = calcularTramos('ab\ncd', { tokens: [], errores: [], lectura: sinLeer });
    assert.equal(texto(t), 'ab\ncd');
    assert.ok(t.every((x) => x.clases.includes('no-leido') && !x.clases.includes('cursor')));
    assert.deepEqual(calcularTramos('', { tokens: [], errores: [], lectura: sinLeer }), []);
  });

  test('cursor sobre un salto de línea: tramo sintético antes del \\n', () => {
    const t = calcularTramos('a\nb', { tokens: [], errores: [], lectura: { leidoHasta: 1, lexema: null, cursor: 1 } });
    const i = t.findIndex((x) => x.sintetico);
    assert.ok(i >= 0);
    assert.equal(t[i].texto, ' ');
    assert.deepEqual(t[i].clases, ['cursor']);
    assert.ok(t[i + 1].texto.startsWith('\n'));
    assert.equal(texto(t), 'a\nb');
  });
});
