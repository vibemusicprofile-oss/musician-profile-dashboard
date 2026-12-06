# 02 · Propuesta de valor, segmentos, modelo de ingresos, supuestos y métricas

Fecha: 2026-11-30. Nombre comercial **en revisión** ("Vibe" provisional, `docs/preparacion-legal-peru.md`).

Regla de este documento: **ninguna cifra de mercado, de usuarios ni de precio es un dato.** Los precios son hipótesis a validar; los segmentos son hipótesis a contrastar con entrevistas (`01-especialidades.md`, UX Research). Lo que sí es hecho se cita con su fuente en el repositorio.

## 1. Qué es Vibe hoy (hechos)

- Plataforma web de perfiles para músicos "de cualquier rubro": autores, compositores, arreglistas, intérpretes, productores, ingenieros, docentes, mánagers y roles visuales (`app/legal/terminos` §1, `lib/musician-roles.ts`).
- 23 roles agrupados en 5 familias; un perfil puede tener varios roles (`lib/musician-roles.ts`).
- Perfil por bloques (entre otros): banner, lanzamiento actual, meta de producción, lista de canciones, créditos y trayectoria (`lib/blocks.ts`); además página de tienda, kit de prensa, ficha de lanzamiento y compartir por QR/PDF (`docs/traspaso-codex-2026-11-29.md` §2).
- Catálogo propio: 13 categorías de producto y 19 de servicio, con precio, moneda (USD, PEN, MXN, COP, ARS, EUR), unidad de precio, duración, modalidad (presencial, online, ambas) y enlace de compra o reserva (`lib/catalog.ts`).
- Descubrimiento: feed por categorías y `/explorar` con búsqueda tolerante a errores y filtros de ciudad, rol, género, servicio y modalidad (`docs/traspaso-codex-2026-11-29.md` §2).
- La tienda es vitrina: Vibe no procesa pagos ni es parte del contrato entre artista y comprador (`app/legal/terminos` §4).
- Registro sólo para mayores de 18 (declaración); producción en línea con la versión anterior; staging privado (ver `03-pruebas-seguridad-analitica.md`).

## 2. Propuesta de valor (hipótesis)

**Para el artista o profesional de la música:** un perfil propio y compartible donde la obra, los créditos y lo que ofreces viven juntos, con un enlace de contacto o reserva, sin armar un sitio.

**Para quien busca música o talento:** encontrar a alguien por ciudad, rol y servicio, escuchar su trabajo y ver con quién ha colaborado antes de escribirle.

Frase candidata (por probar, no por afirmar): "Tu perfil de músico, con tus créditos y tus servicios, en un solo enlace."

Diferenciales verificables frente a un enlace genérico de redes: roles profesionales detrás de la música (no sólo "artista"), créditos con aprobación del dueño de la canción, servicios y productos con estructura (categoría, duración, modalidad) y búsqueda por esos campos. Si estos diferenciales importan es **una hipótesis**: se valida en entrevistas, no con este texto.

Alternativas que el usuario ya usa y con las que se compite: redes sociales, páginas de enlaces, plataformas de streaming, mercados de servicios freelance, grupos de WhatsApp y boca a boca. Hay una primera revisión de referentes en `08-referentes-y-mejoras.md`. Falta probar esas plataformas y comparar sus precios actuales.

## 3. Segmentos (hipótesis, a ordenar con entrevistas)

| Segmento | Qué necesita | Rol de Vibe | Prioridad inicial propuesta |
|---|---|---|---|
| A. Músicos independientes con obra publicada | Mostrar canciones y recibir contactos | Perfil y descubrimiento | Alta: es el usuario del piloto |
| B. Profesionales detrás de la música (productores, mezcla, máster, arreglos) | Vitrina de servicio con créditos verificables | Servicios, créditos, búsqueda por rol | Alta: es el diferencial de roles |
| C. Docentes y mentores | Mostrar clases y modalidad | Servicios con duración y modalidad | Media |
| D. Creativos visuales para música (diseño, foto y video, motion, 3D, web) | Ser encontrados por artistas | Familia "Visual y digital" | Media: depende de que lleguen artistas |
| E. Grupos y proyectos colectivos | Página de grupo con integrantes | Perfil de grupo (`profile_type = band`) | Media |
| F. Fans y público | Descubrir y escuchar | Feed y `/explorar` | Baja al inicio: llegan por artistas |
| G. Contratantes (salas, productoras, marcas, escuelas) | Encontrar talento por ciudad y rol | Directorio | Baja al inicio; segmento de monetización futura |

Dos lados de mercado (oferta de artistas y demanda de quienes buscan) hacen que la oferta deba llegar primero. Por eso el piloto reúne artistas, no público (`06-lanzamiento-y-soporte.md`).

## 4. Alternativas de ingresos, comparadas

Criterios: **Entidad** (requiere titular, RUC y tributación definidos), **Código** (trabajo técnico nuevo), **Legal** (riesgo y preguntas abiertas), **Encaje** (coherencia con lo publicado y con las reglas del repositorio), **Evidencia** (qué hay de respaldo). Ninguna opción está aprobada.

| # | Alternativa | Idea | Entidad | Código | Legal | Encaje con lo publicado | Evidencia disponible |
|---|---|---|---|---|---|---|---|
| 1 | Gratuito sin ingresos durante el piloto | Medir uso antes de cobrar | No | Ninguno | Bajo | Total | Es la única opción compatible hoy con "sin titular ni cobros aprobados" |
| 2 | Suscripción del artista (plan con más funciones) | Cobro mensual o anual por límites o funciones extra | Sí | Medio-alto: facturación, estados, límites | Medio: comprobantes, consumidor | Requiere cambiar Términos §4 (hoy sin cobros) | Ninguna: falta saber qué funciones valoraría pagar |
| 3 | Comisión sobre servicios o productos | Vibe procesa pago y retiene un porcentaje | Sí, más exigente | Alto: pagos, disputas, conciliación | Alto: obligaciones fiscales, responsabilidad en transacciones | Choca con "vitrina sin procesar pagos" | Ninguna |
| 4 | Destacados o promoción dentro de `/explorar` | El artista paga por mayor visibilidad | Sí | Medio | Medio: transparencia de lo patrocinado | Compatible con "sin publicidad de terceros", si es de los propios artistas | Ninguna; riesgo de sesgar los resultados |
| 5 | Directorio para contratantes (salas, marcas, escuelas) | Pagan por búsqueda avanzada o contacto | Sí | Medio | Medio: datos personales | Compatible; exige volumen de artistas antes | Ninguna |
| 6 | Patrocinio o alianzas institucionales | Escuelas, municipalidades o marcas financian programas | Sí | Bajo | Medio | Compatible si no hay anuncios de terceros a los usuarios | Ninguna |
| 7 | Servicios propios de contenido o producción | Vibe vende producción de contenido o branding a artistas | Sí | Ninguno | Medio | Cambia el negocio a servicios | Ninguna |
| 8 | Publicidad de terceros | Anuncios en perfiles y feed | Sí | Medio | Alto: contradice la política publicada ("no usamos tus datos para publicidad de terceros") | Incompatible hoy | La política dice lo contrario |
| 9 | Editor asistido por IA de pago | Borradores de perfil con IA, siempre editables | Sí | Alto | Medio: datos enviados a Together AI | Sólo tras el piloto y con presupuesto (`docs/traspaso-codex-2026-11-29.md` §3.9) | Ninguna; hay costo por uso |

### Lectura (no es una decisión)

- **Hoy sólo la 1 es viable** sin titular ni cobros. Las demás exigen formalización y revisión legal (`04-legal.md`).
- Las opciones 2, 4 y 5 son candidatas para un segundo tramo, **después** de medir qué usan los artistas del piloto.
- La 3 es la de mayor carga operativa y legal; no tomarla sin abogado y contador.
- La 8 contradice el texto de privacidad vigente; descartada salvo que se rediseñe la política con abogado.

## 5. Precios: sólo hipótesis a probar

No hay estudio de mercado. Estos valores son **marcadores para diseñar la prueba**, no recomendaciones. Moneda: PEN (el catálogo ya admite varias).

| Hipótesis | Valor de partida a probar | Cómo probarla |
|---|---|---|
| Plan base gratuito | S/ 0 durante el piloto | Observar uso |
| Plan de pago para artistas | Entre S/ 15 y S/ 40 al mes (sólo para tener un rango de preguntas) | Entrevistas con método de precios Van Westendorp: "¿A qué precio sería tan barato que dudarías de la calidad? ¿Barato? ¿Caro? ¿Demasiado caro?"; 15 o más respuestas por segmento antes de decidir |
| Destacado en `/explorar` | A definir tras ver el volumen de búsquedas | Prueba de interés con lista de espera, sin cobrar |

Un precio sólo se publica con titular, comprobante y tributación resueltos. El resto del texto legal (`app/legal/terminos` §4) debería actualizarse antes.

## 6. Supuestos críticos y cómo caerían

| # | Supuesto | Si es falso | Prueba barata |
|---|---|---|---|
| S1 | Los artistas completan y publican un perfil sin ayuda | Se detienen en el editor | Piloto: tiempo y etapa de abandono |
| S2 | Los roles detrás de la música quieren una vitrina con créditos | Sólo les sirve un enlace genérico | Entrevistas segmento B |
| S3 | Alguien busca artistas por ciudad y rol en una plataforma nueva | `/explorar` queda vacío | Medir búsquedas y contactos; preguntar a contratantes |
| S4 | La oferta llega primero y atrae demanda | Sin visitas, los artistas se van | Medir visitas a perfiles por artista |
| S5 | Los artistas pagarían por algo más | Sin ingresos posibles | Entrevistas de precio; lista de espera |
| S6 | La web móvil es suficiente | Hace falta app | Pruebas D1–D5 en dispositivos reales y petición explícita en el piloto |
| S7 | El nombre puede usarse | Cambia marca y dominio | Búsqueda en Indecopi y consulta con abogado |

## 7. Métricas (definiciones; metas por fijar)

Las definiciones son una propuesta. **Las metas las fija el titular** tras el piloto: aquí no se inventan.

| Métrica | Definición propuesta | Etapa |
|---|---|---|
| Activación | Cuenta creada que publica un perfil con al menos una canción y una acción (reservar, escribir, comprar o escuchar) | Piloto |
| Tiempo a primera publicación | Del registro a la primera publicación | Piloto |
| Abandono por etapa | % que se detiene en cuenta, perfil, subida o publicación | Piloto |
| Retención de artistas | Perfiles editados o publicados en 2 semanas consecutivas | Piloto |
| Alcance del perfil | Visitas a perfiles públicos (con consentimiento) | Piloto |
| Contactos | Clics en el enlace de reserva o de contacto: **hoy no se mide**; requiere decisión del titular (`docs/traspaso-codex-2026-11-29.md` §3.10) | Posterior |
| Calidad percibida | Pregunta de cierre del piloto | Piloto |
| Rendimiento | LCP, INP y CLS frente a los objetivos de `docs/presupuesto-rendimiento.md` | Antes del piloto |
| Soporte | Casos abiertos, tiempo a primera respuesta, categoría | Piloto |
| Costos | Proveedores por mes y por mil reproducciones (`docs/traspaso-codex-2026-11-29.md` §3.4) | Antes de abrir |

## 8. Decisiones que necesita el titular

1. ¿Piloto sin cobros? (propuesta: sí).
2. ¿Qué segmento va primero, A o B?
3. ¿Se descarta la publicidad de terceros?
4. ¿Cuándo se decide forma jurídica y RUC, requisito de cualquier cobro?
