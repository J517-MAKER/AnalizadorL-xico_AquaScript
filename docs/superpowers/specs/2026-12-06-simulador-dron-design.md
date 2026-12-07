# Diseño: simulador del dron (escena 2.5D)

Fecha: 2026-12-06 · Responsable: Carlos · Estado: aprobado por Carlos (revisado por un lector independiente: sin preguntas abiertas)

## Propósito

Mostrar en la exposición **qué hace el dron submarino cuando se ejecuta un programa AquaScript**: una escena 2.5D donde el dron baja, avanza, escanea y flota; barras con batería, profundidad y potencia; la instrucción en curso; y una terminal con lo que imprime `MOSTRAR`. Es la segunda mitad de la parte de Carlos (la primera fue el editor con resaltado).

El parser y el intérprete son trabajo de **Juan** (Actividad 5) y todavía no existen. Por decisión de Carlos, el simulador **no** los implementa: mientras no existan, «Ejecutar» reproduce una **demostración** del programa de la Actividad 4.1, claramente marcada como provisional y fácil de quitar.

## Metas

- Escena 2.5D animada que reacciona a los eventos de ejecución del contrato (sección 4 de `docs/contrato-json.md`).
- Pestaña «Dron» en el panel derecho, **oculta por defecto**, que se agrega con «+ Dron» y se quita con «–».
- Controles de ejecución propios: Ejecutar/Pausar, Paso, Detener.
- Demostración del programa 4.1 aislada en un archivo, con aviso visible y pasos documentados para quitarla.
- Pruebas automáticas de toda la lógica que no depende del navegador; verificación en navegador del resto.

## No metas

- Parser, analizador sintáctico, semántico o intérprete (son de Juan).
- Ejecutar código distinto del programa 4.1 mientras no exista el intérprete.
- ~~Resaltar en el editor la línea que se ejecuta~~ → **Cambio pedido por Carlos después de la entrega:** la línea se marca en el editor, pero solo mientras el código del editor sea igual al del programa 4.1; si se modifica, deja de marcarse y aparece un aviso. Debe cambiarse (marcar siempre) cuando el intérprete funcione con cualquier código.
- 3D real, sonido. (~~Controles manuales~~ → Carlos los pidió después: ver `2026-12-06-control-manual-dron-design.md`.)

## Anti-metas

- Romper la regla del proyecto: **sin librerías, sin compilación, funcionando sin internet**.
- Que la demostración se confunda con una ejecución real del código del editor.
- Que quitar la demostración obligue a tocar el simulador.
- Romper o alterar el comportamiento actual del análisis léxico, del editor o de las vistas de Juan.

## Enfoques considerados

| Enfoque | Decisión |
|---|---|
| **Escena 2.5D por capas en SVG + animaciones CSS**, vista `VistaDron` con `actualizar(evento)` | **Elegido.** Mismo patrón que el diagrama de estados (SVG) y las demás vistas; nítido en proyector; sin librerías. |
| Isométrico (diorama) | Descartado por Carlos frente al 2.5D por capas: más trabajo de dibujo y el movimiento diagonal se lee menos directo. |
| 3D real con Three.js | Descartado: rompe la regla "sin librerías", más tiempo, depende de la tarjeta gráfica del equipo de la exposición. |
| Canvas 2D con ciclo de dibujo | Descartado: obliga a redibujar todo continuamente y es más difícil de probar; no aporta con tan pocos elementos. |
| Intérprete mínimo propio para ejecutar cualquier código | Descartado por Carlos: es trabajo de Juan. |

## Decisiones de Carlos

1. **Estilo visual:** 2.5D por capas (parallax): capas lejana, media y cercana; rayos de sol; el agua se oscurece con la profundidad; el dron con volumen, sombra, foco de luz y burbujas.
2. **Ubicación:** pestaña «Dron» junto a Autómata · Traza · Tokens · Errores.
3. **Minimizado = pestaña oculta:** por defecto no aparece; un botón «+ Dron» al final de la barra de pestañas la agrega y la abre.
4. **Sin intérprete, opción 1:** «Ejecutar» siempre reproduce la demostración del programa 4.1, con un aviso visible.
5. **Ese aviso y toda la demostración deben quitarse cuando Juan haga sus cambios**, y eso debe quedar claro en el código y en la documentación.
6. **Semántica del dron** (contrato 5.1, propuesta de Carlos): las barras muestran **variables del programa**; las acciones son **efectos visuales** y no cambian variables; los límites (25 % de batería, 60 m) son **solo indicadores**.

## Comportamiento

### Pestaña y controles

- Al cargar la página no hay pestaña «Dron»; hay un botón «+ Dron» al final de la fila de pestañas (`role="tablist"`).
- «+ Dron» agrega la pestaña «Dron» (con un botón «–» dentro de la pestaña) y la selecciona. El botón «+ Dron» se oculta mientras la pestaña existe.
- «–» quita la pestaña, **pausa** la ejecución si estaba corriendo, vuelve a mostrar «+ Dron» y selecciona la pestaña «Autómata».
- Junto a los controles del análisis léxico se agrega un botón **«▶ Ejecutar»**: agrega/abre la pestaña Dron y arranca la ejecución desde el principio.
- Dentro de la pestaña: **▶ Ejecutar / ⏸ Pausar** (alterna), **Paso** (una instrucción), **⏹ Detener** (vuelve al estado inicial de la escena y vacía la terminal).
- Ritmo de reproducción: **900 ms por instrucción**; las animaciones de una acción duran ≤ 700 ms para no encimarse.
- Mientras no exista el intérprete, «Ejecutar» está siempre habilitado (la demo no depende del código del editor).

### Escena (SVG, `viewBox` fijo, se escala al ancho del panel)

- **Regla de metros** de **0 a 80 m**, con marcas cada 20 m y una línea punteada roja en **60 m** («límite 60 m»).
- **Posición vertical del dron** = variable `profundidad` del programa, mapeada a la regla. Por debajo de 0 se queda en la superficie; por encima de 80 se queda en el fondo, pero la barra muestra el valor real. Los cambios se animan (transición suave).
- **Color del agua:** se oscurece gradualmente con la profundidad del dron.
- **Capas parallax** (lejana, media con algas, cercana): se desplazan horizontalmente solo con `AVANZAR`.
- **Decoración continua** (rayos que titilan, algas que se mecen, el dron que flota levemente): se desactiva con `prefers-reduced-motion: reduce`; las animaciones de acciones siguen funcionando pero más cortas.

### Efecto de cada acción (lo dicta el evento, ver «Contrato»)

| Acción | Efecto visual |
|---|---|
| `DESCENDER(p)` | Burbujas desde el propulsor superior; cantidad/velocidad proporcional a `p` (p acotado 0–10 para la animación). |
| `ASCENDER()` | Burbujas desde el propulsor inferior, intensidad media. |
| `AVANZAR(p)` | Capas parallax se desplazan; distancia proporcional a `p` (cercana más rápido que la lejana); hélice trasera gira. |
| `FLOTAR()` | El dron se mece con más amplitud durante la animación. |
| `ESCANEAR(g)` | Abanico de sonar frente al dron que barre `g` grados (acotado 0–360 para dibujar). |
| `MOSTRAR(x)` | Llega como evento `salida`: se agrega una línea a la terminal. |

### Panel de datos

- **Batería:** barra 0–100 % con el valor de `bateria`; verde si > 25, roja si ≤ 25 (indicador, no detiene nada).
- **Profundidad:** barra 0–80 m con el valor de `profundidad`; ámbar si ≥ 60.
- **Potencia:** número (`potencia`). **Misión:** texto (`mision`).
- Si el programa no declaró alguna de esas variables, su lugar muestra «—».
- **Instrucción en curso:** «▶ Línea N: <instrucción>» (y para condiciones, el resultado: «→ verdadero / falso»).
- **Terminal:** fondo oscuro, una línea por `salida`; los errores de ejecución en rojo; al terminar «— Programa terminado —».

### Aviso de demostración

- Banda visible dentro de la pestaña Dron, encima de la escena: «**Demostración:** el intérprete aún no existe; se muestra la ejecución de ejemplo del programa de la Actividad 4.1 (no el código del editor).»
- El aviso lo pinta `app.js` solo cuando la fuente de eventos es la demo (`fuente.esDemo === true`), no el simulador.

## Contrato (ajuste a la sección 4)

El simulador **solo lee eventos**, como el resto de la interfaz («la interfaz solo lee esos eventos», sección introductoria del contrato). Por eso se propone a Juan **reemplazar el objeto `dron` de la sección 5.1 por un campo `accion` en el evento**:

```js
// Un evento de ejecución
{
  paso: 12,
  tipo: 'instruccion',            // 'instruccion' | 'salida' | 'error_ejecucion' | 'fin_ejecucion'
  linea: 21,
  instruccion: 'ESCANEAR(90)',
  accion: { nombre: 'ESCANEAR', argumentos: [90] },   // solo si es acción del dron; si no, null
  condicion: null,                // en SI/MIENTRAS: { texto: 'profundidad < 60', valor: true }
  variables: { potencia: { tipo: 'ENTERO', valor: 6 }, profundidad: { tipo: 'ENTERO', valor: 47 }, ... },
  salida: null,                   // texto de MOSTRAR, solo en tipo 'salida'
  error: null,                    // { linea, descripcion } en 'error_ejecucion'
}
```

- `TIPO_EJECUCION` y el typedef `EventoEjecucion` se agregan a `src/contrato.js` (archivo compartido del contrato), sin tocar lo léxico.
- La sección 4 y 5.1 de `docs/contrato-json.md` se actualizan con esta forma (propuesta de Carlos, pendiente de acuerdo con Juan).
- **Fuente de ejecución** (lo que el simulador consume, sea demo o intérprete): un objeto con `paso(): EventoEjecucion | null`, `terminado: boolean`, `reiniciar(): void` y `esDemo: boolean` — mismo estilo que `Analizador`.

## Demostración (provisional)

- Archivo único `src/dron/demo.js`, con encabezado: «PROVISIONAL — QUITAR cuando exista el intérprete de Juan» y los pasos para quitarlo.
- Produce la secuencia de eventos de `ejemplos/programa_4_1.aqua` **calculándola** (variables reales, ciclo real), no escrita a mano evento por evento. Un evento por instrucción, condición evaluada o `MOSTRAR`, y un `fin_ejecucion` final.
- Líneas y resultados esperados (de `ejemplos/programa_4_1.aqua`): declaraciones 4–7; `MOSTRAR` en 9 y 10; `SI` en 12 → verdadero; 13 `DESCENDER(potencia)` con argumento 6; 14 → profundidad 45; `MIENTRAS` en 20 da **8 vueltas** (21 `ESCANEAR(90)`, 22 `AVANZAR(potencia)`, 23) y sale con profundidad **61**; 26 → bateria **80**; `SI` en 28 → falso; `fin_ejecucion` en 33.
- **Cómo se quita** (va también en README y contrato, sección «Pendiente para Juan»):
  1. Borrar `src/dron/demo.js` y su prueba `pruebas/demo.test.js`.
  2. En `src/app.js`, cambiar la línea marcada `// QUITAR-DEMO` para crear la fuente con el intérprete de Juan (`new Interprete(tokensSintacticos)` o como él la llame).
  3. Habilitar «Ejecutar» solo si el análisis léxico (y sintáctico) terminó sin errores.
  4. Opcional: resaltar en el editor la línea `evento.linea`.
  El aviso desaparece solo, porque depende de `fuente.esDemo`.

## Errores de ejecución

- El simulador ya soporta `error_ejecucion` aunque la demo no produzca ninguno: muestra el error en rojo en la terminal («Línea N: descripción»), marca la instrucción en curso en rojo y detiene la ejecución.
- Se prueba con eventos falsos en las pruebas y en el navegador.

## Estructura del código

| Archivo | Responsabilidad |
|---|---|
| `src/vistas/dron.js` (nuevo) | `VistaDron`: construye la escena SVG, el panel de datos y la terminal; `actualizar(evento)`, `reiniciar()`. Sin lógica de ejecución. |
| `src/vistas/dron-calculos.js` (nuevo) | Funciones puras: profundidad → posición Y, color del agua, porcentajes y estados de las barras, intensidad de efectos según argumentos, texto de la instrucción en curso. Probadas en Node. |
| `src/dron/demo.js` (nuevo, provisional) | Fuente de ejecución de demostración del programa 4.1. |
| `src/contrato.js` | + `TIPO_EJECUCION` y typedef `EventoEjecucion`. |
| `src/app.js` | Botón «▶ Ejecutar», pestaña agregable/quitable, controles de ejecución, ciclo de reproducción, aviso de demo (línea `// QUITAR-DEMO`). |
| `index.html` | Botón «▶ Ejecutar», botón «+ Dron», contenedor del panel Dron (oculto). |
| `estilos/vistas.css` | Estilos de `VistaDron` (todo bajo `.dron-…` para no chocar). |
| `pruebas/dron.test.js`, `pruebas/demo.test.js` (nuevos) | Pruebas de cálculos y de la demo. |
| `README.md`, `docs/contrato-json.md` | Estado, estructura, contrato actualizado y «Pendiente para Juan». |

## Pruebas

- **Node (`npm test`):** cálculos de la escena (mapeo 0/40/60/80/fuera de rango, colores por umbral, «—» cuando falta una variable, acotado de argumentos), y la demo (número y orden de eventos, líneas, 8 vueltas, valores finales, `accion` con argumentos evaluados, `salida` de los `MOSTRAR`, `reiniciar()` vuelve al inicio, `terminado`).
- **Navegador (Chrome sin ventana, como en el editor):** «+ Dron»/«–», «▶ Ejecutar» abre la pestaña, Pausar/Paso/Detener, posición del dron según profundidad, efectos de cada acción presentes, terminal, aviso de demo, `error_ejecucion` falso, pantalla angosta, sin errores de consola, y que todo lo anterior del proyecto siga funcionando.
- **Revisión final** de todo el proyecto, como la anterior.

## Decisiones tomadas por Claude (Carlos puede corregirlas)

- Escala 0–80 m; 900 ms por instrucción; animaciones ≤ 700 ms.
- «–» pausa la ejecución; «Detener» reinicia la escena.
- «Ejecutar» siempre habilitado mientras exista la demo.
- Reemplazar el objeto `dron` de 5.1 por el campo `accion` en los eventos (todo por eventos, como el resto del contrato).
- No resaltar líneas en el editor durante la demo.
- Mapeo de variables por nombre: `bateria`, `profundidad`, `potencia`, `mision`.
- La demo produce **45 eventos**: un evento por declaración, asignación y acción (`instruccion`); cada `MOSTRAR` es **un solo** evento `salida` (con `linea`, `instruccion` y `variables`); cada condición evaluada de `SI`/`MIENTRAS` es un evento `instruccion` con `condicion`; y un `fin_ejecucion`.
- Estado inicial de la escena (antes de que se declare `profundidad`): el dron en la superficie, barras con «—».
- Pestaña Dron: el botón «–» va **junto** al botón de la pestaña, dentro de un contenedor, no anidado dentro de él (un botón dentro de otro no es HTML válido).
- El manejo de pestañas de `app.js` pasa a funcionar con pestañas que se agregan después de cargar la página (hoy toma la lista una sola vez al inicio).
- La reproducción del análisis léxico y la de la ejecución del dron son **independientes** (cada una con su temporizador); no se cambia nada de lo léxico.

## Queda a criterio de quien implemente

- Dibujo exacto del dron, capas y colores (respetando la paleta y la semántica ámbar = activo, verde = bien, rojo = error).
- Cantidad de burbujas/partículas y curvas de animación.
