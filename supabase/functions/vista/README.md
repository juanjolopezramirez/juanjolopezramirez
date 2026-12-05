# Función `vista` — el libro privado del Taller

Lo que abre un enlace `https://juanjolopezramirez.com/es/vista/#k=…`. Sin sesión: su único secreto es el enlace.

**Está escrita pero NO publicada.** Pegar `supabase/013_publicar.sql` y publicar esta función son dos pasos
que haces tú, en ese orden, cuando quieras.

## Qué hace

`POST { k }` → busca el SHA-256 del token en `taller_enlaces` (con la llave de servicio, que sale del entorno de la
función), mira que no esté apagado ni vencido, cuenta la visita y devuelve el libro: título, páginas, proporción,
texto y enlaces de cada página, y las direcciones firmadas (5 minutos desde la v3; 10 en la v1 y v2) de las imágenes a 900 y 1600 px.

Todo lo que falla (mal escrito, desconocido, vencido, apagado) devuelve **la misma** respuesta:
`404 { "error": "Este enlace ya no abre" }`.

## v3 · el enlace fijo (etapa E, `supabase/022_enlace_fijo.sql`)

- Un enlace puede ser de **una edición** (como siempre) o el **enlace fijo de un libro** (`obra_id`): abre siempre la
  **última edición subida** y puede no vencer («hasta que lo quites»).
- La respuesta trae además `edicion` (el id de la edición entregada; ya iba en la ruta de cada imagen firmada). Al renovar
  las direcciones, el lector manda `{ k, renovar: true, edicion }` y la función sigue en esa edición mientras exista y
  sea de ese libro y, si no es la última, mientras la que la reemplazó llegó hace menos de 30 minutos: las páginas no cambian a mitad de lectura si se sube otra, y una edición retirada no se sigue leyendo para siempre.
- La función **no puede leer** el secreto guardado del enlace fijo (022 no se lo da a la llave de servicio) y no lo necesita.
- Si la base no tiene `obra_id` (022 sin pegar, o deshecho con 922), pregunta como la v2: los enlaces de edición abren igual.
- Las direcciones firmadas valen **5 minutos** (antes 10); el lector las renueva cada 4.
- El freno por IP usa `cf-connecting-ip` y, si no está, la **última** IP de `x-forwarded-for` (nunca la primera, que la
  escribe quien pregunta).
- Desde 022 la llave de servicio solo puede leer `taller_enlaces` y `taller_ediciones` y cambiar `vistas`/`ultima_vista`.
- La cuenta está en `nucleo.js → buscarLibro` (probada en Node: `tools/test-vista.mjs` y `tools/test-enlace-fijo.mjs`).
- Orden: pegar 022 → correr 990 → publicar el sitio → desplegar esta función enseguida (el lector de antes renueva
  cada 7 minutos y la v3 firma por 5: la función va después del sitio)
  (`pendientes/libros-numeros-enlaces/enlace-fijo-publicar.md`).

## Publicarla (tú, a mano)

```
supabase functions deploy vista --no-verify-jwt --project-ref <tu-proyecto>
```

`--no-verify-jwt` es obligatorio: quien abre el enlace no tiene sesión; con el control de JWT encendido la puerta de
Supabase le diría «no autorizado» antes de llegar a la función. El secreto del enlace es lo que protege el libro.

No hay nada que poner en secretos: `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` los pone Supabase solo en el entorno
de la función. **Esa llave no va nunca al repositorio ni a la web.**

`supabase/config.toml` ya dice `verify_jwt = false` para esta función (sin llaves ni id de proyecto); el
`--no-verify-jwt` del comando lo repite a propósito.

**Al publicar de verdad**, define los sitios desde los que se puede preguntar solo con el dominio real:
`supabase secrets set VISTA_ORIGENES="https://juanjolopezramirez.com"`. Sin eso valen también `www` y `localhost:4321`
(los de probar), y no tiene por qué seguir así en producción.

## Comprobarla (después de publicarla y de pegar 013)

1. En el Taller, «Compartir» → sube el PDF, crea un enlace, ábrelo en una ventana privada.
2. Apágalo en «Compartir» y vuelve a abrirlo: debe decir «Este enlace ya no abre».
3. `curl -s -X POST <url-de-la-funcion> -H 'content-type: application/json' -d '{"k":"x"}'` → 404 con el mismo mensaje.

## Límites y cosas que debes saber

- **Freno por IP, en la memoria de la función:** ~30 preguntas por minuto por IP (y otro cubo aparte para renovar las
  direcciones). Al pasarse contesta el mismo 404 de siempre. Cada instancia de la función tiene su propia cuenta y se
  reinicia al apagarse: es un freno de cortesía. **Añade también el límite de peticiones del panel de Supabase** para esta
  función; el token son 32 bytes al azar (no se adivina), pero el ruido sí se puede evitar.
- **`vistas` es aproximado:** `public.taller_contar_vista` (013) cuenta a lo más una visita por minuto y enlace; una
  apertura y su recarga son una. No guarda quién abrió, solo cuántas veces y cuándo fue la última.
- **Apagar un enlace tarda hasta 5 minutos (v3) en cerrar las imágenes ya firmadas:** quien ya lo tenía abierto sigue viendo
  las páginas que tenía hasta que venza su dirección firmada (el libro nuevo ya no abre, y renovar falla).
- **El enlace se comparte por un canal privado** (mensaje directo, correo). Quien lo tenga lo abre; la barra del
  navegador lo suelta enseguida, pero queda en lo que tú copiaste y en el historial de donde lo pegaste.
- **Límite conocido (008 borradores):** la tabla `borradores` no se ha tocado en esta etapa y no sabe de estas tablas.
