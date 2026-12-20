# Dominio y reglas de negocio

Las reglas se ejecutan en [`registro.ts`](../../src/lib/registro.ts), tanto para la vista previa local como en el servidor autenticado. PostgreSQL confirma los cambios relacionados en una sola transacción. El `State` de [`store.ts`](../../src/lib/store.ts) es la representación que utiliza la interfaz.

## Relaciones

```mermaid
erDiagram
    CLIENTE o|--o{ VENTA : identifica
    VENTA o|--|| DEUDA : registra
    VENTA ||--|{ LINEA : contiene
    PRODUCTO ||--o{ LINEA : referencia
    DEUDA ||--o{ ABONO : recibe
    DEUDA ||--o{ CUOTA : planifica
    PRODUCTO ||--o{ MOVIMIENTO : registra
    VENTA o|--o{ MOVIMIENTO : origina
```

Estas relaciones se mantienen mediante identificadores en los documentos de negocio. No representan claves foráneas SQL entre tablas separadas. Las cuentas anteriores pueden no tener una venta vinculada: no se inventan ventas ni movimientos de inventario para reconstruir ese pasado.

Los clientes nuevos tienen identificador propio. Dos personas con el mismo nombre pueden conservar cuentas diferentes. Los productos mantienen su código; cambiarlo requiere crear otro producto para preservar las referencias anteriores.

## Ventas y pagos

Una venta de mostrador pagada en su totalidad puede guardarse sin datos personales. Lleva un identificador de mostrador único y conserva su cuenta saldada sin crear una ficha de cliente. El fiado requiere identificar al cliente.

- Una venta contiene una o varias líneas, cantidades enteras positivas y el precio acordado por unidad. El total debe ser positivo.
- La venta, su cuenta, el pago inicial y las salidas de inventario se confirman juntos. Si falta stock o aparece una revisión incompatible, no se confirma ninguno de esos efectos.
- Un pago al contado queda registrado por el total. En un fiado, el saldo es el total menos los abonos vigentes. No se permiten abonos negativos, nulos ni superiores al saldo.
- El precio histórico pertenece a la venta: cambiar el catálogo no cambia una compra anterior.
- Los compromisos de pago se ordenan por fecha. El pago inicial de una venta nueva no vuelve a contarse como un abono posterior a sus cuotas. Las cuotas admiten pagos parciales.
- El abono por voz requiere seleccionar la cuenta cuando existen varias coincidencias. No se asigna automáticamente a la primera deuda por nombre.

Ejemplo: dos unidades a $17.000 y un pago inicial de $5.000 generan una venta por $34.000, saldo de $29.000 y salida de dos unidades.

## Correcciones

Corregir un abono anula su registro anterior y, si corresponde, añade el importe correcto vinculado al original. Anularlo con importe cero conserva lo registrado y su motivo.

Corregir una venta actualiza sus líneas, el total de su cuenta y la diferencia de inventario. El nuevo total no puede ser menor que los pagos vigentes. Para anular una venta primero deben revertirse los pagos recibidos; la acción de anulación devuelve sus unidades al inventario. Una cuenta antigua sin venta vinculada no genera una devolución de stock supuesta.

La entrega de un encargo puede registrarse con una venta vinculada. Su anulación reabre el encargo. Las entregas vinculadas se corrigen desde la venta, para conservar la relación.

Cada confirmación conserva fecha de servidor, cuenta autora, motivo y versiones afectadas. Recuperar una versión crea otro cambio: mantiene los pagos posteriores y valida de nuevo las existencias. Los movimientos de stock se corrigen mediante nuevos movimientos.

## Inventario y precios

El código visible F corresponde a la clave histórica M. Cada tamaño tiene existencias, precio, costo y movimientos independientes. La clave sin sufijo sigue representando el frasco original de 100 ml, excepto M-61, de 20 ml. Los otros tamaños se identifican mediante un sufijo como `-50ML`. Los envases sin registro aparecen a pedido con cero unidades. La operación `asignarEnvase` mueve unidades de un artículo mal clasificado al perfume de su mismo código en una única transacción.

| Regla                 | Comportamiento                                                                                           |
| --------------------- | -------------------------------------------------------------------------------------------------------- |
| Existencias           | Se rechazan salidas que produzcan stock negativo; no se oculta el exceso aplicando cero.                 |
| Llegada de mercadería | Registra cantidades y movimientos de entrada. Una captura de varias líneas se guarda como una operación. |
| Ajuste desde la ficha | Al confirmar, el sistema registra el motivo «Corrección de conteo».                                                      |
| Retirar producto      | Requiere cero existencias; conserva el registro y su historial.                                          |
| Reposición            | Se sugieren productos agotados con encargos pendientes o ventas recientes.                               |
| Liquidación           | Stock positivo y al menos 30 días sin movimiento, según fechas disponibles.                              |
| Precio normal         | Precio propio, luego precio por tamaño para perfumes o general para los demás productos.                                                        |
| Sin stock             | Precio base más recargo por encargo.                                                                     |
| Liquidación           | Precio base menos descuento, con mínimo cero.                                                            |

Los precios iniciales son $7.000 para 20 ml, $12.000 para 50 ml, $17.000 para 100 ml y $15.000 para otros productos. El recargo inicial es de $2.000 y el descuento de $3.000. Los importes nuevos se registran en pesos enteros. `hoy()` utiliza el día de Chile y `uid()` genera UUID con `crypto.randomUUID()`.

## Costos y compras

`compra:<id>` conserva líneas con cantidad y costo unitario, proveedor, fecha de compra y fecha de registro. `costo:<codigo>` es una referencia privada de la cuenta, propuesta por una compra seleccionada o por un ajuste manual. No forma parte de `productos.data` ni de la proyección pública.

Las líneas de venta conservan `precio` y `costo`; un costo ausente o `null` es desconocido, mientras que cero es un costo conocido. La referencia sirve para completar el formulario y se confirma con la venta. Las ventas anteriores no se revalúan con referencias nuevas. Clientes anteriores que corrigen una venta sin enviar costos conservan los costos ya guardados; una recuperación usa los de la versión elegida.

Las compras se registran como operaciones idempotentes y versionadas. Pueden incorporar existencias o documentar una compra cuya llegada ya se anotó. La corrección aplica diferencias y la anulación conserva el registro. Una referencia que pertenece a una compra corregida se actualiza; si otra referencia posterior la sustituyó, se conserva esta última. Anular una compra retira su propia referencia, sin elegir automáticamente otra.

El margen mostrado es la diferencia entre el precio y el costo confirmados en las líneas con costo conocido. No es una valoración de existencias por FIFO o promedio ni una utilidad neta. Los costos de lotes distintos pueden revisarse al anotar cada venta. Los importes de compras no representan un libro de pagos o cuentas por pagar a proveedores.

## Resumen del negocio por período

`gestion.ts` calcula el resumen a partir del estado privado ya cargado, sin consultas por tarjeta. Las ventas usan su fecha en Chile; los abonos, su fecha comercial y su estado vigente. El saldo al cierre descuenta pagos hasta ese día; un pago posterior no reduce el saldo del período anterior. Los informes se recalculan con los registros corregidos vigentes, sin simular un cierre contable inmutable.

El desglose por producto usa los nombres, precios y costos guardados en la venta. La descarga CSV incluye identificadores para contrastar los importes con el historial; los textos que podrían interpretarse como fórmulas se neutralizan. Los cambios pendientes se identifican como provisionales y la descarga se bloquea durante conflictos o ante cuentas que requieren revisión.

## Caja y medios de pago

`caja:<id>` guarda movimientos privados con sentido, categoría, medio, importe, fecha comercial y concepto. Los comandos de registro, corrección y anulación pasan por el mismo reductor y RPC transaccional; la recuperación valida la versión y conserva su identidad. No generan movimientos de inventario ni pagos a proveedores implícitos al comprar.

Los abonos, incluido el inicial, admiten `medio`: efectivo, transferencia o sin indicar. Clasificarlo cambia únicamente ese dato mediante una nueva versión de la cuenta. Corregir un abono conserva su medio si el comando no envía otro. `resumenCaja` deriva los cobros vigentes directamente de esas cuentas, sin crear asientos duplicados; los movimientos anulados y los pagos fuera del período se excluyen.

El backend anuncia `gestion: 2`; la capacidad se conserva en la caché por cuenta. Las operaciones de caja y medios se bloquean frente a un backend anterior. La migración `0013_caja_versionada` amplía únicamente los prefijos aceptados por el RPC; mantiene ámbitos, permisos y transacciones.

## Resumen de cuenta

El resumen agrupa las compras de un cliente por su identificador, conserva sus precios acordados y muestra pagos vigentes, saldo y próximos compromisos. Se revisa antes de abrir WhatsApp o imprimir. Los cambios pendientes se señalan como provisionales; los conflictos y las diferencias de importes anteriores deben resolverse antes de compartir.

[Persistencia](03-persistencia-y-sincronizacion.md) · [Captura asistida](04-captura-e-ia.md) · [Funciones](../general/02-alcance-y-funciones.md)
