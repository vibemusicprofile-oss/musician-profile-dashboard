# 07 · Redes sociales

Fecha: 2026-11-30. Nombre comercial **en revisión**: se usa "Vibe". Antes de crear cuentas hay que decidir nombre (`docs/preparacion-legal-peru.md`): un cambio de nombre después obliga a rehacer usuarios, bios y enlaces.

Estado: **nada de esto está creado ni publicado**. No se abren cuentas sin autorización del titular, y la creación de cuentas la hace él o su gestor de contraseñas.

## 1. Reglas previas

- **Sin testimonios ni cifras inventadas.** Ninguna pieza cita usuarios, descargas, "miles de artistas" ni resultados. Los testimonios sólo existirán cuando haya palabra real de un artista, con permiso escrito.
- **Sólo obra con permiso.** Nada de música o imágenes de artistas sin su autorización explícita, y nada de covers o fragmentos de terceros (política propia: `app/legal/copyright`).
- **Sólo funciones que existen** en el repositorio. Las capturas usan perfiles ficticios, no reales (`AGENTS.md`).
- **No publicar si la web falla.** El día de cada publicación, comprueba que `/` y `/api/health` respondan 200; el 30 de noviembre respondieron bien. El calendario de la sección 6 empieza cuando el titular autorice el lanzamiento público, no antes.
- Los usuarios (@) de cada red están por verificar; no se asumen disponibles.
- Los límites de caracteres son de conocimiento general y deben confirmarse en la plataforma. `lanzamiento/verificar-conteos.mjs` cuenta los bloques de abajo.
- Contacto público: no existe correo definitivo ni dominio. No se publica ninguna dirección hasta decidirla.

## 2. Plataformas pedidas

| Red | Función para Vibe | Prioridad | Frecuencia inicial propuesta |
|---|---|---|---|
| Instagram | Escaparate visual de artistas y roles; Reels y carruseles | 1 | 4 publicaciones y 3 historias por semana |
| TikTok | Descubrimiento: fragmentos de canciones con permiso, "qué hace un rol" | 1 | 3 videos por semana |
| YouTube | Tutoriales cortos del producto y entrevistas largas con permiso | 2 | 1 video por semana, más Shorts reutilizados |
| Facebook | Página para público adulto y grupos de músicos locales; eventos | 2 | 3 publicaciones por semana reutilizadas |

Las prioridades son hipótesis: revisar con la medición del piloto (`03-pruebas-seguridad-analitica.md`). Sin datos de audiencia propios, no se prioriza por supuestos de plataforma.

## 3. Otras cuentas recomendadas, por prioridad

| # | Cuenta | Para qué | Condición |
|---|---|---|---|
| 1 | Correo propio de la marca y gestor de contraseñas | Base de todas las demás cuentas; hoy sólo hay un contacto provisional de proyecto | Requiere dominio (pendiente) |
| 2 | WhatsApp Business (o Canal) | Soporte y convocatoria de piloto en Perú, donde el contacto directo es habitual | Un número de la empresa, no personal; política de uso y respuesta |
| 3 | Google Search Console y perfil de marca | Sitemap (`app/sitemap.ts` existe) y consultas | Requiere dominio |
| 4 | LinkedIn (página) | Contacto con aliados, escuelas, salas, abogados y contador | Después del piloto |
| 5 | Threads o X | Sólo si hay equipo para atenderlas | Baja prioridad; no abrir sin responsable |
| 6 | Spotify, Apple Music | **No abrir como marca.** Las canciones son de cada artista; listas curadas requieren permisos | Evaluar con abogado |

Registro de marca y de usuarios: el nombre se reserva en las redes sólo tras el filtro de marca; reservar antes no da derechos (`docs/preparacion-legal-peru.md`).

## 4. Bios (borrador)

### Bio Instagram (máx 150)
```
Perfiles de músicos en un solo enlace: canciones, créditos, servicios y productos. Explora por ciudad, rol o género. Hecho en Perú.
```

### Bio TikTok (máx 80)
```
Perfiles de músicos: escucha, mira créditos y contacta. Hecho en Perú.
```

### Presentación Facebook (máx 101)
```
Perfiles de músicos con canciones, créditos, servicios y productos. Explora por ciudad, rol o género.
```

### Descripción canal YouTube (máx 1000)
```
Vibe reúne perfiles de músicos de cualquier rubro: autores, compositores, cantantes, productores, ingenieros de mezcla, DJ, docentes, diseñadores y más.

En este canal: cómo armar tu perfil, qué hace cada rol detrás de la música y cómo descubrir artistas por ciudad, rol y género.

Vibe es el nombre provisional del proyecto.
```

"Hecho en Perú" asume que el titular y la operación son peruanos, algo que aún no está formalizado (no hay titular ni RUC). **Quitar esa frase si no se confirma.**

## 5. Pilares de contenido

| Pilar | Qué comunica | Fuente real en el producto |
|---|---|---|
| 1. Detrás de la música | Qué hace cada rol y por qué un crédito importa | 23 roles en 5 familias (`lib/musician-roles.ts`: Creación, Interpretación, Producción y sonido, Dirección y gestión, Visual y digital) |
| 2. Artistas y su obra | Un perfil, una canción, con permiso del artista | Bloques: banner, lanzamiento actual, lista de canciones, créditos, trayectoria |
| 3. Cómo usar Vibe | Pasos concretos del producto | Publicar, QR, `/explorar` con ciudad, rol, género, servicio y modalidad |
| 4. Oficios y servicios | Qué se puede ofrecer y cómo mostrarlo | 19 categorías de servicios y 13 de productos (`lib/catalog.ts`) |
| 5. Reglas de la casa | Sube sólo lo tuyo, acredita con verdad | Normas de Comunidad y Derechos de Autor (`app/legal`) |

## 6. Treinta días de contenido (D1 es el día del lanzamiento autorizado)

Formato: IG = Instagram, TT = TikTok, YT = YouTube, FB = Facebook. Reutilizar la misma pieza en varias redes con cambios de formato. Donde dice "con permiso", no se publica sin autorización escrita del artista. Donde dice "ficticio", se usa un perfil de demostración.

| Día | Pilar | Pieza | Redes |
|---|---|---|---|
| 1 | 3 | Anuncio del lanzamiento: qué es Vibe, en 30 segundos, con perfil ficticio | IG, TT, YT, FB |
| 2 | 1 | "Qué hace un productor" en una frase y un ejemplo | TT, IG |
| 3 | 3 | Cómo crear tu perfil, paso 1 (capturas ficticias) | IG |
| 4 | 5 | "Sube sólo lo tuyo": qué significa y por qué | IG, FB |
| 5 | 1 | "Qué hace un ingeniero de mezcla vs. de masterización" | TT, IG |
| 6 | 3 | Cómo agregar canciones y créditos (video corto de pantalla, ficticio) | YT, TT |
| 7 | 4 | Qué servicios puede publicar un músico (carrusel con las categorías reales) | IG, FB |
| 8 | 1 | "Qué es un topliner" | TT, IG |
| 9 | 3 | Comparte tu perfil con un QR | TT, IG |
| 10 | 2 | Primer artista del piloto, con permiso: su perfil y una canción | IG, TT, FB |
| 11 | 5 | Créditos: por qué un crédito requiere aprobación del dueño de la canción | IG, FB |
| 12 | 3 | Cómo explorar por ciudad y rol | TT, YT |
| 13 | 1 | "Qué hace un mánager y qué un booking" | TT, IG |
| 14 | 4 | Productos que un músico puede mostrar (carrusel) | IG |
| 15 | 2 | Segundo artista del piloto, con permiso | IG, TT |
| 16 | 1 | "Qué hace un arreglista" | TT, IG |
| 17 | 3 | Publicar: del borrador al perfil público | YT, TT |
| 18 | 5 | Cómo reportar contenido que infringe tus derechos (sin plazos que no se hayan definido) | IG, FB |
| 19 | 4 | Qué es un servicio presencial, online o ambos | IG, FB |
| 20 | 1 | "Qué hace un diseñador gráfico para música" | TT, IG |
| 21 | 2 | Tercer artista del piloto, con permiso | IG, TT, FB |
| 22 | 3 | Cómo contactar a un artista desde su perfil | TT |
| 23 | 1 | "Motion, 3D y web creativa: roles visuales" | IG, TT |
| 24 | 4 | Clases y mentoría: cómo mostrarlas | IG, FB |
| 25 | 3 | Preguntas frecuentes del piloto, con las preguntas reales recibidas | YT, IG |
| 26 | 2 | Cuarto artista del piloto, con permiso | IG, TT |
| 27 | 1 | "Qué hace un técnico de sonido en vivo" | TT, IG |
| 28 | 5 | Normas de Comunidad en 5 puntos | IG, FB |
| 29 | 3 | Lo que cambió esta semana en Vibe (sólo cambios reales) | IG, YT, FB |
| 30 | 3 | Cierre del mes: invitación a la siguiente cohorte de artistas | IG, TT, YT, FB |

## 7. Moderación y respuesta

- Responsable de redes y suplente: **por asignar** (`06-lanzamiento-y-soporte.md`).
- Ninguna respuesta pública promete plazos, precios, funciones futuras ni resultados.
- Comentarios con datos personales o reclamos de derechos de autor se derivan a los procedimientos de `docs/runbooks/takedown-dmca.md` y `docs/runbooks/moderacion.md`.
- Publicidad de pago: sin autorización de gasto no hay campañas.

## 8. Preguntas abiertas

- ¿Se confirma el nombre antes de reservar usuarios?
- ¿Quién gestiona las cuentas y desde qué correo?
- ¿Qué artistas del piloto autorizan por escrito que se muestre su perfil?
- ¿"Hecho en Perú" puede usarse?
