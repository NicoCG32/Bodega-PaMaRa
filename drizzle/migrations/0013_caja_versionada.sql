CREATE OR REPLACE FUNCTION public.pamara_guardar_operacion(_usuario uuid, _solicitud jsonb, _cambios jsonb, _motivo text, _autor text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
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
    IF (c->>'clave') !~ '^(producto|precios|cliente|venta|deuda|encargo|telefono|movimiento|compra|costo|caja):.+' OR length(c->>'clave') > 240 THEN RAISE EXCEPTION 'Registro inválido'; END IF;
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
REVOKE ALL ON FUNCTION public.pamara_guardar_operacion(uuid,jsonb,jsonb,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pamara_guardar_operacion(uuid,jsonb,jsonb,text,text) TO service_role;
