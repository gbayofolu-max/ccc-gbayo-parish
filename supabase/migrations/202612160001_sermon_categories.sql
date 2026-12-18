-- Controlled sermon categories and classification metadata.
-- Existing records are marked legacy; new AI classifications use source='ai'.

ALTER TABLE public.sermons
  ADD COLUMN IF NOT EXISTS category_source text NOT NULL DEFAULT 'legacy',
  ADD COLUMN IF NOT EXISTS category_confidence numeric(4,3),
  ADD COLUMN IF NOT EXISTS category_provisional boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS category_classified_at timestamptz;

UPDATE public.sermons
SET category = 'General'
WHERE category IS NULL
   OR category NOT IN (
     'Faith and Spiritual Growth',
     'Prayer and Worship',
     'Christian Living and Conduct',
     'Salvation, Repentance and Restoration',
     'Holy Spirit and Spiritual Gifts',
     'Bible Teaching and Doctrine',
     'Family and Relationships',
     'Deliverance and Spiritual Warfare',
     'Church, Ministry and Service',
     'Prophecy and End Times',
     'Thanksgiving and Testimonies',
     'General'
   );

ALTER TABLE public.sermons
  DROP CONSTRAINT IF EXISTS sermons_category_allowed_check;

ALTER TABLE public.sermons
  ADD CONSTRAINT sermons_category_allowed_check
  CHECK (
    category IN (
      'Faith and Spiritual Growth',
      'Prayer and Worship',
      'Christian Living and Conduct',
      'Salvation, Repentance and Restoration',
      'Holy Spirit and Spiritual Gifts',
      'Bible Teaching and Doctrine',
      'Family and Relationships',
      'Deliverance and Spiritual Warfare',
      'Church, Ministry and Service',
      'Prophecy and End Times',
      'Thanksgiving and Testimonies',
      'General'
    )
  );

ALTER TABLE public.sermons
  DROP CONSTRAINT IF EXISTS sermons_category_source_check;

ALTER TABLE public.sermons
  ADD CONSTRAINT sermons_category_source_check
  CHECK (category_source IN ('ai', 'admin', 'legacy'));

ALTER TABLE public.sermons
  DROP CONSTRAINT IF EXISTS sermons_category_confidence_check;

ALTER TABLE public.sermons
  ADD CONSTRAINT sermons_category_confidence_check
  CHECK (
    category_confidence IS NULL
    OR (category_confidence >= 0 AND category_confidence <= 1)
  );
