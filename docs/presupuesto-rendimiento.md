# Presupuesto de rendimiento — Vibe

Referenciado por **F11**. Objetivos medibles para que el rendimiento no se
degrade en silencio. Vibe es una **app** (editor interactivo, reproductor), no
una landing, así que el presupuesto de JS es más holgado que el de un sitio de
marketing.

## Medición de laboratorio del 30 de noviembre de 2026

Perfil público de la entrega de producto #31 compilado para producción con datos ficticios y servido en esta computadora. Chromium emuló la pantalla de Pixel 5, CPU cuatro veces más lenta, 1,6 Mbit/s de descarga y 75 ms de latencia. Se abrió un contexto nuevo para cada una de las cinco visitas por escenario. Se bloquearon los recursos externos. Las imágenes del artista de prueba usan recursos de muestra. Estos datos sirven para comparar cambios con el mismo navegador.

| Escenario | Resultado |
| --- | --- |
| Primera visita al perfil | Mediana LCP 3,956 s. En 5/5 el elemento medido fue el párrafo del aviso de consentimiento. |
| Preferencia «Solo lo necesario» ya guardada, caché fría | Mediana LCP 1,416 s. En 5/5 el elemento medido pasó a ser contenido del artista. |
| JavaScript del documento inicial | El HTML referenció 18 scripts propios de Next, 511.755 bytes en total al comprimir cada uno con gzip. Parte termina de descargar después de la primera pintura. |
| Portada compilada, sin limitación de red | 30 lecturas con tres peticiones simultáneas, 30 HTTP 200, p50 de 58 ms y p95 de 150 ms. |

La primera visita supera el objetivo de LCP de 2,5 s en esta simulación. Conviene ensayar una aparición más temprana del aviso, comprobar que las métricas sólo se activan con permiso y confirmar la mejora con el mismo caso. Falta medir en teléfonos físicos la respuesta al interactuar, los medios reales y el percentil 75 de visitantes del piloto. La prueba de portada usa el servidor de datos ficticios y no mide coste ni latencia del proveedor. Los resultados y el medidor se conservan en la carpeta local de medición del proyecto.

### Búsqueda en el directorio

En un PostgreSQL aislado se reprodujo el esquema de staging, se aplicaron las tres migraciones hasta 0074 y se generaron 2.000 perfiles ficticios con cuatro roles, cinco ciudades, 4.000 bloques y 2.000 servicios. Se actualizaron las estadísticas antes de medir. Se ejecutó la función real con el rol anónimo, cinco veces por caso, después de una consulta de calentamiento. Tiempos de ejecución del motor según EXPLAIN ANALYZE.

| Consulta | Mediana | Máxima | Filas de la primera página |
| --- | ---: | ---: | ---: |
| Sin texto | 106 ms | 113 ms | 24 |
| Texto con error «productor de cunbia» | 283 ms | 330 ms | 24 |
| Frase de búsqueda de productor de cumbia en Lima | 314 ms | 327 ms | 24 |
| Filtros de ciudad, servicio y modalidad | 19 ms | 24 ms | 24 |
| Palabra sin coincidencias | 231 ms | 232 ms | 0 |

Las 25 lecturas quedaron por debajo de un segundo en esta máquina. El ensayo usa un usuario de base anónimo, consultas individuales y cachés calientes. Quedan por medir concurrencia, latencia de red y consumo en la plataforma alojada.

## Objetivos

| Métrica | Objetivo | Medido | Estado |
|---|---|---|---|
| LCP (perfil público) | ≤ 2,5 s | Laboratorio móvil, 3,956 s en primera visita y 1,416 s al regresar | Primera visita fuera del objetivo. Falta percentil 75 con usuarios. |
| CLS | ≤ 0,10 | La suma de los desplazamientos observados durante la ventana inicial fue 0,0123 en las diez pruebas móviles con red limitada. | Falta medir la visita completa. |
| INP | ≤ 200 ms | _(pendiente)_ | ⏳ |
| JS de la **primera pintura** (propio, gzip) | ≤ 200 kB | _(pendiente instrumentar)_ | ⏳ |
| Imagen de perfil | ≤ 500 kB | comprimida en el navegador con `browser-image-compression` | ✅ (mecanismo) |

## Nota sobre el bundle actual

De [`linea-base.md`](linea-base.md): el `.next/static` emite ~11 MB sin
comprimir, pero **8.72 MB son el core de ffmpeg.wasm**, que se carga con
`import()` dinámico sólo al transcodificar un audio (`lib/audio-transcode.ts`).
**No está en la ruta crítica.** El segundo chunk es 419 kB, el tercero 246 kB.

El perfil ya entrega su contenido en el HTML del servidor. Los 511.755 bytes de scripts que referencia el documento se descargan en momentos diferentes. Para atribuir el coste de la primera pintura hace falta medir qué código termina, se ejecuta y compite con la pintura en teléfonos reales.

## `images.unoptimized: true` — se mantiene (P-20)

Decisión de F11. Las imágenes vienen de R2 con dimensiones variables y el editor
ya las comprime en el navegador. Activar el optimizador de Next añade costo por
transformación en la plataforma y riesgo de cambio visual, a cambio de un beneficio que
la compresión previa ya captura. Se revisa **con datos** si el presupuesto lo
pide, no antes.

## Cómo se medirá

- Lighthouse CI sobre el perfil público servido
  desde el servidor (post-F10).
- El tamaño del primer JS, con el output del `next build` (ya se registra en la
  línea base; falta separar "primera pintura" del total).

## Estado

- [x] Objetivos definidos.
- [ ] Medición de campo de las Core Web Vitals con la política de consentimiento del piloto.
- [ ] Percentil 75 de visitantes reales al lado de los objetivos.
