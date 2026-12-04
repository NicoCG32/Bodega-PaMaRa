-- Custom SQL migration file, put your code below! --
-- Canonical records, operation deduplication and append-only versions.
-- Installation is additive. Cutover occurs when the updated server prepares it.
CREATE TABLE public.bodega_config (id integer PRIMARY KEY CHECK (id = 1), activa boolean NOT NULL DEFAULT false);
INSERT INTO public.bodega_config VALUES (1, false);
CREATE TABLE public.bodega_registros (
  ambito text NOT NULL, clave text NOT NULL,
  revision bigint NOT NULL CHECK (revision > 0), datos jsonb NOT NULL,
  eliminado boolean NOT NULL DEFAULT false, updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ambito, clave)
);
CREATE TABLE public.bodega_versiones (
  ambito text NOT NULL, clave text NOT NULL, revision bigint NOT NULL,
  datos jsonb NOT NULL, eliminado boolean NOT NULL DEFAULT false,
  fecha timestamptz NOT NULL DEFAULT now(), actor uuid, autor text, motivo text NOT NULL, operacion uuid NOT NULL,
  PRIMARY KEY (ambito, clave, revision)
);
CREATE TABLE public.bodega_operaciones (
  usuario uuid NOT NULL, id uuid NOT NULL, solicitud jsonb NOT NULL,
  resultado jsonb NOT NULL, fecha timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario, id)
);
CREATE TABLE public.bodega_respaldos_anteriores (usuario uuid PRIMARY KEY, datos jsonb NOT NULL, fecha timestamptz NOT NULL);
ALTER TABLE public.bodega_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bodega_registros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bodega_versiones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bodega_operaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bodega_respaldos_anteriores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bodega_config, public.bodega_registros, public.bodega_versiones, public.bodega_operaciones FROM anon, authenticated;
GRANT ALL ON public.bodega_config, public.bodega_registros, public.bodega_versiones, public.bodega_operaciones TO service_role;
REVOKE ALL ON public.bodega_respaldos_anteriores FROM anon, authenticated;
GRANT ALL ON public.bodega_respaldos_anteriores TO service_role;
GRANT SELECT ON public.bodega_respaldos_anteriores TO authenticated;
CREATE POLICY "Respaldo anterior de mi cuenta" ON public.bodega_respaldos_anteriores FOR SELECT TO authenticated USING (usuario = auth.uid() AND public.has_role(auth.uid(), 'admin'));
GRANT SELECT ON public.bodega_registros, public.bodega_versiones TO authenticated;
GRANT SELECT ON public.bodega_config TO authenticated;
CREATE POLICY "Estado de actualización" ON public.bodega_config FOR SELECT TO authenticated USING (true);
CREATE POLICY "Administradora lee sus registros y la tienda" ON public.bodega_registros FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') AND (ambito = 'tienda' OR ambito = auth.uid()::text));
CREATE POLICY "Administradora lee sus versiones y la tienda" ON public.bodega_versiones FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') AND (ambito = 'tienda' OR ambito = auth.uid()::text));

CREATE FUNCTION public.pamara_preparar_registro() RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(79003261203);
  IF (SELECT activa FROM public.bodega_config WHERE id = 1) THEN RETURN; END IF;
  INSERT INTO public.bodega_respaldos_anteriores SELECT user_id, data, updated_at FROM public.backups ON CONFLICT DO NOTHING;
  INSERT INTO public.bodega_registros(ambito, clave, revision, datos)
    SELECT 'tienda', 'producto:' || codigo, 1, data || jsonb_build_object('enBoutique', en_boutique) FROM public.productos;
  INSERT INTO public.bodega_registros(ambito, clave, revision, datos)
    SELECT 'tienda', 'precios:tienda', 1, precios FROM public.ajustes_tienda WHERE precios IS NOT NULL;
  INSERT INTO public.bodega_registros(ambito, clave, revision, datos)
    SELECT b.user_id::text, 'deuda:' || (d->>'id'), 1,
      d || jsonb_build_object('clienteId', coalesce(d->>'clienteId', 'anterior-' || md5(lower(trim(d->>'cliente')))))
    FROM public.backups b CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(b.data->'deudas') = 'array' THEN b.data->'deudas' ELSE '[]'::jsonb END) d
    WHERE d->>'id' IS NOT NULL ON CONFLICT DO NOTHING;
  INSERT INTO public.bodega_registros(ambito, clave, revision, datos)
    SELECT b.user_id::text, 'encargo:' || (e->>'id'), 1, e FROM public.backups b
    CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(b.data->'encargos') = 'array' THEN b.data->'encargos' ELSE '[]'::jsonb END) e
    WHERE e->>'id' IS NOT NULL ON CONFLICT DO NOTHING;
  INSERT INTO public.bodega_registros(ambito, clave, revision, datos)
    SELECT b.user_id::text, 'telefono:' || t.key, 1, t.value FROM public.backups b
    CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(b.data->'telefonos') = 'object' THEN b.data->'telefonos' ELSE '{}'::jsonb END) t ON CONFLICT DO NOTHING;
  INSERT INTO public.bodega_registros(ambito, clave, revision, datos)
    SELECT DISTINCT ON (r.ambito, r.datos->>'clienteId') r.ambito, 'cliente:' || (r.datos->>'clienteId'), 1,
      jsonb_strip_nulls(jsonb_build_object('id', r.datos->>'clienteId', 'nombre', r.datos->>'cliente', 'telefono', t.datos))
    FROM public.bodega_registros r LEFT JOIN public.bodega_registros t ON t.ambito = r.ambito AND t.clave = 'telefono:' || lower(r.datos->>'cliente')
    WHERE r.clave LIKE 'deuda:%' AND r.datos->>'clienteId' IS NOT NULL ON CONFLICT DO NOTHING;
  INSERT INTO public.bodega_versiones(ambito, clave, revision, datos, eliminado, motivo, operacion)
    SELECT ambito, clave, revision, datos, eliminado, 'Respaldo anterior a la actualización', '00000000-0000-0000-0000-000000000001' FROM public.bodega_registros;
  UPDATE public.bodega_config SET activa = true WHERE id = 1;
END $$;

-- One database snapshot, including every effect of each committed operation.
CREATE FUNCTION public.pamara_leer_registros(_usuario uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('clave', clave, 'revision', revision, 'datos', datos, 'eliminado', eliminado) ORDER BY ambito, clave), '[]'::jsonb)
  FROM public.bodega_registros WHERE (ambito = 'tienda' OR ambito = _usuario::text)
    AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _usuario AND role = 'admin')
$$;

-- Old tabs cannot overwrite the canonical store after cutover. Their local
-- data remains available for an explicit import in the updated application.
CREATE FUNCTION public.pamara_exigir_version() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.bodega_config WHERE activa) THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;
  IF current_user NOT IN ('postgres', 'supabase_admin', 'service_role') THEN
    RAISE EXCEPTION 'Actualiza PaMaRa para sincronizar con control de versiones' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bodega_config WHERE activa) AND coalesce(current_setting('pamara.escritura_versionada', true), '') <> 'si' THEN
    RAISE EXCEPTION 'Usa el registro de operaciones de PaMaRa' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
-- Triggers are enabled at cutover, preserving the old app during installation.
CREATE TRIGGER pamara_productos_version BEFORE INSERT OR UPDATE OR DELETE ON public.productos FOR EACH ROW EXECUTE FUNCTION public.pamara_exigir_version();
CREATE TRIGGER pamara_precios_version BEFORE INSERT OR UPDATE OR DELETE ON public.ajustes_tienda FOR EACH ROW EXECUTE FUNCTION public.pamara_exigir_version();
CREATE TRIGGER pamara_backups_version BEFORE INSERT OR UPDATE OR DELETE ON public.backups FOR EACH ROW EXECUTE FUNCTION public.pamara_exigir_version();

CREATE FUNCTION public.pamara_resultado_operacion(_usuario uuid, _solicitud jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE previa public.bodega_operaciones;
BEGIN
  SELECT * INTO previa FROM public.bodega_operaciones WHERE usuario = _usuario AND id = (_solicitud->>'id')::uuid;
  IF FOUND THEN
    IF previa.solicitud <> _solicitud THEN RAISE EXCEPTION 'Identificador de operación reutilizado'; END IF;
    RETURN previa.resultado;
  END IF;
  RETURN NULL;
END $$;

CREATE FUNCTION public.pamara_guardar_operacion(_usuario uuid, _solicitud jsonb, _cambios jsonb, _motivo text, _autor text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  previa jsonb; c jsonb; a text; actual bigint; conflictos jsonb := '[]';
  cambios jsonb := '[]'; resultado jsonb; instante timestamptz := clock_timestamp();
BEGIN
  IF _usuario IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _usuario AND role = 'admin') THEN
    RAISE EXCEPTION 'Se requiere una cuenta administradora' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(_cambios) <> 'array' OR jsonb_array_length(_cambios) NOT BETWEEN 1 AND 250 OR length(_motivo) NOT BETWEEN 3 AND 1000 THEN RAISE EXCEPTION 'Operación inválida'; END IF;
  PERFORM pg_advisory_xact_lock(79003261203);
  previa := public.pamara_resultado_operacion(_usuario, _solicitud);
  IF previa IS NOT NULL THEN RETURN previa; END IF;
  IF NOT (SELECT activa FROM public.bodega_config WHERE id = 1) THEN RAISE EXCEPTION 'Prepara el registro antes de guardar'; END IF;
  IF (SELECT count(DISTINCT value->>'clave') FROM jsonb_array_elements(_cambios)) <> jsonb_array_length(_cambios) THEN RAISE EXCEPTION 'Claves repetidas'; END IF;
  FOR c IN SELECT value FROM jsonb_array_elements(_cambios) LOOP
    IF (c->>'clave') !~ '^(producto|precios|cliente|venta|deuda|encargo|telefono|movimiento):.+' OR length(c->>'clave') > 240 THEN RAISE EXCEPTION 'Registro inválido'; END IF;
    a := CASE WHEN c->>'clave' ~ '^(producto|precios):' THEN 'tienda' ELSE _usuario::text END;
    SELECT revision INTO actual FROM public.bodega_registros WHERE ambito = a AND clave = c->>'clave';
    actual := coalesce(actual, 0);
    IF actual <> (c->>'anterior')::bigint THEN conflictos := conflictos || jsonb_build_array(jsonb_build_object('clave', c->>'clave', 'esperada', (c->>'anterior')::bigint, 'actual', actual)); END IF;
    IF c->'datos' IS NULL OR (c->>'revision')::bigint <> (c->>'anterior')::bigint + 1 THEN RAISE EXCEPTION 'Versión inválida'; END IF;
    IF c->>'clave' LIKE 'movimiento:%' AND actual > 0 THEN RAISE EXCEPTION 'Los movimientos se corrigen mediante otro movimiento'; END IF;
    IF c->>'clave' LIKE 'producto:%' AND (jsonb_typeof(c->'datos'->'stock') <> 'number' OR (c->'datos'->>'stock')::numeric < 0) THEN RAISE EXCEPTION 'Stock inválido'; END IF;
  END LOOP;
  IF jsonb_array_length(conflictos) > 0 THEN RETURN jsonb_build_object('ok', false, 'conflictos', conflictos); END IF;
  PERFORM set_config('pamara.escritura_versionada', 'si', true);
  FOR c IN SELECT value FROM jsonb_array_elements(_cambios) LOOP
    a := CASE WHEN c->>'clave' ~ '^(producto|precios):' THEN 'tienda' ELSE _usuario::text END;
    INSERT INTO public.bodega_registros(ambito, clave, revision, datos, eliminado, updated_at)
      VALUES (a, c->>'clave', (c->>'revision')::bigint, c->'datos', (c->>'eliminado')::boolean, instante)
      ON CONFLICT (ambito, clave) DO UPDATE SET revision = excluded.revision, datos = excluded.datos, eliminado = excluded.eliminado, updated_at = excluded.updated_at;
    INSERT INTO public.bodega_versiones(ambito, clave, revision, datos, eliminado, fecha, actor, autor, motivo, operacion)
      VALUES (a, c->>'clave', (c->>'revision')::bigint, c->'datos', (c->>'eliminado')::boolean, instante, _usuario, left(_autor, 200), _motivo, (_solicitud->>'id')::uuid);
    IF c->>'clave' LIKE 'producto:%' THEN
      INSERT INTO public.productos(codigo, data, en_boutique, updated_at)
        VALUES (substring(c->>'clave' from 10), c->'datos', NOT (c->>'eliminado')::boolean AND coalesce((c->'datos'->>'enBoutique')::boolean, true), instante)
        ON CONFLICT (codigo) DO UPDATE SET data = excluded.data, en_boutique = excluded.en_boutique, updated_at = excluded.updated_at;
    ELSIF c->>'clave' = 'precios:tienda' THEN
      INSERT INTO public.ajustes_tienda(id, precios, updated_at) VALUES (1, c->'datos', instante)
        ON CONFLICT (id) DO UPDATE SET precios = excluded.precios, updated_at = excluded.updated_at;
    END IF;
    cambios := cambios || jsonb_build_array(c - 'anterior');
  END LOOP;
  -- Compatibility projection for the existing reminder job. Audit history is
  -- held separately and never replaced by this account snapshot.
  INSERT INTO public.backups(user_id, data, updated_at)
    SELECT _usuario, jsonb_build_object(
      'deudas', coalesce((SELECT jsonb_agg(datos ORDER BY clave) FROM public.bodega_registros WHERE ambito = _usuario::text AND clave LIKE 'deuda:%' AND NOT eliminado), '[]'::jsonb),
      'encargos', coalesce((SELECT jsonb_agg(datos ORDER BY clave) FROM public.bodega_registros WHERE ambito = _usuario::text AND clave LIKE 'encargo:%' AND NOT eliminado), '[]'::jsonb),
      'telefonos', coalesce((SELECT jsonb_object_agg(substring(clave from 10), datos) FROM public.bodega_registros WHERE ambito = _usuario::text AND clave LIKE 'telefono:%' AND NOT eliminado), '{}'::jsonb),
      'actualizado', instante), instante
    ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;
  resultado := jsonb_build_object('ok', true, 'registros', cambios, 'fecha', instante);
  INSERT INTO public.bodega_operaciones(usuario, id, solicitud, resultado, fecha) VALUES (_usuario, (_solicitud->>'id')::uuid, _solicitud, resultado, instante);
  RETURN resultado;
END $$;

REVOKE ALL ON FUNCTION public.pamara_preparar_registro(), public.pamara_leer_registros(uuid), public.pamara_exigir_version(), public.pamara_resultado_operacion(uuid,jsonb), public.pamara_guardar_operacion(uuid,jsonb,jsonb,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pamara_preparar_registro(), public.pamara_leer_registros(uuid), public.pamara_resultado_operacion(uuid,jsonb), public.pamara_guardar_operacion(uuid,jsonb,jsonb,text,text) TO service_role;
NOTIFY pgrst, 'reload schema';
