<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="branding/banners/PaMaRa_AyN_banner_oscuro.png" />
  <img src="branding/banners/PaMaRa_AyN_banner_claro.png" alt="PaMaRa AyN: identidad visual metálica del emprendimiento familiar" width="100%" />
</picture>

# PaMaRa Bodega

**Un lugar para ordenar lo que ocurre detrás del mostrador.**

_PaMaRa AyN es el negocio de mi mamá. PaMaRa Bodega es la aplicación que desarrollé para acompañar su trabajo: Boutique pública para clientes y gestión privada para la familia._

[![Estado](https://img.shields.io/badge/Estado-Web%20funcional%20%7C%20Android%20beta-79526F?style=flat-square)](docs/general/02-alcance-y-funciones.md)
[![Datos](https://img.shields.io/badge/Datos-Local%20%2B%20Supabase-48637D?style=flat-square)](docs/tecnica/03-persistencia-y-sincronizacion.md)
[![Uso](https://img.shields.io/badge/Uso-reservado%20al%20negocio%20familiar-596273?style=flat-square)](LICENSING.md)
[![Calidad](https://github.com/NicoCG32/Bodega-PaMaRa/actions/workflows/calidad.yml/badge.svg)](https://github.com/NicoCG32/Bodega-PaMaRa/actions/workflows/calidad.yml)

[**Ver la Boutique**](https://pamara-bodega.lovable.app/) · [**Entrar a Bodega**](https://pamara-bodega.lovable.app/bodega) · [**Documentación**](docs/README.md) · [**Versiones Android**](https://github.com/NicoCG32/Bodega-PaMaRa/releases)

</div>

---

## Por qué lo hice

PaMaRa Bodega reúne el catálogo público y la gestión diaria del negocio: ventas, existencias, fiados, abonos y encargos. La administración conserva versiones de sus registros, detecta cambios incompatibles entre dispositivos y prepara resúmenes de cuenta para compartir después de revisarlos.

En PaMaRa AyN se venden principalmente perfumes y también otros productos. Entre encargos, fiados, abonos y existencias, quería que mi mamá pudiera revisar todo desde su teléfono sin depender de conversaciones antiguas o de recordar cada movimiento.

Por eso separé dos experiencias: **Bodega**, donde la administradora registra y corrige, y **Boutique**, donde una persona puede explorar el catálogo y preparar una consulta por WhatsApp. La IA ayuda a interpretar voz, texto o fotografías, pero **no debería guardar una operación sin revisión humana**.

## Dos experiencias, un mismo inventario

En Bodega, **Resumen** muestra un panel visual por período: evolución de ventas y cobros, productos más vendidos, estado de cobro y margen estimado. El detalle y la descarga CSV están en **Ver registros y descargar CSV**. **Compras y costos** registra la mercadería y permite estimar márgenes con el precio y el costo guardados en cada venta; los costos desconocidos se muestran aparte.

**Hoy** reúne cobros comprometidos, entregas y reposición, junto a los accesos para registrar movimientos. **Caja** distingue efectivo, transferencias y cobros cuyo medio falta por confirmar, e incorpora gastos, aportes y retiros con historial. El resumen permite comparar períodos de igual duración, completar costos pendientes y preparar un informe semanal para guardar como PDF o texto y compartir después de revisarlo.

| **Bodega · administración**                                     | **Boutique · consulta pública**                      |
| --------------------------------------------------------------- | ---------------------------------------------------- |
| Registrar ventas, fiados, abonos, cuotas y encargos             | Explorar perfumes y otros productos publicados       |
| Contar y ajustar existencias, por formulario o captura asistida | Revisar precio calculado, stock y disponibilidad     |
| Definir precios y decidir qué producto se muestra               | Preparar una bolsa con productos y cantidades        |
| Crear collages cuadrados y verticales con hasta seis perfumes   | Conocer los frascos y estuches de cada presentación  |
| Revisar conflictos, recuperar versiones y compartir cuentas     | Abrir WhatsApp con un mensaje de pedido ya redactado |

La **Boutique no procesa pagos ni confirma ventas**. La comuna se incluye en la consulta, pero el costo de entrega se acuerda fuera de la aplicación: **no existe un cotizador de despacho implementado**.

<details>
<summary><strong>Ver el recorrido del negocio</strong></summary>

```mermaid
flowchart LR
    A["Administradora<br/>Bodega"] --> B["Registra / ajusta<br/>productos"]
    B --> C[("Productos y precios<br/>Supabase")]
    C --> D["Boutique<br/>catálogo público"]
    D --> E["Bolsa y comuna"]
    E --> F["WhatsApp<br/>consulta al negocio"]
    A --> G["Ventas, pagos y encargos<br/>por cuenta"]
    G --> H[("Operaciones y versiones<br/>PostgreSQL")]
    H -. "No es una venta<br/>automática" .-> F
    classDef user fill:#f7edf2,stroke:#875270,color:#352c36;
    classDef store fill:#eff3f8,stroke:#657d95,color:#263445;
    class A,D,E,F user;
    class B,C,G,H store;
```

Los pedidos que llegan por WhatsApp se atienden fuera del sistema y se registran separadamente en Bodega. [Flujos de uso](docs/general/02-alcance-y-funciones.md).

</details>

## Estado real del proyecto

| Estado                     | Qué representa actualmente                                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Implementado en código** | Bodega con sesión y rol, operaciones transaccionales, detección de conflictos, historial, recuperación por registro, resumen de cuenta, Boutique y captura asistida |
| **En validación**          | Uso diario con la administradora, recuperación en sus dispositivos, permisos de notificaciones y APK Android beta                                                   |
| **Próximos alcances**      | Tarifas de entrega, pedidos confirmados desde la Boutique y operación para varias tiendas                                                                           |

Las pruebas cubren reglas, pantallas y transacciones PostgreSQL. El pilotaje con la administradora completa la revisión de Google, archivos compartidos, avisos y uso en su teléfono.

<details>
<summary><strong>¿Qué se sincroniza y qué sigue siendo una limitación?</strong></summary>

- **Productos y precios:** la Boutique lee `productos` y `ajustes_tienda`, actualizados dentro de las operaciones de Bodega.
- **Ventas, cobros y contactos:** se guardan por cuenta, con copia local y operaciones pendientes persistentes.
- **Conflictos:** cada operación declara las revisiones que conoce. Si cambiaron, se conserva el intento para revisar antes de guardar.
- **Recuperación:** una versión anterior se recupera mediante otro cambio, conservando el historial y los pagos posteriores.
- **Resumen de cuenta:** texto revisable para WhatsApp, descarga y opción de imprimir o guardar como PDF.
- **Visibilidad:** la Boutique solo debe consultar productos publicados; los campos de cobros y teléfonos no pertenecen a su respuesta.
- **Android:** la APK TWA abre la web alojada. No contiene un backend ni una aplicación de inventario autónoma sin conexión.

[Modelo de datos](docs/tecnica/03-persistencia-y-sincronizacion.md) · [Seguridad y riesgos](docs/tecnica/05-boutique-y-seguridad.md).

</details>

## Tecnología y estructura

| Pieza            | Implementación                                                                               |
| ---------------- | -------------------------------------------------------------------------------------------- |
| Interfaz         | React 19, TypeScript, TanStack Start, Vite y Tailwind CSS                                    |
| Reglas           | `src/lib/store.ts`, proyección de Boutique y lógica de movimientos                           |
| Estado local     | `localStorage` para el trabajo de la administradora                                          |
| Nube             | Supabase Auth/PostgreSQL: registros versionados, catálogo publicado, cuentas, avisos y roles |
| Captura asistida | Groq con transcripción, interpretación y análisis de fotografías; confirmación humana        |
| Distribución     | Web con servidor y Android **beta** mediante Trusted Web Activity                            |

<details>
<summary><strong>Explorar el mapa de arquitectura</strong></summary>

```mermaid
flowchart TB
    B["Bodega · React"] --> Local[("Estado local")]
    B --> Sync["Cola de operaciones por cuenta"]
    Sync --> Registro["Servidor: autorización y reglas"]
    Registro --> Versiones[("PostgreSQL: registros y versiones")]
    Versiones --> DB[("Proyección de productos y precios")]
    Versiones --> Backup[("Proyección privada para avisos")]
    B --> IA["Funciones servidor · Groq"]
    Tienda["Boutique · pública"] --> F["Lectura pública de catálogo"]
    F --> DB
    Android["APK Android TWA"] --> B
    Android -. "Carga la web" .-> Tienda
    Tienda --> WA["WhatsApp"]
```

[Arquitectura completa por niveles](docs/tecnica/01-arquitectura.md) · [Modelo del dominio y estados](docs/tecnica/02-dominio-y-reglas.md).

</details>

## Ejecutar y comprobar

Con Bun, el backend y las variables de entorno correspondientes configuradas:

```bash
bun install --frozen-lockfile
bun run dev
```

```bash
bun run lint
bunx tsc --noEmit
bun run test
bun run build
```

La ejecución local requiere configurar el proveedor de autenticación y Supabase; **no** copies credenciales reales al repositorio. [Entorno de desarrollo](docs/desarrollo/01-desarrollo-local.md) · [Validación Android](docs/android-acceptance.md).

## Para seguir leyendo

| Si buscas…                            | Comienza aquí                                                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Conocer la idea y cómo usarla**     | [General](docs/general/01-origen-y-proposito.md) → [Funciones y límites](docs/general/02-alcance-y-funciones.md)   |
| **Entender cómo está construida**     | [Arquitectura](docs/tecnica/01-arquitectura.md) → [Persistencia](docs/tecnica/03-persistencia-y-sincronizacion.md) |
| **Revisar o continuar el desarrollo** | [Pruebas](docs/desarrollo/03-pruebas-y-limitaciones.md) → [Evolución](docs/desarrollo/04-evolucion.md)             |
| **Revisar autoría y permisos**        | [Licencias y recursos](docs/desarrollo/05-licencias-y-recursos.md) · [LICENSING.md](LICENSING.md)                  |

[**Índice completo y rutas de lectura**](docs/README.md) · [**Identidad de PaMaRa AyN**](branding/README.md)

## Autoría y uso

PaMaRa Bodega es el **software que desarrollé para apoyar el negocio familiar**. **PaMaRa AyN** es el nombre y la identidad del emprendimiento de mi mamá; no debe confundirse el software con la titularidad comercial de esa marca.

**Boutique pública y derechos reservados:** cualquier cliente puede consultar el catálogo oficial; la administración del negocio y la reutilización del software o identidad de PaMaRa AyN permanecen restringidas. Consulta el aviso de [derechos reservados](LICENSE), [LICENSING.md](LICENSING.md) y [NOTICE](NOTICE). Los permisos otorgados válidamente en versiones anteriores bajo PolyForm Noncommercial no se retiran retroactivamente. **El repositorio sigue siendo público** hasta que se cambie su visibilidad en GitHub; el objetivo acordado es mantenerlo privado sin dejar de ofrecer la Boutique públicamente.
