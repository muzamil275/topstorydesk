UPDATE public.popular_news
SET
  title_ur = 'فٹنس کی یقین دہانیوں کے بعد ممبئی انڈینز کا متھیشا پتھیرانا پر داؤ مضبوط ہو گیا',
  updated_at = now()
WHERE trend_date = DATE '2026-12-17'
  AND country = 'India'
  AND google_query = 'ipl 2027 auction 2027'
  AND title_en = 'MI''s Pathirana bet backed'
  AND title_ur = 'ممبئی انڈینز کی پथिرانا پر شرط کی حمایت';
