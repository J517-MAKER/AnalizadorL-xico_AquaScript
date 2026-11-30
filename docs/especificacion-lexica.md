# Especificación léxica revisada de AquaScript (Actividad 4.2 · Fase 1)

Equipo 1 · Grupo 6AA · Lenguajes y Autómatas I

Este documento es la **versión revisada** de la especificación léxica de la Actividad 4.1 que usa el analizador. La fuente de verdad en el código es [`src/lexico/tokens.js`](../src/lexico/tokens.js) (tokens, reservadas y errores) y [`src/lexico/afd.js`](../src/lexico/afd.js) (autómatas). Las tablas δ de abajo se generaron directamente de esos datos.

## 1. Convenciones del lenguaje

| Elemento | Regla |
|---|---|
| Mayúsculas y minúsculas | Se distinguen: `SI` es reservada, `si` es identificador. |
| Identificadores | Letras (A–Z, a–z), dígitos y `_`; no inician con dígito. |
| Constantes enteras | Uno o más dígitos. Los negativos son `-` seguido del número (dos tokens). |
| Constantes reales | Dígitos, un punto y dígitos a ambos lados. |
| Cadenas | Entre comillas dobles, en una sola línea. Dentro se permite cualquier carácter (acentos, ñ, símbolos). |
| Comentarios | `//` hasta el fin de la línea. Se reconocen como T12 pero se descartan para el análisis sintáctico. |
| Separadores | Espacio, tabulador, `\r` y salto de línea; se ignoran fuera de cadenas. Solo `\n` incrementa la línea (compatible con archivos de Windows). |
| Coincidencia más larga | Si dos operadores comparten prefijo, gana el más largo: `<=` es un token, no `<` + `=`. |

## 2. Palabras reservadas (18)

| Grupo | Palabras |
|---|---|
| Estructura del programa | `INICIO`, `FIN` |
| Tipos de dato | `ENTERO`, `REAL`, `CADENA` |
| Control | `SI`, `ENTONCES`, `SINO`, `FIN_SI`, `MIENTRAS`, `HACER`, `FIN_MIENTRAS` |
| Acciones del dron | `MOSTRAR`, `DESCENDER`, `ASCENDER`, `AVANZAR`, `FLOTAR`, `ESCANEAR` |

## 3. Tabla de tokens oficial (T01–T12)

| Código | Clasificación | Patrón | Ejemplos |
|---|---|---|---|
| T01 | Palabra reservada | Identificador que coincide con una de las 18 reservadas | `ENTERO`, `SI`, `FIN_SI`, `DESCENDER` |
| T02 | Identificador | `[A-Za-z_][A-Za-z0-9_]*` (que no sea reservada) | `potencia`, `bateria`, `velocidad2`, `_distancia` |
| T03 | Constante entera | `[0-9]+` | `6`, `40`, `100` |
| T04 | Constante real | `[0-9]+\.[0-9]+` | `92.5`, `12.5`, `0.5` |
| T05 | Cadena de caracteres | `"[^"\n]*"` | `"Inspeccion arrecife"`, `"Zona segura"` |
| T06 | Operador aritmético | `[+\-*/]` | `+`, `-`, `*`, `/` |
| T07 | Operador relacional | `<=\|>=\|==\|!=\|<\|>` | `<=`, `>`, `!=` |
| T08 | Operador de asignación | `=` | `profundidad = 40` |
| T09 | Paréntesis de apertura | `\(` | `MOSTRAR(` |
| T10 | Paréntesis de cierre | `\)` | `ASCENDER()` |
| T11 | Fin de instrucción | `;` | al final de cada sentencia |
| T12 | Comentario (descartado) | `//[^\n]*` | `// Configuracion del dron submarino` |

### 3.1 Equivalencias con la tabla de la Actividad 4.1

La tabla de la 4.1 tenía traslapes (`-` estaba en T05 y en T08; `)` y `;` estaban en T06, T09 y T10). La versión revisada asigna **un código por categoría**:

| Categoría | Código en la 4.1 | Código revisado | Cambio |
|---|---|---|---|
| Palabra reservada | T01 | T01 | Sin cambio |
| Identificador | T02 | T02 | Sin cambio |
| Constante entera | T03 | T03 | Sin cambio |
| Constante real | T04 | T04 | Sin cambio |
| Operador aritmético | T05 (y T08 para `-`) | T06 | Se unifica; `-` ya no tiene código propio |
| Delimitadores `( ) ;` | T06 (y T09, T10) | T09, T10, T11 | Un código por símbolo, útil para la gramática de la Act. 5 |
| Cadena | T07 | T05 | Se reordena |
| Operador relacional | T11 | T07 | Se reordena |
| Asignación | T12 | T08 | Se reordena |
| Comentario | T13 | T12 | Se reordena; se marca como descartado |

## 4. Catálogo de errores léxicos (E01–E06)

Cada error nace en un estado concreto de un AFD (columna "Al detenerse" de las tablas δ), excepto E01, que ocurre cuando ningún AFD acepta el primer carácter. Después de un error el analizador **continúa** (modo pánico), así que reporta todos los errores en una sola pasada.

| Código | Tipo | Ejemplo | Dónde se detecta | Recuperación |
|---|---|---|---|---|
| E01 | Carácter inválido | `@`, `á` (fuera de cadena) | Selector: ningún AFD acepta el carácter | Se descarta ese carácter |
| E02 | Número incompleto | `45.` | AFD número, estado q2 | Se consume `45.` y se continúa |
| E03 | Cadena sin cerrar | `MOSTRAR("Hola` | AFD cadena, estado q1 al llegar al fin de línea | Se consume hasta el fin de la línea |
| E04 | Identificador mal formado | `8abc`, `9bateria` | AFD número, estado q4 | Se consume el lexema completo |
| E05 | Número mal formado | `3.4.5` | AFD número, estado q5 | Se consume el lexema completo |
| E06 | Operador no definido | `&&`, `\|\|`, `!` solo | AFD operador, estados q7 y q11 | Se descarta el operador |

Cada error se reporta con código, línea, columna, lexema, descripción y sugerencia.

## 5. Autómatas finitos deterministas

El analizador usa **4 AFD**, uno por familia de tokens. El primer carácter del lexema decide cuál se activa (no hay dos AFD que empiecen con el mismo carácter; lo verifica una prueba automática). El AFD avanza mientras exista transición; cuando no puede avanzar, si el estado es de aceptación (marcado con \*) emite el token, y si no, reporta el error del estado.

Notas:
- En el AFD de identificadores, al aceptar se consulta la tabla de palabras reservadas: si el lexema está, el token es T01; si no, T02.
- En el AFD de operadores, q3 (comentario) también avanza con cualquier carácter que no esté en el alfabeto; solo se detiene en el fin de línea.

<!-- inicio-tablas-delta (generado con: node herramientas/generar-tablas.js) -->

### Identificador / Palabra reservada (`identificador`)

Expresión regular: `[A-Za-z_][A-Za-z0-9_]*`

| Estado | Significado | `letra` | `dígito` | `_` | Al detenerse |
|---|---|---|---|---|---|
| → q0 | inicio | q1 | — | q1 | — |
| \*q1 | identificador | q1 | q1 | q1 | acepta **T02** |

### Número (entero / real) (`numero`)

Expresión regular: `[0-9]+  \|  [0-9]+\.[0-9]+`

| Estado | Significado | `dígito` | `.` | `letra \| _` | Al detenerse |
|---|---|---|---|---|---|
| → q0 | inicio | q1 | — | — | — |
| \*q1 | entero | q1 | q2 | q4 | acepta **T03** |
| q2 | punto sin decimales | q3 | — | — | error **E02** |
| \*q3 | real | q3 | q5 | q4 | acepta **T04** |
| q4 | inicia con dígito | q4 | — | q4 | error **E04** |
| q5 | varios puntos | q5 | q5 | q5 | error **E05** |

### Cadena de caracteres (`cadena`)

Expresión regular: `"[^"\n]*"`

| Estado | Significado | `"` | `cualquier otro` | `fin de línea` | Al detenerse |
|---|---|---|---|---|---|
| → q0 | inicio | q1 | — | — | — |
| q1 | dentro de la cadena | q2 | q1 | — | error **E03** |
| \*q2 | cadena | — | — | — | acepta **T05** |

### Operadores, delimitadores y comentarios (`operador`)

Expresión regular: `[+\-*/] \| <=\|>=\|==\|!=\|<\|> \| = \| ( \| ) \| ; \| //[^\n]*`

| Estado | Significado | `+ - *` | `/` | `< >` | `=` | `!` | `(` | `)` | `;` | `& \|` | `fin de línea` | `otro` | Al detenerse |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| → q0 | inicio | q1 | q2 | q4 | q6 | q7 | q8 | q9 | q10 | q11 | — | — | — |
| \*q1 | + - * | — | — | — | — | — | — | — | — | — | — | — | acepta **T06** |
| \*q2 | / | — | q3 | — | — | — | — | — | — | — | — | — | acepta **T06** |
| \*q3 | comentario | q3 | q3 | q3 | q3 | q3 | q3 | q3 | q3 | q3 | — | q3 | acepta **T12** |
| \*q4 | < > | — | — | — | q5 | — | — | — | — | — | — | — | acepta **T07** |
| \*q5 | relacional doble | — | — | — | — | — | — | — | — | — | — | — | acepta **T07** |
| \*q6 | = | — | — | — | q5 | — | — | — | — | — | — | — | acepta **T08** |
| q7 | ! | — | — | — | q5 | — | — | — | — | — | — | — | error **E06** |
| \*q8 | ( | — | — | — | — | — | — | — | — | — | — | — | acepta **T09** |
| \*q9 | ) | — | — | — | — | — | — | — | — | — | — | — | acepta **T10** |
| \*q10 | ; | — | — | — | — | — | — | — | — | — | — | — | acepta **T11** |
| q11 | & \| | — | — | — | — | — | — | — | — | q11 | — | — | error **E06** |

<!-- fin-tablas-delta -->

## 6. Decisiones de diseño del equipo

| Decisión | Justificación |
|---|---|
| Tabla T01–T12 con un código por categoría | Elimina los traslapes de la 4.1 y facilita la gramática de la Act. 5. |
| Sin operadores lógicos | AquaScript no los usa; `&`, `\|` y `!` solo producen E06. Se puede extender después si la gramática lo necesita. |
| Acentos y ñ solo dentro de cadenas y comentarios | El alfabeto de identificadores de la 4.1 es `[A-Za-z_]`. |
| Comentarios como token descartado | Se muestran en la tabla para evidenciar que se reconocieron, pero no llegan al parser. |
| `\r` se ignora como espacio | Los archivos creados en Windows terminan líneas con `\r\n`. |
| 4 AFD por familia en lugar de uno combinado | Diagramas legibles para la exposición; el selector por primer carácter es equivalente a las ramas del AFD combinado desde q0. |
