# Diseño corto: control manual del dron y deslizador de potencia

Fecha: 2026-12-06 · Responsable: Carlos · Estado: aprobado por Carlos

Amplía `2026-12-06-simulador-dron-design.md` (que tenía «controles manuales» como no meta; Carlos lo cambió).

## Qué y por qué

- **Botones** DESCENDER, ASCENDER, AVANZAR, FLOTAR y ESCANEAR para mover el dron directamente, sin programa, durante la exposición.
- **Deslizador de potencia** para ajustar la potencia **sin reescribir el código a mano**: el deslizador reescribe la declaración `ENTERO potencia = N;` en el editor, así lo que ejecuta el dron siempre coincide con lo escrito.

## Enfoques

| Enfoque | Decisión |
|---|---|
| Deslizador solo para los botones manuales | Descartado por Carlos. |
| Deslizador cambia la variable del programa **y el texto del editor** | **Elegido.** No hay que tocar el contrato: el intérprete de Juan ejecutará el código ya modificado. |
| Deslizador cambia la variable sin tocar el editor | Descartado: lo que muestra el dron dejaría de coincidir con el código y el intérprete necesitaría un valor externo. |

## Decisiones

**Deslizador** (pestaña Dron):
- Rango 0–10, entero (`potencia` es `ENTERO`). Cambia el número de la **primera** línea `ENTERO potencia = …;` del editor (no las comentadas).
- Si el código no declara `potencia`, el deslizador se desactiva con un aviso.
- Cuenta como edición del código: el análisis léxico vuelve a empezar y, si el dron estaba ejecutando, se detiene; la siguiente ejecución usa la nueva potencia.
- La demo toma la potencia del editor; con otro valor de potencia el código **sigue contando como el programa 4.1** (se sigue marcando la línea en ejecución).

**Botones manuales** (propuesta de Claude aceptada):
- Mueven el dron **desde donde esté**, con la potencia del deslizador: DESCENDER baja `p` m (tope en el fondo, 80 m); ASCENDER sube `p` m (tope en la superficie); AVANZAR mueve el fondo; FLOTAR se mece; ESCANEAR barre 90°.
- Gasto de batería: DESCENDER/ASCENDER/AVANZAR `0.5 × p` %, FLOTAR 0.5 %, ESCANEAR 1 %. Con 0 % la acción no se hace y se muestra «Batería agotada: usa «Detener» para recargar.» en rojo.
- «Detener» recarga la batería y regresa el dron a la superficie.
- Desactivados mientras hay un programa en curso (corriendo o en pausa a mitad). La instrucción en curso dice «Manual: DESCENDER(6)».
- Los eventos manuales usan la misma forma `EventoEjecucion` con `linea: null`; no marcan líneas en el editor.

## Código

- `src/dron/potencia-codigo.js`: `leerPotencia(texto)`, `cambiarPotencia(texto, valor)` (puras, probadas).
- `src/dron/manual.js`: `accionManual(nombre, potencia, variables, paso)` → `EventoEjecucion` (pura, probada).
- `src/dron/demo.js`: `DemoEjecucion` con `potencia` configurable; `mismoProgramaQueLaDemo` ignora el valor de la potencia.
- `src/vistas/dron-calculos.js`: `textoInstruccion` muestra «Manual: …» cuando `linea` es `null`.
- `src/vistas/editor.js`: `reemplazarRango(desde, hasta, texto)` reemplaza solo el número, como una edición (entra al historial: Ctrl+Z la deshace), sin mover el desplazamiento.
- Revisión: cambiar la potencia escribiendo, con un programa en curso, también lo detiene; empezar un programa limpia los restos del control manual.
- Pruebas de todo el proyecto (2026-12-06): editar un código sin `ENTERO potencia` ya no detiene la demo (solo la detiene un cambio de la potencia); aviso en rojo en la pestaña Dron si el código tiene errores léxicos; el foco sigue a «+ Dron» / «–»; la nota de batería agotada sale en rojo; las animaciones de acción caben en 700 ms; las capas del fondo tienen tres copias y no saltan; la demo usa la misma regla de `potencia-codigo.js` (`sinValorDePotencia`).
- `index.html`, `src/app.js`, `estilos/*.css`, README, contrato.

## Pendiente para Juan

Cuando exista el intérprete, el deslizador sigue funcionando igual (reescribe el código). Solo se quita la línea `QUITAR-DEMO` que pasa la potencia a la demo.
