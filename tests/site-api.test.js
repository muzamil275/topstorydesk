test('Popular News serves the previous Karachi calendar day and keeps five unique ranks per country', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const yesterday = shiftDate(karachiDate(), -1);
  const today = karachiDate();
  const stamp = yesterday + 'T14:00:00.000Z';
  const rows = [
    { trend_date: yesterday, country: 'Pakistan', daily_rank: 1, google_query: 'Pakistan query 1', title_en: 'Pakistan one', title_ur: 'پاکستان ایک', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', source_name: 'Dawn', source_url: 'https://dawn.com/1', image_url: 'https://images.example.test/1.jpg', created_at: stamp, updated_at: stamp },
    { trend_date: yesterday, country: 'Pakistan', daily_rank: 1, google_query: 'Pakistan query 1 duplicate', title_en: 'Older duplicate', title_ur: 'پرانا نقل', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', source_name: 'Dawn', source_url: 'https://dawn.com/old', image_url: 'https://images.example.test/old.jpg', created_at: stamp, updated_at: yesterday + 'T13:00:00.000Z' },
    { trend_date: yesterday, country: 'Pakistan', daily_rank: 2, google_query: 'Pakistan query 2', title_en: 'Pakistan two', title_ur: 'پاکستان دو', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', source_name: 'Dawn', source_url: 'https://dawn.com/2', image_url: 'https://images.example.test/2.jpg', created_at: stamp, updated_at: stamp },
    { trend_date: yesterday, country: 'Pakistan', daily_rank: 3, google_query: 'Pakistan query 3', title_en: 'Pakistan three', title_ur: 'پاکستان تین', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', source_name: 'Dawn', source_url: 'https://dawn.com/3', image_url: 'https://images.example.test/3.jpg', created_at: stamp, updated_at: stamp },
    { trend_date: yesterday, country: 'India', daily_rank: 1, google_query: 'India query 1', title_en: 'India one', title_ur: 'بھارت ایک', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', source_name: 'Dawn', source_url: 'https://dawn.com/4', image_url: 'https://images.example.test/4.jpg', created_at: stamp, updated_at: stamp },
    { trend_date: yesterday, country: 'India', daily_rank: 2, google_query: 'India query 2', title_en: 'India two', title_ur: 'بھارت دو', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', source_name: 'Dawn', source_url: 'https://dawn.com/5', image_url: 'https://images.example.test/5.jpg', created_at: stamp, updated_at: stamp },
    { trend_date: today, country: 'Pakistan', daily_rank: 1, google_query: 'Today query', title_en: 'Today only', title_ur: 'آج کی خبر', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', source_name: 'Dawn', source_url: 'https://dawn.com/today', image_url: 'https://images.example.test/today.jpg', created_at: today + 'T14:00:00.000Z', updated_at: today + 'T14:00:00.000Z' }
  ];
  let requestedUrl = '';
  global.fetch = async url => {
    requestedUrl = String(url);
    return ok(rows);
  };
  try {
    const res = responseHarness();
    await handler(request({ popular: '1', window: '24h' }), res);
    const data = JSON.parse(res.body);
    assert.equal(res.statusCode, 200);
    assert.ok(requestedUrl.includes('trend_date=lte.' + yesterday));
    assert.ok(requestedUrl.includes('trend_date=gte.' + shiftDate(yesterday, -6)));
    assert.equal(data.date, yesterday);
    assert.equal(data.stories.length, 5);
    assert.ok(data.stories.every(row => row.trend_date === yesterday));
    assert.equal(data.stories.some(row => row.title_en === 'Older duplicate' || row.title_en === 'Today only'), false);
    for (const country of ['Pakistan', 'India']) {
      const ranks = data.stories.filter(row => row.country === country).map(row => row.daily_rank);
      assert.equal(new Set(ranks).size, ranks.length);
      assert.ok(ranks.every(rank => rank >= 1 && rank <= 5));
    }
  } finally { global.fetch = original; }
}));


test('Popular News archive returns saved snapshots from September 3 through today with pagination', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const today = karachiDate();
  const yesterday = shiftDate(today, -1);
  const olderDate = shiftDate(yesterday, -1);
  const rows = [];
  rows.push({
    trend_date: today, country: 'Pakistan', daily_rank: 1,
    google_query: 'Pakistan current-day archive query',
    title_en: 'Today Pakistan snapshot', title_ur: 'آج پاکستان کا محفوظ شدہ رجحان',
    excerpt_en: 'Today summary', excerpt_ur: 'آج کا خلاصہ',
    source_name: 'Dawn', source_url: 'https://dawn.com/today-archive',
    image_url: 'https://images.example.test/today-archive.jpg'
  });
  for (const country of ['India', 'Pakistan']) {
    for (let rank = 1; rank <= 5; rank += 1) {
      rows.push({
        trend_date: yesterday, country, daily_rank: rank,
        google_query: country + ' yesterday query ' + rank,
        title_en: country + ' yesterday ' + rank, title_ur: 'گزشتہ روز ' + rank,
        excerpt_en: 'Yesterday summary', excerpt_ur: 'گزشتہ روز کا خلاصہ',
        source_name: 'Dawn', source_url: 'https://dawn.com/yesterday-' + country + '-' + rank,
        image_url: 'https://images.example.test/yesterday-' + country + '-' + rank + '.jpg'
      });
    }
  }
  rows.push({
    trend_date: olderDate, country: 'Pakistan', daily_rank: 1,
    google_query: 'Pakistan older query', title_en: 'Older Pakistan story',
    title_ur: 'پاکستان کی پرانی خبر', excerpt_en: 'Older summary', excerpt_ur: 'پرانا خلاصہ',
    source_name: 'Dawn', source_url: 'https://dawn.com/older', image_url: 'https://images.example.test/older.jpg'
  });
  let requestedUrl = '';
  global.fetch = async url => {
    requestedUrl = String(url);
    return ok(rows);
  };
  try {
    const res = responseHarness();
    await handler(request({ popular: '1', window: 'archive', page: '2' }), res);
    const data = JSON.parse(res.body);
    assert.equal(res.statusCode, 200);
    assert.ok(requestedUrl.includes('trend_date=gte.2026-09-03'));
    assert.ok(requestedUrl.includes('trend_date=lte.' + today));
    assert.equal(data.window, 'archive');
    assert.equal(data.range_start, '2026-09-03');
    assert.equal(data.range_end, today);
    assert.equal(data.date, today);
    assert.equal(data.page, 2);
    assert.equal(data.page_size, 10);
    assert.equal(data.total_stories, 12);
    assert.equal(data.total_pages, 2);
    assert.equal(data.stories.length, 2);
    assert.equal(data.stories[0].trend_date, yesterday);
    assert.equal(data.stories.at(-1).trend_date, olderDate);
    assert.equal(data.stories.at(-1).title_en, 'Older Pakistan story');
    assert.ok(data.missing_dates.includes('2026-09-03'));
  } finally { global.fetch = original; }
}));
