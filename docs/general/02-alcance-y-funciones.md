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

## Collages y presentaciones

La Boutique muestra cuatro presentaciones de frasco y estuche, y cada ficha de perfume incluye la correspondiente. Las imágenes de inspiración del catálogo se mantienen separadas de estas fotografías.

En Bodega, **Crear un collage** permite elegir de uno a seis perfumes publicados y preparar dos imágenes: una cuadrada para publicaciones (1080 × 1080) y otra vertical para estados (1080 × 1920). El título y el mensaje son editables; el mensaje inicial es «A pedido · Consulta por WhatsApp». Los precios están ocultos al comenzar y, al activarlos, se aplica la misma regla de precios que en la Boutique. Los frascos y estuches correspondientes también se pueden incluir u ocultar.

Durante la creación se muestran las imágenes cargadas y el formato que se está preparando. **Cancelar creación** permite detener el trabajo; salir del editor también lo cancela. Se cargan hasta tres imágenes a la vez y los formatos se procesan uno después del otro para limitar el uso de memoria.

Tras generar las imágenes, se puede revisar cada formato y guardarlo como JPEG. En teléfonos con uso compartido de archivos aparece también **Compartir imagen**. La composición se hace en el navegador con las referencias existentes del catálogo, sin subir imágenes ni cambiar el inventario. Los productos marcados como privados quedan fuera de la selección.

## Alcance actual

En **Historial y versiones** se revisan ventas, cuentas, movimientos de existencias y registros retirados. Corregir o recuperar conserva el historial. En **Cobros**, el resumen de cuenta muestra compras, abonos vigentes y saldo; se revisa antes de abrir WhatsApp, guardar texto o imprimir/PDF.

La gestión corresponde a un negocio familiar. El inventario es compartido, pero cada cuenta de Google mantiene sus cobros y contactos privados. Varias tiendas necesitarían otra separación de datos y roles. El pago y la coordinación de entrega siguen ocurriendo fuera de la Boutique.

[Reglas exactas](../tecnica/02-dominio-y-reglas.md) · [Seguridad del catálogo](../tecnica/05-boutique-y-seguridad.md)
