-- Starter categories for articles (safe to run again: existing slugs are left alone)
INSERT INTO "Category" ("id", "name", "slug", "description", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, v.name, v.slug, v.description, NOW(), NOW()
FROM (VALUES
  ('Fashion',       'fashion',       'Designers, runway, trends and style'),
  ('Beauty',        'beauty',        'Hair, make-up, skincare and grooming'),
  ('Lifestyle',     'lifestyle',     'Living, travel, food and wellness'),
  ('Culture',       'culture',       'Art, heritage, film and ideas'),
  ('Music',         'music',         'Artists, sounds and the scene'),
  ('Business',      'business',      'Entrepreneurs, brands and the creative economy'),
  ('Events',        'events',        'Shows, launches and coverage'),
  ('Models',        'models',        'Impilo models and talent')
) AS v(name, slug, description)
ON CONFLICT ("slug") DO NOTHING;
