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

Cuando el código no tiene errores léxicos ni sintácticos, «Ejecutar» corre el programa. El intérprete también avanzará por pasos (una instrucción por paso) y emitirá un evento por cada declaración, asignación, acción del dron, condición evaluada de `SI`/`MIENTRAS` y `MOSTRAR`, más un `fin_ejecucion` al final. `TIPO_EJECUCION` y el typedef `EventoEjecucion` están en `src/contrato.js`.

| Campo | Descripción |
|---|---|
| `paso` | Número de paso (base 1) |
| `tipo` | `instruccion`, `salida`, `error_ejecucion`, `fin_ejecucion` |
| `linea` | Línea de la instrucción que se ejecuta (para resaltarla) |
| `instruccion` | Texto corto, p. ej. `DESCENDER(potencia)` |
| `accion` | Solo si la instrucción es una acción del dron: `{ nombre: 'DESCENDER', argumentos: [6] }` (argumentos ya evaluados); si no, `null` |
| `condicion` | Solo en `SI`/`MIENTRAS`: `{ texto: 'profundidad < 60', valor: true }`; si no, `null` |
| `variables` | Todas las variables declaradas hasta ese paso: `{ nombre: { tipo: 'ENTERO', valor: 40 } }` |
| `salida` | Texto de `MOSTRAR(...)` (solo en `salida`; cada `MOSTRAR` es **un solo** evento `salida`) |
| `error` | `{ linea, descripcion }` en `error_ejecucion` |

```js
{ paso: 12, tipo: 'instruccion', linea: 21, instruccion: 'ESCANEAR(90)',
  accion: { nombre: 'ESCANEAR', argumentos: [90] }, condicion: null,
  variables: { potencia: { tipo: 'ENTERO', valor: 6 }, profundidad: { tipo: 'ENTERO', valor: 45 },
               bateria: { tipo: 'REAL', valor: 92.5 }, mision: { tipo: 'CADENA', valor: 'Inspeccion arrecife' } },
  salida: null, error: null }
```

**Fuente de ejecución.** El simulador recibe los eventos de un objeto con la misma forma que `Analizador`: `paso()` (devuelve el siguiente evento o `null`), `terminado`, `reiniciar()` y `esDemo` (`false` en el intérprete real). `terminado` pasa a `true` después de `fin_ejecucion` **o** de `error_ejecucion`: un error detiene el programa y `paso()` devuelve `null` desde ahí. (La página igual lleva su propia marca, así que el siguiente «Ejecutar» o «Paso» empieza de nuevo.)

## 5. Propuesta: interfaz del dron (la define Carlos)

> **Actualizado (propuesta de Carlos, pendiente de acuerdo):** la idea original del objeto `dron` de abajo se reemplazó por el campo `accion` de cada evento de ejecución (sección 4). Ver la «Consecuencia para la interfaz» en 5.1.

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

### 5.1 Respuestas propuestas por Carlos (pendientes de acuerdo)

**Principio:** el programa lleva la cuenta de su estado, como en la Actividad 4.1 (`profundidad = profundidad + 5;`, `bateria = bateria - 12.5;`). Las acciones del dron son **órdenes con efecto visual** y no modifican variables. Así el intérprete no cambia y no hay identificadores con significado especial.

1. **Barras = variables del programa.** Leen el campo `variables` de cada evento de ejecución (sección 4). Si el programa no declara una variable (p. ej. `bateria`), su barra muestra «—». La posición vertical del dron se dibuja a partir de `profundidad` y se anima cuando cambia.
2. **Efecto de cada acción** (el argumento de `DESCENDER`/`AVANZAR` es la **potencia** del motor, como en `DESCENDER(potencia)`, no una distancia):

   | Acción | Efecto en pantalla |
   |---|---|
   | `DESCENDER(p)` / `ASCENDER()` | Animación de propulsores verticales; `p` regula la intensidad |
   | `AVANZAR(p)` | Propulsor trasero y desplazamiento del fondo según `p` |
   | `FLOTAR()` | El dron se mantiene y se mece en su lugar |
   | `ESCANEAR(g)` | Barrido del sonar de `g` grados |
   | `MOSTRAR(x)` | Texto en la terminal inferior |

3. **Límites = solo indicadores.** La barra cambia de color al cruzar 25 % de batería o 60 m de profundidad. Qué hacer en esos casos lo decide el programa con `SI`/`MIENTRAS`. La ejecución solo se detiene por errores del intérprete (variable no declarada, argumento inválido como `ESCANEAR(500)`, etc.), que define el intérprete.

**Consecuencia para la interfaz:** ya no hace falta un objeto `dron`. Las barras leen `variables` del evento y las acciones llegan en el campo `accion` del mismo evento (sección 4), así que la interfaz **solo lee eventos**, igual que con el léxico. El intérprete no necesita llamar a nada de la interfaz.

### 5.2 Pendiente para acordar con el parser

Todavía no hay gramática escrita; varias reglas solo se deducen del ejemplo de la 4.1. Conviene fijarlas antes de programar el parser y el dron:
- Argumentos de cada acción (cuáles llevan uno y cuáles ninguno; tipo esperado).
- Si `+` concatena cadenas (`"Mision: " + mision`) y qué tipos admite `MOSTRAR`.
- Números negativos: `-5` son dos tokens (T06 + T03), así que el parser necesita el menos unario.
- Reglas de tipos en asignaciones (`ENTERO` ← `REAL`: ¿error o truncar?).

## 6. Montar las vistas del motor en la interfaz final

Las vistas de `src/vistas/` son independientes: cada una recibe un contenedor (`<div>`) y se actualiza con el evento del contrato. Sus estilos están en `estilos/vistas.css` (variables de color en `:root`, se pueden sobrescribir).

```js
import { VistaDiagrama } from './src/vistas/diagrama.js';      // diagrama de estados en vivo
import { VistaTablaDelta } from './src/vistas/tabla-delta.js';  // matriz δ con celda activa
import { VistaTraza } from './src/vistas/traza.js';             // historial de pasos
import { VistaTokens, VistaErrores } from './src/vistas/resultados.js';
import { VistaCinta } from './src/vistas/cinta.js';             // línea actual con el cabezal

const diagrama = new VistaDiagrama(document.querySelector('#mi-diagrama'));
const errores = new VistaErrores(document.querySelector('#mis-errores'), (error) => {
  // al hacer clic en un error: llevar el editor a error.linea / error.columna
});

function alRecibir(evento) {
  diagrama.actualizar(evento);
  delta.actualizar(evento);
  cinta.actualizar(evento);        // antes: cinta.fijarFuente(textoDelEditor)
  traza.agregar(evento);
  tokens.actualizar(evento.tokens);
  errores.actualizar(evento.errores);
}
```

### Editor con resaltado (`VistaEditor`)

```js
import { VistaEditor } from './src/vistas/editor.js';

const editor = new VistaEditor(document.querySelector('#mi-editor'), {
  alCambiar: () => { /* el usuario editó: el próximo paso empieza un análisis nuevo */ },
});

editor.texto = codigoInicial;          // leer o asignar el código (al asignar, se recolorea)
new Analizador(editor.texto);          // el analizador recibe el mismo texto

function alRecibir(evento) {
  editor.modoAnalisis();               // solo lectura mientras el análisis está en curso
  editor.actualizar(evento);           // gris lo no leído, cursor, lexema en construcción, colores
  if (evento.tipo === 'fin') editor.modoEdicion();   // vuelve a permitir escribir
}

// Botón «Reiniciar»: se puede escribir, pero todo se ve en gris (sin analizar).
editor.mostrarSinAnalizar();

// En el panel de errores: new VistaErrores(contenedor, (error) => editor.irA(error));

// Ejecución del dron: banda sobre la línea que se ejecuta (roja si es un error).
editor.marcarEjecucion(evento.linea, { error: evento.tipo === 'error_ejecucion' });
editor.quitarMarcaEjecucion();
```

El editor crea dentro del contenedor los números de línea, un `<pre>` con los colores y un `<textarea>` transparente encima. El contenedor solo necesita un tamaño (alto) definido. Los colores por categoría son variables `--tk-*` en `estilos/vistas.css`; la lógica que decide qué color lleva cada parte está en `src/vistas/tramos.js` y tiene pruebas en `pruebas/tramos.test.js`.

### Simulador del dron (`VistaDron`)

```js
import { VistaDron } from './src/vistas/dron.js';

const dron = new VistaDron(document.querySelector('#mi-dron'));  // escena 2.5D, barras y terminal
let e;
while ((e = fuente.paso())) dron.actualizar(e);   // en la página va con un temporizador (900 ms por paso)
dron.reiniciar();                                 // dron en la superficie, barras en «—», terminal vacía
```

Los cálculos (profundidad → altura, barras, intensidad de cada acción) están en `src/vistas/dron-calculos.js`, con pruebas en `pruebas/dron.test.js`.

**Control manual.** Los botones de la pestaña Dron producen eventos con la misma forma (`src/dron/manual.js`), con `linea: null`; la vista los muestra como «Manual: DESCENDER(6)». No vienen del intérprete y no marcan líneas en el editor.

**Deslizador de potencia.** No pasa ningún valor al intérprete: reescribe la línea `ENTERO potencia = N;` del editor (`src/dron/potencia-codigo.js` y `editor.reemplazarRango(desde, hasta, texto)`, que cuenta como una edición y se deshace con Ctrl+Z); si el código cambia la potencia con un programa en curso, este se detiene. Así, el intérprete solo tiene que ejecutar el código del editor; **no hace falta ningún campo nuevo en el contrato**.

`index.html` + `src/app.js` es una página **provisional** que hace exactamente esto; sirve de referencia para la interfaz final.

## 7. Pendiente para Juan: quitar la demostración del dron

Mientras no existe el intérprete, «Ejecutar» reproduce una **demostración provisional** (`src/dron/demo.js`): los eventos de `ejemplos/programa_4_1.aqua`, no los del código del editor. En la pestaña Dron se ve un aviso «Demostración: …». **Todo eso se quita cuando el intérprete esté listo:**

1. Borrar `src/dron/demo.js` y su prueba `pruebas/demo.test.js`.
2. En `src/app.js`, cambiar las **dos** líneas marcadas `// QUITAR-DEMO` (el `import` y la que crea la fuente) para usar el intérprete (misma interfaz: `paso()`, `terminado`, `reiniciar()`, `esDemo = false`). Si solo se borra `demo.js`, el `import` roto deja toda la página sin cargar; la prueba `pruebas/demo.test.js` vigila que esas líneas estén marcadas.
3. Habilitar «Ejecutar» solo si el análisis léxico (y sintáctico) terminó sin errores.
4. **Marca de la línea en el editor.** Hoy la línea que se ejecuta se marca en el editor (`VistaEditor.marcarEjecucion(linea)`) **solo si el código del editor es igual al del programa 4.1**; si se modifica, se deja de marcar y aparece el aviso «El código del editor ya no es el programa de la Actividad 4.1…». **Esto debe cambiarse cuando el intérprete funcione con cualquier código:** marcar siempre `evento.linea` y borrar en `src/app.js` la comparación (`textoDemo`, `codigoEsElDeLaDemo()`, el `fetch` del archivo de la demo) y en `index.html` el aviso `#dron-aviso-editor`. Todas esas líneas están marcadas `QUITAR-DEMO`.

5. En `prepararFuente()` de `src/app.js`, borrar la línea `QUITAR-DEMO` que le pasa la potencia a la demo: el intérprete la lee del código, que el deslizador ya reescribe.

El aviso de demostración desaparece solo, porque depende de `esDemo`; sus comentarios `QUITAR-DEMO` en `index.html` también se pueden borrar.
