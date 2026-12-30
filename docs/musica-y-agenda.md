# Música, listas, estadísticas y agenda (0086–0089)

| Pantalla | Qué hace |
|---|---|
| `/musica` | Buscador de canciones, por novedad o por escuchas del último mes |
| `/cancion/[id]` | Página propia de cada canción: letra, me gusta, guardar, compartir y más del artista |
| `/lista/[id]` | Lista de reproducción. Privada por defecto; la pública se comparte por enlace y no se indexa |
| `/perfil/mi-musica` | Listas propias y canciones con me gusta |
| `/perfil/estadisticas` | Escuchas, visitas, seguidores y me gusta, por perfil o grupo |
| `/perfil/notificaciones` | Novedades de quienes sigues: canciones y conciertos publicados desde que los sigues (`0089`) |
| `/eventos`, `/eventos/[id]`, `/perfil/agenda` | Agenda pública, ficha con `.ics` y panel |

## Reproductor

Sigue habiendo un solo `<audio>` (`lib/audio-engine`). `lib/play-queue` lleva la lista que suena y
`components/player/mini-player` la muestra en todas las páginas. El feed tiene controles propios
(`ownControls`); al salir de él, `handOff` pasa la música a la barra sin cortarla. Las preescuchas del
editor no llevan `metadata`: no aparecen en la barra ni cuentan como escucha.

## Cómo se cuenta una escucha

- El navegador avisa a `/api/metrica` tras 30 s oídos de verdad, o la mitad si la canción es más corta.
- El Worker firma el aviso con `ANONYMOUS_RATE_LIMIT_KEY`. Sin esa clave no se cuenta nada.
- La base guarda **sólo el total por día** (`private.daily_metrics`). Para no repetir usa un seudónimo de
  la red que cambia cada día; su fila vence a las 24 h y se borra con los avisos siguientes.
- La misma red suma la misma canción cada 30 min y visita un perfil una vez al día. Tope: 240 por hora.
- No cuentan las del propio artista con sesión, ni las de quien envía Do Not Track o Global Privacy Control.

Límite conocido: varias personas tras la misma red cuentan como una. El número tiende a quedarse corto.

## Publicar

`0086` → `0087` → `0088` → `0089`, y después el cliente. Sólo añaden: el cliente anterior sigue funcionando.
Un evento se reporta como parte del perfil que lo publicó; todavía no tiene un tipo de reporte propio.
