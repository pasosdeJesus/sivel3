-- Catálogos mínimos de sivel2 para que un caso y sus víctimas se puedan
-- guardar con los valores por omisión del esquema del legado.
--
-- Sólo los ids que el esquema referencia por DEFAULT (caso.intervalo_id,
-- victima.*). Los catálogos completos del legado se portan después con
-- db/datos-basicas.sql del motor Rails.
--
-- Este archivo es la sección "filas por omisión" de `db/seed.sql.gz`, que es el
-- seed efectivo (`eng:seed` prefiere el .gz). Se regenera con
-- `scripts/build-seeds.mjs` (REQ/16 C6).

INSERT INTO public.sivel2_gen_intervalo (id, nombre, rango) VALUES
  (5, 'Sin información', '5')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.sivel2_gen_presponsable (id, nombre) VALUES
  (35, 'Sin información')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.sivel2_gen_profesion (id, nombre) VALUES
  (22, 'Sin información')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.sivel2_gen_rangoedad (id, nombre, limiteinferior, limitesuperior) VALUES
  (6, 'Sin información', 0, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.sivel2_gen_filiacion (id, nombre) VALUES
  (10, 'Sin información')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.sivel2_gen_sectorsocial (id, nombre) VALUES
  (15, 'Sin información')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.sivel2_gen_organizacion (id, nombre) VALUES
  (16, 'Sin información')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.sivel2_gen_vinculoestado (id, nombre) VALUES
  (38, 'Sin información')
ON CONFLICT (id) DO NOTHING;
