# Runbook — Rollback de un despliegue

> **Salto de producción de `0017` a `0074`: no sigas la regla de volver al cliente anterior.**
> El ensayo del 30 de noviembre de 2026 encontró que ese cliente puede borrar archivos de
> R2 antes de que la base rechace el cambio. Sigue `docs/ensayo-migracion-2026-11.md` §7.

Basado en §7 del `PLAN_VIBE_EMPRESARIAL.md`. La regla de oro, ya aprendida en
`DESPLIEGUE.md`: **el código antiguo no funciona contra una base ya migrada**.
Por eso las migraciones destructivas van en dos pasos (expandir → contraer): es
lo que mantiene posible el rollback de código solo.

## Corte inicial de esquema 0017 → 0074

Antes del corte, suspende escrituras de la aplicación y cierra cualquier ruta
de escritura antigua a R2. Comprueba una copia de seguridad reciente y ensaya
la restauración completa de la base y de los objetos R2 junto con sus registros
de propiedad antes de iniciar.

Aplica las migraciones con el generador offline
`scripts/preparar-migraciones-produccion.mjs`. Revisa el SQL y verifica por
separado el destino antes de ejecutarlo con `psql`; el generador no se conecta
ni aplica cambios. Si la corrida se interrumpe, vuelve a comprobar el historial
y usa `--desde NNNN` con la primera versión que falte. La guarda rechaza
historiales con huecos o duplicados.

Una vez confirmada una migración, no reviertas el esquema ni vuelvas a abrir
escritores incompatibles con él. Continúa hacia adelante con una migración
nueva y un cliente compatible. Restaura sólo si hay corrupción o un fallo
irreversible y existe una copia íntegra cuya restauración se probó; pausa antes
todos los escritores, coordina base y R2 desde el mismo punto de recuperación,
y mantén detenido el tráfico hasta verificar ambas partes. Si no se cumplen
esas condiciones, no restaures parcialmente: corrige hacia adelante.

## Tabla de decisión

| Qué falló | Acción | Tiempo |
|---|---|---|
| **Sólo código** | Promover el despliegue anterior en Vercel | < 2 min |
| **Código + migración aditiva** | Promover el anterior; la migración se queda (es compatible hacia atrás) | < 5 min |
| **Código + migración destructiva** | Restaurar el backup **y** promover el anterior (ver `restaurar-base.md`) | Según backup |
| **Sólo datos corruptos** | Restaurar sólo las tablas afectadas (`restaurar-base.md`, sección B) | Variable |

## Procedimiento (sólo código — el caso común)

1. Vercel → Deployments → localizar el último deploy sano (antes del fallido).
2. **Promote to Production**.
3. Verificar: `pnpm smoke <url-produccion>` → todo verde.
4. Confirmar `GET /api/health` → `200`.
5. Observar métricas/errores 15–30 min (F12).
6. Registrar el rollback y abrir el arreglo con una prueba que fije la regresión.

## Antes de cada despliegue (para que el rollback sea posible)

- Migraciones **aditivas** siempre que se pueda; las destructivas, en dos pasos.
- Backup de producción **antes** de aplicar migraciones (paso 4 de §7 del plan).
- Nunca aplicar migraciones a mano en el SQL Editor de producción: se pierde el
  rastro de qué se aplicó y el rollback se vuelve adivinanza.

## Simulacro

El rollback se **ensaya** al menos una vez (desplegar → revertir → verificar)
antes de necesitarlo de verdad. Se registra el tiempo real, que pasa a ser el
RTO de "sólo código".
