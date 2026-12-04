# Boutique · visibilidad, roles y límites de seguridad

[← Técnica](../README.md) · [Arquitectura](01-arquitectura.md) · [Persistencia](03-persistencia-y-sincronizacion.md)

La Boutique es pública para visitantes sin cuenta. Bodega administra inventario y cobros con una sesión familiar autorizada. La separación utiliza Supabase Auth, rol `admin`, validación de funciones en el servidor y políticas RLS.

## Qué ocurre al consultar un producto

```mermaid
sequenceDiagram
    autonumber
    actor C as Persona visitante
    participant UI as Boutique /
    participant API as catalogoPublico()
    participant DB as Supabase productos
    participant PRICE as ajustes_tienda
    C->>UI: Visita la Boutique
    UI->>API: GET catálogo
    API->>DB: SELECT data WHERE en_boutique = true
    API->>PRICE: SELECT precios
    DB-->>API: Filas públicas permitidas por RLS
    PRICE-->>API: Montos generales
    API->>API: aPublico(): datos y precio derivado
    API-->>UI: Código, nombre, stock, precio y descripción
    UI-->>C: Mostrar catálogo y bolsa
    C->>UI: Abrir WhatsApp
```

[`catalogoPublico()`](../../src/lib/boutique.functions.ts) lee los productos publicados y precios con clave publicable y RLS. El cliente privilegiado del servidor consulta códigos ocultos, contadores privados y firma únicamente las fotografías de productos ya seleccionados para la vitrina. La respuesta se limita a `ItemPublico`; no incluye cuentas, clientes, teléfonos ni versiones.

### Lo visible y lo privado

| Información                                                    | Boutique                          | Bodega / respaldo                              |
| -------------------------------------------------------------- | --------------------------------- | ---------------------------------------------- |
| Código, nombre, categoría, inspiración, precio derivado, stock | Visible para productos publicados | Editable por administradora                    |
| Precio general de la tienda                                    | Usado en cálculo público          | Editable por administradora                    |
| Nombre de cliente, deuda, abono, cuota, teléfono               | **No aparece en `ItemPublico`**   | Registros privados por cuenta y copias locales |
| Pedidos enviados por WhatsApp                                  | Mensaje fuera de la web           | Se registran manualmente como encargo o venta  |

Los productos se publican por defecto si no están marcados `enBoutique === false` y cumplen el filtro de `aPublico()`. El control de visibilidad existe en la pantalla de stock; conviene comprobarlo antes de agregar un artículo nuevo.

## Administración autorizada

1. La ruta `/bodega/*` usa `AdminGate`, que solicita iniciar sesión con Google y consulta `esAdmin()`.
2. `esAdmin()` llama a `has_role` con el usuario autenticado. Las funciones de operaciones, versiones y Groq vuelven a validar JWT y rol en el servidor.
3. La migración `0002_explicit_google_admin_access.sql` exige una cuenta Google verificada incluida en la lista explícita de correos autorizados. La inicialización abierta de la migración anterior está sustituida.
4. Registros y versiones privados tienen RLS por cuenta. La escritura versionada se realiza mediante RPC `SECURITY INVOKER` ejecutable solo por el servicio del servidor; después de activar la actualización, las escrituras directas de clientes antiguos se rechazan.

```mermaid
flowchart TD
    A["Abrir /bodega"] --> B{"¿Sesión Google?"}
    B -->|No| C["Solicitar ingreso"]
    B -->|Sí| D{"¿Rol admin en Supabase?"}
    D -->|No| E["Acceso no autorizado"]
    D -->|Sí| F["Mostrar gestión"]
    F --> G["Operaciones en tablas<br/>también protegidas con RLS"]
```

La protección de la interfaz no es suficiente por sí sola: los permisos del servidor y la base deben comprobarse con distintos roles y peticiones directas.

## Comprobaciones

- **Administración:** comprobar altas, recuperación y revocación con las cuentas autorizadas.
- **Datos públicos:** inspeccionar la respuesta real de `catalogoPublico()` y las reglas de `productos.data` con un usuario sin sesión.
- **Privacidad:** evitar que un respaldo completo con nombres o teléfonos se registre en logs, notificaciones o datos de ejemplo.
- **Asistencia Groq:** conservar la validación de entradas, JWT y rol, y revisar el consumo del proveedor durante el pilotaje.
- **Multidispositivo:** comprobar conflictos, respuesta perdida tras guardar y recuperación de registros sin descartar pagos posteriores.

Estas comprobaciones se realizan en un entorno de prueba con cuentas y datos ficticios.

[Datos y RLS](03-persistencia-y-sincronizacion.md) · [Pruebas](../desarrollo/03-pruebas-y-limitaciones.md) · [Migración de roles](../../drizzle/migrations/0002_explicit_google_admin_access.sql).
