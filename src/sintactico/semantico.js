// =============================================================================
// semantico.js — Verificación de declaraciones y tipos antes de ejecutar
// -----------------------------------------------------------------------------
// Recorre el AST en orden de aparición con una tabla de símbolos global:
//   M01  usar una variable no declarada antes en el texto
//   M02  declarar dos veces la misma variable
//   M03  tipos incompatibles (asignaciones, operadores, argumentos, comparaciones)
// Reglas de tipos (docs/gramatica.md, sección 4):
//   - ENTERO ← ENTERO;  REAL ← ENTERO | REAL;  CADENA ← CADENA
//   - + - * entre ENTEROs da ENTERO; con algún REAL da REAL; / siempre da REAL
//   - + con alguna CADENA concatena (resultado CADENA); - * / no aceptan CADENA
//   - comparar: número con número; CADENA con CADENA solo con == y !=
//   - DESCENDER, AVANZAR y ESCANEAR reciben un número; MOSTRAR, cualquier tipo
// =============================================================================

import { crearDiagnostico } from './diagnosticos.js';

const esNumerico = (t) => t === 'ENTERO' || t === 'REAL';

/**
 * @param {object} programa AST de parsear()
 * @returns {object[]} errores semánticos (vacío si el programa es válido)
 */
export function verificar(programa) {
  const simbolos = new Map(); // nombre -> tipo
  const errores = [];
  const error = (nodo, mensaje, codigo = 'M03', lexema = '') =>
    errores.push(crearDiagnostico(codigo, { linea: nodo.linea, columna: nodo.columna, lexema, mensaje }));

  /** Tipo de una expresión, o null si tiene un error (para no repetir errores en cascada). */
  function tipoDe(e) {
    switch (e.tipo) {
      case 'Literal':
        return e.tipoDato;
      case 'Variable':
        if (!simbolos.has(e.nombre)) {
          error(e, `la variable «${e.nombre}» no está declarada`, 'M01', e.nombre);
          return null;
        }
        return simbolos.get(e.nombre);
      case 'Negacion': {
        const t = tipoDe(e.expresion);
        if (t === null) return null;
        if (!esNumerico(t)) { error(e, `el signo «-» no se aplica a una ${t}`, 'M03', '-'); return null; }
        return t;
      }
      case 'Binaria': {
        const a = tipoDe(e.izquierda);
        const b = tipoDe(e.derecha);
        if (a === null || b === null) return null;
        if (e.operador === '+' && (a === 'CADENA' || b === 'CADENA')) return 'CADENA';
        if (!esNumerico(a) || !esNumerico(b)) {
          error(e, `el operador «${e.operador}» no se aplica entre ${a} y ${b}`, 'M03', e.operador);
          return null;
        }
        if (e.operador === '/') return 'REAL';
        return a === 'ENTERO' && b === 'ENTERO' ? 'ENTERO' : 'REAL';
      }
      default:
        return null;
    }
  }

  /** ¿Se puede guardar un valor de tipo `origen` en una variable de tipo `destino`? */
  function compatible(destino, origen) {
    if (destino === origen) return true;
    return destino === 'REAL' && origen === 'ENTERO';
  }

  function revisarAsignable(nodo, nombre, destino, origen) {
    if (origen === null || compatible(destino, origen)) return;
    const extra = destino === 'ENTERO' && origen === 'REAL' ? ' (un REAL no se guarda en un ENTERO; la división / siempre da REAL)' : '';
    error(nodo, `no se puede guardar un valor ${origen} en la variable ${destino} «${nombre}»${extra}`, 'M03', nombre);
  }

  function condicion(c) {
    const a = tipoDe(c.izquierda);
    const b = tipoDe(c.derecha);
    if (a === null || b === null) return;
    if (esNumerico(a) && esNumerico(b)) return;
    if (a === 'CADENA' && b === 'CADENA') {
      if (c.operador === '==' || c.operador === '!=') return;
      error(c, `las cadenas solo se comparan con == o !=, no con «${c.operador}»`, 'M03', c.operador);
      return;
    }
    error(c, `no se puede comparar ${a} con ${b}`, 'M03', c.operador);
  }

  function bloque(sentencias) {
    for (const s of sentencias) sentencia(s);
  }

  function sentencia(s) {
    switch (s.tipo) {
      case 'Declaracion': {
        // El valor se revisa antes de registrar la variable: «ENTERO x = x + 1;» es un error.
        const origen = s.valor ? tipoDe(s.valor) : s.tipoDato;
        if (simbolos.has(s.nombre)) {
          error(s, `la variable «${s.nombre}» ya estaba declarada`, 'M02', s.nombre);
        } else {
          simbolos.set(s.nombre, s.tipoDato);
        }
        revisarAsignable(s, s.nombre, s.tipoDato, origen);
        break;
      }
      case 'Asignacion': {
        const origen = tipoDe(s.valor);
        if (!simbolos.has(s.nombre)) {
          error(s, `la variable «${s.nombre}» no está declarada`, 'M01', s.nombre);
          break;
        }
        revisarAsignable(s, s.nombre, simbolos.get(s.nombre), origen);
        break;
      }
      case 'Accion': {
        if (!s.argumento) break;
        const t = tipoDe(s.argumento);
        if (t !== null && !esNumerico(t)) error(s, `${s.nombre} espera un número y recibió una ${t}`, 'M03', s.nombre);
        break;
      }
      case 'Mostrar':
        tipoDe(s.valor);
        break;
      case 'Si':
        condicion(s.condicion);
        bloque(s.entonces);
        if (s.sino) bloque(s.sino);
        break;
      case 'Mientras':
        condicion(s.condicion);
        bloque(s.cuerpo);
        break;
      default:
        break;
    }
  }

  bloque(programa.sentencias);
  return errores;
}
