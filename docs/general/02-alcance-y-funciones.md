# Qué hace PaMaRa Bodega

La aplicación se divide en **Boutique**, **pública sin registro para clientes**, y **Bodega/Vault**, **privada para la familia autorizada**, que requiere Google y el rol `admin`. Las rutas antiguas (`/vault`, `/catalogo`, etc.) redirigen a `/bodega/*`. Que el catálogo esté abierto al público no permite consultar cobros, contactos ni respaldos.

| Área      | Funciones                                                                    | Condición o límite                                                                                              |
| --------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Cobros    | Ventas, fiados, abonos, cuotas, correcciones y resumen de cuenta             | Cada pago se vincula a una cuenta concreta; los registros conservan historial.                                  |
| Encargos  | Crear, consultar, registrar entrega con venta vinculada y anular             | Un pedido enviado por WhatsApp no crea un encargo automáticamente.                                              |
| Bodega    | Productos, stock, precios, recuento por voz/foto y sugerencias de reposición | La captura por IA exige revisión; stock y precios se sincronizan además con tablas compartidas.                 |
| Precios   | Precio base, recargo por encargo y descuento por liquidación                 | Montos fijos configurables, sin cálculo de impuestos o costos reales de entrega.                                |
| Boutique  | Filtrar catálogo, preparar bolsa y abrir WhatsApp                            | Consulta productos visibles en `productos` y precios en `ajustes_tienda`; no procesa pagos ni reserva unidades. |
| Promoción | Crear collages, copiar anuncios y generar prompts de tendencias              | Los collages se descargan o comparten desde el teléfono; la aplicación no publica por sí sola en redes.         |
| Nube      | Cola de operaciones, detección de conflictos, versiones y recuperación       | El primer acceso necesita conexión; los intentos pendientes se conservan por cuenta y dispositivo.              |
| Avisos    | Aviso local con la aplicación abierta; registro web push y trabajo de cron   | La entrega con app cerrada requiere configuración FCM y pruebas externas.                                       |
| Android   | APK beta TWA                                                                 | Carga la web; necesita internet, dominio disponible y navegador compatible.                                     |

## Perfumes y ventas rápidas

- **Llegada**. Puedes dictar «F25 de 50 mililitros» o «efe sesenta y uno». Revisa el nombre y el tamaño resaltado antes de confirmar. Si omites el tamaño se propone 100 ml, salvo para F61, que propone 20 ml.
- **Corrección de conteo**. Elige el tamaño y pulsa **−**. La confirmación muestra cuántas unidades quedarán. Para ajustar varias a la vez, entra en **Editar / precio**, cambia **En bodega** y confirma el nuevo total.
- **Error de categoría**. Si en **Ropa y Cosmética** figura un código de perfume, usa **Pasar a perfumes** para trasladar esas unidades. Si solo se trata de un duplicado, corrige el conteo con **−**.
- **Venta**. Elige el tamaño y pulsa **Registrar venta**. Si pagó todo, puedes guardar sin datos del cliente. Si queda fiado, indica a quién cobrar. Cada venta descuenta sus unidades automáticamente.
- **Precios**. Cambia los tres valores en **Ajustes**. El precio propio de un envase tiene prioridad. La Boutique muestra una ficha por fragancia y distingue los tamaños en el pedido por WhatsApp.

## Flujo de quien administra

```mermaid
flowchart TD
  A[Entrar al Vault] --> B{Qué necesito hacer}
  B --> C[Registrar por voz o texto]
  B --> D[Revisar cobros o encargos]
  B --> E[Contar o editar stock]
  C --> F[Interpretación sugerida]
  F --> G{¿Está correcto?}
  G -->|No| H[Editar texto o cancelar]
  H --> C
  G -->|Sí| I[Guardar en el dispositivo]
  D --> I
  E --> J[Revisar cantidades]
  J --> I
  I --> K{¿Hay sesión autorizada?}
  K -->|Sí| L[Comprobar revisiones y guardar operación completa]
  K -->|No| M[Conservar intentos pendientes de la cuenta]
```

## Flujo de quien compra

```mermaid
flowchart LR
  A[Visitar boutique] --> B[Consultar catálogo público]
  B --> C[Filtrar y armar bolsa]
  C --> D[Elegir comuna]
  D --> E[Abrir WhatsApp con el mensaje]
  E --> F[Atención y acuerdo fuera de la aplicación]
```

La bolsa calcula el total de los productos. La comuna se incluye en el mensaje y el costo de despacho se acuerda por WhatsApp. Las etiquetas de disponibilidad orientan la consulta; la tienda confirma el plazo de entrega.

## Hoy y caja del negocio

El inicio **Hoy** conserva los accesos para anotar ventas, fiados y mercadería. Debajo reúne compromisos de pago vencidos o para hoy, encargos llegados que esperan entrega y productos sin existencias con demanda reciente. Las cuentas sin fecha comprometida se muestran aparte. Las sugerencias de reposición excluyen encargos anulados.

**Abrir caja** permite consultar entradas, salidas y movimiento neto por fechas. Los cobros de clientes se incluyen automáticamente, una sola vez, con su medio: efectivo, transferencia o por confirmar. Al registrar una venta o abono se puede indicar el medio; los pagos anteriores no se clasifican por suposición. **Clasificar medio** conserva importe y fecha del cobro y registra el motivo en el historial de su cuenta.

Las entradas adicionales pueden ser aportes u otros ingresos. Las salidas incluyen pagos a proveedores, envases, despacho, otros gastos y retiros. Una compra de mercadería y su pago son registros separados: anotar la compra no resta dinero de caja. El movimiento neto es entradas menos salidas del período; para obtener un saldo disponible hace falta conocer también el saldo inicial.

Cada movimiento se puede corregir o anular con un motivo, y sus versiones anteriores se pueden recuperar. Caja es privada de la cuenta, al igual que los cobros y los costos. No modifica las existencias ni ejecuta pagos bancarios.

## Collages y presentaciones

La Boutique muestra cuatro presentaciones de frasco y estuche, y cada ficha de perfume incluye la correspondiente. Las imágenes de inspiración del catálogo se mantienen separadas de estas fotografías.

En Bodega, **Crear un collage** permite elegir de uno a seis perfumes publicados y preparar dos imágenes: una cuadrada para publicaciones (1080 × 1080) y otra vertical para estados (1080 × 1920). El título y el mensaje son editables; el mensaje inicial es «A pedido · Consulta por WhatsApp». Los precios están ocultos al comenzar y, al activarlos, se aplica la misma regla de precios que en la Boutique. Los frascos y estuches correspondientes también se pueden incluir u ocultar.

Durante la creación se muestran las imágenes cargadas y el formato que se está preparando. **Cancelar creación** permite detener el trabajo; salir del editor también lo cancela. Se cargan hasta tres imágenes a la vez y los formatos se procesan uno después del otro para limitar el uso de memoria.

Tras generar las imágenes, se puede revisar cada formato y guardarlo como JPEG. En teléfonos con uso compartido de archivos aparece también **Compartir imagen**. La composición se hace en el navegador con las referencias existentes del catálogo, sin subir imágenes ni cambiar el inventario. Los productos marcados como privados quedan fuera de la selección.

## Resumen del negocio, compras y costos

En **Resumen** se elige hoy, la semana desde el lunes, el mes actual, el mes anterior o un intervalo con **Elegir fechas**. Las dos fechas están incluidas y corresponden al día de Chile.

El panel muestra la evolución de ventas y dinero recibido, con fechas que se pueden explorar tocando el gráfico o usando su deslizador. En períodos largos se agrupan días y se indica el intervalo de cada tramo. Los cinco productos más vendidos se pueden ordenar por unidades o por importe.

**Cobro de estas ventas** compara lo cobrado y lo pendiente únicamente de las ventas del período, con pagos hasta el cierre. Los pagos por ventas anteriores forman parte de **Dinero recibido**, sin mezclarse con ese gráfico. **Lo que dejan tus ventas** compara los ingresos y costos conocidos, e indica cuántas unidades tienen costo registrado.

**Frente al período anterior** compara ventas, dinero recibido, unidades y compras con los días inmediatamente anteriores, usando la misma duración. Si la base es cero no se inventa un porcentaje. Los registros disponibles pueden ser incompletos: un período vacío no confirma ausencia de actividad.

**Completar costos de ventas** abre las ventas con unidades sin costo conocido. La corrección conserva nombres, precios y cantidades vigentes si no se modifican, y deja historial. Un costo cero explícito es conocido.

**Preparar resumen semanal** selecciona la semana actual hasta hoy y abre una vista previa con ventas, cobros, saldo, compras, movimiento de caja y margen estimado. Se puede imprimir o guardar como PDF, descargar o copiar el texto y compartir mediante las opciones del dispositivo. Si se cambian las fechas, el informe usa el nuevo intervalo. No incluye contactos ni nombres de clientes. Los cambios sin confirmar se señalan como provisionales; conflictos y datos por revisar bloquean su salida. Compartir requiere elegir el destinatario en el dispositivo.

- **Ventas registradas:** importe y unidades de ventas vigentes del período, con los precios guardados al vender.
- **Dinero recibido:** pagos y abonos fechados en el período, aunque correspondan a ventas anteriores. Los abonos anulados o sustituidos por una corrección no se vuelven a contar.
- **Saldo por cobrar al cierre:** cuentas anteriores al término elegido, descontando los pagos recibidos hasta ese día. También se distingue lo pendiente de las ventas del período.
- **Compras registradas:** importe de mercadería comprada en el período. Este registro no indica si se pagó al proveedor.
- **Productos vendidos y margen estimado:** unidades e importes por producto, con el costo que se guardó en cada venta. Las unidades sin costo conocido se muestran aparte y quedan fuera del margen; otros gastos e impuestos no están descontados.

**Compras y costos** permite registrar proveedor, fecha, productos, cantidades y costos unitarios. **Sumar estas unidades al stock** se deja desmarcado cuando la llegada ya se había anotado. Se pueden usar esos costos como referencia para próximas ventas o registrar una referencia manual para mercadería existente. Al vender, el costo propuesto se revisa y se puede cambiar o dejar desconocido.

Cambiar la referencia no altera ventas anteriores. Una corrección explícita de la venta puede completar o corregir su costo y queda en el historial. Corregir una compra ajusta las cantidades por diferencia; anularla revierte su entrada si todavía hay unidades suficientes. Recuperar una versión vuelve a validar las existencias. Una referencia retirada al anular una compra debe reemplazarse antes de usarla en ventas nuevas.

En **Ver registros y descargar CSV** se puede consultar el detalle de importes, productos, ventas, cobros, saldos y compras, y descargarlo. Los cambios locales sin confirmar se señalan como provisionales; los conflictos y las cuentas con fechas o importes por revisar deben resolverse antes de descargar. Las cuentas antiguas sin venta vinculada participan en cobros y saldo, sin atribuirles cantidades que no estaban registradas. Los períodos se recalculan con las correcciones vigentes.

## Alcance actual

En **Historial y versiones** se revisan ventas, cuentas, movimientos de existencias y registros retirados. Corregir o recuperar conserva el historial. En **Cobros**, el resumen de cuenta muestra compras, abonos vigentes y saldo; se revisa antes de abrir WhatsApp, guardar texto o imprimir/PDF.

La gestión corresponde a un negocio familiar. El inventario es compartido, pero cada cuenta de Google mantiene sus cobros y contactos privados. Varias tiendas necesitarían otra separación de datos y roles. El pago y la coordinación de entrega siguen ocurriendo fuera de la Boutique.

[Reglas exactas](../tecnica/02-dominio-y-reglas.md) · [Seguridad del catálogo](../tecnica/05-boutique-y-seguridad.md)
