# Desarrollo y próximos pasos

He ido acercando PaMaRa Bodega a las tareas que se repiten en el negocio de mi mamá: anotar movimientos, ordenar bodega y cobros, recuperar la información y mostrar los productos en una boutique.

## Etapas del proyecto

| Etapa        | Alcance                                                                                 |
| ------------ | --------------------------------------------------------------------------------------- |
| Registro     | Captura por texto y voz, fiados, abonos, cuotas y encargos.                             |
| Bodega       | Productos por código, conteo por voz o foto y precios configurables.                    |
| Continuidad  | Operaciones con revisión, conflictos explícitos, versiones y recuperación por registro. |
| Cuentas      | Ventas y pagos vinculados, correcciones con historial y resumen compartible.            |
| Boutique     | Consulta pública de productos y preparación de pedidos por WhatsApp.                    |
| Distribución | Aplicación web y APK Android beta.                                                      |

## Cómo trabajo los cambios

1. Parto de una operación cotidiana de la tienda.
2. Reviso qué productos, cantidades, saldos o entregas deberían cambiar.
3. Pruebo la captura y su resumen, incluyendo entradas incompletas y respuestas tardías.
4. Compruebo el resultado y la recuperación antes de incorporar el cambio al uso habitual.

## Prioridades

- **Uso diario:** revisar con la administradora la captura, los abonos y las cantidades para reducir pasos y errores.
- **Continuidad:** pilotear la revisión de conflictos, la importación de pendientes y la recuperación en los dispositivos de uso.
- **Catálogo:** comprobar reglas RLS y visibilidad de cada producto. La Boutique ya consulta las tablas `productos` y `ajustes_tienda`.
- **Autorización:** conservar la lista explícita de cuentas Google autorizadas y comprobar la recuperación de acceso.
- **Avisos y Android:** completar la configuración de web push y probar permisos, recepción y actualización en el teléfono.

Después me interesa evaluar tarifas de entrega, pedidos estructurados o estadísticas según lo que necesite el negocio. El uso por varias tiendas requiere primero un modelo de cuentas, permisos y persistencia que lo soporte.

[Guía de pruebas](03-pruebas-y-limitaciones.md) · [Funciones actuales](../general/02-alcance-y-funciones.md)
