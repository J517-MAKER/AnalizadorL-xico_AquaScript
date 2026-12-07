# Gramática de AquaScript (Actividad 5.1)

Equipo 1 · Grupo 6AA · Lenguajes y Autómatas I

Gramática libre de contexto del lenguaje AquaScript, **integrada con el analizador léxico**: sus símbolos terminales son exactamente los tokens T01–T11 de la [especificación léxica](especificacion-lexica.md) (los comentarios, T12, se descartan antes de llegar al parser). La implementa el analizador sintáctico descendente recursivo de [`src/sintactico/parser.js`](../src/sintactico/parser.js): cada regla de abajo es una función de ese archivo.

## 1. Símbolos terminales

| Terminal en la gramática | Token | Lexemas |
|---|---|---|
| `INICIO`, `FIN`, `ENTERO`, `REAL`, `CADENA`, `SI`, `ENTONCES`, `SINO`, `FIN_SI`, `MIENTRAS`, `HACER`, `FIN_MIENTRAS`, `MOSTRAR`, `DESCENDER`, `ASCENDER`, `AVANZAR`, `FLOTAR`, `ESCANEAR` | T01 | la palabra reservada |
| `id` | T02 | `potencia`, `_distancia`… |
| `num_entero` | T03 | `40` |
| `num_real` | T04 | `92.5` |
| `cadena` | T05 | `"Zona segura"` |
| `+` `-` `*` `/` | T06 | operador aritmético |
| `oprel` | T07 | `<` `>` `<=` `>=` `==` `!=` |
| `=` | T08 | asignación |
| `(` `)` | T09, T10 | paréntesis |
| `;` | T11 | fin de instrucción |

## 2. Producciones (EBNF)

`{ x }` = cero o más repeticiones · `[ x ]` = opcional · `|` = alternativa

```ebnf
programa      ::= INICIO sentencias FIN
sentencias    ::= { sentencia }
sentencia     ::= declaracion | asignacion | accion | mostrar | si | mientras

declaracion   ::= tipo id [ "=" expresion ] ";"
tipo          ::= ENTERO | REAL | CADENA
asignacion    ::= id "=" expresion ";"

accion        ::= accion_arg "(" expresion ")" ";"
                | accion_sin "(" ")" ";"
accion_arg    ::= DESCENDER | AVANZAR | ESCANEAR
accion_sin    ::= ASCENDER | FLOTAR
mostrar       ::= MOSTRAR "(" expresion ")" ";"

si            ::= SI "(" condicion ")" ENTONCES sentencias [ SINO sentencias ] FIN_SI
mientras      ::= MIENTRAS "(" condicion ")" HACER sentencias FIN_MIENTRAS
condicion     ::= expresion oprel expresion

expresion     ::= termino { ( "+" | "-" ) termino }
termino       ::= factor { ( "*" | "/" ) factor }
factor        ::= "-" factor
                | "(" expresion ")"
                | num_entero | num_real | cadena | id
```

### Por qué es LL(1) y sirve para un parser descendente

- Cada `sentencia` se decide con **un solo token**: el tipo de dato inicia una declaración, un `id` una asignación, una acción del dron su acción, y `MOSTRAR`, `SI` o `MIENTRAS` su instrucción. Sus conjuntos PRIMERO son disjuntos.
- No hay recursión por la izquierda: `expresion` y `termino` usan repetición `{ }` en lugar de `expresion ::= expresion + termino`.
- La ambigüedad del «SINO colgante» no existe porque todo `SI` se cierra con `FIN_SI`.

### Precedencia y asociatividad

| Nivel | Operadores | Asociatividad | Regla |
|---|---|---|---|
| 1 (más alta) | `-` unario, `( )` | derecha | `factor` |
| 2 | `*` `/` | izquierda | `termino` |
| 3 | `+` `-` | izquierda | `expresion` |
| 4 (más baja) | `<` `>` `<=` `>=` `==` `!=` | no asociativo (una por condición) | `condicion` |

`2 + 3 * 4` vale 14; `10 - 2 - 3` vale 5; `-5 + 2` vale -3. No hay operadores lógicos: una condición compara exactamente dos expresiones.

## 3. Ejemplo de derivación

Instrucción de la línea 14 del programa de la 4.1: `profundidad = profundidad + 5;`

Tokens: `id(T02) =(T08) id(T02) +(T06) num_entero(T03) ;(T11)`

```
sentencia
└── asignacion
    ├── id «profundidad»
    ├── "="
    ├── expresion
    │   ├── termino ── factor ── id «profundidad»
    │   ├── "+"
    │   └── termino ── factor ── num_entero «5»
    └── ";"
```

Derivación por la izquierda:

```
sentencia ⇒ asignacion
          ⇒ id = expresion ;
          ⇒ id = termino + termino ;
          ⇒ id = factor + termino ;
          ⇒ id = id + termino ;
          ⇒ id = id + factor ;
          ⇒ id = id + num_entero ;
```

## 4. Reglas semánticas (verificación de tipos)

Las aplica [`src/sintactico/semantico.js`](../src/sintactico/semantico.js) antes de ejecutar, recorriendo el programa en orden de aparición con una tabla de símbolos única.

| Regla | Ejemplo válido | Ejemplo con error |
|---|---|---|
| Una variable se declara antes de usarse | `ENTERO a = 1; a = a + 1;` | `x = 1;` → M01 |
| No se declara dos veces | — | `ENTERO a = 1; ENTERO a = 2;` → M02 |
| Declarar sin valor da el valor por defecto | `ENTERO a;` (0), `REAL r;` (0.0), `CADENA c;` ("") | — |
| `ENTERO` solo recibe `ENTERO` | `ENTERO a = 3 * 2;` | `ENTERO a = 2.5;` → M03 |
| `REAL` recibe `ENTERO` o `REAL` | `REAL r = 40;` | `REAL r = "x";` → M03 |
| `CADENA` solo recibe `CADENA` | `CADENA m = "a" + 5;` | `CADENA m = 5;` → M03 |
| `+ - *` entre `ENTERO` dan `ENTERO`; con un `REAL` dan `REAL` | `2 * 3` → ENTERO | — |
| `/` siempre da `REAL` | `REAL r = 7 / 2;` (3.5) | `ENTERO a = 7 / 2;` → M03 |
| `+` con alguna `CADENA` concatena | `"Bateria: " + bateria` | — |
| `- * /` y `-` unario no aceptan `CADENA` | — | `"a" - "b"` → M03 |
| Comparar número con número; cadenas solo con `==` `!=` | `m == "A"` | `m > 1` → M03 |
| `DESCENDER`, `AVANZAR`, `ESCANEAR` reciben un número | `ESCANEAR(90);` | `DESCENDER("x");` → M03 |
| `MOSTRAR` recibe cualquier tipo | `MOSTRAR(bateria);` | — |

Al mostrar un `REAL` sin decimales se agrega `.0` (`80.0`), para distinguirlo de un `ENTERO`.

## 5. Semántica de ejecución

Lo aplica el intérprete [`src/sintactico/interprete.js`](../src/sintactico/interprete.js), que emite un evento por instrucción para el simulador (contrato, sección 4).

- `SI` evalúa la condición una vez y ejecuta `ENTONCES` o `SINO`.
- `MIENTRAS` evalúa la condición antes de cada vuelta; cada evaluación es un evento.
- Las acciones del dron **no cambian variables**: son órdenes con efecto visual. El programa lleva su estado (`profundidad = profundidad + 5;`), como en la 4.1.
- Rangos válidos: `DESCENDER` y `AVANZAR` reciben una potencia de 0 a 10; `ESCANEAR`, de 0 a 360 grados.
- Una declaración dentro de un `MIENTRAS` reinicia la variable en cada vuelta.
- Límite de 5000 instrucciones por ejecución, para cortar ciclos infinitos.
- Si el código tiene errores léxicos, sintácticos o semánticos, no se ejecuta.

## 6. Catálogo de errores

Los errores léxicos E01–E06 están en la [especificación léxica](especificacion-lexica.md). Todos los errores tienen la misma forma (código, tipo, línea, columna, lexema, descripción y sugerencia) y aparecen en la pestaña «Errores».

| Código | Fase | Tipo | Ejemplo |
|---|---|---|---|
| S01 | Sintáctica | Error de sintaxis (se esperaba X y se encontró Y) | `ENTERO a = ;` · `SI a > 0 ENTONCES` (faltan paréntesis) · `ASCENDER(3);` |
| S02 | Sintáctica | Falta punto y coma | `ENTERO a = 1` |
| S03 | Sintáctica | Bloque sin cerrar | `SI (…) ENTONCES …` sin `FIN_SI` |
| S04 | Sintáctica | Estructura del programa | falta `INICIO` o `FIN`, o hay algo después de `FIN` |
| M01 | Semántica | Variable no declarada | `x = 1;` |
| M02 | Semántica | Variable ya declarada | `ENTERO a; ENTERO a;` |
| M03 | Semántica | Tipos incompatibles | `ENTERO a = 2.5;` |
| X01 | Ejecución | División entre cero | `REAL r = 5 / a;` con `a = 0` |
| X02 | Ejecución | Argumento fuera de rango | `ESCANEAR(500);` · `DESCENDER(11);` |
| X03 | Ejecución | Demasiados pasos (ciclo infinito) | `MIENTRAS (i < 1) HACER FLOTAR(); FIN_MIENTRAS` |
| X04 | Ejecución | Variable sin valor | se usa una variable declarada dentro de un `SI` que no se ejecutó |

**Recuperación (modo pánico):** ante un error de sintaxis el parser lo registra y salta tokens hasta un `;` o el inicio de otra instrucción, así reporta todos los errores en una pasada. Un `FIN_SI` o `FIN_MIENTRAS` olvidado se reporta una sola vez. Si hay errores léxicos no se intenta el análisis sintáctico, para no generar errores en cascada.

## 7. Decisiones del equipo

| Decisión | Motivo |
|---|---|
| Paréntesis obligatorios en las condiciones de `SI` y `MIENTRAS` | Fiel a la 4.1; el error «se esperaba (» es claro. |
| `ENTERO ← REAL` es error de tipos (no se trunca) | Verificación estricta, fácil de explicar; evita perder decimales sin aviso. |
| Declaración con valor opcional (valor por defecto) | Más flexible; la 4.1 siempre inicializa, así que no rompe nada. |
| Menos unario en la gramática | El léxico entrega `-5` como dos tokens (T06 + T03). |
| Acciones del dron solo visuales; el programa lleva su estado | Propuesta de Carlos acordada el 07/12: el intérprete no tiene identificadores especiales. |
| `ASCENDER()` y `FLOTAR()` sin argumentos; las demás acciones con uno | Así se usan en la 4.1. |
