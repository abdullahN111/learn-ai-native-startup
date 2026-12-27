/**
 * Runs a clean smoke & latency benchmark against the running `privacy-filter` HTTP service
 * (local Node or Docker container constrained to `standard-1`: 0.5 vCPU, 4 GiB RAM).
 */
const baseUrl = (process.argv[2] ?? 'http://127.0.0.1:18080').replace(/\/$/, '');

async function waitForHealth(timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/health`);
      if (res.ok) {
        const data = await res.json();
        if (data.loaded) return data;
      }
    } catch {
      // still booting
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Timed out waiting for ${baseUrl}/health`);
}

const samples = [
  'Paid Ayesha Khan 45,000 for October, her account 0123-4567-8901, call her on 555 0142 if the bank asks.',
  'Gave cash wage PKR 18,000 to Bilal Ahmed today, his mobile is 0301-5550198.',
  'Paid Ali Perfumes PKR 18,500 for 250ml oud concentrate wholesale stock.',
  'Counter cash sales PKR 32,400 for 2026-11-18, daily till count matched with zero variance.',
  'Salary PKR 32,000 transferred to Hina Pervez IBAN PK47MEZN0002150104558891.',
];

const healthBefore = await waitForHealth();
const results = [];
let totalChars = 0;
let totalDurationMs = 0;

for (const text of samples) {
  const res = await fetch(`${baseUrl}/detect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, operatingPoint: 'precise' }),
  });
  const body = await res.json();
  totalChars += text.length;
  totalDurationMs += body.durationMs;
  results.push({
    chars: text.length,
    durationMs: body.durationMs,
    spans: body.spans.map((s) => ({
      label: s.label,
      text: s.text,
      score: s.score,
    })),
  });
}

const healthAfter = await (await fetch(`${baseUrl}/health`)).json();

console.log(
  JSON.stringify(
    {
      baseUrl,
      healthBefore,
      healthAfter,
      sampleCount: samples.length,
      totalChars,
      totalDurationMs: Number(totalDurationMs.toFixed(1)),
      avgMsPerMessage: Number((totalDurationMs / samples.length).toFixed(1)),
      msPer1000Chars: Number(((totalDurationMs / totalChars) * 1000).toFixed(1)),
      results,
    },
    null,
    2,
  ),
);
