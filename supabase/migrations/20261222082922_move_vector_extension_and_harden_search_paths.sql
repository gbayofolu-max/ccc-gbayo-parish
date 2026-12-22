-- Move pgvector out of the public schema.
CREATE SCHEMA IF NOT EXISTS extensions;
GRANT USAGE ON SCHEMA extensions TO anon, authenticated, service_role;
ALTER EXTENSION vector SET SCHEMA extensions;

-- Harden document similarity search.
CREATE OR REPLACE FUNCTION public.match_documents(
  query_embedding extensions.vector,
  match_threshold double precision,
  match_count integer,
  filter_category text DEFAULT NULL::text,
  filter_ministry_value text DEFAULT NULL::text,
  filter_tenant_id text DEFAULT 'gbayo'::text
)
RETURNS TABLE(
  id bigint,
  content text,
  reference text,
  metadata jsonb,
  similarity double precision
)
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  RETURN QUERY
  SELECT sub.id, sub.content, sub.reference, sub.metadata, sub.similarity
  FROM (
    SELECT
      d.id,
      d.content,
      d.reference,
      d.metadata,
      1 - (
        d.embedding OPERATOR(extensions.<=>)
        query_embedding::extensions.halfvec
      ) AS similarity
    FROM public.documents AS d
    WHERE d.tenant_id = filter_tenant_id
      AND (filter_category IS NULL OR d.category = filter_category)
      AND (
        filter_ministry_value IS NULL
        OR d.metadata->>'ministry_value' = filter_ministry_value
      )
    ORDER BY
      d.embedding OPERATOR(extensions.<=>)
      query_embedding::extensions.halfvec
    LIMIT GREATEST(match_count * 5, 50)
  ) AS sub
  WHERE sub.similarity > match_threshold
  ORDER BY sub.similarity DESC
  LIMIT match_count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.match_documents_fast(
  query_embedding extensions.vector,
  match_threshold double precision,
  match_count integer,
  filter_category text DEFAULT NULL::text,
  filter_ministry_value text DEFAULT NULL::text,
  filter_tenant_id text DEFAULT 'gbayo'::text
)
RETURNS TABLE(
  id bigint,
  content text,
  reference text,
  metadata jsonb,
  similarity double precision
)
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
  q extensions.halfvec(1536) :=
    query_embedding::extensions.halfvec(1536);
BEGIN
  PERFORM pg_catalog.set_config('hnsw.ef_search', '400', true);

  RETURN QUERY
  WITH candidates AS (
    (
      SELECT d.id
      FROM public.documents AS d
      ORDER BY
        extensions.binary_quantize(d.embedding)::bit(1536)
        OPERATOR(extensions.<~>)
        extensions.binary_quantize(q)::bit(1536)
      LIMIT 400
    )
    UNION
    (
      SELECT d.id
      FROM public.documents AS d
      WHERE d.tenant_id = filter_tenant_id
        AND d.category <> 'scripture'
        AND (
          filter_category IS NULL
          OR d.category = filter_category
        )
    )
  )
  SELECT
    sub.id,
    sub.content,
    sub.reference,
    sub.metadata,
    sub.similarity
  FROM (
    SELECT
      d.id,
      d.content,
      d.reference,
      d.metadata,
      1 - (d.embedding OPERATOR(extensions.<=>) q) AS similarity
    FROM public.documents AS d
    JOIN candidates AS c ON c.id = d.id
    WHERE d.tenant_id = filter_tenant_id
      AND (filter_category IS NULL OR d.category = filter_category)
      AND (
        filter_ministry_value IS NULL
        OR d.metadata->>'ministry_value' = filter_ministry_value
      )
  ) AS sub
  WHERE sub.similarity > match_threshold
  ORDER BY sub.similarity DESC
  LIMIT match_count;
END;
$function$;

-- Ensure all affected functions use an empty search_path.
ALTER FUNCTION public.match_documents(
  extensions.vector, double precision, integer, text, text, text
) SET search_path = '';

ALTER FUNCTION public.match_documents_fast(
  extensions.vector, double precision, integer, text, text, text
) SET search_path = '';

ALTER FUNCTION public.save_weekly_schedule(jsonb)
  SET search_path = '';
