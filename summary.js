import webpush from 'web-push';

function getUkDateString(offsetDays = 0) {
  const now = new Date();
  now.setDate(now.getDate() + offsetDays);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year').value;
  const m = parts.find((p) => p.type === 'month').value;
  const d = parts.find((p) => p.type === 'day').value;
  return `${y}-${m}-${d}`;
}

export default async function handler(req, res) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return res.status(500).json({ error: 'Brak konfiguracji Supabase.' });
  }

  const type = req.query.type === 'evening' ? 'evening' : 'morning';
  const targetDate = type === 'evening' ? getUkDateString(1) : getUkDateString(0);

  const headers = {
    'apikey': supabaseKey,
    'Authorization': `Bearer ${supabaseKey}`
  };

  const visitsResp = await fetch(`${supabaseUrl}/rest/v1/visits?select=*&order=datetime.asc`, { headers });
  const allVisits = visitsResp.ok ? await visitsResp.json() : [];
  const dayVisits = allVisits.filter((v) => String(v.datetime || '').startsWith(targetDate));

  const title =
    type === 'evening'
      ? `Wieczorne podsumowanie na jutro (${targetDate})`
      : `Plan dnia na dziś (${targetDate})`;

  let body;
  if (!dayVisits.length) {
    body =
      type === 'evening'
        ? 'Brak zapisanych wizyt na jutro w kalendarzu.'
        : 'Brak zaplanowanych wizyt na dziś w kalendarzu.';
  } else {
    const lines = dayVisits.map((v) => {
      const timePart = String(v.datetime).split('T')[1]?.slice(0, 5) || '';
      return `• ${timePart} [Stan.${v.bay}] ${v.client} (${v.vehicle || 'auto'}) — ${v.worker}`;
    });
    body = `Liczba prac: ${dayVisits.length}
` + lines.join('
');
  }

  let sentCount = 0;
  if (pub && priv) {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:jaro270370@wp.pl', pub, priv);
    const subResp = await fetch(`${supabaseUrl}/rest/v1/push_subscriptions?select=subscription,endpoint`, { headers });
    const subs = subResp.ok ? await subResp.json() : [];

    for (const row of subs) {
      if (!row.subscription) continue;
      try {
        await webpush.sendNotification(row.subscription, JSON.stringify({ title, body }));
        sentCount++;
      } catch (e) {
        // ignore invalid subscriptions during cron
      }
    }
  }

  return res.status(200).json({ ok: true, type, targetDate, visitsCount: dayVisits.length, sentCount, title, body });
}
