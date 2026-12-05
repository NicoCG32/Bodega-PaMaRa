# Persistencia, conflictos y recuperación

[← Técnica](../README.md) · [Dominio](02-dominio-y-reglas.md) · [Seguridad](05-boutique-y-seguridad.md)

## Fuente de datos y ámbitos

| Almacenamiento                 | Función                                                                                                                                                                    |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bodega_registros`             | Estado confirmado por entidad, con revisión y marca de retiro. Productos y precios usan ámbito `tienda`; finanzas, clientes y encargos usan el identificador de su cuenta. |
| `bodega_versiones`             | Versiones anteriores y actuales, fecha del servidor, autor, motivo e identificador de operación.                                                                           |
| `bodega_operaciones`           | Solicitud y resultado de cada operación confirmada; evita repetir efectos al reintentar.                                                                                   |
| `bodega_respaldos_anteriores`  | Copia íntegra de cada respaldo existente al activar la actualización.                                                                                                      |
| `productos` / `ajustes_tienda` | Proyección del inventario y precios para la Boutique.                                                                                                                      |
| `backups`                      | Proyección privada de cuentas y encargos para el trabajo de recordatorios existente.                                                                                       |
| `localStorage` por cuenta      | Copia de registros confirmados y una entrada independiente por operación pendiente.                                                                                        |

La migración [`0009_registro_versionado.sql`](../../drizzle/migrations/0009_registro_versionado.sql) define el nuevo esquema. Las relaciones de negocio viven en documentos JSONB validados; las revisiones y claves de ámbito se controlan en SQL.

## Guardado y reintentos

```mermaid
sequenceDiagram
    actor A as Administradora
    participant UI as Bodega
    participant L as Cola local
    participant S as Servidor autenticado
    participant DB as PostgreSQL
    A->>UI: Revisa y guarda una operación
    UI->>L: Persistir UUID, datos y revisiones conocidas
    UI-->>A: Guardado en este teléfono
    L->>S: Enviar la misma operación al conectar
    S->>S: Verificar token, rol y reglas de negocio
    S->>DB: Confirmar todos los efectos con revisión esperada
    alt Operación ya confirmada
      DB-->>S: Resultado guardado, sin repetir efectos
    else Cambió alguna revisión
      DB-->>S: Conflicto, sin escritura parcial
    else Revisiones compatibles
      DB->>DB: Registros, versiones y proyecciones en una transacción
      DB-->>S: Confirmación
    end
    S-->>UI: Resultado y estado actualizado
```

El servidor comprueba el identificador antes de recalcular una operación. PostgreSQL vuelve a comprobarlo bajo bloqueo transaccional y contrasta las revisiones de todos los registros afectados. Un corte después del commit puede reintentarse con el mismo UUID sin descontar stock ni cobrar otra vez.

Los formularios de edición conservan la revisión que conocían al abrirse. Una actualización recibida mientras se edita no convierte silenciosamente el formulario antiguo en una edición de la versión nueva.

Los cambios nuevos intentan sincronizarse de inmediato. Mientras Bodega está visible y hay conexión, se programa una comprobación cada 60 segundos; al recuperar el foco se comprueba si han pasado al menos 15 segundos desde la anterior. La reconexión también provoca un intento inmediato. Ante fallos, los reintentos automáticos se espacian hasta un máximo de cinco minutos. Las comprobaciones se pausan en segundo plano y se detienen al salir al catálogo público. Los cambios de otro dispositivo pueden tardar hasta la siguiente comprobación en aparecer.

Una respuesta sin cambios actualiza la hora de comprobación sin reconstruir el estado del negocio ni reescribir toda la caché confirmada. Web Locks coordina pestañas del mismo origen cuando está disponible; la idempotencia del servidor protege los reintentos también entre otros dispositivos y dominios.

## Resolver un conflicto

El aviso muestra el cambio pendiente y los datos actuales de la nube. **Usar datos actuales y reintentar** recalcula esa operación y valida sus efectos. **Descartar este cambio** conserva el intento en el teléfono, sin modificar el estado confirmado. Los intentos descartados pueden revisarse en Ajustes y dar origen a una nueva operación.

No se elige una copia por ser la más reciente según el reloj del teléfono. Las operaciones incompatibles no se aplican otra vez sobre una copia local más nueva mientras esperan comprobación.

## Acceso

- Las funciones privadas de TanStack Start requieren JWT válido y rol `admin`; sus respuestas llevan `private, no-store`.
- Los RPC de preparación y escritura son `SECURITY INVOKER`, con ejecución restringida a `service_role`. El servidor deriva el ámbito privado de la cuenta autenticada.
- Las tablas nuevas tienen RLS. Una cuenta administradora puede leer su ámbito y el inventario compartido; no puede escribir directamente registros, versiones ni resultados de operaciones desde el navegador.
- Los cambios de inventario y precios publicados se realizan dentro de la misma transacción que sus registros privados relacionados. Las escrituras de clientes antiguos se rechazan después de activar el control de versiones.
- El alta de administración utiliza la lista explícita de correos Google autorizados de la migración `0002`; no se concede el rol a la primera persona que visita la aplicación.

## Actualización de los datos existentes

Instalar la migración añade las tablas y funciones sin sustituir los datos actuales. La primera lectura privada nueva ejecuta una preparación transaccional que archiva los respaldos íntegros, crea registros iniciales a partir del inventario y de cada respaldo y activa las guardas de escritura.

La clave anterior `pamara-ayn-v1` no se elimina ni se utiliza automáticamente como estado de otra cuenta. En **Ajustes → Recuperación de datos** se revisan los registros locales ausentes y las diferencias de cuentas existentes. La importación exige confirmar que pertenecen a la cuenta abierta. Un pago que no coincide se revisa antes de añadirlo como abono adicional; si era una corrección, debe corregirse el pago existente.

Actualizar las pestañas abiertas antes de empezar a operar con la versión nueva. Los cambios que solo existan en una pestaña antigua deben revisarse desde ese dispositivo. No borrar sus datos de navegación para resolver un conflicto.

## Versiones y copias

En **Historial y versiones** o en la ficha correspondiente se consultan las versiones confirmadas. La recuperación crea una nueva revisión; en una venta ajusta también su cuenta y existencias. Los abonos posteriores se conservan. La primera versión procede del respaldo de la actualización: no reconstruye operaciones ya eliminadas antes de ese momento.

La copia de recuperación descargable conserva la copia local, los pendientes y el estado anterior del dispositivo. Al cargarla se recuperan sus intentos sin sustituir los que ya existen; una copia de otra cuenta se rechaza. Los registros anteriores se cargan para revisión. La copia confirmada se vuelve a consultar en el servidor y no se sustituye por la caché de un archivo antiguo.

El primer acceso desde un dispositivo necesita conexión. El almacenamiento local pertenece a su navegador y dominio; no es compartido directamente entre Lovable y Vercel. Los dos alojamientos sincronizan contra el mismo backend mediante la sesión de la misma cuenta.

[Pruebas de recuperación](../desarrollo/03-pruebas-y-limitaciones.md) · [Arquitectura](01-arquitectura.md)
