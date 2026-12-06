# 05 · Ficha para App Store y Google Play (ASO)

Fecha de preparación: 2026-11-30. Estado: **borrador condicionado**. Nombre comercial **en revisión**: se usa "Vibe" de forma provisional (`docs/preparacion-legal-peru.md`: búsqueda en Indecopi con antecedentes por evaluar, ningún registro ni dominio).

## 1. Punto de partida: Vibe hoy es web

Verificado en el repositorio: Vibe es una aplicación Next.js 16 que se despliega como Worker de Cloudflare (`docs/cloudflare.md`, `lib/site.ts`). No existe `app/manifest.*` ni un proyecto nativo o empaquetador de apps móviles; `public/` sólo tiene íconos web (`icon.svg`, `apple-icon.png`, `icon-light/dark-32x32.png`). Por tanto **no hay nada que subir a una tienda hoy**. La ficha de abajo es material listo para cuando se decida el camino.

Producción volvió a estar en línea: el titular informó que el 29 de noviembre se reactivó el proyecto original de Supabase. El 30 de noviembre se comprobó desde fuera, sólo con lecturas: `/` y `/api/health` responden 200, con `supabase: ok` y `r2: ok`. Todavía usa la versión anterior: antes de preparar la ficha hay que publicar la nueva y tomar las capturas sobre ella.

## 2. Qué falta para publicar (estado y fuente)

| Requisito | Estado | Fuente / nota |
|---|---|---|
| Producción operativa (base de datos) | Bloqueado, depende del titular | `docs/traspaso-codex-2026-11-29.md` §1 |
| Titular legal que figure como desarrollador | Pendiente, sin titular ni RUC | `docs/preparacion-legal-peru.md`. Las cuentas de organización suelen pedir entidad verificable; confirmar requisitos vigentes en cada consola |
| Nombre definitivo y marca | Pendiente | `docs/preparacion-legal-peru.md` |
| Dominio propio (política de privacidad y soporte con URL estable) | Pendiente, sin dominio elegido | idem |
| Política de privacidad definitiva con URL pública | Pendiente: hoy es borrador (`app/legal/privacidad`) | Las tiendas piden URL y declaración de datos (Apple "App Privacy", Google "Seguridad de los datos"); deben coincidir con los proveedores reales |
| Decisión de formato: PWA instalable, envoltorio (p. ej. Capacitor) o app nativa | Sin decidir | Propuesta en §3 |
| Pruebas en dispositivos reales | No realizadas | `docs/traspaso-codex-2026-11-29.md` §5; matriz en `03-pruebas-seguridad-analitica.md` |
| Cuentas de desarrollador y su costo | Sin autorización de gasto | No crear ni pagar sin aprobación del titular |
| Capturas, ícono y gráfico de función | Pendiente. Hay geometría del logo en `marca/logo.mjs` (sin versionar) | Capturas sólo con datos ficticios, nunca de perfiles reales (`AGENTS.md`) |
| Clasificación de edad | Pendiente. El registro exige declarar 18+ y esa declaración no verifica edad | `docs/preparacion-legal-peru.md`; el cuestionario de edad debe responderse con la política real |
| Eliminación de cuenta dentro de la app | Hay herramientas de eliminación en el panel | `app/legal/privacidad`. Las tiendas exigen una ruta visible de borrado y, en Google, un enlace web; confirmar el requisito vigente |
| Cuenta de prueba para revisores | Pendiente. El registro está cerrado en staging | `docs/cierres-2026-11.md`, estado vigente |
| Contenido generado por usuarios: reportar, bloquear, moderar | Hay reportes, cola y suspensión implementados localmente, sin acreditar extremo a extremo | `docs/cierres-2026-11.md` cierre 9; las tiendas revisan esto con rigor |
| Lanzamiento de audio en segundo plano y pantalla bloqueada | Implementado (Media Session), no probado en dispositivos | `docs/traspaso-codex-2026-11-29.md` §2 y §5 |

## 3. Camino recomendado (propuesta, no decisión)

1. **Primero la web y el piloto** (ver `06-lanzamiento-y-soporte.md`). No iniciar tiendas antes de tener datos de uso reales.
2. **PWA instalable** como primer paso barato: manifiesto, íconos y comprobación de instalación en Android y iPhone. Es lo único que no requiere cuenta de tienda. Estado actual: no existe manifiesto.
3. **Google Play antes que App Store** si se decide un envoltorio, por menor fricción de revisión y por el público objetivo (Perú). Es una hipótesis: confirmar con las cifras de dispositivos del piloto, no con supuestos.
4. **Riesgo de rechazo en App Store** por apps que sólo envuelven un sitio web: tendría que aportar valor propio (por ejemplo reproducción en segundo plano, compartir con QR). Confirmar la guía vigente de revisión antes de invertir.
5. Pagos: Vibe no procesa pagos (los enlaces son externos, `app/legal/terminos` §4). Si en la app aparecieran compras digitales o suscripciones, las reglas de las tiendas sobre pagos in-app aplican y cambian el modelo de `02-propuesta-y-modelo.md`.

## 4. Textos de la ficha (borrador)

Reglas de redacción: sólo funciones que existen en el repositorio (bloques del perfil, roles, servicios/productos con enlace, `/explorar` con ciudad/rol/género/servicio/modalidad, QR). Sin cifras de usuarios, sin testimonios, sin "gratis" ni "sin comisión" (el precio es hipótesis). Español neutro con tuteo.

Límites usados (conocimiento general, **confirmar en cada consola antes de cargar**): App Store: nombre 30, subtítulo 30, texto promocional 170, palabras clave 100, descripción 4000. Google Play: título 30, descripción corta 80, descripción completa 4000. Los conteos de abajo los produce `lanzamiento/verificar-conteos.mjs`, que cuenta puntos de código Unicode.

### Nombre en App Store (máx 30)
```
Vibe: perfiles de músicos
```

### Subtítulo App Store (máx 30)
```
Descubre y contrata artistas
```

### Texto promocional App Store (máx 170)
```
Perfiles de músicos con canciones, créditos, servicios y productos en un solo enlace. Explora por ciudad, rol o género y escribe directo al artista.
```

### Palabras clave App Store (máx 100)
```
música,músico,artista,perfil,productor,beats,DJ,compositor,mezcla,máster,booking,clases,Perú,Lima
```

### Título Google Play (máx 30)
```
Vibe: perfiles de músicos
```

### Descripción corta Google Play (máx 80)
```
Perfiles de músicos: escucha, mira créditos y contacta por sus servicios.
```

### Descripción larga App Store y Google Play (máx 4000)
```
Vibe es un lugar para que músicos de cualquier rubro muestren su trabajo y para que otras personas lo descubran.

Si eres artista o trabajas detrás de la música:
• Arma tu perfil con bloques: banner, lanzamiento actual, lista de canciones, créditos y trayectoria.
• Indica tus roles: autor, compositor, arreglista, cantante, DJ, productor, mezcla, máster, sonido en vivo, docente, mánager, diseño, foto y video, motion, 3D y web creativa.
• Publica servicios y productos con precio, moneda, duración y un enlace para reservar o comprar.
• Comparte tu perfil con un enlace y un código QR.

Si buscas música o talento:
• Explora por ciudad, rol, género, servicio y modalidad (presencial u online).
• Escucha canciones desde el perfil del artista.
• Mira créditos y colaboraciones antes de escribir.

Cómo funciona la tienda: Vibe funciona como vitrina. Los pagos y entregas se acuerdan directamente entre artista y comprador, por los enlaces que el artista publica.

Requisitos de cuenta: para crear una cuenta debes declarar que tienes 18 años o más.

Vibe es el nombre provisional del proyecto y puede cambiar. Los términos y la política de privacidad están en revisión y se publicarán completos en la app y en la web.
```

La última línea de la descripción **no es apta para publicar**: es un recordatorio de borrador. Quitarla cuando nombre y textos legales estén aprobados (y recontar).

## 5. Conteos verificados

Ejecutado: `node lanzamiento/verificar-conteos.mjs` (2026-11-30).

| Campo | Caracteres | Límite |
|---|---|---|
| Nombre App Store | 25 | 30 |
| Subtítulo App Store | 28 | 30 |
| Texto promocional App Store | 148 | 170 |
| Palabras clave App Store | 97 | 100 |
| Título Google Play | 25 | 30 |
| Descripción corta Google Play | 73 | 80 |
| Descripción larga | 1218 | 4000 |

Si se edita cualquier texto, volver a ejecutar el script: esta tabla no se actualiza sola.

## 6. Materiales gráficos por producir (sin generar aún)

| Pieza | Medida habitual (confirmar en consola) | Dueño | Nota |
|---|---|---|---|
| Ícono de app | 1024×1024 sin transparencia (App Store); 512×512 (Play) | Gráfico/Branding | Base: las 7 barras de `public/icon.svg` |
| Capturas de móvil | Varias por plataforma | Producto + Gráfico | Sólo fixtures ficticios (`tests/e2e/fixtures/`) |
| Gráfico de función de Play | 1024×500 | Gráfico | Sin promesas de precio ni cifras |
| Video de vista previa | Opcional | Motion | Posterior al piloto |

## 7. Preguntas abiertas para el titular

- ¿PWA, envoltorio o nativo, y en qué orden de tiendas?
- ¿Quién será el titular de las cuentas de desarrollador?
- ¿Se aprueba el gasto de cuentas de desarrollador? (Sin autorización no se crea ninguna.)
- ¿Qué país o países se seleccionan al publicar? La marca y los textos legales hoy sólo consideran Perú.
