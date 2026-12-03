export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 25000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'The request timed out while waiting for the AI server. Please retry in a moment.'
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function parseApiJson<T>(res: Response): Promise<T> {
  const raw = await res.text();
  const contentType = res.headers.get('content-type') || '';

  if (!contentType.includes('application/json') && raw.trimStart().startsWith('<')) {
    throw new Error(
      `Server returned an HTML response (HTTP ${res.status}) instead of JSON. Please refresh or wait for the backend server to finish restarting.`
    );
  }

  let parsed: T & { error?: string };
  try {
    parsed = JSON.parse(raw) as T & { error?: string };
  } catch {
    throw new Error(
      res.ok
        ? 'Received an invalid response format from the server.'
        : `Request failed (HTTP ${res.status}).`
    );
  }

  if (!res.ok) {
    throw new Error(parsed.error || `Request failed (HTTP ${res.status}).`);
  }

  return parsed;
}
