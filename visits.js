import webpush from 'web-push';

function configureWebPush() {
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:jaro270370@wp.pl';
  if (pub && priv) {
    webpush.setVapidDetails(subject, pub, priv);
    return true;
  }
  return false;
}

async function sendPushToAll(supabaseUrl, supabaseKey, payload, excludeEndpoint = null) {
  if (!configureWebPush()) return;
  const subResp = await fetch(`${supabaseUrl}/rest/v1/push_subscriptions?select=subscription,endpoint`, {
    headers: {
      'apikey': supabaseKey,
      'Authorization': `Bearer ${supabaseKey}`
    }
  });
  if (!subResp.ok) return;
  const rows = await subResp.json();

  await Promise.all(
    rows.map(async (row) => {
      if (!row.subscription) return;
      if (excludeEndpoint && row.endpoint === excludeEndpoint) return;
      try {
        await webpush.sendNotification(row.subscription, JSON.stringify(payload));
      } catch (err) {
        if (err.statusCode === 410 || err.statusCode === 404) {
          await fetch(
            `${supabaseUrl}/rest/v1/push_subscriptions?endpoint=eq.${encodeURIComponent(row.endpoint)}`,
            {
              method: 'DELETE',
              headers: {
                'apikey': supabaseKey,
                'Authorization': `Bearer ${supabaseKey}`
              }
            }
          );
        }
      }
    })
  );
}

export default async function handler(req, res) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return res.status(500).json({ error: 'Brak konfiguracji SUPABASE_URL lub SUPABASE_ANON_KEY.' });
  }

  const headers = {
    'Content-Type': 'application/json',
    'apikey': supabaseKey,
    'Authorization': `Bearer ${supabaseKey}`
  };

  if (req.method === 'GET') {
    const resp = await fetch(`${supabaseUrl}/rest/v1/visits?select=*&order=datetime.asc`, { headers });
    const data = await resp.json();
    if (!resp.ok) return res.status(500).json({ error: 'Błąd pobierania wizyt', details: data });
    return res.status(200).json({ visits: data });
  }

  if (req.method === 'POST') {
    const { client, phone, datetime, bay, worker, vehicle, note, senderEndpoint } = req.body || {};
    if (!client || !datetime) {
      return res.status(400).json({ error: 'Podaj klienta oraz datę i godzinę.' });
    }

    const resp = await fetch(`${supabaseUrl}/rest/v1/visits`, {
      method: 'POST',
      headers: { ...headers, 'Prefer': 'return=representation' },
      body: JSON.stringify({
        client,
        phone: phone || '',
        datetime,
        bay: String(bay || '1'),
        worker: worker || 'Jarek',
        vehicle: vehicle || '',
        note: note || ''
      })
    });

    const created = await resp.json();
    if (!resp.ok) return res.status(500).json({ error: 'Błąd zapisu wizyty', details: created });

    const timeLabel = String(datetime).replace('T', ' ');
    await sendPushToAll(
      supabaseUrl,
      supabaseKey,
      {
        title: `Nowa wizyta — Stan. ${bay || '1'} (${worker || 'Zespół'})`,
        body: `${timeLabel}: ${client}${vehicle ? ' — ' + vehicle : ''}${note ? ' (' + note + ')' : ''}`
      },
      senderEndpoint || null
    );

    return res.status(201).json({ visit: Array.isArray(created) ? created[0] : created });
  }

  if (req.method === 'DELETE') {
    const id = req.query.id || (req.body && req.body.id);
    if (!id) return res.status(400).json({ error: 'Brak ID wizyty.' });

    const resp = await fetch(`${supabaseUrl}/rest/v1/visits?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers
    });
    if (!resp.ok) return res.status(500).json({ error: 'Błąd usuwania wizyty.' });
    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
