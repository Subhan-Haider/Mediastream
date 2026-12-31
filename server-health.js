const unavailableMessages = [
  /could(?:n't| not) find (?:this )?content/i,
  /video not found/i,
  /(?:this )?media (?:is )?unavailable/i,
  /content unavailable/i,
  /no sources (?:found|yet|available)/i,
  /check back another time/i,
  /404 not found/i,
];

export async function probeEmbed(server, url, { timeout, userAgent, fetchImpl = fetch }) {
  const start = Date.now();
  const result = (status, statusCode, working = false) => ({
    key: server.key,
    name: server.name,
    working,
    status,
    latency: Date.now() - start,
    statusCode,
  });

  try {
    const response = await fetchImpl(url, {
      headers: { 'User-Agent': userAgent },
      signal: AbortSignal.timeout(timeout),
    });

    // Network restrictions, authentication challenges and rate limits cannot
    // establish whether a browser can use the provider.
    if (response.status === 404 || response.status === 410) return result('offline', response.status);
    if (!response.ok) return result('unknown', response.status);

    const body = await response.text();
    if (!body.trim()) return result('unknown', response.status);

    // Error messages embedded in JavaScript bundles are not a failed stream.
    const visibleText = body
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<!--[^]*?-->/g, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&#(?:39|x27);|&apos;/gi, "'")
      .replace(/\s+/g, ' ');

    if (unavailableMessages.some((pattern) => pattern.test(visibleText))) return result('offline', response.status);
    if (/verify (?:that )?you are human|checking your browser|access denied/i.test(visibleText)) return result('unknown', response.status);

    const latency = Date.now() - start;
    return result(latency < 120 ? 'fast' : latency < 380 ? 'medium' : 'slow', response.status, true);
  } catch {
    return result('unknown', 0);
  }
}
