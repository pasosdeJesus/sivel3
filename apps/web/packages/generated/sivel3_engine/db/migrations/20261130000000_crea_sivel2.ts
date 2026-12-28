import { type Kysely, sql } from 'kysely'

/**
 * Crea las 61 tablas sivel2_gen_* del motor de casos de violencia, con las
 * restricciones internas y los indices propios.
 *
 * Las diferencias frente al esquema Rails estan documentadas en
 * db/structure.sql (ids serial, sin FKs a otros motores, sin collations y sin
 * tablas de JRS). El DDL se ejecuta tal cual, con sql.raw, para que la
 * migracion y el baseline de eng:types sean el mismo texto.
 *
 * https://gitlab.com/pasosdeJesus/si-jrscol2/-/work_items/5
 */
const DDL = String.raw`
CREATE TABLE public.sivel2_gen_caso (
    id serial NOT NULL,
    titulo character varying(50),
    fecha date NOT NULL,
    hora character varying(10),
    duracion character varying(10),
    memo text NOT NULL,
    grconfiabilidad character varying(5),
    gresclarecimiento character varying(5),
    grimpunidad character varying(8),
    grinformacion character varying(8),
    bienes text,
    intervalo_id integer DEFAULT 5,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    ubicacion_id integer,
    ubicacionpreprincipal_id integer
);
;;
CREATE TABLE public.sivel2_gen_victima (
    hijos integer,
    profesion_id integer DEFAULT 22 NOT NULL,
    rangoedad_id integer DEFAULT 6 NOT NULL,
    filiacion_id integer DEFAULT 10 NOT NULL,
    sectorsocial_id integer DEFAULT 15 NOT NULL,
    organizacion_id integer DEFAULT 16 NOT NULL,
    vinculoestado_id integer DEFAULT 38 NOT NULL,
    caso_id integer NOT NULL,
    organizacionarmada integer DEFAULT 35 NOT NULL,
    anotaciones character varying(1000),
    persona_id integer NOT NULL,
    iglesia_id integer DEFAULT 1,
    orientacionsexual character(1) DEFAULT 'S'::bpchar NOT NULL,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    id serial NOT NULL,
    CONSTRAINT victima_hijos_check CHECK (((hijos IS NULL) OR ((hijos >= 0) AND (hijos <= 100)))),
    CONSTRAINT victima_orientacionsexual_check CHECK (((orientacionsexual = 'B'::bpchar) OR (orientacionsexual = 'G'::bpchar) OR (orientacionsexual = 'H'::bpchar) OR (orientacionsexual = 'I'::bpchar) OR (orientacionsexual = 'L'::bpchar) OR (orientacionsexual = 'O'::bpchar) OR (orientacionsexual = 'S'::bpchar) OR (orientacionsexual = 'T'::bpchar)))
);
;;
CREATE TABLE public.sivel2_gen_acto (
    presponsable_id integer NOT NULL,
    categoria_id integer NOT NULL,
    persona_id integer NOT NULL,
    caso_id integer NOT NULL,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    id serial NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_categoria (
    id serial NOT NULL,
    fechacreacion date DEFAULT CURRENT_DATE NOT NULL,
    fechadeshabilitacion date,
    pconsolidado_id integer,
    contadaen integer,
    tipocat character(1) DEFAULT 'I'::bpchar,
    nombre character varying(500),
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    observaciones character varying(5000),
    supracategoria_id integer,
    CONSTRAINT "$3" CHECK (((fechadeshabilitacion IS NULL) OR (fechadeshabilitacion >= fechacreacion))),
    CONSTRAINT categoria_tipocat_check CHECK (((tipocat = 'I'::bpchar) OR (tipocat = 'C'::bpchar) OR (tipocat = 'O'::bpchar)))
);
;;
CREATE TABLE public.sivel2_gen_supracategoria (
    codigo integer,
    nombre character varying(500) NOT NULL,
    fechacreacion date NOT NULL,
    fechadeshabilitacion date,
    tviolencia_id character varying(1) NOT NULL,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    observaciones character varying(5000),
    id serial NOT NULL,
    CONSTRAINT supracategoria_check CHECK (((fechadeshabilitacion IS NULL) OR (fechadeshabilitacion >= fechacreacion)))
);
;;
CREATE TABLE public.sivel2_gen_actocolectivo (
    presponsable_id integer NOT NULL,
    categoria_id integer NOT NULL,
    grupoper_id integer NOT NULL,
    caso_id integer NOT NULL,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    id serial NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_caso_categoria_presponsable (
    categoria_id integer NOT NULL,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    caso_presponsable_id integer,
    id serial NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_caso_presponsable (
    caso_id integer NOT NULL,
    presponsable_id integer NOT NULL,
    tipo integer DEFAULT 0 NOT NULL,
    bloque character varying(50),
    frente character varying(50),
    id serial NOT NULL,
    otro character varying(500),
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    subdivision character varying
);
;;
CREATE TABLE public.sivel2_gen_actividadoficio (
    id serial NOT NULL,
    nombre character varying(500) NOT NULL,
    observaciones character varying(5000),
    fechacreacion date NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone NOT NULL,
    updated_at timestamp without time zone NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_anexo_caso (
    id serial NOT NULL,
    caso_id integer NOT NULL,
    fecha date NOT NULL,
    fechaffrecuente date,
    fuenteprensa_id integer,
    fotra_id integer,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    anexo_id integer NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_antecedente (
    id serial NOT NULL,
    fechacreacion date NOT NULL,
    fechadeshabilitacion date,
    nombre character varying(500),
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    observaciones character varying(5000),
    CONSTRAINT "$1" CHECK (((fechadeshabilitacion IS NULL) OR (fechadeshabilitacion > fechacreacion)))
);
;;
CREATE TABLE public.sivel2_gen_antecedente_caso (
    antecedente_id integer NOT NULL,
    caso_id integer NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_antecedente_combatiente (
    antecedente_id integer NOT NULL,
    combatiente_id integer NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_antecedente_victima (
    antecedente_id integer NOT NULL,
    victima_id integer NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_antecedente_victimacolectiva (
    antecedente_id integer NOT NULL,
    victimacolectiva_id integer NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_caso_contexto (
    caso_id integer NOT NULL,
    contexto_id integer NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_caso_etiqueta (
    caso_id integer NOT NULL,
    etiqueta_id integer NOT NULL,
    usuario_id integer NOT NULL,
    fecha date NOT NULL,
    observaciones character varying(5000),
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    id serial NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_caso_fotra (
    caso_id integer NOT NULL,
    fotra_id integer,
    anotacion character varying(1024),
    fecha date NOT NULL,
    ubicacionfisica character varying(1024),
    tfuente character varying(25),
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    nombre character varying(500) NOT NULL,
    id serial NOT NULL,
    anexo_caso_id integer
);
;;
CREATE TABLE public.sivel2_gen_caso_frontera (
    frontera_id integer NOT NULL,
    caso_id integer NOT NULL,
    created_at timestamp without time zone,
    updated_at timestamp without time zone
);
;;
CREATE TABLE public.sivel2_gen_caso_fuenteprensa (
    fecha date NOT NULL,
    ubicacion character varying(1024),
    clasificacion character varying(100),
    ubicacionfisica character varying(1024),
    fuenteprensa_id integer NOT NULL,
    caso_id integer NOT NULL,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    id serial NOT NULL,
    anexo_caso_id integer
);
;;
CREATE TABLE public.sivel2_gen_caso_region (
    caso_id integer NOT NULL,
    region_id integer NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_caso_respuestafor (
    caso_id integer NOT NULL,
    respuestafor_id integer NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_caso_solicitud (
    id serial NOT NULL,
    caso_id integer NOT NULL,
    solicitud_id integer NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_caso_ubicacionpre (
    id serial NOT NULL,
    caso_id integer,
    ubicacionpre_id integer,
    latitud double precision,
    longitud double precision,
    tsitio_id integer
);
;;
CREATE TABLE public.sivel2_gen_caso_usuario (
    usuario_id integer NOT NULL,
    caso_id integer NOT NULL,
    fechainicio date,
    created_at timestamp without time zone,
    updated_at timestamp without time zone
);
;;
CREATE TABLE public.sivel2_gen_combatiente (
    id serial NOT NULL,
    nombre character varying(500) NOT NULL,
    alias character varying(500),
    edad integer,
    sexo character varying(1) DEFAULT 'S'::character varying NOT NULL,
    resagresion_id integer DEFAULT 1 NOT NULL,
    profesion_id integer DEFAULT 22,
    rangoedad_id integer DEFAULT 6,
    filiacion_id integer DEFAULT 10,
    sectorsocial_id integer DEFAULT 15,
    organizacion_id integer DEFAULT 16,
    vinculoestado_id integer DEFAULT 38,
    caso_id integer,
    organizacionarmada integer DEFAULT 35,
    created_at timestamp without time zone NOT NULL,
    updated_at timestamp without time zone NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_presponsable (
    id serial NOT NULL,
    fechacreacion date DEFAULT CURRENT_DATE NOT NULL,
    fechadeshabilitacion date,
    papa_id integer,
    nombre character varying(500),
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    observaciones character varying(5000),
    CONSTRAINT presuntos_responsables_check CHECK (((fechadeshabilitacion IS NULL) OR (fechadeshabilitacion >= fechacreacion)))
);
;;
CREATE TABLE public.sivel2_gen_sectorsocialsec_victima (
    sectorsocial_id integer,
    victima_id integer
);
;;
CREATE TABLE public.sivel2_gen_contexto (
    id serial NOT NULL,
    nombre character varying(500) NOT NULL,
    fechacreacion date NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    observaciones character varying(5000),
    CONSTRAINT contexto_check CHECK (((fechadeshabilitacion IS NULL) OR (fechadeshabilitacion >= fechacreacion)))
);
;;
CREATE TABLE public.sivel2_gen_contextovictima (
    id serial NOT NULL,
    nombre character varying(100) NOT NULL,
    observaciones character varying(5000),
    fechacreacion date NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone NOT NULL,
    updated_at timestamp without time zone NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_contextovictima_victima (
    contextovictima_id integer NOT NULL,
    victima_id integer NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_departamento_region (
    departamento_id integer,
    region_id integer
);
;;
CREATE TABLE public.sivel2_gen_escolaridad (
    id serial NOT NULL,
    nombre character varying(500) NOT NULL,
    observaciones character varying(5000),
    fechacreacion date NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone NOT NULL,
    updated_at timestamp without time zone NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_estadocivil (
    id serial NOT NULL,
    nombre character varying(500) NOT NULL,
    observaciones character varying(5000),
    fechacreacion date NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone NOT NULL,
    updated_at timestamp without time zone NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_etnia_victimacolectiva (
    victimacolectiva_id integer NOT NULL,
    etnia_id integer DEFAULT 1 NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_filiacion (
    id serial NOT NULL,
    nombre character varying(500),
    fechacreacion date DEFAULT '2001-01-01'::date NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    observaciones character varying(5000),
    CONSTRAINT filiacion_check CHECK (((fechadeshabilitacion IS NULL) OR (fechadeshabilitacion >= fechacreacion)))
);
;;
CREATE TABLE public.sivel2_gen_filiacion_victimacolectiva (
    filiacion_id integer NOT NULL,
    victimacolectiva_id integer NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_fotra (
    id serial NOT NULL,
    nombre character varying(500),
    created_at timestamp without time zone,
    updated_at timestamp without time zone
);
;;
CREATE TABLE public.sivel2_gen_frontera (
    id serial NOT NULL,
    nombre character varying(500),
    fechacreacion date DEFAULT '2001-01-01'::date NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    observaciones character varying(5000),
    CONSTRAINT frontera_check CHECK (((fechadeshabilitacion IS NULL) OR (fechadeshabilitacion >= fechacreacion)))
);
;;
CREATE TABLE public.sivel2_gen_iglesia (
    id serial NOT NULL,
    nombre character varying(500) NOT NULL,
    descripcion character varying(1000),
    fechacreacion date DEFAULT CURRENT_DATE NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    observaciones character varying(5000),
    CONSTRAINT iglesia_check CHECK (((fechadeshabilitacion IS NULL) OR (fechadeshabilitacion >= fechacreacion)))
);
;;
CREATE TABLE public.sivel2_gen_intervalo (
    id serial NOT NULL,
    nombre character varying(500) NOT NULL,
    rango character varying(25) NOT NULL,
    fechacreacion date DEFAULT '2001-01-01'::date NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    observaciones character varying(5000),
    CONSTRAINT intervalo_check CHECK (((fechadeshabilitacion IS NULL) OR (fechadeshabilitacion >= fechacreacion)))
);
;;
CREATE TABLE public.sivel2_gen_maternidad (
    id serial NOT NULL,
    nombre character varying(500) NOT NULL,
    observaciones character varying(5000),
    fechacreacion date NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone NOT NULL,
    updated_at timestamp without time zone NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_municipio_region (
    municipio_id integer,
    region_id integer
);
;;
CREATE TABLE public.sivel2_gen_observador_filtrodepartamento (
    usuario_id integer,
    departamento_id integer
);
;;
CREATE TABLE public.sivel2_gen_organizacion (
    id serial NOT NULL,
    nombre character varying(500),
    fechacreacion date DEFAULT '2001-01-01'::date NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    observaciones character varying(5000),
    CONSTRAINT organizacion_check CHECK (((fechadeshabilitacion IS NULL) OR (fechadeshabilitacion >= fechacreacion)))
);
;;
CREATE TABLE public.sivel2_gen_organizacion_victimacolectiva (
    organizacion_id integer NOT NULL,
    victimacolectiva_id integer NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_otraorga_victima (
    organizacion_id integer,
    victima_id integer
);
;;
CREATE TABLE public.sivel2_gen_pconsolidado (
    id serial NOT NULL,
    nombre character varying(500) NOT NULL,
    tipoviolencia character varying(25) NOT NULL,
    clasificacion character varying(25) NOT NULL,
    peso integer DEFAULT 0,
    fechacreacion date DEFAULT '2001-01-01'::date NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    observaciones character varying(500),
    CONSTRAINT parametros_reporte_consolidado_check CHECK (((fechadeshabilitacion IS NULL) OR (fechadeshabilitacion >= fechacreacion)))
);
;;
CREATE TABLE public.sivel2_gen_profesion (
    id serial NOT NULL,
    nombre character varying(500),
    fechacreacion date DEFAULT CURRENT_DATE NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    observaciones character varying(5000),
    CONSTRAINT profesion_check CHECK (((fechadeshabilitacion IS NULL) OR (fechadeshabilitacion >= fechacreacion)))
);
;;
CREATE TABLE public.sivel2_gen_profesion_victima (
    id serial NOT NULL,
    victima_id integer NOT NULL,
    profesion_id integer NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_profesion_victimacolectiva (
    profesion_id integer NOT NULL,
    victimacolectiva_id integer NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_rangoedad (
    id serial NOT NULL,
    nombre character varying(500) NOT NULL,
    limiteinferior integer DEFAULT 0 NOT NULL,
    limitesuperior integer DEFAULT 0 NOT NULL,
    fechacreacion date DEFAULT '2001-01-01'::date NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    observaciones character varying(5000),
    CONSTRAINT rango_edad_check CHECK (((fechadeshabilitacion IS NULL) OR (fechadeshabilitacion >= fechacreacion)))
);
;;
CREATE TABLE public.sivel2_gen_rangoedad_victimacolectiva (
    rangoedad_id integer NOT NULL,
    victimacolectiva_id integer NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_region (
    id serial NOT NULL,
    nombre character varying(500),
    fechacreacion date DEFAULT '2001-01-01'::date NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    observaciones character varying(5000),
    CONSTRAINT region_check CHECK (((fechadeshabilitacion IS NULL) OR (fechadeshabilitacion >= fechacreacion)))
);
;;
CREATE TABLE public.sivel2_gen_resagresion (
    id serial NOT NULL,
    nombre character varying(500) NOT NULL,
    observaciones character varying(5000),
    fechacreacion date NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone NOT NULL,
    updated_at timestamp without time zone NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_sectorsocial (
    id serial NOT NULL,
    nombre character varying(500),
    fechacreacion date DEFAULT '2001-01-01'::date NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    observaciones character varying(5000),
    CONSTRAINT sector_social_check CHECK (((fechadeshabilitacion IS NULL) OR (fechadeshabilitacion >= fechacreacion)))
);
;;
CREATE TABLE public.sivel2_gen_sectorsocial_victimacolectiva (
    sectorsocial_id integer NOT NULL,
    victimacolectiva_id integer NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_tviolencia (
    id character(1) NOT NULL,
    nombre character varying(500) NOT NULL,
    nomcorto character varying(10) NOT NULL,
    fechacreacion date NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    observaciones character varying(5000),
    CONSTRAINT tipo_violencia_check CHECK (((fechadeshabilitacion IS NULL) OR (fechadeshabilitacion >= fechacreacion)))
);
;;
CREATE TABLE public.sivel2_gen_victimacolectiva (
    personasaprox integer,
    organizacionarmada integer DEFAULT 35,
    grupoper_id integer NOT NULL,
    caso_id integer NOT NULL,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    id serial NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_victimacolectiva_vinculoestado (
    victimacolectiva_id integer NOT NULL,
    vinculoestado_id integer NOT NULL
);
;;
CREATE TABLE public.sivel2_gen_vinculoestado (
    id serial NOT NULL,
    nombre character varying(500),
    fechacreacion date DEFAULT '2001-01-01'::date NOT NULL,
    fechadeshabilitacion date,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    observaciones character varying(5000),
    CONSTRAINT vinculo_estado_check CHECK (((fechadeshabilitacion IS NULL) OR (fechadeshabilitacion >= fechacreacion)))
);
;;
ALTER TABLE ONLY public.sivel2_gen_acto
    ADD CONSTRAINT acto_id_key UNIQUE (id);
;;
ALTER TABLE ONLY public.sivel2_gen_acto
    ADD CONSTRAINT acto_id_presponsable_id_categoria_id_persona_id_caso_key UNIQUE (presponsable_id, categoria_id, persona_id, caso_id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_etiqueta
    ADD CONSTRAINT caso_etiqueta_id_key UNIQUE (id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_presponsable
    ADD CONSTRAINT caso_presponsable_id_key UNIQUE (id);
;;
ALTER TABLE ONLY public.sivel2_gen_categoria
    ADD CONSTRAINT categoria_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_frontera
    ADD CONSTRAINT frontera_caso_pkey PRIMARY KEY (frontera_id, caso_id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_usuario
    ADD CONSTRAINT funcionario_caso_pkey PRIMARY KEY (usuario_id, caso_id);
;;
ALTER TABLE ONLY public.sivel2_gen_pconsolidado
    ADD CONSTRAINT pconsolidado_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_actividadoficio
    ADD CONSTRAINT sivel2_gen_actividadoficio_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_acto
    ADD CONSTRAINT sivel2_gen_acto_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_actocolectivo
    ADD CONSTRAINT sivel2_gen_actocolectivo_id_key UNIQUE (id);
;;
ALTER TABLE ONLY public.sivel2_gen_actocolectivo
    ADD CONSTRAINT sivel2_gen_actocolectivo_id_presponsable_id_categoria_id_gr_key UNIQUE (presponsable_id, categoria_id, grupoper_id, caso_id);
;;
ALTER TABLE ONLY public.sivel2_gen_actocolectivo
    ADD CONSTRAINT sivel2_gen_actocolectivo_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_anexo_caso
    ADD CONSTRAINT sivel2_gen_anexo_caso_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_antecedente_caso
    ADD CONSTRAINT sivel2_gen_antecedente_caso_pkey1 PRIMARY KEY (antecedente_id, caso_id);
;;
ALTER TABLE ONLY public.sivel2_gen_antecedente_combatiente
    ADD CONSTRAINT sivel2_gen_antecedente_combatiente_pkey1 PRIMARY KEY (antecedente_id, combatiente_id);
;;
ALTER TABLE ONLY public.sivel2_gen_antecedente
    ADD CONSTRAINT sivel2_gen_antecedente_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_antecedente_victima
    ADD CONSTRAINT sivel2_gen_antecedente_victima_pkey1 PRIMARY KEY (antecedente_id, victima_id);
;;
ALTER TABLE ONLY public.sivel2_gen_antecedente_victimacolectiva
    ADD CONSTRAINT sivel2_gen_antecedente_victimacolectiva_pkey1 PRIMARY KEY (antecedente_id, victimacolectiva_id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_categoria_presponsable
    ADD CONSTRAINT sivel2_gen_caso_categoria_pre_id_caso_presponsable_id_categ_key UNIQUE (caso_presponsable_id, categoria_id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_categoria_presponsable
    ADD CONSTRAINT sivel2_gen_caso_categoria_presponsable_id_key UNIQUE (id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_categoria_presponsable
    ADD CONSTRAINT sivel2_gen_caso_categoria_presponsable_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_contexto
    ADD CONSTRAINT sivel2_gen_caso_contexto_pkey1 PRIMARY KEY (caso_id, contexto_id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_etiqueta
    ADD CONSTRAINT sivel2_gen_caso_etiqueta_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_fotra
    ADD CONSTRAINT sivel2_gen_caso_fotra_id_caso_nombre_fecha_key UNIQUE (caso_id, nombre, fecha);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_fotra
    ADD CONSTRAINT sivel2_gen_caso_fotra_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_fuenteprensa
    ADD CONSTRAINT sivel2_gen_caso_fuenteprensa_id_caso_fecha_fuenteprensa_id_key UNIQUE (caso_id, fecha, fuenteprensa_id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_fuenteprensa
    ADD CONSTRAINT sivel2_gen_caso_fuenteprensa_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso
    ADD CONSTRAINT sivel2_gen_caso_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_presponsable
    ADD CONSTRAINT sivel2_gen_caso_presponsable_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_region
    ADD CONSTRAINT sivel2_gen_caso_region_pkey1 PRIMARY KEY (caso_id, region_id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_respuestafor
    ADD CONSTRAINT sivel2_gen_caso_respuestafor_pkey1 PRIMARY KEY (caso_id, respuestafor_id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_solicitud
    ADD CONSTRAINT sivel2_gen_caso_solicitud_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_ubicacionpre
    ADD CONSTRAINT sivel2_gen_caso_ubicacionpre_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_combatiente
    ADD CONSTRAINT sivel2_gen_combatiente_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_contexto
    ADD CONSTRAINT sivel2_gen_contexto_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_contextovictima
    ADD CONSTRAINT sivel2_gen_contextovictima_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_contextovictima_victima
    ADD CONSTRAINT sivel2_gen_contextovictima_victima_pkey1 PRIMARY KEY (contextovictima_id, victima_id);
;;
ALTER TABLE ONLY public.sivel2_gen_escolaridad
    ADD CONSTRAINT sivel2_gen_escolaridad_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_estadocivil
    ADD CONSTRAINT sivel2_gen_estadocivil_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_etnia_victimacolectiva
    ADD CONSTRAINT sivel2_gen_etnia_victimacolectiva_pkey1 PRIMARY KEY (etnia_id, victimacolectiva_id);
;;
ALTER TABLE ONLY public.sivel2_gen_filiacion
    ADD CONSTRAINT sivel2_gen_filiacion_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_filiacion_victimacolectiva
    ADD CONSTRAINT sivel2_gen_filiacion_victimacolectiva_pkey1 PRIMARY KEY (filiacion_id, victimacolectiva_id);
;;
ALTER TABLE ONLY public.sivel2_gen_fotra
    ADD CONSTRAINT sivel2_gen_fotra_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_frontera
    ADD CONSTRAINT sivel2_gen_frontera_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_iglesia
    ADD CONSTRAINT sivel2_gen_iglesia_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_intervalo
    ADD CONSTRAINT sivel2_gen_intervalo_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_maternidad
    ADD CONSTRAINT sivel2_gen_maternidad_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_organizacion
    ADD CONSTRAINT sivel2_gen_organizacion_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_organizacion_victimacolectiva
    ADD CONSTRAINT sivel2_gen_organizacion_victimacolectiva_pkey1 PRIMARY KEY (organizacion_id, victimacolectiva_id);
;;
ALTER TABLE ONLY public.sivel2_gen_presponsable
    ADD CONSTRAINT sivel2_gen_presponsable_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_profesion
    ADD CONSTRAINT sivel2_gen_profesion_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_profesion_victima
    ADD CONSTRAINT sivel2_gen_profesion_victima_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_profesion_victimacolectiva
    ADD CONSTRAINT sivel2_gen_profesion_victimacolectiva_pkey1 PRIMARY KEY (profesion_id, victimacolectiva_id);
;;
ALTER TABLE ONLY public.sivel2_gen_rangoedad
    ADD CONSTRAINT sivel2_gen_rangoedad_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_rangoedad_victimacolectiva
    ADD CONSTRAINT sivel2_gen_rangoedad_victimacolectiva_pkey1 PRIMARY KEY (rangoedad_id, victimacolectiva_id);
;;
ALTER TABLE ONLY public.sivel2_gen_region
    ADD CONSTRAINT sivel2_gen_region_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_resagresion
    ADD CONSTRAINT sivel2_gen_resagresion_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_sectorsocial
    ADD CONSTRAINT sivel2_gen_sectorsocial_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_sectorsocial_victimacolectiva
    ADD CONSTRAINT sivel2_gen_sectorsocial_victimacolectiva_pkey1 PRIMARY KEY (sectorsocial_id, victimacolectiva_id);
;;
ALTER TABLE ONLY public.sivel2_gen_supracategoria
    ADD CONSTRAINT sivel2_gen_supracategoria_id_tviolencia_codigo_key UNIQUE (tviolencia_id, codigo);
;;
ALTER TABLE ONLY public.sivel2_gen_supracategoria
    ADD CONSTRAINT sivel2_gen_supracategoria_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT sivel2_gen_victima_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_victimacolectiva
    ADD CONSTRAINT sivel2_gen_victimacolectiva_id_caso_id_grupoper_key UNIQUE (caso_id, grupoper_id);
;;
ALTER TABLE ONLY public.sivel2_gen_victimacolectiva
    ADD CONSTRAINT sivel2_gen_victimacolectiva_id_key UNIQUE (id);
;;
ALTER TABLE ONLY public.sivel2_gen_victimacolectiva
    ADD CONSTRAINT sivel2_gen_victimacolectiva_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_victimacolectiva_vinculoestado
    ADD CONSTRAINT sivel2_gen_victimacolectiva_vinculoestado_pkey1 PRIMARY KEY (victimacolectiva_id, vinculoestado_id);
;;
ALTER TABLE ONLY public.sivel2_gen_vinculoestado
    ADD CONSTRAINT sivel2_gen_vinculoestado_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_tviolencia
    ADD CONSTRAINT tipo_violencia_pkey PRIMARY KEY (id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT victima_id_caso_id_persona_key UNIQUE (caso_id, persona_id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT victima_id_key UNIQUE (id);
;;
ALTER TABLE ONLY public.sivel2_gen_supracategoria
    ADD CONSTRAINT "$1" FOREIGN KEY (tviolencia_id) REFERENCES public.sivel2_gen_tviolencia(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victimacolectiva
    ADD CONSTRAINT "$1" FOREIGN KEY (organizacionarmada) REFERENCES public.sivel2_gen_presponsable(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso
    ADD CONSTRAINT "$1" FOREIGN KEY (intervalo_id) REFERENCES public.sivel2_gen_intervalo(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_presponsable
    ADD CONSTRAINT "$1" FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_frontera
    ADD CONSTRAINT "$1" FOREIGN KEY (frontera_id) REFERENCES public.sivel2_gen_frontera(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT "$1" FOREIGN KEY (profesion_id) REFERENCES public.sivel2_gen_profesion(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_fotra
    ADD CONSTRAINT "$1" FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_presponsable
    ADD CONSTRAINT "$2" FOREIGN KEY (presponsable_id) REFERENCES public.sivel2_gen_presponsable(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_categoria_presponsable
    ADD CONSTRAINT "$2" FOREIGN KEY (categoria_id) REFERENCES public.sivel2_gen_categoria(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_frontera
    ADD CONSTRAINT "$2" FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT "$2" FOREIGN KEY (rangoedad_id) REFERENCES public.sivel2_gen_rangoedad(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_usuario
    ADD CONSTRAINT "$2" FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_fuenteprensa
    ADD CONSTRAINT "$2" FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_fotra
    ADD CONSTRAINT "$2" FOREIGN KEY (fotra_id) REFERENCES public.sivel2_gen_fotra(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT "$3" FOREIGN KEY (filiacion_id) REFERENCES public.sivel2_gen_filiacion(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT "$4" FOREIGN KEY (sectorsocial_id) REFERENCES public.sivel2_gen_sectorsocial(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT "$5" FOREIGN KEY (organizacion_id) REFERENCES public.sivel2_gen_organizacion(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT "$6" FOREIGN KEY (vinculoestado_id) REFERENCES public.sivel2_gen_vinculoestado(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT "$7" FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT "$8" FOREIGN KEY (organizacionarmada) REFERENCES public.sivel2_gen_presponsable(id);
;;
ALTER TABLE ONLY public.sivel2_gen_acto
    ADD CONSTRAINT acto_id_caso_fkey FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_acto
    ADD CONSTRAINT acto_id_categoria_fkey FOREIGN KEY (categoria_id) REFERENCES public.sivel2_gen_categoria(id);
;;
ALTER TABLE ONLY public.sivel2_gen_acto
    ADD CONSTRAINT acto_id_p_responsable_fkey FOREIGN KEY (presponsable_id) REFERENCES public.sivel2_gen_presponsable(id);
;;
ALTER TABLE ONLY public.sivel2_gen_acto
    ADD CONSTRAINT acto_victima_lf FOREIGN KEY (caso_id, persona_id) REFERENCES public.sivel2_gen_victima(caso_id, persona_id);
;;
ALTER TABLE ONLY public.sivel2_gen_actocolectivo
    ADD CONSTRAINT actocolectivo_id_caso_fkey FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_actocolectivo
    ADD CONSTRAINT actocolectivo_id_categoria_fkey FOREIGN KEY (categoria_id) REFERENCES public.sivel2_gen_categoria(id);
;;
ALTER TABLE ONLY public.sivel2_gen_actocolectivo
    ADD CONSTRAINT actocolectivo_id_p_responsable_fkey FOREIGN KEY (presponsable_id) REFERENCES public.sivel2_gen_presponsable(id);
;;
ALTER TABLE ONLY public.sivel2_gen_anexo_caso
    ADD CONSTRAINT anexo_id_caso_fkey FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_antecedente_caso
    ADD CONSTRAINT antecedente_caso_id_antecedente_fkey FOREIGN KEY (antecedente_id) REFERENCES public.sivel2_gen_antecedente(id);
;;
ALTER TABLE ONLY public.sivel2_gen_antecedente_caso
    ADD CONSTRAINT antecedente_caso_id_caso_fkey FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_antecedente_combatiente
    ADD CONSTRAINT antecedente_combatiente_id_antecedente_fkey FOREIGN KEY (antecedente_id) REFERENCES public.sivel2_gen_antecedente(id);
;;
ALTER TABLE ONLY public.sivel2_gen_antecedente_combatiente
    ADD CONSTRAINT antecedente_combatiente_id_combatiente_fkey FOREIGN KEY (combatiente_id) REFERENCES public.sivel2_gen_combatiente(id);
;;
ALTER TABLE ONLY public.sivel2_gen_antecedente_victima
    ADD CONSTRAINT antecedente_victima_id_antecedente_fkey FOREIGN KEY (antecedente_id) REFERENCES public.sivel2_gen_antecedente(id);
;;
ALTER TABLE ONLY public.sivel2_gen_antecedente_victima
    ADD CONSTRAINT antecedente_victima_id_victima_fkey1 FOREIGN KEY (victima_id) REFERENCES public.sivel2_gen_victima(id);
;;
ALTER TABLE ONLY public.sivel2_gen_antecedente_victimacolectiva
    ADD CONSTRAINT antecedente_victimacolectiva_id_antecedente_fkey FOREIGN KEY (antecedente_id) REFERENCES public.sivel2_gen_antecedente(id);
;;
ALTER TABLE ONLY public.sivel2_gen_antecedente_victimacolectiva
    ADD CONSTRAINT antecedente_victimacolectiva_victimacolectiva_id_fkey FOREIGN KEY (victimacolectiva_id) REFERENCES public.sivel2_gen_victimacolectiva(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_categoria_presponsable
    ADD CONSTRAINT caso_categoria_presponsable_id_caso_presponsable_fkey FOREIGN KEY (caso_presponsable_id) REFERENCES public.sivel2_gen_caso_presponsable(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_contexto
    ADD CONSTRAINT caso_contexto_id_caso_fkey FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_contexto
    ADD CONSTRAINT caso_contexto_id_contexto_fkey FOREIGN KEY (contexto_id) REFERENCES public.sivel2_gen_contexto(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso
    ADD CONSTRAINT caso_id_intervalo_fkey FOREIGN KEY (intervalo_id) REFERENCES public.sivel2_gen_intervalo(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_region
    ADD CONSTRAINT caso_region_id_caso_fkey FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_region
    ADD CONSTRAINT caso_region_id_region_fkey FOREIGN KEY (region_id) REFERENCES public.sivel2_gen_region(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_respuestafor
    ADD CONSTRAINT caso_respuestafor_caso_id_fkey FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_categoria
    ADD CONSTRAINT categoria_col_rep_consolidado_fkey FOREIGN KEY (pconsolidado_id) REFERENCES public.sivel2_gen_pconsolidado(id);
;;
ALTER TABLE ONLY public.sivel2_gen_categoria
    ADD CONSTRAINT categoria_contada_en_fkey FOREIGN KEY (contadaen) REFERENCES public.sivel2_gen_categoria(id);
;;
ALTER TABLE ONLY public.sivel2_gen_categoria
    ADD CONSTRAINT categoria_contadaen_fkey FOREIGN KEY (contadaen) REFERENCES public.sivel2_gen_categoria(id);
;;
ALTER TABLE ONLY public.sivel2_gen_contextovictima_victima
    ADD CONSTRAINT contextovictima_victima_contextovictima_id_fkey FOREIGN KEY (contextovictima_id) REFERENCES public.sivel2_gen_contextovictima(id);
;;
ALTER TABLE ONLY public.sivel2_gen_contextovictima_victima
    ADD CONSTRAINT contextovictima_victima_victima_id_fkey FOREIGN KEY (victima_id) REFERENCES public.sivel2_gen_victima(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_etiqueta
    ADD CONSTRAINT etiquetacaso_id_caso_fkey FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_etnia_victimacolectiva
    ADD CONSTRAINT etnia_victimacolectiva_victimacolectiva_id_fkey FOREIGN KEY (victimacolectiva_id) REFERENCES public.sivel2_gen_victimacolectiva(id);
;;
ALTER TABLE ONLY public.sivel2_gen_filiacion_victimacolectiva
    ADD CONSTRAINT filiacion_victimacolectiva_id_filiacion_fkey FOREIGN KEY (filiacion_id) REFERENCES public.sivel2_gen_filiacion(id);
;;
ALTER TABLE ONLY public.sivel2_gen_filiacion_victimacolectiva
    ADD CONSTRAINT filiacion_victimacolectiva_victimacolectiva_id_fkey FOREIGN KEY (victimacolectiva_id) REFERENCES public.sivel2_gen_victimacolectiva(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_solicitud
    ADD CONSTRAINT fk_rails_06deb84185 FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_sectorsocialsec_victima
    ADD CONSTRAINT fk_rails_0feb0e70eb FOREIGN KEY (sectorsocial_id) REFERENCES public.sivel2_gen_sectorsocial(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_presponsable
    ADD CONSTRAINT fk_rails_118837ae4c FOREIGN KEY (presponsable_id) REFERENCES public.sivel2_gen_presponsable(id);
;;
ALTER TABLE ONLY public.sivel2_gen_profesion_victima
    ADD CONSTRAINT fk_rails_16a578e865 FOREIGN KEY (profesion_id) REFERENCES public.sivel2_gen_profesion(id);
;;
ALTER TABLE ONLY public.sivel2_gen_profesion_victima
    ADD CONSTRAINT fk_rails_1b333ee743 FOREIGN KEY (victima_id) REFERENCES public.sivel2_gen_victima(id);
;;
ALTER TABLE ONLY public.sivel2_gen_otraorga_victima
    ADD CONSTRAINT fk_rails_3029d2736a FOREIGN KEY (organizacion_id) REFERENCES public.sivel2_gen_organizacion(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_presponsable
    ADD CONSTRAINT fk_rails_5a8abbdd31 FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_combatiente
    ADD CONSTRAINT fk_rails_6485d06d37 FOREIGN KEY (vinculoestado_id) REFERENCES public.sivel2_gen_vinculoestado(id);
;;
ALTER TABLE ONLY public.sivel2_gen_combatiente
    ADD CONSTRAINT fk_rails_95f4a0b8f6 FOREIGN KEY (profesion_id) REFERENCES public.sivel2_gen_profesion(id);
;;
ALTER TABLE ONLY public.sivel2_gen_combatiente
    ADD CONSTRAINT fk_rails_af43e915a6 FOREIGN KEY (filiacion_id) REFERENCES public.sivel2_gen_filiacion(id);
;;
ALTER TABLE ONLY public.sivel2_gen_combatiente
    ADD CONSTRAINT fk_rails_bfb49597e1 FOREIGN KEY (organizacionarmada) REFERENCES public.sivel2_gen_presponsable(id);
;;
ALTER TABLE ONLY public.sivel2_gen_otraorga_victima
    ADD CONSTRAINT fk_rails_e023799a03 FOREIGN KEY (victima_id) REFERENCES public.sivel2_gen_victima(id);
;;
ALTER TABLE ONLY public.sivel2_gen_sectorsocialsec_victima
    ADD CONSTRAINT fk_rails_e04ef7c3e5 FOREIGN KEY (victima_id) REFERENCES public.sivel2_gen_victima(id);
;;
ALTER TABLE ONLY public.sivel2_gen_combatiente
    ADD CONSTRAINT fk_rails_e2d01a5a99 FOREIGN KEY (sectorsocial_id) REFERENCES public.sivel2_gen_sectorsocial(id);
;;
ALTER TABLE ONLY public.sivel2_gen_combatiente
    ADD CONSTRAINT fk_rails_f0cf2a7bec FOREIGN KEY (resagresion_id) REFERENCES public.sivel2_gen_resagresion(id);
;;
ALTER TABLE ONLY public.sivel2_gen_combatiente
    ADD CONSTRAINT fk_rails_f77dda7a40 FOREIGN KEY (organizacion_id) REFERENCES public.sivel2_gen_organizacion(id);
;;
ALTER TABLE ONLY public.sivel2_gen_combatiente
    ADD CONSTRAINT fk_rails_fb02819ec4 FOREIGN KEY (rangoedad_id) REFERENCES public.sivel2_gen_rangoedad(id);
;;
ALTER TABLE ONLY public.sivel2_gen_organizacion_victimacolectiva
    ADD CONSTRAINT organizacion_victimacolectiva_id_organizacion_fkey FOREIGN KEY (organizacion_id) REFERENCES public.sivel2_gen_organizacion(id);
;;
ALTER TABLE ONLY public.sivel2_gen_organizacion_victimacolectiva
    ADD CONSTRAINT organizacion_victimacolectiva_victimacolectiva_id_fkey FOREIGN KEY (victimacolectiva_id) REFERENCES public.sivel2_gen_victimacolectiva(id);
;;
ALTER TABLE ONLY public.sivel2_gen_presponsable
    ADD CONSTRAINT presponsable_papa_id_fkey FOREIGN KEY (papa_id) REFERENCES public.sivel2_gen_presponsable(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_presponsable
    ADD CONSTRAINT presuntos_responsables_caso_id_caso_fkey FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_presponsable
    ADD CONSTRAINT presuntos_responsables_caso_id_p_responsable_fkey FOREIGN KEY (presponsable_id) REFERENCES public.sivel2_gen_presponsable(id);
;;
ALTER TABLE ONLY public.sivel2_gen_profesion_victimacolectiva
    ADD CONSTRAINT profesion_victimacolectiva_id_profesion_fkey FOREIGN KEY (profesion_id) REFERENCES public.sivel2_gen_profesion(id);
;;
ALTER TABLE ONLY public.sivel2_gen_profesion_victimacolectiva
    ADD CONSTRAINT profesion_victimacolectiva_victimacolectiva_id_fkey FOREIGN KEY (victimacolectiva_id) REFERENCES public.sivel2_gen_victimacolectiva(id);
;;
ALTER TABLE ONLY public.sivel2_gen_rangoedad_victimacolectiva
    ADD CONSTRAINT rangoedad_victimacolectiva_id_rangoedad_fkey FOREIGN KEY (rangoedad_id) REFERENCES public.sivel2_gen_rangoedad(id);
;;
ALTER TABLE ONLY public.sivel2_gen_rangoedad_victimacolectiva
    ADD CONSTRAINT rangoedad_victimacolectiva_victimacolectiva_id_fkey FOREIGN KEY (victimacolectiva_id) REFERENCES public.sivel2_gen_victimacolectiva(id);
;;
ALTER TABLE ONLY public.sivel2_gen_sectorsocial_victimacolectiva
    ADD CONSTRAINT sectorsocial_victimacolectiva_id_sectorsocial_fkey FOREIGN KEY (sectorsocial_id) REFERENCES public.sivel2_gen_sectorsocial(id);
;;
ALTER TABLE ONLY public.sivel2_gen_sectorsocial_victimacolectiva
    ADD CONSTRAINT sectorsocial_victimacolectiva_victimacolectiva_id_fkey FOREIGN KEY (victimacolectiva_id) REFERENCES public.sivel2_gen_victimacolectiva(id);
;;
ALTER TABLE ONLY public.sivel2_gen_anexo_caso
    ADD CONSTRAINT sivel2_gen_anexo_caso_fotra_id_fkey FOREIGN KEY (fotra_id) REFERENCES public.sivel2_gen_fotra(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_fotra
    ADD CONSTRAINT sivel2_gen_caso_fotra_anexo_caso_id_fkey FOREIGN KEY (anexo_caso_id) REFERENCES public.sivel2_gen_anexo_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_fuenteprensa
    ADD CONSTRAINT sivel2_gen_caso_fuenteprensa_anexo_caso_id_fkey FOREIGN KEY (anexo_caso_id) REFERENCES public.sivel2_gen_anexo_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_fuenteprensa
    ADD CONSTRAINT sivel2_gen_caso_fuenteprensa_id_caso_fkey FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_caso_ubicacionpre
    ADD CONSTRAINT sivel2_gen_caso_ubicacionpre_caso_id_fkey FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_categoria
    ADD CONSTRAINT sivel2_gen_categoria_supracategoria_id_fkey FOREIGN KEY (supracategoria_id) REFERENCES public.sivel2_gen_supracategoria(id);
;;
ALTER TABLE ONLY public.sivel2_gen_supracategoria
    ADD CONSTRAINT supracategoria_id_tipo_violencia_fkey FOREIGN KEY (tviolencia_id) REFERENCES public.sivel2_gen_tviolencia(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victimacolectiva
    ADD CONSTRAINT victima_colectiva_id_caso_fkey FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victimacolectiva
    ADD CONSTRAINT victima_colectiva_id_organizacion_armada_fkey FOREIGN KEY (organizacionarmada) REFERENCES public.sivel2_gen_presponsable(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT victima_id_caso_fkey FOREIGN KEY (caso_id) REFERENCES public.sivel2_gen_caso(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT victima_id_filiacion_fkey FOREIGN KEY (filiacion_id) REFERENCES public.sivel2_gen_filiacion(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT victima_id_iglesia_fkey FOREIGN KEY (iglesia_id) REFERENCES public.sivel2_gen_iglesia(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT victima_id_organizacion_armada_fkey FOREIGN KEY (organizacionarmada) REFERENCES public.sivel2_gen_presponsable(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT victima_id_organizacion_fkey FOREIGN KEY (organizacion_id) REFERENCES public.sivel2_gen_organizacion(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT victima_id_profesion_fkey FOREIGN KEY (profesion_id) REFERENCES public.sivel2_gen_profesion(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT victima_id_rango_edad_fkey FOREIGN KEY (rangoedad_id) REFERENCES public.sivel2_gen_rangoedad(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT victima_id_sector_social_fkey FOREIGN KEY (sectorsocial_id) REFERENCES public.sivel2_gen_sectorsocial(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victima
    ADD CONSTRAINT victima_id_vinculo_estado_fkey FOREIGN KEY (vinculoestado_id) REFERENCES public.sivel2_gen_vinculoestado(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victimacolectiva_vinculoestado
    ADD CONSTRAINT victimacolectiva_vinculoestado_id_vinculoestado_fkey FOREIGN KEY (vinculoestado_id) REFERENCES public.sivel2_gen_vinculoestado(id);
;;
ALTER TABLE ONLY public.sivel2_gen_victimacolectiva_vinculoestado
    ADD CONSTRAINT victimacolectiva_vinculoestado_victimacolectiva_id_fkey FOREIGN KEY (victimacolectiva_id) REFERENCES public.sivel2_gen_victimacolectiva(id);
;;
CREATE INDEX caso_fecha_idx ON public.sivel2_gen_caso USING btree (fecha);
;;
CREATE INDEX caso_fecha_idx1 ON public.sivel2_gen_caso USING btree (fecha);
;;
CREATE INDEX index_sivel2_gen_caso_solicitud_on_caso_id ON public.sivel2_gen_caso_solicitud USING btree (caso_id);
;;
CREATE INDEX index_sivel2_gen_caso_solicitud_on_solicitud_id ON public.sivel2_gen_caso_solicitud USING btree (solicitud_id);
;;
CREATE INDEX index_sivel2_gen_otraorga_victima_on_organizacion_id ON public.sivel2_gen_otraorga_victima USING btree (organizacion_id);
;;
CREATE INDEX index_sivel2_gen_otraorga_victima_on_victima_id ON public.sivel2_gen_otraorga_victima USING btree (victima_id);
;;
CREATE INDEX index_sivel2_gen_profesion_victima_on_profesion_id ON public.sivel2_gen_profesion_victima USING btree (profesion_id);
;;
CREATE INDEX index_sivel2_gen_profesion_victima_on_victima_id ON public.sivel2_gen_profesion_victima USING btree (victima_id);
;;
CREATE INDEX index_sivel2_gen_sectorsocialsec_victima_on_sectorsocial_id ON public.sivel2_gen_sectorsocialsec_victima USING btree (sectorsocial_id);
;;
CREATE INDEX index_sivel2_gen_sectorsocialsec_victima_on_victima_id ON public.sivel2_gen_sectorsocialsec_victima USING btree (victima_id);
;;
CREATE INDEX indice_sivel2_gen_acto_sobre_id_caso ON public.sivel2_gen_acto USING btree (caso_id);
;;
CREATE INDEX indice_sivel2_gen_acto_sobre_id_categoria ON public.sivel2_gen_acto USING btree (categoria_id);
;;
CREATE INDEX indice_sivel2_gen_acto_sobre_id_persona ON public.sivel2_gen_acto USING btree (persona_id);
;;
CREATE INDEX indice_sivel2_gen_acto_sobre_id_presponsable ON public.sivel2_gen_acto USING btree (presponsable_id);
;;
CREATE INDEX indice_sivel2_gen_caso_presponsable_sobre_id_caso ON public.sivel2_gen_caso_presponsable USING btree (caso_id);
;;
CREATE INDEX indice_sivel2_gen_caso_presponsable_sobre_id_presponsable ON public.sivel2_gen_caso_presponsable USING btree (presponsable_id);
;;
CREATE INDEX indice_sivel2_gen_caso_presponsable_sobre_ids_caso_presp ON public.sivel2_gen_caso_presponsable USING btree (caso_id, presponsable_id);
;;
CREATE INDEX indice_sivel2_gen_caso_sobre_fecha ON public.sivel2_gen_caso USING btree (fecha);
;;
CREATE INDEX indice_sivel2_gen_caso_sobre_ubicacion_id ON public.sivel2_gen_caso USING btree (ubicacion_id);
;;
CREATE INDEX indice_sivel2_gen_categoria_sobre_supracategoria_id ON public.sivel2_gen_categoria USING btree (supracategoria_id);
;;
CREATE INDEX sivel2_gen_caso_anio_mes ON public.sivel2_gen_caso USING btree (((((date_part('year'::text, (fecha)::timestamp without time zone))::text || '-'::text) || lpad((date_part('month'::text, (fecha)::timestamp without time zone))::text, 2, '0'::text))));
;;
CREATE INDEX sivel2_gen_obs_fildep_d_idx ON public.sivel2_gen_observador_filtrodepartamento USING btree (departamento_id);
;;
CREATE INDEX sivel2_gen_obs_fildep_u_idx ON public.sivel2_gen_observador_filtrodepartamento USING btree (usuario_id);
;;
CREATE INDEX sivel2_gen_victima_id_caso ON public.sivel2_gen_victima USING btree (caso_id);
;;
CREATE INDEX sivel2_gen_victima_id_filiacion ON public.sivel2_gen_victima USING btree (filiacion_id);
;;
CREATE INDEX sivel2_gen_victima_id_iglesia ON public.sivel2_gen_victima USING btree (iglesia_id);
;;
CREATE INDEX sivel2_gen_victima_id_organizacion ON public.sivel2_gen_victima USING btree (organizacion_id);
;;
CREATE INDEX sivel2_gen_victima_id_persona ON public.sivel2_gen_victima USING btree (persona_id);
;;
CREATE INDEX sivel2_gen_victima_id_profesion ON public.sivel2_gen_victima USING btree (profesion_id);
;;
CREATE INDEX sivel2_gen_victima_id_rangoedad ON public.sivel2_gen_victima USING btree (rangoedad_id);
;;
CREATE INDEX sivel2_gen_victima_id_rangoedad_ind ON public.sivel2_gen_victima USING btree (rangoedad_id);
;;
CREATE INDEX sivel2_gen_victima_id_sectorsocial ON public.sivel2_gen_victima USING btree (sectorsocial_id);
;;
CREATE INDEX sivel2_gen_victima_id_vinculoestado ON public.sivel2_gen_victima USING btree (vinculoestado_id);
;;
CREATE INDEX sivel2_gen_victima_orientacionsexual ON public.sivel2_gen_victima USING btree (orientacionsexual);
`

export async function up(db: Kysely<any>): Promise<void> {
  const existente = await sql<{ existe: boolean }>`
    SELECT to_regclass('public.sivel2_gen_caso') IS NOT NULL AS existe
  `.execute(db)
  if (existente.rows[0]?.existe) return

  for (const sentencia of DDL.split(';').map((s) => s.trim()).filter(Boolean)) {
    await sql.raw(sentencia).execute(db)
  }
}

export async function down(db: Kysely<any>): Promise<void> {
  for (const tabla of TABLAS_ABAJO) {
    await sql.raw(`DROP TABLE IF EXISTS public.${tabla} CASCADE`).execute(db)
  }
}

/** Orden inverso aproximado; CASCADE resuelve las dependencias internas. */
const TABLAS_ABAJO = [
  'sivel2_gen_vinculoestado',
  'sivel2_gen_victimacolectiva_vinculoestado',
  'sivel2_gen_victimacolectiva',
  'sivel2_gen_tviolencia',
  'sivel2_gen_sectorsocial_victimacolectiva',
  'sivel2_gen_sectorsocial',
  'sivel2_gen_resagresion',
  'sivel2_gen_region',
  'sivel2_gen_rangoedad_victimacolectiva',
  'sivel2_gen_rangoedad',
  'sivel2_gen_profesion_victimacolectiva',
  'sivel2_gen_profesion_victima',
  'sivel2_gen_profesion',
  'sivel2_gen_pconsolidado',
  'sivel2_gen_otraorga_victima',
  'sivel2_gen_organizacion_victimacolectiva',
  'sivel2_gen_organizacion',
  'sivel2_gen_observador_filtrodepartamento',
  'sivel2_gen_municipio_region',
  'sivel2_gen_maternidad',
  'sivel2_gen_intervalo',
  'sivel2_gen_iglesia',
  'sivel2_gen_frontera',
  'sivel2_gen_fotra',
  'sivel2_gen_filiacion_victimacolectiva',
  'sivel2_gen_filiacion',
  'sivel2_gen_etnia_victimacolectiva',
  'sivel2_gen_estadocivil',
  'sivel2_gen_escolaridad',
  'sivel2_gen_departamento_region',
  'sivel2_gen_contextovictima_victima',
  'sivel2_gen_contextovictima',
  'sivel2_gen_contexto',
  'sivel2_gen_sectorsocialsec_victima',
  'sivel2_gen_presponsable',
  'sivel2_gen_combatiente',
  'sivel2_gen_caso_usuario',
  'sivel2_gen_caso_ubicacionpre',
  'sivel2_gen_caso_solicitud',
  'sivel2_gen_caso_respuestafor',
  'sivel2_gen_caso_region',
  'sivel2_gen_caso_fuenteprensa',
  'sivel2_gen_caso_frontera',
  'sivel2_gen_caso_fotra',
  'sivel2_gen_caso_etiqueta',
  'sivel2_gen_caso_contexto',
  'sivel2_gen_antecedente_victimacolectiva',
  'sivel2_gen_antecedente_victima',
  'sivel2_gen_antecedente_combatiente',
  'sivel2_gen_antecedente_caso',
  'sivel2_gen_antecedente',
  'sivel2_gen_anexo_caso',
  'sivel2_gen_actividadoficio',
  'sivel2_gen_caso_presponsable',
  'sivel2_gen_caso_categoria_presponsable',
  'sivel2_gen_actocolectivo',
  'sivel2_gen_supracategoria',
  'sivel2_gen_categoria',
  'sivel2_gen_acto',
  'sivel2_gen_victima',
  'sivel2_gen_caso',
]
