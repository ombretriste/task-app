# TaskCTRL

*by OmT Finance*

Versión **0.18.1** (se muestra en la pantalla de inicio). Las correcciones y ajustes suben el último número (0.1.1); las novedades, el del medio (0.2.0).

App web instalable (PWA) para apuntar tareas pendientes con fecha límite y prioridad, ordenadas por prioridad, con un tic de «hecha» y avisos que se repiten más a menudo cuanto más urgente es la tarea.



## Seguridad del servidor (desde la 0.18.1, como BingAPP 0.6.1)

- **Contraseñas** (`api/_guard.js`, `checkAccount`): límite de intentos por cuenta y conexión (10 fallos cada 15 min), con un tope de 200 por cuenta y hora que solo frena a las conexiones desconocidas; una conexión que ya entró bien se recuerda 30 días. El fallo de una conexión no se borra cuando entra otra. Mismas claves en todas las apps (`<prefijo>:fail|known|failall:…`): el `peer-pull` comprueba las cuentas de TripCTRL (`trip:`) y DocCTRL (`doc:`) con el contador de esa app, y una cuenta inexistente sigue dando `peer-missing` sin contar como fallo.
- **Avisos**: solo se aceptan suscripciones de los servicios push de los navegadores (`fcm.googleapis.com`, `*.push.apple.com`, `*.push.services.mozilla.com`, `*.notify.windows.com`), como mucho 20 dispositivos nuevos por IP y hora; los envíos no siguen redirecciones y esperan 5 s como mucho. `?run` (misma URL, sin clave, para el cron) no hace nada si la pasada anterior empezó hace menos de 55 s.
- Las comprobaciones `GET /api/sync` y `GET /api/push` solo dicen `configured`.
## Estilo (desde la 0.12.0, como UnderCTRL 2.0, PayCTRL 2.0 y las demás)

- **Estilo Apple por defecto**: fondo liso negro o gris claro, cada prioridad como una lista agrupada con separadores (como Recordatorios), interruptores y botones de iOS, barra de material translúcido, colores del sistema (rojo, naranja y verde para las prioridades) y cifras en SF Pro Rounded (`html[data-ui="apple"]`, bloque al final de `styles.css`). El **estilo OmT** de siempre (fondos de color) queda como opción en ⋯ › Ajustes › Opciones de visualización (`display.ui`, también en `boot.js` antes de pintar).
- **Icono nuevo**: una casilla blanca con el tic sobre un cuadrado con degradado fucsia, sin anillos ni arco (`logoSVG`, `icons/icon.svg`; PNG con `qlmanage -t -s 512` + `sips`, el maskable con el dibujo al 80 %).
- **Entrada el doble de rápida**: el icono aparece, la casilla se dibuja, luego el tic y lo recorre un brillo (`.lg-*` en `.splash`); el cristal dura 0,7 s. `SHINE_DELAY_MS`/`SHINE_CYCLE_MS` en `app.js` deben coincidir con `.lg-shine`.
- Fondos OmT con colores más vivos y distintos entre sí.

## Funcionamiento

- Pantalla de inicio con el logo; al pulsar **Entrar** se pasa a la app. Siempre en vertical.
- **Resumen** (desde la 0.13.0, como el próximo plan de BingAPP): tarjeta de color con la tarea más urgente (la primera de la lista): etiqueta «Lo más urgente» / «Lo siguiente», número de pendientes, emoji (🔥 alta, ⚡ media, 🌿 baja) que se balancea, título, cuándo vence (resaltado si está vencida), ubicación y cuántas hay de cada prioridad; un brillo la recorre cada pocos segundos. El color sigue a su prioridad efectiva (rojo, naranja o verde; fucsia con 🎉 cuando no queda nada). Al tocarla se abre la tarea. El aviso para activar las notificaciones va encima.
- **Varias tarjetas** (desde la 0.14.0): una por cada tarea vencida (de cualquier prioridad, la más antigua primero; etiqueta «Vencida» y ⏰ si no es roja) y por cada roja próxima (sin fecha o que vence en los próximos 7 días), hasta 8. Si no hay ninguna, la más urgente. Se deslizan a los lados y, mientras la app está abierta, pasan solas cada 5 s (vuelven a la primera al final); si las mueves con el dedo o tocas un punto, esperan 9 s. Con «reducir movimiento» no se mueven solas.
- **Colores e iconos de las tarjetas** (desde la 0.15.0): el color sigue a la prioridad original de la tarea (rojo coral, naranja o verde) y las vencidas llevan un tono propio de su prioridad (granate, naranja tostado o verde azulado). El icono sale del texto de la tarea (`HERO_ICONS` en `app.js`: 💶 pagar, 📞 llamar, 🚗 coche, 🩺 médico, 🎁 cumple, 🪪 DNI, 📝 papeles, 💼 trabajo, ✈️ viajes y tareas de TripCTRL…); si no reconoce nada, uno de su prioridad (🔥 🚨 📌 ⏳, ⚡ ⭐ 📍 🔔, 🌿 🍃 ☕ 🌼; vencidas ⏰ ⌛ 🔔 ❗), elegido según la tarea para que no salgan todos iguales.
- **Resumen emergente** (desde la 0.16.0, como el del próximo viaje en TripCTRL): al tocar una tarjeta sale la tarea resumida: franja con el color de la tarjeta, su icono grande y cuánto falta (Hoy, Mañana, N días o N días tarde), el título y lo esencial (fecha, prioridad y cada cuánto avisa, si se repite cada año, ubicación y enlace que se pueden tocar, viaje de TripCTRL y notas). Botones «Marcar como hecha», «Cerrar» y «Ver tarea completa» (abre el editor).
- **Lista agrupada por prioridad** (y dentro, por fecha límite). Tocar el círculo, o deslizar la tarea a la izquierda, la marca como hecha (con «Deshacer»). Deslizando un poco queda a la vista el botón «Hecho»; deslizando más de media tarjeta se marca al soltar; tocar la tarea la abre para editarla. Las hechas quedan plegadas al final y se borran solas al mes.
- **Nueva tarea**: texto, prioridad, fecha límite (Hoy, Mañana, El finde, En una semana u otra fecha) y notas opcionales.
- **Ubicación y enlace** (opcionales, en el editor): la ubicación se escribe o se pega desde Google Maps o Apple Maps (en Mapas: Compartir → Copiar; luego pegar en el campo o pulsar «Pegar de Mapas»). Del enlace se sacan el nombre del sitio y, si vienen, las coordenadas; los enlaces cortos de Google (`maps.app.goo.gl`) se guardan tal cual. «Buscar en Apple Maps / Google Maps» abre la búsqueda con lo escrito. En la tarjeta, 📍 abre el sitio en Mapas (su enlace o, si solo hay nombre, una búsqueda en Apple Maps en iPhone/iPad y en Google Maps en el resto) y 🔗 abre el enlace. El aviso de una sola tarea muestra también la ubicación. No usa servicios externos: todo sale del enlace pegado.
- **Repetir cada año** (en el editor, necesita fecha límite): al completarla no se cierra, pasa a la misma fecha del año siguiente (el 29 de febrero, al 28) y queda en la sección plegada «Programadas», sin avisar, hasta que faltan 7, 14, 30 (por defecto) o 60 días. Sirve para cumpleaños, renovaciones, impuestos…
- **Vincular con TripCTRL** (⋯ › Vínculos): con la nube activada en las dos apps con el mismo usuario y la contraseña de TripCTRL (no se guarda; se derivan aquí sus claves y se leen sus viajes cifrados con `peer-pull` en `api/sync`), TaskCTRL crea solas las tareas de cada reserva de los viajes que no han terminado:
  - Vuelo: hacer el check-in y sacar la tarjeta de embarque, la víspera (prioridad alta).
  - Tren o bus: tener a mano el billete, la víspera.
  - Coche de alquiler: recogerlo (con carnet y tarjeta) el día de la recogida y devolverlo el de la devolución.
  - Alojamiento: confirmar la reserva y la hora de llegada, dos días antes.
  - Actividad con reserva o precio: llevar las entradas, ese día.
  - Del viaje: hacer la maleta la víspera; revisar DNI/pasaporte y tarjeta sanitaria europea 7 días antes (Europa) o pasaporte, visados y vacunas 30 días antes (resto del mundo).
  
  Se actualizan al abrir la app: si cambia la reserva, cambia la tarea (y vuelve a pendiente si cambia la fecha); si se quita, desaparece. Se pueden editar o borrar como cualquier otra; las borradas no vuelven. TripCTRL no se modifica.
- **Tono del lenguaje** (⋯ › Ajustes): *De la calle* (el de siempre), *Estándar* (Urgente · Importante · Cuando puedas) o *Formal* (Prioridad alta · media · baja). Cambia los nombres de las prioridades, los mensajes y el texto de los avisos; es de cada dispositivo.
- **Prioridades** (tres, con colores neón; nombres del tono *De la calle*):
  - 🔴 Alta, *Pa' ayer, bro* — aviso cada hora.
  - 🟠 Media, *No olvides esto, bro* — cada 3 horas.
  - 🟢 Baja, *Tranqui, sin agobios* — un aviso al día (por la tarde).
  
  El día que vence una tarea, y si ya está vencida, sube un nivel. Hasta la v0.7 había cinco; al abrir la v0.8 las tareas se convierten solas («Que no se te pase» pasa a media y «Si eso, ya tal», a baja).
- **Avisos** (⋯ › Ajustes › Avisos): a la hora del resumen (08:30 por defecto) llega uno con las tareas del día: las que vencen hoy, las vencidas y las que no tienen fecha. Durante el día, esas tareas avisan según su prioridad hasta la hora de corte (22:00 por defecto). Las tareas con fecha futura no avisan hasta su día: la víspera, media hora antes de la hora de corte (o un poco antes si coincide con otro aviso), llega uno con lo que vence mañana. En Android, la notificación de una sola tarea tiene el botón «✓ Hecho».
- **Sincronización en la nube** (⋯ › Nube y copias): cuenta con usuario y contraseña (crearla pide la misma clave de registro que UnderCTRL y PayCTRL) para tener las tareas en varios dispositivos. Se cifran en el dispositivo (PBKDF2 + AES-256-GCM) antes de subirse a `api/sync`; el servidor solo guarda un bloque ilegible. Si se cambian cosas en dos dispositivos a la vez se fusionan tarea a tarea (gana el cambio más reciente de cada una y los borrados se respetan). Los avisos y su horario se configuran en cada dispositivo.
- **Invítame a un café**: al final de la pantalla, un botón discreto lleva a la página de donaciones (ko-fi.com/omtapps), igual que en Up to 40%. En el iPhone con la app instalada intenta abrirla en Safari, donde funciona el pago.
- Menú ⋯ por bloques desplegables (desde la 0.18.0, como UnderCTRL 2.14; solo uno abierto a la vez): **Ajustes** (Avisos, Tono del lenguaje y Opciones de visualización: oscuro/claro/automático, estilo y cuatro fondos: Fucsia, Noche, Menta y Glaciar), **Nube y copias** (Sincronización en la nube, Exportar copia e Importar copia), **Vínculos** (Vincular con TripCTRL y con DocCTRL) e **Información**, suelta.

Las tareas se guardan en el propio dispositivo (`localStorage` `taskctrl:v1`, con una copia en IndexedDB `taskctrl` para el service worker) y, si se activa, en la nube cifradas (`tsk:acct:*` en Upstash).

## Cómo funcionan los avisos

Una web no puede programar notificaciones locales, así que con la app cerrada hace falta un servidor push:

1. La app calcula a qué horas toca avisar durante los próximos 7 días (`schedule.js`) y sube **solo esas horas** a `api/push` (nunca el texto de las tareas).
2. Un cron llama a `/api/push?run` cada 5 minutos; el servidor manda un push vacío a cada dispositivo al que le toca.
3. El service worker recibe el push, lee las tareas guardadas en el móvil, compone la notificación y vuelve a subir las horas de los próximos días (así la cadena sigue aunque no se abra la app).

Sin servidor, la app avisa solo mientras está abierta. En iPhone/iPad los avisos requieren iOS 16.4 o posterior y la app añadida a la pantalla de inicio.

### Puesta en marcha (una vez)

1. Importa el repositorio en [Vercel](https://vercel.com/new) con el preset **Other** (sin comando de compilación).
2. En el proyecto de Vercel → **Storage**, conecta la base de datos **Upstash Redis** (puede ser la misma de UnderCTRL y PayCTRL: aquí todas las claves empiezan por `tsk:`). Vuelve a desplegar.
3. Comprueba abriendo `https://<tu-app>.vercel.app/api/push`: debe decir `"configured": true`. Si dice `false`, falta la base de datos (sirve cualquier par `…REST_API_URL` / `…REST_API_TOKEN`, tenga el prefijo que tenga). Tras conectar la base hay que volver a desplegar (Deployments → ⋯ → Redeploy).
4. Crea un cron gratuito en [cron-job.org](https://cron-job.org) que abra `https://<tu-app>.vercel.app/api/push?run` cada 5 minutos. (El cron de Vercel en el plan gratuito solo permite una vez al día.)

Las claves VAPID se generan solas la primera vez y se guardan en Redis (`tsk:vapid`).

## Seguridad

- **Política de seguridad (CSP) y cabeceras** en `vercel.json`, como en las demás apps de OmT: solo se ejecuta código de la propia app (nada en línea: lo que iba en `index.html` está en `boot.js`), solo se conecta a su propio servidor, no se puede incrustar en otra web (`frame-ancestors 'none'`), `nosniff`, `no-referrer` y sin permiso de cámara, micrófono ni ubicación.

## Analítica

Vercel Web Analytics (se activa en la pestaña Analytics del proyecto de Vercel, sin cookies). La app es una sola página, así que cada función se cuenta como una página virtual con `track()` en `app.js`. Solo se envía el nombre de la función, nunca datos de la app, y `beforeSend` (en `index.html`) quita de la dirección lo que va tras `?` o `#`.

## Desarrollo

Sitio estático sin dependencias ni paso de compilación:

```bash
python3 -m http.server 8000
```

Al cambiar archivos, sube `APP_VERSION` en `app.js`, la línea de versión de este README y la versión de `CACHE` en `sw.js`.

## Vínculo con DocCTRL (desde la 0.17.0)

Como el de TripCTRL (⋯ › Vínculos › Vincular con DocCTRL): con la nube activada en las dos apps y el mismo usuario, se pide una vez la contraseña de DocCTRL para derivar aquí sus claves (sales `docctrl-…`, `taskctrl:docLink`); `api/sync.js` → `peer-pull` con `peer.app: 'doc'` lee la cuenta `doc:acct:` (cifrada) de la misma base de datos Upstash. Por cada partida con fecha (`f.exp`, con su repetición `f.rep`) y avisos activados se crea una tarea («Renovar: DNI · Jon», «Pago: Comunidad (85 €)», «Pasar la ITV: …») que empieza el día en que toca avisar según la antelación de DocCTRL (la de la partida, la de su tipo — `DOC_TYPES` — o la general), solo si empieza en los próximos 60 días; prioridad baja (media si ya venció). Llevan `src: 'doc'`, `doc` (id de la partida: «Abrir en DocCTRL» en su resumen) y `gen`; el id incluye la fecha, así que al renovar o en el siguiente recibo sale una tarea nueva. Se actualiza al abrir la app; las borradas no vuelven.

