# App instalable

Vibe se puede instalar desde el navegador. Esto es lo que hay y las reglas para tocarlo.

| Pieza | Archivo |
| --- | --- |
| Manifiesto (nombre desde `lib/site.ts`, accesos directos) | `app/manifest.ts` |
| Service worker | `public/sw.js` |
| Página sin conexión | `public/sin-conexion.html` |
| Registro, sólo en producción | `components/registro-service-worker.tsx` |
| Aviso para instalar | `components/bienvenida/aviso-instalar.tsx`, `lib/app-instalable.ts` |
| Íconos | `node scripts/generar-iconos-app.mjs`, desde `public/icon.svg` |

## Qué guarda el service worker

Sólo dos cosas: `/sin-conexion.html` y los archivos de `/_next/static` que el
servidor declara `immutable`, hasta 200. Las páginas pasan siempre por la red. No
intercepta `/api/*`, los datos de navegación de Next, medios, audio ni otros
orígenes, incluido Supabase.

Es una lista de lo permitido: una ruta nueva queda fuera sin hacer nada. No la
amplíes a páginas. Llevan sesión, y su CSP usa un nonce por respuesta que una
copia guardada repetiría.

## Actualizaciones

Se registra como `/sw.js?v=<APP_VERSION>`. Cada despliegue instala el suyo, que
espera a que se cierren las pestañas abiertas y luego borra el almacén anterior.
No usa `skipWaiting`: una pestaña abierta conserva los archivos con los que cargó.

Conviene fijar `APP_VERSION` o `WORKERS_CI_COMMIT_SHA` al construir. Sin ellas la
versión es siempre `desarrollo`: los archivos siguen siendo correctos, porque su
nombre lleva la huella, pero el almacén anterior no se borra y sólo lo limita el tope.

## Cómo retirarlo

Borrar `public/sw.js` no lo quita de los teléfonos. Hay que publicar en su lugar
uno que borre los almacenes `vibe-app-*` y llame a `self.registration.unregister()`,
y quitar el registro del layout.

## Pruebas

- `lib/service-worker.test.ts`: qué intercepta y qué guarda, caso por caso.
- `pnpm test:pwa`: construye y prueba en Chromium que es instalable, que no guarda
  páginas con sesión ni `/api`, la vista sin conexión y el relevo de versiones.

Falta comprobar la instalación en un iPhone y un Android reales.
