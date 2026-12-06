# Política de Cookies y almacenamiento local de [[MARCA]]

> **BORRADOR — requiere revisión legal.** No afirma cumplimiento normativo. Titular: [[TITULAR_RAZON_SOCIAL]] (RUC [[RUC]]). Contacto: [[CORREO_LEGAL]]. Vigencia: [[FECHA_VIGENCIA]].

[[MARCA]] usa cookies y almacenamiento local estrictamente necesarios para funcionar, y, solo si lo aceptas, una analítica agregada. No usamos cookies de publicidad ni rastreadores entre sitios propios.

## 1. Qué se guarda en tu navegador

| Nombre | Tipo | Para qué | Duración | ¿Necesario? |
|---|---|---|---|---|
| `sb-<proyecto>-auth-token` (puede dividirse en partes) | **Cookie** (Supabase) | Mantener tu sesión; el servidor la lee para proteger rutas y servir tus archivos privados | Según Supabase | Sí |
| `amplitude-theme` | localStorage | Tema claro/oscuro | Hasta que lo borres | Preferencia |
| `amplitude-accent` | localStorage | Color de acento | Hasta que lo borres | Preferencia |
| `amplitude:locale` | localStorage | Idioma (español/inglés) | Hasta que lo borres | Preferencia |
| `vimbral-motion-paused` | localStorage | Pausar animaciones | Hasta que lo borres | Preferencia |
| `amplitude:activeBandId:<usuario>` | localStorage | Perfil (personal o grupo) que editas | Hasta que lo borres | Funcional |
| `vibe:pending-uploads:v1` | localStorage | Referencias para reanudar subidas interrumpidas (sin archivo ni nombre) | 24 h, máx. 100 | Funcional |
| `vibe-borradores` | IndexedDB | Copia local del borrador del editor | 7 días o hasta confirmar guardado | Funcional |
| `vibe:consentimiento-analitica` | localStorage | Tu respuesta al aviso de métricas | Hasta que lo borres | Funcional |

## 2. Analítica (opcional)

Usamos **Cloudflare Web Analytics** para métricas agregadas. Está **apagada por defecto**: no se carga ningún script hasta que aceptes en el aviso. Si eliges "solo lo necesario", no se solicita. Puedes cambiar de decisión en esta página; si retiras el permiso la página se recarga para dejar de usar el script. En desarrollo y pruebas nunca se carga. Si el token de analítica no está configurado, tampoco se carga aunque aceptes. Tu decisión se guarda solo en tu navegador y no se envía a nuestros servidores.

## 3. Terceros al insertar contenido

Al ver reproductores incrustados (YouTube, Spotify, SoundCloud, Facebook, Instagram) esos terceros pueden colocar sus propias cookies y recibir tu IP; se rigen por sus políticas. Las miniaturas de TikTok y de otras plataformas se cargan desde sus servidores.

## 4. Cómo controlarlo

Puedes borrar cookies y datos del sitio desde tu navegador (perderás la sesión y las preferencias). Bloquear las cookies necesarias impide iniciar sesión.

<!-- ABOGADO: ¿se requiere aviso previo o consentimiento para cookies funcionales/preferencias según la normativa peruana? ¿El banner debe permitir "rechazar todo" con igual prominencia? La analítica de Cloudflare se describe como sin cookies; confirmar con la documentación vigente del proveedor. -->
