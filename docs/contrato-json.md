# Contrato de intercambio back-end → front-end

Acuerdo técnico entre el motor del analizador (Juan) y la interfaz (Carlos). El back-end entrega **un evento JSON por paso**; la interfaz solo lee esos eventos para pintar el editor, los diagramas, las tablas y la consola. Ningún módulo de la interfaz necesita conocer cómo funciona el escáner por dentro.

> Estado: **propuesta v0.1**. La parte léxica (sección 1–3) ya está implementada. Las secciones 4 y 5 (parser, intérprete y dron) son la propuesta para el siguiente bloque; cualquier cambio se acuerda antes de programarlo.

Definición en código: [`src/contrato.js`](../src/contrato.js).

## 1. Cómo se usa desde la interfaz

```js
import { Analizador } from './src/lexico/escaner.js';

const analizador = new Analizador(textoDelEditor);

// Botón «Siguiente Paso» (por carácter)
const evento = analizador.pasoCaracter();       // un evento o null al terminar

// Botón «Siguiente Paso» (por token)
const eventos = analizador.pasoToken();         // eventos hasta el siguiente token/error

// Botón «Ejecutar Todo»
const resto = analizador.ejecutarTodo();

// Botón «Detener» / volver a empezar (opcionalmente con nuevo código)
analizador.reiniciar(textoDelEditor);

// Siempre disponible
analizador.ultimo;      // último evento
analizador.traza;       // todos los eventos producidos hasta ahora
analizador.terminado;   // true cuando ya llegó el evento 'fin'
```

Para analizar sin animación: `analizar(texto)` devuelve `{ tokens, errores, tokensSintacticos }`.

## 2. Forma del evento

| Campo | Tipo | Descripción |
|---|---|---|
| `paso` | número | Consecutivo: 1, 2, 3… |
| `tipo` | texto | `inicio`, `espacio`, `transicion`, `token`, `error`, `fin` |
| `posicion` | `{ indice, linea, columna }` | Dónde está el carácter procesado (línea y columna desde 1) |
| `caracter` | texto o `null` | Carácter leído. En `token`/`error` es el carácter de anticipación que **no** se consumió (`null` = fin de archivo) |
| `clase` | texto o `null` | Clase del carácter = columna de la tabla δ (`D`, `L`, `.`, …) |
| `afd` | texto o `null` | `identificador`, `numero`, `cadena`, `operador` |
| `estadoAnterior` | texto o `null` | Fila de la tabla δ que se usó |
| `estadoActual` | texto o `null` | Estado que se debe iluminar en el diagrama |
| `lexemaParcial` | texto | Lexema leído hasta este paso |
| `token` | objeto o `null` | Solo en `tipo: 'token'` |
| `error` | objeto o `null` | Solo en `tipo: 'error'` |
| `tokens` | arreglo | Lista acumulada de tokens hasta este paso |
| `errores` | arreglo | Lista acumulada de errores hasta este paso |

**Token:** `{ codigo, clasificacion, lexema, linea, columna, patron, descartado }`

**Error:** `{ codigo, tipo, linea, columna, lexema, descripcion, sugerencia }`

## 3. Qué hace la interfaz con cada tipo

| `tipo` | Editor (Carlos) | Diagrama / δ / traza (Juan) |
|---|---|---|
| `inicio` | Limpia subrayados | Diagramas en reposo |
| `espacio` | Mueve el cursor de lectura | Sin AFD activo |
| `transicion` | Resalta `lexemaParcial` | Ilumina `estadoActual` y la flecha `estadoAnterior → estadoActual`; resalta la celda `(estadoAnterior, clase)`; agrega fila a la traza |
| `token` | Colorea el lexema según `token.codigo` | Marca el estado de aceptación; agrega fila a la tabla de tokens |
| `error` | Subraya en rojo `error.linea` desde `error.columna` | Marca el estado de error; agrega fila al panel de errores |
| `fin` | Habilita «Ejecutar» si `errores` está vacío | — |

### Ejemplo: `x <= 2.5;`, evento 7

```json
{
  "paso": 7,
  "tipo": "token",
  "posicion": { "indice": 4, "linea": 1, "columna": 5 },
  "caracter": " ",
  "clase": "otro",
  "afd": "operador",
  "estadoAnterior": "q5",
  "estadoActual": "q5",
  "lexemaParcial": "<=",
  "token": {
    "codigo": "T07", "clasificacion": "Operador relacional", "lexema": "<=",
    "linea": 1, "columna": 3, "patron": "<=|>=|==|!=|<|>", "descartado": false
  },
  "error": null,
  "tokens": [ { "codigo": "T02", "lexema": "x", "...": "..." }, { "codigo": "T07", "lexema": "<=", "...": "..." } ],
  "errores": []
}
```

Para el resaltado de sintaxis, `tokens.js` exporta `GRUPOS_RESERVADAS` y `grupoDeReservada(lexema)` (`estructura`, `tipos`, `control`, `acciones`).

## 4. Propuesta: eventos de ejecución (parser + intérprete)

Cuando el código no tiene errores léxicos ni sintácticos, «Ejecutar» corre el programa. El intérprete también avanzará por pasos (una instrucción por paso) y emitirá:

| Campo | Descripción |
|---|---|
| `tipo` | `instruccion`, `salida`, `error_ejecucion`, `fin_ejecucion` |
| `linea` | Línea de la instrucción que se ejecuta (para resaltarla) |
| `instruccion` | Texto corto, p. ej. `DESCENDER(potencia)` |
| `variables` | `{ nombre: { tipo: 'ENTERO', valor: 40 } }` |
| `salida` | Texto de `MOSTRAR(...)` (solo en `salida`) |
| `dron` | Estado actual del dron (sección 5) |
| `error` | `{ linea, descripcion }` en errores sintácticos o de tipos |

## 5. Propuesta: interfaz del dron (la define Carlos)

El intérprete **no** decide qué hace físicamente cada acción: llama a un objeto `dron` que implementa Carlos. Mientras tanto se usará un dron provisional con efectos simples.

```js
const dron = {
  estado() { return { bateria, profundidad, potencia, mision }; }, // lo que pintan las barras
  DESCENDER(n) {}, ASCENDER() {}, AVANZAR(n) {}, FLOTAR() {}, ESCANEAR(grados) {},
  MOSTRAR(texto) {},                                              // terminal inferior
};
```

Preguntas abiertas para Carlos:
1. ¿Las barras muestran las **variables del programa** (`bateria`, `profundidad`…) o un **estado propio** del dron que cambian las acciones?
2. ¿Qué efecto exacto tiene cada acción (cuánto baja `DESCENDER(n)`, cuánta batería gasta `AVANZAR`)?
3. ¿Qué pasa al llegar a los límites (batería ≤ 25 %, profundidad 60 m): alerta, detener la ejecución o solo indicador?
