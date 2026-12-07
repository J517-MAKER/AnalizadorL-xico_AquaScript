// =============================================================================
// sintactico.test.js — Pruebas del parser, el verificador semántico y el
// intérprete (Actividades 5.1 y 5.2)
// =============================================================================

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compilar, Interprete, formatear, MAXIMO_PASOS } from '../src/sintactico/interprete.js';
import { TIPO_EJECUCION } from '../src/contrato.js';

const leer = (nombre) => readFileSync(new URL(`../ejemplos/${nombre}`, import.meta.url), 'utf8');
const programa = (cuerpo) => `INICIO\n${cuerpo}\nFIN`;
const errores = (fuente) => compilar(fuente).errores.map((e) => [e.codigo, e.linea]);
const ejecutar = (fuente) => new Interprete(fuente).ejecutarTodo();
const salidas = (fuente) => ejecutar(fuente).filter((e) => e.tipo === TIPO_EJECUCION.SALIDA).map((e) => e.salida);
const ultimo = (fuente) => ejecutar(fuente).at(-1);

// -----------------------------------------------------------------------------
describe('Programa de la Actividad 4.1', () => {
  test('compila sin errores léxicos, sintácticos ni semánticos', () => {
    assert.deepEqual(compilar(leer('programa_4_1.aqua')).errores, []);
  });

  test('produce la secuencia de líneas esperada (45 eventos)', () => {
    const eventos = ejecutar(leer('programa_4_1.aqua'));
    assert.equal(eventos.length, 45);
    const lineas = eventos.map((e) => e.linea);
    assert.deepEqual(lineas.slice(0, 9), [4, 5, 6, 7, 9, 10, 12, 13, 14]);
    // 45, 47, …, 59: ocho vueltas del MIENTRAS; con 61 la condición es falsa (línea 20 evaluada 9 veces)
    assert.equal(lineas.filter((l) => l === 20).length, 9);
    // bateria queda en 80: el SI de la línea 28 es falso y no se ejecutan las líneas 29 y 30
    assert.deepEqual(lineas.slice(-5), [23, 20, 26, 28, 33]);
  });

  test('estado final de las variables y salida de MOSTRAR', () => {
    const fin = ultimo(leer('programa_4_1.aqua'));
    assert.equal(fin.tipo, TIPO_EJECUCION.FIN);
    assert.deepEqual(fin.variables.profundidad, { tipo: 'ENTERO', valor: 61 });
    assert.deepEqual(fin.variables.bateria, { tipo: 'REAL', valor: 80 });
    assert.deepEqual(salidas(leer('programa_4_1.aqua')), ['Mision: Inspeccion arrecife', 'Iniciando exploracion']);
  });

  test('las acciones llegan con argumentos evaluados y las condiciones con su valor', () => {
    const eventos = ejecutar(leer('programa_4_1.aqua'));
    assert.deepEqual(eventos.find((e) => e.accion?.nombre === 'DESCENDER').accion, { nombre: 'DESCENDER', argumentos: [6] });
    const si = eventos.find((e) => e.linea === 12);
    assert.deepEqual(si.condicion, { texto: 'bateria > 25', valor: true });
    assert.equal(si.instruccion, 'SI (bateria > 25)');
  });

  test('la potencia sale del código (lo que reescribe el deslizador)', () => {
    const fuente = leer('programa_4_1.aqua').replace('ENTERO potencia = 6;', 'ENTERO potencia = 9;');
    const avanzar = ejecutar(fuente).find((e) => e.accion?.nombre === 'AVANZAR');
    assert.deepEqual(avanzar.accion.argumentos, [9]);
  });
});

// -----------------------------------------------------------------------------
describe('Gramática: construcciones válidas', () => {
  test('declaración sin valor inicial toma el valor por defecto', () => {
    const fin = ultimo(programa('ENTERO a;\nREAL b;\nCADENA c;'));
    assert.deepEqual(fin.variables, {
      a: { tipo: 'ENTERO', valor: 0 }, b: { tipo: 'REAL', valor: 0 }, c: { tipo: 'CADENA', valor: '' },
    });
  });

  test('precedencia: * y / antes que + y -; paréntesis y menos unario', () => {
    const fin = ultimo(programa('ENTERO a = 2 + 3 * 4;\nENTERO b = (2 + 3) * 4;\nENTERO c = -5 + 2;\nENTERO d = 10 - 2 - 3;'));
    assert.equal(fin.variables.a.valor, 14);
    assert.equal(fin.variables.b.valor, 20);
    assert.equal(fin.variables.c.valor, -3);
    assert.equal(fin.variables.d.valor, 5); // asociativo a la izquierda
  });

  test('SI con SINO y MIENTRAS anidados', () => {
    const fuente = programa([
      'ENTERO i = 0;',
      'ENTERO pares = 0;',
      'MIENTRAS (i < 4) HACER',
      '  SI (i == 0) ENTONCES pares = pares + 1; SINO SI (i == 2) ENTONCES pares = pares + 1; FIN_SI FIN_SI',
      '  i = i + 1;',
      'FIN_MIENTRAS',
    ].join('\n'));
    assert.deepEqual(compilar(fuente).errores, []);
    assert.equal(ultimo(fuente).variables.pares.valor, 2);
  });

  test('+ con una cadena concatena; los REAL enteros se muestran con .0', () => {
    assert.deepEqual(salidas(programa('REAL b = 80;\nMOSTRAR("Bateria: " + b);\nMOSTRAR(7 / 2);\nMOSTRAR(1 + 2);')),
      ['Bateria: 80.0', '3.5', '3']);
    assert.equal(formatear({ tipo: 'REAL', valor: 0.1 + 0.2 }), String(0.1 + 0.2)); // el redondeo ocurre al operar
    assert.deepEqual(salidas(programa('REAL x = 0.1 + 0.2;\nMOSTRAR(x);')), ['0.3']);
  });

  test('REAL acepta un ENTERO', () => {
    assert.deepEqual(errores(programa('ENTERO a = 4;\nREAL r = a;')), []);
  });

  test('las cadenas se comparan con == y !=', () => {
    assert.deepEqual(salidas(programa('CADENA m = "A";\nSI (m == "A") ENTONCES MOSTRAR("ok"); FIN_SI')), ['ok']);
  });

  test('los comentarios no afectan al parser', () => {
    assert.deepEqual(errores(programa('// nada\nENTERO a = 1; // fin de línea')), []);
  });
});

// -----------------------------------------------------------------------------
describe('Errores sintácticos (S)', () => {
  test('falta punto y coma: se reporta en la línea donde debía ir', () => {
    const [e] = compilar(programa('ENTERO a = 1\nENTERO b = 2;')).errores;
    assert.equal(e.codigo, 'S02');
    assert.equal(e.linea, 2);
    assert.match(e.mensaje, /falta «;» después de «1»/);
  });

  test('SI sin FIN_SI se reporta una sola vez', () => {
    const errs = compilar(programa('SI (1 < 2) ENTONCES\n  MOSTRAR("x");')).errores;
    assert.deepEqual(errs.map((e) => e.codigo), ['S03']);
  });

  test('la condición necesita paréntesis', () => {
    const [e] = compilar(programa('ENTERO a = 1;\nSI a > 0 ENTONCES FIN_SI')).errores;
    assert.equal(e.codigo, 'S01');
    assert.match(e.mensaje, /la condición va entre paréntesis/);
  });

  test('ASCENDER y FLOTAR no reciben argumentos; DESCENDER sí', () => {
    assert.equal(compilar(programa('ASCENDER(3);')).errores[0].codigo, 'S01');
    assert.equal(compilar(programa('DESCENDER();')).errores[0].codigo, 'S01');
  });

  test('recupera y reporta varios errores en una pasada', () => {
    const errs = compilar(programa('ENTERO a = ;\nENTERO b = 2\nMOSTRAR("ok";\nENTERO c = 3;')).errores;
    assert.deepEqual(errs.map((e) => [e.codigo, e.linea]), [['S01', 2], ['S02', 3], ['S01', 4]]);
  });

  test('estructura: INICIO al principio, FIN al final y nada después', () => {
    assert.equal(compilar('ENTERO a = 1;\nFIN').errores[0].codigo, 'S04');
    assert.equal(compilar('INICIO\nENTERO a = 1;').errores[0].codigo, 'S04');
    assert.equal(compilar('INICIO\nFIN\nMOSTRAR("x");').errores[0].codigo, 'S04');
  });

  test('si hay errores léxicos no se intenta el análisis sintáctico', () => {
    const r = compilar(programa('ENTERO a = 45.;'));
    assert.deepEqual(r.lexicos.map((e) => e.codigo), ['E02']);
    assert.deepEqual(r.sintacticos, []);
  });
});

// -----------------------------------------------------------------------------
describe('Errores semánticos (M)', () => {
  test('variable no declarada y doble declaración', () => {
    assert.deepEqual(errores(programa('x = 1;')), [['M01', 2]]);
    assert.deepEqual(errores(programa('ENTERO a = 1;\nENTERO a = 2;')), [['M02', 3]]);
    assert.deepEqual(errores(programa('ENTERO a = a + 1;')), [['M01', 2]]);
  });

  test('ENTERO no recibe REAL (decisión del equipo) y / siempre da REAL', () => {
    assert.deepEqual(errores(programa('ENTERO x = 2.5;')), [['M03', 2]]);
    assert.deepEqual(errores(programa('ENTERO x = 7 / 2;')), [['M03', 2]]);
  });

  test('operaciones y comparaciones con cadenas', () => {
    assert.deepEqual(errores(programa('CADENA m = "a" - "b";')), [['M03', 2]]);
    assert.deepEqual(errores(programa('CADENA m = "a";\nSI (m > 1) ENTONCES FIN_SI')), [['M03', 3]]);
    assert.deepEqual(errores(programa('CADENA m = 5;')), [['M03', 2]]);
  });

  test('las acciones del dron reciben números', () => {
    assert.deepEqual(errores(programa('DESCENDER("rápido");')), [['M03', 2]]);
  });
});

// -----------------------------------------------------------------------------
describe('Ejecución (X) e interfaz de la fuente', () => {
  test('división entre cero detiene el programa', () => {
    const e = ultimo(programa('ENTERO a = 0;\nREAL r = 5 / a;'));
    assert.equal(e.tipo, TIPO_EJECUCION.ERROR);
    assert.equal(e.error.codigo, 'X01');
    assert.equal(e.linea, 3);
  });

  test('argumentos fuera de rango: ESCANEAR(500), DESCENDER(11)', () => {
    assert.equal(ultimo(programa('ESCANEAR(500);')).error.codigo, 'X02');
    assert.equal(ultimo(programa('DESCENDER(11);')).error.codigo, 'X02');
    assert.equal(ultimo(programa('ESCANEAR(360);\nDESCENDER(0);')).tipo, TIPO_EJECUCION.FIN);
  });

  test('un ciclo infinito se corta con X03', () => {
    const e = ultimo(programa('ENTERO i = 0;\nMIENTRAS (i < 1) HACER\n  FLOTAR();\nFIN_MIENTRAS'));
    assert.equal(e.error.codigo, 'X03');
    assert.ok(MAXIMO_PASOS >= 1000);
  });

  test('variable declarada en un SI que no se ejecutó: X04', () => {
    const e = ultimo(programa('SI (1 > 2) ENTONCES\n  ENTERO a = 1;\nFIN_SI\nMOSTRAR(a);'));
    assert.equal(e.error.codigo, 'X04');
  });

  test('con errores de compilación, paso() devuelve un único error_ejecucion', () => {
    const it = new Interprete(programa('ENTERO a = 1'));
    const e = it.paso();
    assert.equal(e.tipo, TIPO_EJECUCION.ERROR);
    assert.match(e.error.descripcion, /no se puede ejecutar/);
    assert.equal(it.terminado, true);
    assert.equal(it.paso(), null);
  });

  test('interfaz acordada: paso(), terminado, reiniciar(), esDemo, cargar()', () => {
    const it = new Interprete(programa('MOSTRAR("a");'));
    assert.equal(it.esDemo, false);
    assert.equal(it.paso().paso, 1);
    assert.equal(it.paso().tipo, TIPO_EJECUCION.FIN);
    assert.equal(it.terminado, true);
    it.reiniciar();
    assert.equal(it.terminado, false);
    assert.equal(it.paso().salida, 'a');
    it.cargar(programa('MOSTRAR("b");'));
    assert.equal(it.paso().salida, 'b');
  });

  test('cada evento trae los campos del contrato y es serializable', () => {
    for (const e of ejecutar(leer('programa_4_1.aqua'))) {
      const copia = JSON.parse(JSON.stringify(e));
      for (const campo of ['paso', 'tipo', 'linea', 'instruccion', 'accion', 'condicion', 'variables', 'salida', 'error']) {
        assert.ok(campo in copia, `falta ${campo}`);
      }
    }
  });
});
