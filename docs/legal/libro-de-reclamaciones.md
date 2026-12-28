# Libro de Reclamaciones de [[MARCA]]

> **BORRADOR — requiere revisión legal.** Este documento no afirma que la obligación esté cumplida; resume lo que falta. Titular: [[TITULAR_RAZON_SOCIAL]], RUC [[RUC]], domicilio [[DOMICILIO]].

## 1. Obligación a evaluar

El Código de Protección y Defensa del Consumidor (Ley 29571) y su Reglamento del Libro de Reclamaciones (D.S. 011-2011-PCM y modificatorias) obligan a proveedores que ofrecen bienes o servicios a consumidores a contar con un Libro de Reclamaciones, también en versión virtual para servicios en línea. **Si y cómo aplica a [[MARCA]] depende de qué servicios presta el titular, si hay consumidores y si cobra algo.** Hoy [[MARCA]] no cobra comisiones ni procesa pagos; la tienda es vitrina con enlaces externos. <!-- ABOGADO: ¿aplica al servicio gratuito? ¿Y si luego hay planes de pago o comisiones? ¿Aplica respecto de los vendedores (artistas) o solo al titular? -->

## 2. Estado en el código

**No existe ninguna implementación.** No hay página, formulario, tabla, correo de recepción ni hoja de reclamación en el repositorio. Los canales actuales son el botón Reportar (moderación/derechos de autor, no consumo) y el correo de contacto.

## 3. Qué habría que implementar si aplica

1. Enlace visible "Libro de Reclamaciones" en el pie y en el acceso al servicio (según la norma, en lugar visible).
2. Hoja de reclamación virtual con campos exigidos: identificación del proveedor (razón social, RUC, domicilio), del consumidor (nombre, DNI/CE, domicilio, teléfono, correo), identificación del bien o servicio, monto reclamado si hay, tipo (reclamo o queja), detalle, pedido del consumidor, fecha y espacio para respuesta.
3. Envío de **copia al correo del consumidor** de forma inmediata y conservación del registro por el plazo legal.
4. Respuesta dentro del plazo legal (a confirmar, generalmente 30 días calendario) y registro de la respuesta.
5. Almacenamiento seguro de los datos personales de reclamantes y su inclusión en la Política de Privacidad (banco de datos, finalidad, plazo).
6. Aviso del derecho a acudir a INDECOPI.

Decisión técnica pendiente: tabla propia en la base (con RLS, sin lectura pública) o formulario externo.

## 4. Texto de aviso sugerido (para cuando exista)

"Conforme al Código de Protección y Defensa del Consumidor, [[TITULAR_RAZON_SOCIAL]] pone a tu disposición su Libro de Reclamaciones virtual: [[ENLACE_LIBRO_RECLAMACIONES]]."
