// =============================================================================
// lexico.test.js — Pruebas automatizadas del analizador léxico
// Ejecutar:  npm test   (equivale a: node --test, que busca los *.test.js)
// La sección "Casos de la guía" corresponde a la tabla de la Fase 5.
// =============================================================================

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analizar, Analizador, escanear } from '../src/lexico/escaner.js';
import { PALABRAS_RESERVADAS, TOKENS } from '../src/lexico/tokens.js';
import { AUTOMATAS, seleccionarAFD, tablaDelta, aristas } from '../src/lexico/afd.js';
import { TIPO_EVENTO } from '../src/contrato.js';

const leer = (nombre) => readFileSync(new URL(`../ejemplos/${nombre}`, import.meta.url), 'utf8');
const codigos = (fuente) => analizar(fuente).tokens.map((t) => t.codigo);
const lexemas = (fuente) => analizar(fuente).tokens.map((t) => t.lexema);
const errores = (fuente) => analizar(fuente).errores.map((e) => [e.codigo, e.lexema]);

// -----------------------------------------------------------------------------
describe('Casos de la guía (Fase 5: 3 válidos, 3 inválidos/límite)', () => {
  test('Válido 1: el programa completo de la Actividad 4.1 no tiene errores', () => {
    const { tokens, errores: errs } = analizar(leer('programa_4_1.aqua'));
    assert.equal(errs.length, 0);
    // Las 18 palabras reservadas aparecen y se reconocen como T01.
    const reservadas = new Set(tokens.filter((t) => t.codigo === 'T01').map((t) => t.lexema));
    assert.deepEqual([...reservadas].sort(), [...PALABRAS_RESERVADAS].sort());
    // Identificadores del programa.
    const ids = new Set(tokens.filter((t) => t.codigo === 'T02').map((t) => t.lexema));
    assert.deepEqual([...ids].sort(), ['bateria', 'mision', 'potencia', 'profundidad']);
  });

  test('Válido 2: declaración con real y coincidencia más larga en <=', () => {
    const fuente = 'REAL bateria = 92.5;\nSI (bateria <= 25) ENTONCES';
    assert.deepEqual(codigos(fuente), ['T01', 'T02', 'T08', 'T04', 'T11', 'T01', 'T09', 'T02', 'T07', 'T03', 'T10', 'T01']);
    assert.equal(analizar(fuente).tokens[8].lexema, '<=');
  });

  test('Válido 3: casos límite válidos (_distancia, velocidad2, FIN_SI, cadena con espacios)', () => {
    const fuente = '_distancia velocidad2 FIN_SI FIN "Zona segura" 100 25.8';
    assert.deepEqual(codigos(fuente), ['T02', 'T02', 'T01', 'T01', 'T05', 'T03', 'T04']);
    assert.equal(analizar(fuente).errores.length, 0);
  });

  test('Inválido 1: número incompleto 45. (E02)', () => {
    assert.deepEqual(errores('REAL potencia = 45.;'), [['E02', '45.']]);
  });

  test('Inválido 2: identificador que inicia con dígito 8abc (E04)', () => {
    assert.deepEqual(errores('ENTERO 8abc = 1;'), [['E04', '8abc']]);
  });

  test('Inválido 3: cadena sin cerrar y carácter inválido @ (E03, E01)', () => {
    assert.deepEqual(errores('MOSTRAR("Hola);\n@robot = 1;'), [['E03', '"Hola);'], ['E01', '@']]);
  });
});

// -----------------------------------------------------------------------------
describe('Palabras reservadas e identificadores', () => {
  test('son exactamente 18', () => assert.equal(PALABRAS_RESERVADAS.size, 18));

  test('distingue mayúsculas y minúsculas', () => {
    assert.deepEqual(codigos('SI si Descender DESCENDER'), ['T01', 'T02', 'T02', 'T01']);
  });

  test('FIN_SI no se parte en FIN + _SI; FIN_SIX es identificador', () => {
    assert.deepEqual(lexemas('FIN_SI FIN_MIENTRAS FIN_SIX'), ['FIN_SI', 'FIN_MIENTRAS', 'FIN_SIX']);
    assert.deepEqual(codigos('FIN_SI FIN_MIENTRAS FIN_SIX'), ['T01', 'T01', 'T02']);
  });

  test('acentos y ñ fuera de cadenas producen E01', () => {
    assert.deepEqual(errores('año'), [['E01', 'ñ']]);
  });
});

// -----------------------------------------------------------------------------
describe('Números', () => {
  test('enteros y reales', () => {
    assert.deepEqual(codigos('40 0 007 92.5 0.5'), ['T03', 'T03', 'T03', 'T04', 'T04']);
  });

  test('3.4.5 es un solo error E05', () => {
    assert.deepEqual(errores('3.4.5'), [['E05', '3.4.5']]);
  });

  test('un negativo son dos tokens: - y el número', () => {
    assert.deepEqual(codigos('-5'), ['T06', 'T03']);
  });

  test('45. al final del archivo también es E02', () => {
    assert.deepEqual(errores('45.'), [['E02', '45.']]);
  });
});

// -----------------------------------------------------------------------------
describe('Cadenas y comentarios', () => {
  test('la cadena admite acentos y símbolos', () => {
    const { tokens, errores: errs } = analizar('"Misión @ 100% ñ"');
    assert.equal(errs.length, 0);
    assert.equal(tokens[0].codigo, 'T05');
  });

  test('la cadena sin cerrar no se come la siguiente línea', () => {
    const { tokens, errores: errs } = analizar('MOSTRAR("abc\nFIN');
    assert.equal(errs[0].codigo, 'E03');
    assert.equal(tokens.at(-1).lexema, 'FIN');
    assert.equal(tokens.at(-1).linea, 2);
  });

  test('comentario: T12 descartado, no pasa al parser', () => {
    const { tokens, tokensSintacticos } = analizar('// nota\nFIN');
    assert.equal(tokens[0].codigo, 'T12');
    assert.equal(tokens[0].descartado, true);
    assert.deepEqual(tokensSintacticos.map((t) => t.lexema), ['FIN']);
  });

  test('/ solo es división, // es comentario', () => {
    assert.deepEqual(codigos('a / b // fin'), ['T02', 'T06', 'T02', 'T12']);
  });
});

// -----------------------------------------------------------------------------
describe('Operadores y delimitadores (coincidencia más larga)', () => {
  test('relacionales, asignación y aritméticos', () => {
    const fuente = '< <= > >= == != = + - * /';
    assert.deepEqual(codigos(fuente), ['T07', 'T07', 'T07', 'T07', 'T07', 'T07', 'T08', 'T06', 'T06', 'T06', 'T06']);
    assert.deepEqual(lexemas(fuente), ['<', '<=', '>', '>=', '==', '!=', '=', '+', '-', '*', '/']);
  });

  test('sin espacios también aplica la coincidencia más larga', () => {
    assert.deepEqual(lexemas('a<=b==c'), ['a', '<=', 'b', '==', 'c']);
  });

  test('paréntesis y punto y coma tienen código propio', () => {
    assert.deepEqual(codigos('();'), ['T09', 'T10', 'T11']);
  });

  test('operadores lógicos no existen: &&, || y ! solo son E06', () => {
    assert.deepEqual(errores('a && b || !c'), [['E06', '&&'], ['E06', '||'], ['E06', '!']]);
  });
});

// -----------------------------------------------------------------------------
describe('Recuperación y posiciones', () => {
  test('reporta todos los errores del archivo de ejemplo en una sola pasada', () => {
    const errs = analizar(leer('errores_lexicos.aqua')).errores;
    assert.deepEqual(errs.map((e) => [e.codigo, e.linea]), [
      ['E02', 3], ['E03', 4], ['E01', 5], ['E04', 6], ['E05', 7], ['E06', 8], ['E01', 9],
    ]);
  });

  test('línea y columna correctas, también con saltos de Windows (\\r\\n)', () => {
    const { tokens } = analizar('INICIO\r\n  ENTERO x;\r\nFIN');
    const x = tokens.find((t) => t.lexema === 'x');
    assert.deepEqual([x.linea, x.columna], [2, 10]);
    assert.equal(tokens.at(-1).linea, 3);
  });
});

// -----------------------------------------------------------------------------
describe('Paso a paso y contrato JSON', () => {
  test('92.5 recorre q0→q1→q1→q2→q3 en el AFD de números', () => {
    const transiciones = [...escanear('92.5')]
      .filter((e) => e.tipo === TIPO_EVENTO.TRANSICION)
      .map((e) => `${e.estadoAnterior}->${e.estadoActual}`);
    assert.deepEqual(transiciones, ['q0->q1', 'q1->q1', 'q1->q2', 'q2->q3']);
  });

  test('pasoToken avanza hasta el siguiente token', () => {
    const a = new Analizador('SI x');
    a.pasoCaracter(); // inicio
    const eventos = a.pasoToken();
    assert.equal(eventos.at(-1).tipo, TIPO_EVENTO.TOKEN);
    assert.equal(eventos.at(-1).token.lexema, 'SI');
    a.ejecutarTodo();
    assert.equal(a.terminado, true);
    assert.equal(a.ultimo.tokens.length, 2);
  });

  test('cada evento es serializable a JSON y trae los campos del contrato', () => {
    for (const e of escanear('SI (x <= 2.5) ENTONCES @')) {
      const copia = JSON.parse(JSON.stringify(e));
      for (const campo of ['paso', 'tipo', 'posicion', 'caracter', 'afd', 'estadoAnterior', 'estadoActual', 'lexemaParcial', 'tokens', 'errores']) {
        assert.ok(campo in copia, `falta ${campo} en evento ${e.tipo}`);
      }
    }
  });
});

// -----------------------------------------------------------------------------
describe('Coherencia de los AFD (datos para el visualizador)', () => {
  test('cada estado tiene coordenadas y cada destino de δ existe', () => {
    for (const afd of AUTOMATAS) {
      for (const [q, info] of Object.entries(afd.estados)) {
        assert.ok(Number.isFinite(info.x) && Number.isFinite(info.y), `${afd.id}.${q} sin coordenadas`);
      }
      for (const salidas of Object.values(afd.delta)) {
        for (const destino of Object.values(salidas)) assert.ok(destino in afd.estados, `${afd.id}: destino ${destino} no existe`);
      }
    }
  });

  test('todo estado acepta un token existente o reporta un error, salvo q0', () => {
    for (const afd of AUTOMATAS) {
      for (const [q, info] of Object.entries(afd.estados)) {
        if (q === afd.inicial) continue;
        assert.ok((info.acepta && TOKENS[info.acepta]) || info.error, `${afd.id}.${q} no decide`);
      }
    }
  });

  test('el selector no tiene ambigüedad: a lo más un AFD por carácter inicial', () => {
    for (let i = 32; i < 127; i++) {
      const c = String.fromCharCode(i);
      const candidatos = AUTOMATAS.filter((a) => a.delta[a.inicial][a.clasificar(c)]);
      assert.ok(candidatos.length <= 1, `'${c}' activa ${candidatos.length} AFD`);
    }
    assert.equal(seleccionarAFD('@'), null);
  });

  test('tablaDelta y aristas generan datos para dibujar', () => {
    for (const afd of AUTOMATAS) {
      const t = tablaDelta(afd);
      assert.equal(t.filas.length, Object.keys(afd.estados).length);
      assert.ok(aristas(afd).length > 0);
    }
  });
});
