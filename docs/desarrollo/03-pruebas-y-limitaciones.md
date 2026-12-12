# Pruebas y limitaciones

Las pruebas automatizadas comprueban reglas y flujos con datos controlados. Las integraciones con Google, Groq, Firebase y Android también requieren pruebas con los servicios configurados y el teléfono de uso.

## Comprobaciones automáticas

Desde la raíz del proyecto:

```bash
bun run lint
bunx tsc --noEmit
node --test scripts/android-release.test.mjs
bun run test
bun run build
```

| Archivo                                                                     | Cobertura principal                                                                                                      |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| [`precios.test.ts`](../../src/test/precios.test.ts)                         | Precio de venta y encargos.                                                                                              |
| [`boutique.test.ts`](../../src/test/boutique.test.ts)                       | Visibilidad, filtros y mensajes de WhatsApp.                                                                             |
| [`vault.test.ts`](../../src/test/vault.test.ts)                             | Resumen de bodega y reposición.                                                                                          |
| [`ai.functions.test.ts`](../../src/test/ai.functions.test.ts)               | Contratos de Groq y Whisper con respuestas simuladas.                                                                    |
| [`vozNativa.test.ts`](../../src/test/vozNativa.test.ts)                     | Transcripciones alternativas y esperas del dictado.                                                                      |
| [`app-routing.test.tsx`](../../src/test/app-routing.test.tsx)               | Composición de rutas.                                                                                                    |
| [`collage.test.ts`](../../src/test/collage.test.ts)                         | Correspondencia de presentaciones, selección pública, precios y composición de uno a seis perfumes.                      |
| [`CollageEditor.test.tsx`](../../src/test/CollageEditor.test.tsx)           | Valores iniciales, límite de selección, formatos, descarga, renovación de imágenes y errores.                            |
| [`backend-paralelo.test.ts`](../../src/test/backend-paralelo.test.ts)       | Destino fijo, contrato público, reenvío de sesión, rechazo de autenticación, errores y prevención de bucles.             |
| [`registro.test.ts`](../../src/test/registro.test.ts)                       | Ventas relacionadas, cantidades, pagos parciales, correcciones, recuperación y resúmenes por cliente.                    |
| [`registro-sql.test.ts`](../../src/test/registro-sql.test.ts)               | PostgreSQL con PGlite: migración, atomicidad, idempotencia, revisiones, RLS y bloqueo de clientes antiguos.              |
| [`registro-flujo.test.ts`](../../src/test/registro-flujo.test.ts)           | Cola del dispositivo → servicio real → transacción SQL → saldo e inventario.                                             |
| [`sincronizacion.test.ts`](../../src/test/sincronizacion.test.ts)           | Cortes de red, respuesta perdida tras commit, varios dispositivos/pestañas, formularios antiguos y copias de pendientes. |
| [`registro-pantallas.test.tsx`](../../src/test/registro-pantallas.test.tsx) | Formularios, doble envío, selección de cuenta por voz, vista previa compartible y confirmación de recuperación.          |
| [`cloudSync.test.ts`](../../src/test/cloudSync.test.ts)                     | Sesión tardía, aislamiento al cambiar de cuenta y ausencia de bucles de red entre pestañas.                              |
| [`android-release.test.mjs`](../../scripts/android-release.test.mjs)        | Validación del empaquetador Android.                                                                                     |

## Recorridos manuales

Las pruebas de gestión diaria cubren caja por medio, clasificación y corrección de cobros, anulación y recuperación de gastos, costos pendientes, períodos comparables y documentos compartibles en [`gestion-diaria.test.ts`](../../src/test/gestion-diaria.test.ts) y [`gestion-diaria-pantallas.test.tsx`](../../src/test/gestion-diaria-pantallas.test.tsx). El registro SQL comprueba el ámbito privado de caja, sus revisiones e idempotencia.

Usa una cuenta de prueba y datos ficticios.

| Escenario                     | Qué comprobar                                                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Fiado, abono inicial y cuotas | Total, saldo y próxima cuota después de guardar y reabrir.                                                             |
| Abono posterior               | Importe positivo, deuda correcta y saldo resultante; incluir importes mayores al saldo.                                |
| Voz nativa y Groq             | Una sola propuesta aunque una transcripción llegue tarde; conservación del texto ante fallos.                          |
| Conteo por foto               | Corrección de cantidades y suma al stock una sola vez.                                                                 |
| Edición de producto           | Conservación de stock, precio y visibilidad; comprobar cambios y conflictos desde otro teléfono.                       |
| Respaldo                      | Recuperación en otro perfil, cierre de sesión, pérdida de red y cambios desde dos dispositivos.                        |
| Boutique                      | Lectura pública de `productos` y `ajustes_tienda`, visibilidad y mensaje de WhatsApp.                                  |
| Collages                      | Generar y guardar ambos JPEG con uno y seis perfumes, con y sin precios y presentaciones; compartir desde el teléfono. |
| Notificaciones                | Permisos, recepción con la aplicación cerrada y fecha de cobro en Chile.                                               |
| Android TWA                   | Instalación, asociación del dominio, reapertura y actualización conservando los datos.                                 |
| Accesibilidad                 | Teclado, foco, lector de pantalla, zoom y contraste.                                                                   |

Para Android, utiliza también la [lista de aceptación en dispositivo](../android-acceptance.md).

## Limitaciones actuales

- La primera apertura necesita conexión. Los cortes de red conservan la cola local, pero la carga inicial de la web y la autenticación siguen dependiendo de los servicios configurados.
- La Boutique lee **`productos` y `ajustes_tienda`**, no el último respaldo global. El esquema es de catálogo compartido y no distingue tiendas por propietario.
- La captura por voz propone una venta editable con cantidades, precios, cliente y pago. Cuando hay varias cuentas coincidentes, el abono exige elegir una.
- El pedido por WhatsApp se registra por separado en Vault. La bolsa calcula productos, sin tarifa de despacho.
- La recepción de avisos depende de Firebase, el programador externo, el navegador y los permisos del teléfono.
- El acceso de administrador exige una cuenta de Google verificada incluida en la lista autorizada y el rol `admin`.
- Los cambios incompatibles requieren revisión explícita; la aplicación no decide automáticamente entre dos correcciones de un mismo registro.
- El historial comienza con el respaldo conservado al actualizar. No reconstruye registros que ya se habían eliminado antes de ese momento.
- La impresión/PDF y la apertura de WhatsApp dependen del navegador del teléfono; los datos se revisan antes de compartir.
- Las funciones de Groq validan entradas, pero requieren revisar autenticación, límites y consumo de terceros antes de habilitar un uso público amplio.

## Validaciones adicionales prioritarias

| Comprobación                      | Evidencia necesaria                                                                                                                           |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Administración autorizada**     | Confirmar que solo una cuenta Google incluida en la lista autorizada recibe `admin`.                                                          |
| **RLS de inventario**             | Leer productos publicados como visitante; verificar que sólo admin puede editar y leer ocultos                                                |
| **Sincronización y recuperación** | Dos teléfonos sobre el mismo registro, corte después de guardar, doble envío, cambio de cuenta y recuperación sin eliminar pagos posteriores. |
| **Privacidad de Boutique**        | Inspeccionar respuestas y confirmar que no se filtran deudas, teléfonos ni datos personales                                                   |
| **IA con servidor público**       | Probar autorización, cuotas y errores sin exponer datos reales                                                                                |

## Registrar una prueba

Anota commit, URL o versión del APK, fecha, navegador, dispositivo, pasos y resultado. Si adjuntas capturas o mensajes de error a un issue, elimina los datos personales.

[Desarrollo local](01-desarrollo-local.md) · [Próximos pasos](04-evolucion.md)
