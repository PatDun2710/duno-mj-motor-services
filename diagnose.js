export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Brak klucza GEMINI_API_KEY w ustawieniach Vercel.' });
  }

  const { vehicle, code, symptoms } = req.body || {};

  const prompt = `Jesteś doświadczonym mechanikiem samochodowym w UK (Loughborough / East Midlands).
Przeanalizuj usterkę i odpowiedz wyłącznie po polsku w czytelnym formacie HTML (bez znaczników markdown \`\`\`html).

Dane pojazdu:
- Marka / model: ${vehicle || 'Nie podano'}
- Kod błędu OBD-II: ${code || 'Nie podano'}
- Opis objawów: ${symptoms || 'Nie podano'}

Wymagania odpowiedzi:
1. Najbardziej prawdopodobne przyczyny usterki (krótko i konkretnie).
2. Co sprawdzić w pierwszej kolejności na warsztacie.
3. Na końcu dodaj wyróżnioną sekcję z przybliżonym kosztem naprawy w UK (£) – podaj WĄSKIE, realistyczne widełki (stawka robocizny £65–£75/h dla Loughborough/Midlands), rozbite na:
   - Części (£)
   - Robocizna (£)
   - Razem (£)`;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3 }
        })
      }
    );

    const data = await response.json();
    const text =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      'Nie udało się uzyskać odpowiedzi z AI.';

    return res.status(200).json({ result: text });
  } catch (err) {
    return res.status(500).json({ error: 'Błąd połączenia z Gemini API: ' + err.message });
  }
}
