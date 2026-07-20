--
-- PostgreSQL database dump
--

\restrict 4KJctE45NCLju3n3G5vN2mp8y6mY8JZDfR5wVFUl4LFzFMQAnINVXKdzVNNyr3s

-- Dumped from database version 16.13
-- Dumped by pg_dump version 16.13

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

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: alembic_version; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.alembic_version (
    version_num character varying(32) NOT NULL
);


ALTER TABLE public.alembic_version OWNER TO tovarishch;

--
-- Name: chat_messages; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.chat_messages (
    id integer NOT NULL,
    workspace_id integer NOT NULL,
    scope_type character varying(32) NOT NULL,
    scope_id integer NOT NULL,
    role character varying(16) NOT NULL,
    content text NOT NULL,
    created_at timestamp without time zone NOT NULL
);


ALTER TABLE public.chat_messages OWNER TO tovarishch;

--
-- Name: chat_messages_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.chat_messages_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.chat_messages_id_seq OWNER TO tovarishch;

--
-- Name: chat_messages_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.chat_messages_id_seq OWNED BY public.chat_messages.id;


--
-- Name: chat_usage_events; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.chat_usage_events (
    id integer NOT NULL,
    user_id integer NOT NULL,
    workspace_id integer NOT NULL,
    scope_type character varying(32) NOT NULL,
    scope_id integer,
    created_at timestamp without time zone NOT NULL
);


ALTER TABLE public.chat_usage_events OWNER TO tovarishch;

--
-- Name: chat_usage_events_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.chat_usage_events_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.chat_usage_events_id_seq OWNER TO tovarishch;

--
-- Name: chat_usage_events_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.chat_usage_events_id_seq OWNED BY public.chat_usage_events.id;


--
-- Name: companies; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.companies (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    owner_id integer NOT NULL,
    subscription_end_at timestamp without time zone,
    logo_url character varying(1024),
    description text,
    plan_id integer NOT NULL
);


ALTER TABLE public.companies OWNER TO tovarishch;

--
-- Name: companies_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.companies_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.companies_id_seq OWNER TO tovarishch;

--
-- Name: companies_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.companies_id_seq OWNED BY public.companies.id;


--
-- Name: company_members; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.company_members (
    id integer NOT NULL,
    company_id integer NOT NULL,
    user_id integer NOT NULL,
    role_id integer NOT NULL,
    joined_at timestamp without time zone NOT NULL
);


ALTER TABLE public.company_members OWNER TO tovarishch;

--
-- Name: company_members_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.company_members_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.company_members_id_seq OWNER TO tovarishch;

--
-- Name: company_members_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.company_members_id_seq OWNED BY public.company_members.id;


--
-- Name: company_settings; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.company_settings (
    id integer NOT NULL,
    company_id integer NOT NULL,
    setting_key character varying(128) NOT NULL,
    setting_value text
);


ALTER TABLE public.company_settings OWNER TO tovarishch;

--
-- Name: company_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.company_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.company_settings_id_seq OWNER TO tovarishch;

--
-- Name: company_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.company_settings_id_seq OWNED BY public.company_settings.id;


--
-- Name: document_assets; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.document_assets (
    id integer NOT NULL,
    document_id integer NOT NULL,
    storage_key character varying(512) NOT NULL,
    original_filename character varying(512) NOT NULL,
    content_type character varying(128) NOT NULL,
    size_bytes bigint NOT NULL,
    sha256 character varying(64),
    created_at timestamp without time zone NOT NULL
);


ALTER TABLE public.document_assets OWNER TO tovarishch;

--
-- Name: document_assets_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.document_assets_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.document_assets_id_seq OWNER TO tovarishch;

--
-- Name: document_assets_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.document_assets_id_seq OWNED BY public.document_assets.id;


--
-- Name: documents; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.documents (
    id integer NOT NULL,
    creator_id integer,
    workspace_id integer NOT NULL,
    title character varying(512) NOT NULL,
    raw_audio_url character varying(2048),
    status character varying(64) DEFAULT 'draft'::character varying NOT NULL,
    created_at timestamp without time zone NOT NULL,
    folder_id integer,
    report_type_id integer,
    updated_at timestamp without time zone NOT NULL,
    deleted_at timestamp without time zone
);


ALTER TABLE public.documents OWNER TO tovarishch;

--
-- Name: documents_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.documents_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.documents_id_seq OWNER TO tovarishch;

--
-- Name: documents_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.documents_id_seq OWNED BY public.documents.id;


--
-- Name: folders; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.folders (
    id integer NOT NULL,
    workspace_id integer NOT NULL,
    title character varying(255) NOT NULL,
    color_key character varying(32) DEFAULT 'blue'::character varying NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp without time zone NOT NULL
);


ALTER TABLE public.folders OWNER TO tovarishch;

--
-- Name: folders_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.folders_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.folders_id_seq OWNER TO tovarishch;

--
-- Name: folders_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.folders_id_seq OWNED BY public.folders.id;


--
-- Name: plan_limits; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.plan_limits (
    id integer NOT NULL,
    plan_id integer NOT NULL,
    limit_key character varying(128) NOT NULL,
    limit_value integer NOT NULL
);


ALTER TABLE public.plan_limits OWNER TO tovarishch;

--
-- Name: plan_limits_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.plan_limits_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.plan_limits_id_seq OWNER TO tovarishch;

--
-- Name: plan_limits_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.plan_limits_id_seq OWNED BY public.plan_limits.id;


--
-- Name: plans; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.plans (
    id integer NOT NULL,
    title character varying(255) NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    slug character varying(64) NOT NULL,
    price_rub_month integer DEFAULT 0 NOT NULL
);


ALTER TABLE public.plans OWNER TO tovarishch;

--
-- Name: plans_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.plans_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.plans_id_seq OWNER TO tovarishch;

--
-- Name: plans_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.plans_id_seq OWNED BY public.plans.id;


--
-- Name: registration_challenges; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.registration_challenges (
    id integer NOT NULL,
    email character varying(320) NOT NULL,
    code_hash character varying(255) NOT NULL,
    marketing_opt_in boolean DEFAULT false NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    verify_attempts integer DEFAULT 0 NOT NULL,
    last_sent_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.registration_challenges OWNER TO tovarishch;

--
-- Name: registration_challenges_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.registration_challenges_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.registration_challenges_id_seq OWNER TO tovarishch;

--
-- Name: registration_challenges_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.registration_challenges_id_seq OWNED BY public.registration_challenges.id;


--
-- Name: registration_consumed_jtis; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.registration_consumed_jtis (
    jti character varying(64) NOT NULL,
    consumed_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.registration_consumed_jtis OWNER TO tovarishch;

--
-- Name: report_types; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.report_types (
    id integer NOT NULL,
    slug character varying(64) NOT NULL,
    title character varying(255) NOT NULL,
    system_prompt text NOT NULL,
    template_options jsonb DEFAULT '{}'::jsonb NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    company_id integer
);


ALTER TABLE public.report_types OWNER TO tovarishch;

--
-- Name: report_types_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.report_types_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.report_types_id_seq OWNER TO tovarishch;

--
-- Name: report_types_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.report_types_id_seq OWNED BY public.report_types.id;


--
-- Name: reports; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.reports (
    id integer NOT NULL,
    document_id integer NOT NULL,
    report_type_id integer,
    status character varying(32) DEFAULT 'pending'::character varying NOT NULL,
    sections jsonb DEFAULT '{}'::jsonb NOT NULL,
    content_markdown text,
    error_message text,
    created_at timestamp without time zone NOT NULL,
    updated_at timestamp without time zone NOT NULL,
    selected_sections jsonb DEFAULT '[]'::jsonb NOT NULL
);


ALTER TABLE public.reports OWNER TO tovarishch;

--
-- Name: reports_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.reports_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.reports_id_seq OWNER TO tovarishch;

--
-- Name: reports_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.reports_id_seq OWNED BY public.reports.id;


--
-- Name: revoked_access_jtis; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.revoked_access_jtis (
    jti character varying(64) NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.revoked_access_jtis OWNER TO tovarishch;

--
-- Name: roles; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.roles (
    id integer NOT NULL,
    title character varying(64) NOT NULL
);


ALTER TABLE public.roles OWNER TO tovarishch;

--
-- Name: roles_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.roles_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.roles_id_seq OWNER TO tovarishch;

--
-- Name: roles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.roles_id_seq OWNED BY public.roles.id;


--
-- Name: transcriptions; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.transcriptions (
    id integer NOT NULL,
    document_id integer NOT NULL,
    asset_id integer,
    text text,
    language character varying(8),
    asr_elapsed double precision,
    asr_chunks integer,
    status character varying(32) DEFAULT 'pending'::character varying NOT NULL,
    error_message text,
    created_at timestamp without time zone NOT NULL,
    completed_at timestamp without time zone,
    duration_seconds integer
);


ALTER TABLE public.transcriptions OWNER TO tovarishch;

--
-- Name: transcriptions_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.transcriptions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.transcriptions_id_seq OWNER TO tovarishch;

--
-- Name: transcriptions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.transcriptions_id_seq OWNED BY public.transcriptions.id;


--
-- Name: user_sessions; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.user_sessions (
    id integer NOT NULL,
    user_id integer NOT NULL,
    refresh_token character varying NOT NULL,
    device_info character varying,
    ip_address character varying,
    is_active boolean,
    created_at timestamp without time zone NOT NULL,
    last_active timestamp without time zone NOT NULL
);


ALTER TABLE public.user_sessions OWNER TO tovarishch;

--
-- Name: user_sessions_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.user_sessions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.user_sessions_id_seq OWNER TO tovarishch;

--
-- Name: user_sessions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.user_sessions_id_seq OWNED BY public.user_sessions.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.users (
    id integer NOT NULL,
    email character varying NOT NULL,
    name character varying,
    surname character varying,
    status character varying(64) NOT NULL,
    password_hash character varying NOT NULL,
    avatar_url character varying NOT NULL,
    is_active boolean NOT NULL,
    plan_id integer DEFAULT 1 NOT NULL,
    marketing_opt_in boolean NOT NULL,
    terms_accepted_at timestamp with time zone
);


ALTER TABLE public.users OWNER TO tovarishch;

--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.users_id_seq OWNER TO tovarishch;

--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: workspace_members; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.workspace_members (
    workspace_id integer NOT NULL,
    user_id integer NOT NULL,
    role_id integer NOT NULL
);


ALTER TABLE public.workspace_members OWNER TO tovarishch;

--
-- Name: workspaces; Type: TABLE; Schema: public; Owner: tovarishch
--

CREATE TABLE public.workspaces (
    id integer NOT NULL,
    title character varying(255) NOT NULL,
    owner_id integer NOT NULL,
    slug character varying(128) NOT NULL,
    company_id integer NOT NULL,
    created_at timestamp without time zone NOT NULL,
    updated_at timestamp without time zone NOT NULL
);


ALTER TABLE public.workspaces OWNER TO tovarishch;

--
-- Name: workspaces_id_seq; Type: SEQUENCE; Schema: public; Owner: tovarishch
--

CREATE SEQUENCE public.workspaces_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.workspaces_id_seq OWNER TO tovarishch;

--
-- Name: workspaces_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tovarishch
--

ALTER SEQUENCE public.workspaces_id_seq OWNED BY public.workspaces.id;


--
-- Name: chat_messages id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.chat_messages ALTER COLUMN id SET DEFAULT nextval('public.chat_messages_id_seq'::regclass);


--
-- Name: chat_usage_events id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.chat_usage_events ALTER COLUMN id SET DEFAULT nextval('public.chat_usage_events_id_seq'::regclass);


--
-- Name: companies id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.companies ALTER COLUMN id SET DEFAULT nextval('public.companies_id_seq'::regclass);


--
-- Name: company_members id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.company_members ALTER COLUMN id SET DEFAULT nextval('public.company_members_id_seq'::regclass);


--
-- Name: company_settings id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.company_settings ALTER COLUMN id SET DEFAULT nextval('public.company_settings_id_seq'::regclass);


--
-- Name: document_assets id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.document_assets ALTER COLUMN id SET DEFAULT nextval('public.document_assets_id_seq'::regclass);


--
-- Name: documents id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.documents ALTER COLUMN id SET DEFAULT nextval('public.documents_id_seq'::regclass);


--
-- Name: folders id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.folders ALTER COLUMN id SET DEFAULT nextval('public.folders_id_seq'::regclass);


--
-- Name: plan_limits id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.plan_limits ALTER COLUMN id SET DEFAULT nextval('public.plan_limits_id_seq'::regclass);


--
-- Name: plans id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.plans ALTER COLUMN id SET DEFAULT nextval('public.plans_id_seq'::regclass);


--
-- Name: registration_challenges id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.registration_challenges ALTER COLUMN id SET DEFAULT nextval('public.registration_challenges_id_seq'::regclass);


--
-- Name: report_types id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.report_types ALTER COLUMN id SET DEFAULT nextval('public.report_types_id_seq'::regclass);


--
-- Name: reports id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.reports ALTER COLUMN id SET DEFAULT nextval('public.reports_id_seq'::regclass);


--
-- Name: roles id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.roles ALTER COLUMN id SET DEFAULT nextval('public.roles_id_seq'::regclass);


--
-- Name: transcriptions id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.transcriptions ALTER COLUMN id SET DEFAULT nextval('public.transcriptions_id_seq'::regclass);


--
-- Name: user_sessions id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.user_sessions ALTER COLUMN id SET DEFAULT nextval('public.user_sessions_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: workspaces id; Type: DEFAULT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.workspaces ALTER COLUMN id SET DEFAULT nextval('public.workspaces_id_seq'::regclass);


--
-- Name: alembic_version alembic_version_pkc; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.alembic_version
    ADD CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num);


--
-- Name: chat_messages chat_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_pkey PRIMARY KEY (id);


--
-- Name: chat_usage_events chat_usage_events_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.chat_usage_events
    ADD CONSTRAINT chat_usage_events_pkey PRIMARY KEY (id);


--
-- Name: companies companies_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.companies
    ADD CONSTRAINT companies_pkey PRIMARY KEY (id);


--
-- Name: company_members company_members_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.company_members
    ADD CONSTRAINT company_members_pkey PRIMARY KEY (id);


--
-- Name: company_settings company_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.company_settings
    ADD CONSTRAINT company_settings_pkey PRIMARY KEY (id);


--
-- Name: document_assets document_assets_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.document_assets
    ADD CONSTRAINT document_assets_pkey PRIMARY KEY (id);


--
-- Name: documents documents_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.documents
    ADD CONSTRAINT documents_pkey PRIMARY KEY (id);


--
-- Name: folders folders_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.folders
    ADD CONSTRAINT folders_pkey PRIMARY KEY (id);


--
-- Name: plan_limits plan_limits_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.plan_limits
    ADD CONSTRAINT plan_limits_pkey PRIMARY KEY (id);


--
-- Name: plans plans_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.plans
    ADD CONSTRAINT plans_pkey PRIMARY KEY (id);


--
-- Name: registration_challenges registration_challenges_email_key; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.registration_challenges
    ADD CONSTRAINT registration_challenges_email_key UNIQUE (email);


--
-- Name: registration_challenges registration_challenges_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.registration_challenges
    ADD CONSTRAINT registration_challenges_pkey PRIMARY KEY (id);


--
-- Name: registration_consumed_jtis registration_consumed_jtis_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.registration_consumed_jtis
    ADD CONSTRAINT registration_consumed_jtis_pkey PRIMARY KEY (jti);


--
-- Name: report_types report_types_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.report_types
    ADD CONSTRAINT report_types_pkey PRIMARY KEY (id);


--
-- Name: reports reports_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_pkey PRIMARY KEY (id);


--
-- Name: revoked_access_jtis revoked_access_jtis_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.revoked_access_jtis
    ADD CONSTRAINT revoked_access_jtis_pkey PRIMARY KEY (jti);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id);


--
-- Name: roles roles_title_key; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_title_key UNIQUE (title);


--
-- Name: transcriptions transcriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.transcriptions
    ADD CONSTRAINT transcriptions_pkey PRIMARY KEY (id);


--
-- Name: company_members uq_company_member; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.company_members
    ADD CONSTRAINT uq_company_member UNIQUE (company_id, user_id);


--
-- Name: document_assets uq_document_assets_storage_key; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.document_assets
    ADD CONSTRAINT uq_document_assets_storage_key UNIQUE (storage_key);


--
-- Name: plan_limits uq_plan_limit_key; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.plan_limits
    ADD CONSTRAINT uq_plan_limit_key UNIQUE (plan_id, limit_key);


--
-- Name: plans uq_plans_slug; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.plans
    ADD CONSTRAINT uq_plans_slug UNIQUE (slug);


--
-- Name: report_types uq_report_types_slug; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.report_types
    ADD CONSTRAINT uq_report_types_slug UNIQUE (slug);


--
-- Name: reports uq_reports_document_id; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT uq_reports_document_id UNIQUE (document_id);


--
-- Name: transcriptions uq_transcriptions_document_id; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.transcriptions
    ADD CONSTRAINT uq_transcriptions_document_id UNIQUE (document_id);


--
-- Name: workspaces uq_workspace_company_slug; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.workspaces
    ADD CONSTRAINT uq_workspace_company_slug UNIQUE (company_id, slug);


--
-- Name: user_sessions user_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.user_sessions
    ADD CONSTRAINT user_sessions_pkey PRIMARY KEY (id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: workspace_members workspace_members_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.workspace_members
    ADD CONSTRAINT workspace_members_pkey PRIMARY KEY (workspace_id, user_id);


--
-- Name: workspaces workspaces_pkey; Type: CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.workspaces
    ADD CONSTRAINT workspaces_pkey PRIMARY KEY (id);


--
-- Name: ix_chat_messages_created_at; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_chat_messages_created_at ON public.chat_messages USING btree (created_at);


--
-- Name: ix_chat_messages_scope; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_chat_messages_scope ON public.chat_messages USING btree (workspace_id, scope_type, scope_id, created_at);


--
-- Name: ix_chat_messages_workspace_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_chat_messages_workspace_id ON public.chat_messages USING btree (workspace_id);


--
-- Name: ix_chat_usage_events_created_at; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_chat_usage_events_created_at ON public.chat_usage_events USING btree (created_at);


--
-- Name: ix_chat_usage_events_user_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_chat_usage_events_user_id ON public.chat_usage_events USING btree (user_id);


--
-- Name: ix_chat_usage_events_workspace_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_chat_usage_events_workspace_id ON public.chat_usage_events USING btree (workspace_id);


--
-- Name: ix_companies_owner_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_companies_owner_id ON public.companies USING btree (owner_id);


--
-- Name: ix_companies_plan_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_companies_plan_id ON public.companies USING btree (plan_id);


--
-- Name: ix_company_members_company_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_company_members_company_id ON public.company_members USING btree (company_id);


--
-- Name: ix_company_members_role_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_company_members_role_id ON public.company_members USING btree (role_id);


--
-- Name: ix_company_members_user_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_company_members_user_id ON public.company_members USING btree (user_id);


--
-- Name: ix_company_settings_company_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_company_settings_company_id ON public.company_settings USING btree (company_id);


--
-- Name: ix_document_assets_document_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_document_assets_document_id ON public.document_assets USING btree (document_id);


--
-- Name: ix_documents_creator_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_documents_creator_id ON public.documents USING btree (creator_id);


--
-- Name: ix_documents_deleted_at; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_documents_deleted_at ON public.documents USING btree (deleted_at);


--
-- Name: ix_documents_folder_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_documents_folder_id ON public.documents USING btree (folder_id);


--
-- Name: ix_documents_report_type_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_documents_report_type_id ON public.documents USING btree (report_type_id);


--
-- Name: ix_documents_workspace_folder; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_documents_workspace_folder ON public.documents USING btree (workspace_id, folder_id);


--
-- Name: ix_documents_workspace_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_documents_workspace_id ON public.documents USING btree (workspace_id);


--
-- Name: ix_folders_workspace_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_folders_workspace_id ON public.folders USING btree (workspace_id);


--
-- Name: ix_plan_limits_plan_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_plan_limits_plan_id ON public.plan_limits USING btree (plan_id);


--
-- Name: ix_report_types_company_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_report_types_company_id ON public.report_types USING btree (company_id);


--
-- Name: ix_reports_document_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE UNIQUE INDEX ix_reports_document_id ON public.reports USING btree (document_id);


--
-- Name: ix_reports_report_type_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_reports_report_type_id ON public.reports USING btree (report_type_id);


--
-- Name: ix_transcriptions_asset_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_transcriptions_asset_id ON public.transcriptions USING btree (asset_id);


--
-- Name: ix_transcriptions_document_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE UNIQUE INDEX ix_transcriptions_document_id ON public.transcriptions USING btree (document_id);


--
-- Name: ix_user_sessions_refresh_token; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE UNIQUE INDEX ix_user_sessions_refresh_token ON public.user_sessions USING btree (refresh_token);


--
-- Name: ix_workspace_members_role_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_workspace_members_role_id ON public.workspace_members USING btree (role_id);


--
-- Name: ix_workspaces_company_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_workspaces_company_id ON public.workspaces USING btree (company_id);


--
-- Name: ix_workspaces_owner_id; Type: INDEX; Schema: public; Owner: tovarishch
--

CREATE INDEX ix_workspaces_owner_id ON public.workspaces USING btree (owner_id);


--
-- Name: chat_messages chat_messages_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: chat_usage_events chat_usage_events_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.chat_usage_events
    ADD CONSTRAINT chat_usage_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: chat_usage_events chat_usage_events_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.chat_usage_events
    ADD CONSTRAINT chat_usage_events_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: companies companies_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.companies
    ADD CONSTRAINT companies_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: companies companies_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.companies
    ADD CONSTRAINT companies_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.plans(id) ON DELETE RESTRICT;


--
-- Name: company_members company_members_company_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.company_members
    ADD CONSTRAINT company_members_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;


--
-- Name: company_members company_members_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.company_members
    ADD CONSTRAINT company_members_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE RESTRICT;


--
-- Name: company_members company_members_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.company_members
    ADD CONSTRAINT company_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: company_settings company_settings_company_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.company_settings
    ADD CONSTRAINT company_settings_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;


--
-- Name: document_assets document_assets_document_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.document_assets
    ADD CONSTRAINT document_assets_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;


--
-- Name: documents documents_creator_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.documents
    ADD CONSTRAINT documents_creator_id_fkey FOREIGN KEY (creator_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: documents documents_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.documents
    ADD CONSTRAINT documents_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: documents fk_documents_folder_id_folders; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.documents
    ADD CONSTRAINT fk_documents_folder_id_folders FOREIGN KEY (folder_id) REFERENCES public.folders(id) ON DELETE SET NULL;


--
-- Name: documents fk_documents_report_type_id_report_types; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.documents
    ADD CONSTRAINT fk_documents_report_type_id_report_types FOREIGN KEY (report_type_id) REFERENCES public.report_types(id) ON DELETE SET NULL;


--
-- Name: users fk_users_plan_id_plans; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT fk_users_plan_id_plans FOREIGN KEY (plan_id) REFERENCES public.plans(id) ON DELETE RESTRICT;


--
-- Name: folders folders_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.folders
    ADD CONSTRAINT folders_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: plan_limits plan_limits_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.plan_limits
    ADD CONSTRAINT plan_limits_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.plans(id) ON DELETE CASCADE;


--
-- Name: report_types report_types_company_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.report_types
    ADD CONSTRAINT report_types_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;


--
-- Name: reports reports_document_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;


--
-- Name: reports reports_report_type_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_report_type_id_fkey FOREIGN KEY (report_type_id) REFERENCES public.report_types(id) ON DELETE SET NULL;


--
-- Name: transcriptions transcriptions_asset_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.transcriptions
    ADD CONSTRAINT transcriptions_asset_id_fkey FOREIGN KEY (asset_id) REFERENCES public.document_assets(id) ON DELETE SET NULL;


--
-- Name: transcriptions transcriptions_document_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.transcriptions
    ADD CONSTRAINT transcriptions_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;


--
-- Name: user_sessions user_sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.user_sessions
    ADD CONSTRAINT user_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: workspace_members workspace_members_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.workspace_members
    ADD CONSTRAINT workspace_members_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE RESTRICT;


--
-- Name: workspace_members workspace_members_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.workspace_members
    ADD CONSTRAINT workspace_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: workspace_members workspace_members_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.workspace_members
    ADD CONSTRAINT workspace_members_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: workspaces workspaces_company_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.workspaces
    ADD CONSTRAINT workspaces_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;


--
-- Name: workspaces workspaces_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tovarishch
--

ALTER TABLE ONLY public.workspaces
    ADD CONSTRAINT workspaces_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- PostgreSQL database dump complete
--

\unrestrict 4KJctE45NCLju3n3G5vN2mp8y6mY8JZDfR5wVFUl4LFzFMQAnINVXKdzVNNyr3s

