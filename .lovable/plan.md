# Diagnóstico de publicación — solo lectura

## Resultado comprobado

**El main actual se construyó correctamente en la vista previa, pero no es el commit que consta publicado en Lovable.** El servidor público tampoco tiene registrada la función nueva. No se ha demostrado un requisito de actualizar configuración o runtime.

Consultas realizadas el **4 de diciembre de 2026, aproximadamente a las 22:00–22:02 UTC**.

| Comprobación | Evidencia oficial |
| --- | --- |
| Main actual y HEAD local | `f36de0fd887afa42d2958247c2f3e1bb8b0f5c6c` |
| Commit construido para la vista previa | El mismo `f36de0f…`; `in_sync: true` |
| Última construcción de vista previa | `br_1e5300c5-3a61-5556-b205-8d6fa9a5f945`, estado `succeeded`, finalizada `2026-12-04T00:55:48Z` |
| Diagnóstico de esa construcción | `diagnostics: []`, `failed_targets: []` |
| Commit que consta publicado | `76cf51e277e0e284fdf601ac1b5c1d7cc62387ca` |
| Fecha que consta de publicación | `2026-11-27T21:55:38.6776Z` |
| Cambios pendientes de publicar | `has_unpublished_changes: true` |

La consulta de checks de `f36de0f…` devolvió `checks: []`: este canal no permite corroborar los resultados de calidad y Android mencionados. No se ejecutaron nuevas pruebas ni construcciones.

## Archivos que realmente sirven los hosts

Se consultó el HTML y el JavaScript públicos directamente, sin navegador, sesión ni ejecución de código de la página.

- **Lovable:** HTTP 200; `/assets/styles-wmqq_u26.css` e `/assets/index-BQImXjle.js`. Ese JavaScript no contiene `pamara:cuenta:` ni el identificador nuevo de `leerBodega`. El HTML respondió con `Cache-Control: no-cache, must-revalidate, max-age=0`.
- **Vercel:** HTTP 200; `/assets/styles-DW8233D7.css` e `/assets/index-BDQdmytj.js`. Ese JavaScript sí contiene ambos marcadores.

La diferencia no depende de la caché del teléfono: aparece también en solicitudes HTTP nuevas y coincide con el commit antiguo declarado por los metadatos de publicación.

## Error concreto del servidor público

No se invocaron funciones: se leyeron solicitudes y errores ya existentes.

Solicitud del **4 de diciembre a las 21:59:05 UTC**, identificador `a64e13789c51e9aa`:

```text
GET /_serverFn/41e1bbb3a2675ae74b391270d0edd1b9de69ad4bf3cb0f75b919d88ed81d3ed4
HTTP 500
Error: Server function info not found for 41e1bbb3a2675ae74b391270d0edd1b9de69ad4bf3cb0f75b919d88ed81d3ed4
    at getServerFnById (file:///bundle/__23tanstack-start-server-fn-resolver-BF5gBn_O.mjs:34:27)
    at handleServerAction (file:///bundle/_ssr/server-C8LpN3In.mjs:275:23)
```

El mismo error consta a las 21:57:46 y a las 00:56:14 UTC. El registro del alojamiento muestra la página HTML de error y el hash de contenido `a878c836307293252344b864179f5abd5dd12a1a37df9fc5b4e42bd7991f85d2`.

**Interpretación:** el paquete del servidor que atiende el host público no reconoce ese identificador. Esto es coherente con la versión antigua publicada; no demuestra un fallo del esquema, permisos o datos. El registro no muestra que esta solicitud haya llegado al cuerpo de `leerBodega`.

## Estado del deployment solicitado: no verificable con el acceso disponible

Se consultó el endpoint oficial documentado, sin solicitar otra publicación:

```text
GET /v1/projects/{project_id}/publish/67bedc46-b875-5b2e-8c26-fefdc143e1bb
HTTP 401 Unauthorized
request_id: b5826d2c66f242b78eae4f57dac3bb08
```

La credencial disponible no autorizó esa consulta. El CLI expone estado y diagnósticos de la construcción de vista previa, pero no una consulta equivalente de esta publicación por ID.

**No puedo afirmar que ese deployment esté fallido, en cola o todavía ejecutándose, ni aportar su error interno de publicación.** Sí está comprobado que el main actual no consta publicado y que el host sigue sirviendo la versión anterior. El estado `succeeded` de la vista previa no es el estado de ese deployment.

No hay incidentes abiertos ni eventos de salud registrados en la ventana consultada; esto no invalida los HTTP 500 concretos anteriores.

## ¿Exige actualizar configuración o runtime?

No se encontró evidencia de esa exigencia. La construcción de vista previa del main actual terminó sin errores; los registros públicos muestran una función ausente, no una incompatibilidad de runtime. El proyecto declara `@lovable.dev/vite-tanstack-config` **2.27.1**.

La documentación consultada no establece una actualización obligatoria de esa versión. Sin acceso al resultado interno de la publicación, no se puede descartar una validación específica de ese proceso; tampoco corresponde recomendar cambios de dependencias por conjetura.

## Comprobación pendiente, exclusivamente de lectura

1. Obtener el resultado del deployment indicado con acceso autorizado a la consulta oficial. Registrar `status`, `error_class` y `error_message`; el estado documentado puede ser `running`, `completed`, `error` o `unknown`.
2. Si devuelve error, identificar la causa a partir de ese mensaje antes de proponer cualquier cambio. No reintentar publicaciones automáticamente.
3. Si devuelve `completed`, contrastarlo con el commit publicado y los archivos servidos: actualmente esos indicadores siguen señalando la versión anterior.

**Bloqueo:** falta acceso autorizado al estado de ese deployment. Aprobar este documento no autoriza cambios ni una publicación.

## Flujo oficial para una publicación posterior

Cuando autorices publicar, el flujo documentado es **Publish → Publish changes** sobre el main actual. La herramienta oficial `preview_ui--publish` también solicita publicar la versión actual; no permite fijar un SHA como parámetro. Antes habría que confirmar que main sigue en `f36de0f…` y consultar los resultados de seguridad requeridos por ese flujo.

Una solicitud aceptada no demuestra que el despliegue haya terminado: después deben verificarse el nuevo commit publicado, los archivos servidos y el resultado del servidor. No se inició este flujo ahora.

Referencias oficiales:
- [Consultar estado de publicación](https://docs.lovable.dev/api-reference/deploy-domains/get-publish-status)
- [Publicar cambios](https://docs.lovable.dev/features/publish)

## Límites respetados

No se modificaron fuentes, dependencias, configuración, auth, datos ni Git; el árbol de trabajo sigue limpio. No se consultó contenido de clientes, no se ejecutaron `preparar` ni operaciones comerciales y no se publicó. No se volvió a comprobar la base: su estado se toma del antecedente que proporcionaste. Únicamente se creó este documento de diagnóstico exigido por el modo de revisión.