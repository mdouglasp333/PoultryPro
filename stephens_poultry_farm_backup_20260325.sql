--
-- PostgreSQL database dump
--

\restrict pLEnfQlINhFX3BuaA4iw0YqgpeTpWF5uJDJrek0Dt4my7C5IHq7qZAsrwYHFVag

-- Dumped from database version 16.10
-- Dumped by pg_dump version 16.10

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

ALTER TABLE IF EXISTS ONLY public.vaccinations DROP CONSTRAINT IF EXISTS vaccinations_flock_id_fkey;
ALTER TABLE IF EXISTS ONLY public.users DROP CONSTRAINT IF EXISTS users_farm_id_fkey;
ALTER TABLE IF EXISTS ONLY public.flocks DROP CONSTRAINT IF EXISTS flocks_farm_id_fkey;
ALTER TABLE IF EXISTS ONLY public.feed_ingredients DROP CONSTRAINT IF EXISTS feed_ingredients_flock_id_fkey;
ALTER TABLE IF EXISTS ONLY public.expenses DROP CONSTRAINT IF EXISTS expenses_flock_id_fkey;
ALTER TABLE IF EXISTS ONLY public.egg_production DROP CONSTRAINT IF EXISTS egg_production_flock_id_fkey;
ALTER TABLE IF EXISTS ONLY public.daily_records DROP CONSTRAINT IF EXISTS daily_records_flock_id_fkey;
DROP INDEX IF EXISTS public.feed_ingredients_name_flock_unique;
DROP INDEX IF EXISTS public.egg_production_week_flock_unique;
DROP INDEX IF EXISTS public.daily_records_date_flock_unique;
DROP INDEX IF EXISTS public."IDX_session_expire";
ALTER TABLE IF EXISTS ONLY public.vaccinations DROP CONSTRAINT IF EXISTS vaccinations_pkey;
ALTER TABLE IF EXISTS ONLY public.users DROP CONSTRAINT IF EXISTS users_username_unique;
ALTER TABLE IF EXISTS ONLY public.users DROP CONSTRAINT IF EXISTS users_pkey;
ALTER TABLE IF EXISTS ONLY public.session DROP CONSTRAINT IF EXISTS session_pkey;
ALTER TABLE IF EXISTS ONLY public.flocks DROP CONSTRAINT IF EXISTS flocks_pkey;
ALTER TABLE IF EXISTS ONLY public.flock DROP CONSTRAINT IF EXISTS flock_pkey;
ALTER TABLE IF EXISTS ONLY public.feed_ingredients DROP CONSTRAINT IF EXISTS feed_ingredients_pkey;
ALTER TABLE IF EXISTS ONLY public.farms DROP CONSTRAINT IF EXISTS farms_slug_key;
ALTER TABLE IF EXISTS ONLY public.farms DROP CONSTRAINT IF EXISTS farms_pkey;
ALTER TABLE IF EXISTS ONLY public.expenses DROP CONSTRAINT IF EXISTS expenses_pkey;
ALTER TABLE IF EXISTS ONLY public.egg_production DROP CONSTRAINT IF EXISTS egg_production_pkey;
ALTER TABLE IF EXISTS ONLY public.daily_records DROP CONSTRAINT IF EXISTS daily_records_pkey;
ALTER TABLE IF EXISTS public.vaccinations ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.users ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.flocks ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.flock ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.feed_ingredients ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.farms ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.expenses ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.egg_production ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.daily_records ALTER COLUMN id DROP DEFAULT;
DROP SEQUENCE IF EXISTS public.vaccinations_id_seq;
DROP TABLE IF EXISTS public.vaccinations;
DROP SEQUENCE IF EXISTS public.users_id_seq;
DROP TABLE IF EXISTS public.users;
DROP TABLE IF EXISTS public.session;
DROP SEQUENCE IF EXISTS public.flocks_id_seq;
DROP TABLE IF EXISTS public.flocks;
DROP SEQUENCE IF EXISTS public.flock_id_seq;
DROP TABLE IF EXISTS public.flock;
DROP SEQUENCE IF EXISTS public.feed_ingredients_id_seq;
DROP TABLE IF EXISTS public.feed_ingredients;
DROP SEQUENCE IF EXISTS public.farms_id_seq;
DROP TABLE IF EXISTS public.farms;
DROP SEQUENCE IF EXISTS public.expenses_id_seq;
DROP TABLE IF EXISTS public.expenses;
DROP SEQUENCE IF EXISTS public.egg_production_id_seq;
DROP TABLE IF EXISTS public.egg_production;
DROP SEQUENCE IF EXISTS public.daily_records_id_seq;
DROP TABLE IF EXISTS public.daily_records;
DROP TYPE IF EXISTS public.user_role;
--
-- Name: user_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.user_role AS ENUM (
    'superadmin',
    'admin',
    'manager',
    'user'
);


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: daily_records; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.daily_records (
    id integer NOT NULL,
    date date NOT NULL,
    feed_consumed_kg real DEFAULT 0,
    eggs_collected real DEFAULT 0,
    eggs_sold real DEFAULT 0,
    egg_revenue_ugx real DEFAULT 0,
    birds_culled_sold real DEFAULT 0,
    cull_revenue_ugx real DEFAULT 0,
    dead_birds_today real DEFAULT 0,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    feed_cost_ugx real,
    snapshot_egg_price_per_egg real,
    snapshot_cull_price_per_bird real,
    snapshot_feed_cost_per_kg real,
    poo_revenue_ugx real DEFAULT 0,
    flock_id integer
);


--
-- Name: daily_records_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.daily_records_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: daily_records_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.daily_records_id_seq OWNED BY public.daily_records.id;


--
-- Name: egg_production; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.egg_production (
    id integer NOT NULL,
    week integer NOT NULL,
    production_pct real DEFAULT 0 NOT NULL,
    actual_eggs real DEFAULT 0,
    flock_id integer
);


--
-- Name: egg_production_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.egg_production_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: egg_production_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.egg_production_id_seq OWNED BY public.egg_production.id;


--
-- Name: expenses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.expenses (
    id integer NOT NULL,
    date date NOT NULL,
    category text NOT NULL,
    amount_ugx real NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    flock_id integer
);


--
-- Name: expenses_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.expenses_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: expenses_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.expenses_id_seq OWNED BY public.expenses.id;


--
-- Name: farms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.farms (
    id integer NOT NULL,
    name text NOT NULL,
    slug text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: farms_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.farms_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: farms_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.farms_id_seq OWNED BY public.farms.id;


--
-- Name: feed_ingredients; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.feed_ingredients (
    id integer NOT NULL,
    name text NOT NULL,
    price_per_kg_ugx real NOT NULL,
    pre_starter real DEFAULT 0,
    starter real DEFAULT 0,
    grower real DEFAULT 0,
    developer real DEFAULT 0,
    pre_layer real DEFAULT 0,
    pre_peak real DEFAULT 0,
    layer1 real DEFAULT 0,
    layer2 real DEFAULT 0,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    flock_id integer
);


--
-- Name: feed_ingredients_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.feed_ingredients_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: feed_ingredients_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.feed_ingredients_id_seq OWNED BY public.feed_ingredients.id;


--
-- Name: flock; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.flock (
    id integer NOT NULL,
    farm_name text DEFAULT 'Stephens Poultry Farm'::text NOT NULL,
    number_of_birds integer DEFAULT 204 NOT NULL,
    start_date date NOT NULL,
    profit_margin_pct real DEFAULT 0.3 NOT NULL,
    avg_market_egg_price_tray real DEFAULT 12000 NOT NULL,
    expected_sale_price_spent_hen real DEFAULT 12000 NOT NULL,
    end_of_cycle_week integer DEFAULT 80 NOT NULL,
    floor_space_sqm real DEFAULT 18.36,
    feeders integer DEFAULT 5,
    drinkers integer DEFAULT 3,
    nest_boxes integer DEFAULT 41
);


--
-- Name: flock_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.flock_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: flock_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.flock_id_seq OWNED BY public.flock.id;


--
-- Name: flocks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.flocks (
    id integer NOT NULL,
    farm_id integer NOT NULL,
    name text DEFAULT 'Flock A'::text NOT NULL,
    number_of_birds integer DEFAULT 204 NOT NULL,
    start_date date DEFAULT CURRENT_DATE NOT NULL,
    profit_margin_pct real DEFAULT 0.3 NOT NULL,
    avg_market_egg_price_tray real DEFAULT 12000 NOT NULL,
    expected_sale_price_spent_hen real DEFAULT 12000 NOT NULL,
    end_of_cycle_week integer DEFAULT 80 NOT NULL,
    floor_space_sqm real DEFAULT 18.36,
    feeders integer DEFAULT 5,
    drinkers integer DEFAULT 3,
    nest_boxes integer DEFAULT 41,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: flocks_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.flocks_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: flocks_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.flocks_id_seq OWNED BY public.flocks.id;


--
-- Name: session; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.session (
    sid character varying NOT NULL,
    sess json NOT NULL,
    expire timestamp(6) without time zone NOT NULL
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id integer NOT NULL,
    username text NOT NULL,
    password_hash text NOT NULL,
    role public.user_role DEFAULT 'user'::public.user_role NOT NULL,
    display_name text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    farm_id integer
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: vaccinations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vaccinations (
    id integer NOT NULL,
    day_offset integer NOT NULL,
    age_label text NOT NULL,
    vaccine text NOT NULL,
    method text NOT NULL,
    done boolean DEFAULT false NOT NULL,
    notes text,
    flock_id integer
);


--
-- Name: vaccinations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.vaccinations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: vaccinations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.vaccinations_id_seq OWNED BY public.vaccinations.id;


--
-- Name: daily_records id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_records ALTER COLUMN id SET DEFAULT nextval('public.daily_records_id_seq'::regclass);


--
-- Name: egg_production id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.egg_production ALTER COLUMN id SET DEFAULT nextval('public.egg_production_id_seq'::regclass);


--
-- Name: expenses id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expenses ALTER COLUMN id SET DEFAULT nextval('public.expenses_id_seq'::regclass);


--
-- Name: farms id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.farms ALTER COLUMN id SET DEFAULT nextval('public.farms_id_seq'::regclass);


--
-- Name: feed_ingredients id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.feed_ingredients ALTER COLUMN id SET DEFAULT nextval('public.feed_ingredients_id_seq'::regclass);


--
-- Name: flock id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flock ALTER COLUMN id SET DEFAULT nextval('public.flock_id_seq'::regclass);


--
-- Name: flocks id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flocks ALTER COLUMN id SET DEFAULT nextval('public.flocks_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: vaccinations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vaccinations ALTER COLUMN id SET DEFAULT nextval('public.vaccinations_id_seq'::regclass);


--
-- Data for Name: daily_records; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.daily_records (id, date, feed_consumed_kg, eggs_collected, eggs_sold, egg_revenue_ugx, birds_culled_sold, cull_revenue_ugx, dead_birds_today, notes, created_at, updated_at, feed_cost_ugx, snapshot_egg_price_per_egg, snapshot_cull_price_per_bird, snapshot_feed_cost_per_kg, poo_revenue_ugx, flock_id) FROM stdin;
55	2026-03-09	6.5	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	13665.909	400	12000	2102.4475	0	1
56	2026-03-10	6.5	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	13665.909	400	12000	2102.4475	0	1
57	2026-03-11	6.5	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	13665.909	400	12000	2102.4475	0	1
58	2026-03-12	7.5	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	15768.356	400	12000	2102.4475	0	1
42	2026-02-24	4	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	8409.79	400	12000	2102.4475	0	1
30	2026-02-12	0	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	\N	400	12000	3680	0	1
31	2026-02-13	2.2	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	8096	400	12000	3680	0	1
32	2026-02-14	2.2	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	8096	400	12000	3680	0	1
33	2026-02-15	2.2	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	8096	400	12000	3680	0	1
34	2026-02-16	2.2	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	8096	400	12000	3680	0	1
35	2026-02-17	2.2	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	8096	400	12000	3680	0	1
36	2026-02-18	2.2	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	8096	400	12000	3680	0	1
37	2026-02-19	2.2	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	4625.385	400	12000	2102.4475	0	1
38	2026-02-20	4	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	8409.79	400	12000	2102.4475	0	1
39	2026-02-21	4	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	8409.79	400	12000	2102.4475	0	1
40	2026-02-22	4	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	8409.79	400	12000	2102.4475	0	1
41	2026-02-23	4	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	8409.79	400	12000	2102.4475	0	1
43	2026-02-25	4	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	8409.79	400	12000	2102.4475	0	1
44	2026-02-26	5.5	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	11563.462	400	12000	2102.4475	0	1
45	2026-02-27	5.5	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	11563.462	400	12000	2102.4475	0	1
46	2026-02-28	5.5	0	0	0	0	0	1	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	11563.462	400	12000	2102.4475	0	1
47	2026-03-01	5.5	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	11563.462	400	12000	2102.4475	0	1
48	2026-03-02	5.5	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	11563.462	400	12000	2102.4475	0	1
49	2026-03-03	5.5	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	11563.462	400	12000	2102.4475	0	1
50	2026-03-04	5.5	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	11563.462	400	12000	2102.4475	0	1
51	2026-03-05	6	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	12614.686	400	12000	2102.4475	0	1
52	2026-03-06	6	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	12614.686	400	12000	2102.4475	0	1
53	2026-03-07	6	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	12614.686	400	12000	2102.4475	0	1
59	2026-03-13	7.5	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	15768.356	400	12000	2102.4475	0	1
60	2026-03-14	8	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	16819.58	400	12000	2102.4475	0	1
61	2026-03-15	8	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	16819.58	400	12000	2102.4475	0	1
62	2026-03-16	8	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	16819.58	400	12000	2102.4475	0	1
63	2026-03-17	8	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	16819.58	400	12000	2102.4475	0	1
64	2026-03-18	8	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	16819.58	400	12000	2102.4475	0	1
65	2026-03-19	9	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	18922.027	400	12000	2102.4475	0	1
66	2026-03-20	9	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	18922.027	400	12000	2102.4475	0	1
67	2026-03-21	9	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	18922.027	400	12000	2102.4475	0	1
68	2026-03-22	9	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	18922.027	400	12000	2102.4475	0	1
69	2026-03-23	9	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	18922.027	400	12000	2102.4475	0	1
70	2026-03-24	9	0	0	0	0	0	0		2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	18922.027	400	12000	\N	0	1
54	2026-03-08	6.5	0	0	0	0	0	0	\N	2026-03-24 10:11:12.891574+00	2026-03-24 18:26:03.701+00	13665.909	400	12000	2102.4475	0	1
\.


--
-- Data for Name: egg_production; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.egg_production (id, week, production_pct, actual_eggs, flock_id) FROM stdin;
\.


--
-- Data for Name: expenses; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.expenses (id, date, category, amount_ugx, notes, created_at, flock_id) FROM stdin;
36	2026-01-26	Disinfectants	16000	\N	2026-03-24 10:41:30.031571+00	1
37	2026-01-26	Vitamins	8000	\N	2026-03-24 10:41:30.031571+00	1
38	2026-01-26	Other	1000	Syringe	2026-03-24 10:41:30.031571+00	1
39	2026-01-26	Other	18000	Feeders	2026-03-24 10:41:30.031571+00	1
40	2026-01-26	Other	10000	Drinkers	2026-03-24 10:41:30.031571+00	1
41	2026-01-26	Other	180000	Weighing scales	2026-03-24 10:41:30.031571+00	1
42	2026-01-26	Galdus Layer	92000	\N	2026-03-24 10:41:30.031571+00	1
43	2026-01-26	KBC 30/35	193000	\N	2026-03-24 10:41:30.031571+00	1
44	2026-01-26	Transport	50000	\N	2026-03-24 10:41:30.031571+00	1
45	2026-02-02	Maize Bran	85000	\N	2026-03-24 10:41:30.031571+00	1
46	2026-02-02	Other	15000	Brooder pot	2026-03-24 10:41:30.031571+00	1
47	2026-02-04	Maize Broken	240000	\N	2026-03-24 10:41:30.031571+00	1
48	2026-02-07	Other	70000	Charcoal	2026-03-24 10:41:30.031571+00	1
49	2026-02-11	Maize Broken	120000	\N	2026-03-24 10:41:30.031571+00	1
50	2026-02-12	Other	25000	Plastic trays	2026-03-24 10:41:30.031571+00	1
52	2026-02-13	Other	5000	Drinkers	2026-03-24 10:41:30.031571+00	1
53	2026-02-17	Transport	20000	\N	2026-03-24 10:41:30.031571+00	1
54	2026-02-13	Other	900000	Chicks	2026-03-24 10:41:30.031571+00	1
55	2026-02-16	Vitamins	5000	\N	2026-03-24 10:41:30.031571+00	1
56	2026-02-16	Disinfectants	5000	\N	2026-03-24 10:41:30.031571+00	1
58	2026-02-16	Other	10000	Anti-cocci	2026-03-24 10:41:30.031571+00	1
59	2026-02-16	Other	15000	Maize milling	2026-03-24 10:41:30.031571+00	1
60	2026-02-17	Other	73000	Brooder set up	2026-03-24 10:41:30.031571+00	1
61	2026-02-18	Maize Broken	123000	\N	2026-03-24 10:41:30.031571+00	1
62	2026-02-19	Maize Broken	35000	\N	2026-03-24 10:41:30.031571+00	1
63	2026-02-20	Other	70000	Charcoal	2026-03-24 10:41:30.031571+00	1
64	2026-02-23	Vaccinations	21500	\N	2026-03-24 10:41:30.031571+00	1
65	2026-02-21	Labor	100000	\N	2026-03-24 10:41:30.031571+00	1
66	2026-02-24	Labor	210000	\N	2026-03-24 10:41:30.031571+00	1
67	2026-02-28	Maize Broken	257400	\N	2026-03-24 10:41:30.031571+00	1
68	2026-03-04	KBC 30/35	480000	\N	2026-03-24 10:41:30.031571+00	1
70	2026-03-07	Other	15000	Maize milling	2026-03-24 10:41:30.031571+00	1
71	2026-03-07	Vaccinations	20000	\N	2026-03-24 10:41:30.031571+00	1
72	2026-03-14	Other	16000	Anti-cocci	2026-03-24 10:41:30.031571+00	1
73	2026-03-14	Other	72000	Feeders	2026-03-24 10:41:30.031571+00	1
51	2026-02-13	Transport	60000		2026-03-24 10:41:30.031571+00	1
69	2026-03-04	Other	70000	Charcoal	2026-03-24 10:41:30.031571+00	1
74	2026-03-23	Vaccinations	21000		2026-03-24 10:41:30.031571+00	1
75	2026-03-24	Labor	350000		2026-03-24 13:20:38.465429+00	1
57	2026-02-16	Dewormers	5000	Dewormers	2026-03-24 10:41:30.031571+00	1
\.


--
-- Data for Name: farms; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.farms (id, name, slug, created_at) FROM stdin;
1	Stephens Poultry Farm	stephens-poultry-farm	2026-03-24 18:26:03.655692+00
\.


--
-- Data for Name: feed_ingredients; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.feed_ingredients (id, name, price_per_kg_ugx, pre_starter, starter, grower, developer, pre_layer, pre_peak, layer1, layer2, updated_at, flock_id) FROM stdin;
1	Galdus Layer	3680	11	0	0	0	0	0	0	0	2026-03-24 18:26:03.716+00	1
2	KBC 30/35	3900	0	50	50	0	0	0	0	0	2026-03-24 18:26:03.716+00	1
3	KLC 5	4260	0	0	0	50	50	50	50	50	2026-03-24 18:26:03.716+00	1
4	Broken Maize	1200	0	76	87	260	50	50	40	30	2026-03-24 18:26:03.716+00	1
5	Maize Bran	850	0	17	30	110	180	100	70	60	2026-03-24 18:26:03.716+00	1
6	Soya Cake	2900	0	0	0	180	100	70	60	60	2026-03-24 18:26:03.716+00	1
7	Sun Flower	1400	0	0	0	100	70	60	50	50	2026-03-24 18:26:03.716+00	1
8	Limestone/Shells	600	0	0	0	60	80	110	120	117	2026-03-24 18:26:03.716+00	1
\.


--
-- Data for Name: flock; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.flock (id, farm_name, number_of_birds, start_date, profit_margin_pct, avg_market_egg_price_tray, expected_sale_price_spent_hen, end_of_cycle_week, floor_space_sqm, feeders, drinkers, nest_boxes) FROM stdin;
1	Stephens Poultry Farm	204	2026-02-12	0.3	12000	12000	80	18.4	5	3	41
\.


--
-- Data for Name: flocks; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.flocks (id, farm_id, name, number_of_birds, start_date, profit_margin_pct, avg_market_egg_price_tray, expected_sale_price_spent_hen, end_of_cycle_week, floor_space_sqm, feeders, drinkers, nest_boxes, is_active, created_at) FROM stdin;
1	1	Flock A	204	2026-02-12	0.3	12000	12000	80	18.4	5	3	41	t	2026-03-24 18:26:03.69327+00
\.


--
-- Data for Name: session; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.session (sid, sess, expire) FROM stdin;
W1YXzm6ogrIhDakNDe96Z9tzhcGh411F	{"cookie":{"originalMaxAge":604800000,"expires":"2026-03-31T14:09:33.269Z","secure":false,"httpOnly":true,"path":"/","sameSite":"lax"},"userId":1}	2026-03-31 14:09:34
7gqPdyOzKDfLe-csfqT1VtvDw7iVuKMu	{"cookie":{"originalMaxAge":604799999,"expires":"2026-03-31T14:28:42.229Z","secure":false,"httpOnly":true,"path":"/","sameSite":"lax"},"userId":2}	2026-03-31 14:30:11
uMm88Ke0jXQJff6_ufeb11vuIPBvu8K_	{"cookie":{"originalMaxAge":604800000,"expires":"2026-04-01T06:58:55.209Z","secure":false,"httpOnly":true,"path":"/","sameSite":"lax"},"userId":1,"activeFlockId":1}	2026-04-01 09:37:48
ov159KCaeWlOe_aXSskWb7F_M4v7Wpln	{"cookie":{"originalMaxAge":604800000,"expires":"2026-03-31T14:20:20.777Z","secure":false,"httpOnly":true,"path":"/","sameSite":"lax"},"userId":1}	2026-03-31 14:20:21
ZU7YwLZAb-RrLZjyU-Prag0EmgBHWlvi	{"cookie":{"originalMaxAge":604800000,"expires":"2026-03-31T14:21:46.663Z","secure":false,"httpOnly":true,"path":"/","sameSite":"lax"},"userId":2}	2026-03-31 14:22:19
6PmcpyEKtGAupvIZCrfkbISLmvU_-J6i	{"cookie":{"originalMaxAge":604800000,"expires":"2026-03-31T14:26:16.419Z","secure":false,"httpOnly":true,"path":"/","sameSite":"lax"},"userId":2}	2026-03-31 14:27:34
INLuYeJEz2okYqrabRfJQeS4ytxzKFPf	{"cookie":{"originalMaxAge":604800000,"expires":"2026-03-31T18:40:23.263Z","secure":false,"httpOnly":true,"path":"/","sameSite":"lax"},"userId":1,"activeFlockId":1}	2026-04-01 05:13:59
UOq_rgEeJuDLam0QwX5JxNByxzTJd0DL	{"cookie":{"originalMaxAge":604800000,"expires":"2026-03-31T14:48:53.590Z","secure":false,"httpOnly":true,"path":"/","sameSite":"lax"},"userId":1}	2026-03-31 14:49:26
YPRrmkS0O68NAJevnaGWs675_o5NAmga	{"cookie":{"originalMaxAge":604800000,"expires":"2026-03-31T14:35:18.593Z","secure":false,"httpOnly":true,"path":"/","sameSite":"lax"},"userId":2}	2026-03-31 14:35:19
eOC6HzsIoXzcbZyYqkSlzpzSgbr5DYIO	{"cookie":{"originalMaxAge":604800000,"expires":"2026-03-31T17:41:51.764Z","secure":false,"httpOnly":true,"path":"/","sameSite":"lax"},"userId":1}	2026-03-31 17:41:53
t11Ak2SJ4gCmbCqxri90e78u3jRjii5w	{"cookie":{"originalMaxAge":604800000,"expires":"2026-03-31T18:34:03.744Z","secure":false,"httpOnly":true,"path":"/","sameSite":"lax"},"userId":1,"activeFlockId":1}	2026-03-31 18:34:42
_ETkZpLotLxBygjVJ9-zDnZpeltyRbEu	{"cookie":{"originalMaxAge":604800000,"expires":"2026-03-31T20:39:54.938Z","secure":false,"httpOnly":true,"path":"/","sameSite":"lax"},"userId":1,"activeFlockId":1}	2026-03-31 20:40:30
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.users (id, username, password_hash, role, display_name, created_at, updated_at, farm_id) FROM stdin;
2	testuser_role	$2b$12$po0yyEyjKeTgLHE5wZgfNO10WaL6oMmPd5Grzuw0k0gV/ImbCnbfu	user	Test Worker	2026-03-24 14:21:09.1677+00	2026-03-24 18:26:03.697+00	1
3	John Doe	$2b$12$ef9pTN55mH.nt.kh85fb.ue2To6BmngYHFaoBppJoSblVfwjV3eXS	manager	John Doe	2026-03-24 14:40:48.636644+00	2026-03-24 18:26:03.697+00	1
1	admin	$2b$12$neOtDiVaeBby2e4SzjftH.zfGDUZUckTTLkKhw7GhuM/fNt44QXxa	admin	Musiitwa	2026-03-24 14:08:35.016607+00	2026-03-24 18:26:03.697+00	1
\.


--
-- Data for Name: vaccinations; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.vaccinations (id, day_offset, age_label, vaccine, method, done, notes, flock_id) FROM stdin;
1	1	Day 1	Marek's Disease (MD), Newcastle Disease (NCD), Gumboro (IBD), Infectious Bronchitis (IB)	SC, SC, Coarse Spray, Coarse Spray	t	Administered at hatchery; Use RISMAVAC (HVT+RISPENS), INNOVAX ND-IBD, UNIVAX BD, MA5+CLONE 30 & IB 4-91	1
2	14	Week 2	Gumboro (IBD)	Drinking Water	t	Done at the farm; Use IBD Vaccine	1
3	28	Week 4	Newcastle + Infectious Bronchitis	Coarse Spray/Eye Drop Spray/Drinking Water	t	Done at the farm; Use MA5+ND CLONE 30 & IB 4-91	1
5	56	Week 8	Fowl Typhoid	Intramuscular Injection	f	Done at the farm; Use Inactivated Salmonella Vaccine (SE+ST+SG Strains)	1
6	63	Week 9	Newcastle + Infectious Bronchitis + Dewormers	Coarse Spray/Eye Drop Spray/Drinking Water	f	Done at the farm; Use MA5+ND CLONE 30 & IB 4-91	1
7	98	Week 14	Fowl Typhoid 2	Intramuscular Injection	f	Done at the farm; Use Inactivated Salmonella Vaccine (SE+ST+SG)	1
8	105	Week 15	Newcastle Disease, Infectious Bronchitis + Dewormers	Coarse Spray/Eye Drop Spray/Drinking Water Oral/Eye Drop	f	Done at the farm; Use ND CLONE 30+ MA5	1
4	42	Week 6	Fowl Pox	Wing Web	f	Done at the farm; Use Fowl Pox Vaccine	1
\.


--
-- Name: daily_records_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.daily_records_id_seq', 70, true);


--
-- Name: egg_production_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.egg_production_id_seq', 1, false);


--
-- Name: expenses_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.expenses_id_seq', 75, true);


--
-- Name: farms_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.farms_id_seq', 1, true);


--
-- Name: feed_ingredients_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.feed_ingredients_id_seq', 8, true);


--
-- Name: flock_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.flock_id_seq', 1, true);


--
-- Name: flocks_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.flocks_id_seq', 1, true);


--
-- Name: users_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.users_id_seq', 3, true);


--
-- Name: vaccinations_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.vaccinations_id_seq', 17, true);


--
-- Name: daily_records daily_records_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_records
    ADD CONSTRAINT daily_records_pkey PRIMARY KEY (id);


--
-- Name: egg_production egg_production_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.egg_production
    ADD CONSTRAINT egg_production_pkey PRIMARY KEY (id);


--
-- Name: expenses expenses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT expenses_pkey PRIMARY KEY (id);


--
-- Name: farms farms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.farms
    ADD CONSTRAINT farms_pkey PRIMARY KEY (id);


--
-- Name: farms farms_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.farms
    ADD CONSTRAINT farms_slug_key UNIQUE (slug);


--
-- Name: feed_ingredients feed_ingredients_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.feed_ingredients
    ADD CONSTRAINT feed_ingredients_pkey PRIMARY KEY (id);


--
-- Name: flock flock_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flock
    ADD CONSTRAINT flock_pkey PRIMARY KEY (id);


--
-- Name: flocks flocks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flocks
    ADD CONSTRAINT flocks_pkey PRIMARY KEY (id);


--
-- Name: session session_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session
    ADD CONSTRAINT session_pkey PRIMARY KEY (sid);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: users users_username_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_username_unique UNIQUE (username);


--
-- Name: vaccinations vaccinations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vaccinations
    ADD CONSTRAINT vaccinations_pkey PRIMARY KEY (id);


--
-- Name: IDX_session_expire; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_session_expire" ON public.session USING btree (expire);


--
-- Name: daily_records_date_flock_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX daily_records_date_flock_unique ON public.daily_records USING btree (date, flock_id) NULLS NOT DISTINCT;


--
-- Name: egg_production_week_flock_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX egg_production_week_flock_unique ON public.egg_production USING btree (week, flock_id) NULLS NOT DISTINCT;


--
-- Name: feed_ingredients_name_flock_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX feed_ingredients_name_flock_unique ON public.feed_ingredients USING btree (name, flock_id) NULLS NOT DISTINCT;


--
-- Name: daily_records daily_records_flock_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_records
    ADD CONSTRAINT daily_records_flock_id_fkey FOREIGN KEY (flock_id) REFERENCES public.flocks(id);


--
-- Name: egg_production egg_production_flock_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.egg_production
    ADD CONSTRAINT egg_production_flock_id_fkey FOREIGN KEY (flock_id) REFERENCES public.flocks(id);


--
-- Name: expenses expenses_flock_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT expenses_flock_id_fkey FOREIGN KEY (flock_id) REFERENCES public.flocks(id);


--
-- Name: feed_ingredients feed_ingredients_flock_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.feed_ingredients
    ADD CONSTRAINT feed_ingredients_flock_id_fkey FOREIGN KEY (flock_id) REFERENCES public.flocks(id);


--
-- Name: flocks flocks_farm_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flocks
    ADD CONSTRAINT flocks_farm_id_fkey FOREIGN KEY (farm_id) REFERENCES public.farms(id);


--
-- Name: users users_farm_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_farm_id_fkey FOREIGN KEY (farm_id) REFERENCES public.farms(id);


--
-- Name: vaccinations vaccinations_flock_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vaccinations
    ADD CONSTRAINT vaccinations_flock_id_fkey FOREIGN KEY (flock_id) REFERENCES public.flocks(id);


--
-- PostgreSQL database dump complete
--

\unrestrict pLEnfQlINhFX3BuaA4iw0YqgpeTpWF5uJDJrek0Dt4my7C5IHq7qZAsrwYHFVag

