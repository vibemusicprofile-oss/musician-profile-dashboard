# Aviso de mensajes en vivo

**Estado: encendido en producción desde el 28 de diciembre de 2026** (`compilar-worker.yml`), con canales
públicos desactivados en Supabase. En local sigue apagado. La consulta periódica (cada 20 s y al volver
a la pestaña) continúa como respaldo: el aviso en vivo sólo la adelanta.

## Cómo funciona

1. Al guardar un mensaje, la base difunde `nuevo` en el canal privado `mensajes:<id de la cuenta>`
   de quien lo recibe (`private.avisar_mensaje_nuevo`, migración `0084`). El aviso va **vacío**:
   sin texto, remitente ni conversación.
2. El navegador escucha su propio canal y, al recibirlo, vuelve a pedir la lista por las RPC de
   `0077`, que comprueban su identidad.
3. La política `vibe_mensajes_canal_propio` sobre `realtime.messages` sólo deja escuchar el canal
   propio. No existe política de inserción: nadie puede emitir avisos desde el navegador.

Si Realtime falla, el mensaje se guarda igual y llega por la consulta periódica.

## Activarlo

1. Aplicar `0084` y comprobar que la política existe:

   ```sql
   select policyname from pg_policies where schemaname = 'realtime' and tablename = 'messages';
   ```

   Si no aparece, la migración avisó de que no tenía permiso para crearla: crearla desde el SQL
   Editor con el texto de `0084`. Sin ella el canal queda cerrado, no abierto.
2. En Supabase, **Realtime → Settings**: servicio habilitado y «Allow public access»
   **desactivado**. Vibe no usa canales públicos.
3. Compilar con `NEXT_PUBLIC_MENSAJES_EN_VIVO=true`. La CSP ya permite `wss://` hacia Supabase.
4. Probar con dos cuentas en staging: el mensaje aparece sin esperar y, en la pestaña de red, el
   aviso no lleva texto. Cada pestaña de `/perfil/mensajes` cuenta como una conexión del plan.

Para apagarlo: quitar la variable y volver a compilar. No hay que tocar la base.

## Qué está probado

`test/database/moderacion-red.test.ts` comprueba el destinatario, el aviso vacío y la política contra
las tablas de Realtime de una base local. La conexión WebSocket real la cubre
`test/database/mensajes-en-vivo.test.ts` con tres cuentas: sólo quien recibe se entera, el aviso no
lleva texto, y ni otra cuenta ni un visitante pueden escuchar o fabricar avisos. Se omite si la pila
local no tiene el servicio Realtime.
