# Arquitectura · del negocio a los servicios

[← Técnica](../README.md) · [Dominio](02-dominio-y-reglas.md) · [Datos](03-persistencia-y-sincronizacion.md) · [Seguridad](05-boutique-y-seguridad.md)

PaMaRa Bodega reúne gestión privada y catálogo público. PostgreSQL conserva los registros y sus versiones; cada dispositivo mantiene una copia por cuenta y una cola de operaciones pendientes. Productos y precios son compartidos por el negocio. Clientes, ventas, cobros y encargos pertenecen a la cuenta que los registra.

## C1 · Contexto

```mermaid
flowchart LR
    A[Administradora] --> B[Bodega privada]
    C[Cliente] --> D[Boutique pública]
    B --> S[(PostgreSQL y Auth)]
    D --> P[Catálogo publicado]
    S --> P
    B --> G[Groq: captura asistida]
    B --> R[Resumen de cuenta]
    R --> W[WhatsApp o impresión]
    D --> W
```

La Boutique prepara consultas. La administración confirma ventas, pagos y entregas en Bodega. La captura asistida siempre deja una propuesta para revisar.

## C2 · Límites de confianza

```mermaid
flowchart TB
    UI[React: Bodega] --> CACHE[(Copia local por cuenta)]
    UI --> COLA[(Operaciones pendientes)]
    COLA --> API[Funciones Start: JWT y rol admin]
    API --> REGLAS[Reglas de negocio]
    REGLAS --> TX[RPC transaccional con clave de servidor]
    TX --> REG[(Registros y versiones)]
    TX --> PUB[(Productos y precios publicados)]
    TX --> BK[(Proyección de cobros para avisos)]
    SHOP[Boutique pública] --> CAT[catalogoPublico]
    CAT --> PUB
```

- `AdminGate` comprueba Google y el rol administrador. Las funciones privadas vuelven a verificar el token y el rol en el servidor.
- El navegador envía una operación y las revisiones que conoce. El servidor valida la operación; PostgreSQL comprueba nuevamente las revisiones al confirmar todos sus efectos.
- Los RPC de escritura solo permiten ejecución con `service_role`. La clave permanece en el servidor. Las tablas de registros e historial tienen RLS y no permiten escritura directa al navegador.
- La Boutique consulta `productos` y `ajustes_tienda`. Las versiones, cuentas y contactos no forman parte de su respuesta.
- Vercel puede compartir el backend alojado en Lovable mediante el puente de funciones existente. Ambos alojamientos deben publicar código compatible.

## C3 · Componentes

| Componente                                                                                                           | Responsabilidad                                                                   |
| -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [`store.ts`](../../src/lib/store.ts)                                                                                 | Estado visible, catálogo inicial y acciones de la interfaz.                       |
| [`registro.ts`](../../src/lib/registro.ts)                                                                           | Contratos, ventas, abonos, correcciones, existencias y recuperación por registro. |
| [`sincronizacion.ts`](../../src/lib/sincronizacion.ts)                                                               | Cola durable, reintentos, revisiones y conciliación entre dispositivos.           |
| [`cloudSync.ts`](../../src/lib/cloudSync.ts)                                                                         | Sesión, aislamiento por cuenta, coordinación de pestañas e importación de copias. |
| [`registro.functions.ts`](../../src/lib/registro.functions.ts)                                                       | Entrada autenticada para lectura, escritura y consulta de versiones.              |
| [`registro-db.server.ts`](../../src/lib/registro-db.server.ts)                                                       | Persistencia privilegiada y confirmación de operaciones en PostgreSQL.            |
| [`VentaForm`](../../src/components/VentaForm.tsx), [`DeudaCard`](../../src/components/DeudaCard.tsx)                 | Registro y corrección de ventas y pagos.                                          |
| [`SyncPanel`](../../src/components/SyncPanel.tsx), [`VersionesRegistro`](../../src/components/VersionesRegistro.tsx) | Estado de sincronización, revisión de conflictos y recuperación.                  |
| [`ResumenCuenta`](../../src/components/ResumenCuenta.tsx)                                                            | Vista previa privada, texto para WhatsApp e impresión/PDF.                        |
| [`ai.functions.ts`](../../src/lib/ai.functions.ts)                                                                   | Transcripción e interpretación mediante Groq, con autorización de administrador.  |
| [`recordatorios.ts`](../../src/routes/api/public/jobs/recordatorios.ts)                                              | Avisos programados; excluye cuentas y abonos anulados.                            |

## C4 · Publicación y Android

GitHub ejecuta las validaciones web y prepara una APK beta con cada push a `main`. La publicación web y la migración de datos se verifican por separado. Android utiliza Trusted Web Activity para abrir la web alojada; no incluye un servidor propio.

La migración `0009_registro_versionado.sql` instala el registro sin activar inmediatamente el cambio de persistencia. La primera lectura privada de la versión nueva prepara los registros, conserva los respaldos anteriores y activa el control de versiones. Las pestañas antiguas deben actualizarse para escribir; sus datos locales permanecen disponibles para revisión.

Los avisos siguen utilizando el programador existente. La sincronización se comprueba al recuperar conexión, volver a la aplicación y periódicamente mientras está visible. El primer acceso desde cada dispositivo necesita conexión; después puede conservar operaciones pendientes con la cuenta previamente abierta.

[Persistencia y recuperación](03-persistencia-y-sincronizacion.md) · [Despliegue](../desarrollo/02-android-y-despliegue.md) · [Pruebas](../desarrollo/03-pruebas-y-limitaciones.md)
