import 'dotenv/config';

function getEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function parseNextLink(linkHeader: string): string | null {
  // Link header format: <url>; rel="next", <url>; rel="last"
  const parts = linkHeader.split(',');
  for (const part of parts) {
    const match = part.match(/<([^>]+)>;\s*rel="next"/);
    if (match) {
      return match[1];
    }
  }
  return null;
}

export async function canvasGet<T>(
  path: string,
  params?: Record<string, string | string[]>
): Promise<T[]> {
  const baseUrl = getEnv('CANVAS_BASE_URL');
  const token = getEnv('CANVAS_TOKEN');

  const url = new URL(`${baseUrl}${path}`);

  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (Array.isArray(value)) {
        for (const v of value) {
          url.searchParams.append(key, v);
        }
      } else {
        url.searchParams.set(key, value);
      }
    }
  }

  const results: T[] = [];
  let nextUrl: string | null = url.toString();

  while (nextUrl) {
    const response: Response = await fetch(nextUrl, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(
        `Canvas API error ${response.status} at ${path}: ${response.statusText}`
      );
    }

    const data = (await response.json()) as T | T[];
    if (Array.isArray(data)) {
      results.push(...data);
    } else {
      return [data];
    }

    const linkHeader: string | null = response.headers.get('link');
    nextUrl = linkHeader ? parseNextLink(linkHeader) : null;
  }

  return results;
}

export async function canvasGetSingle<T>(
  path: string,
  params?: Record<string, string>
): Promise<T> {
  const results = await canvasGet<T>(path, params);
  if (results.length === 0) {
    throw new Error(`No data returned from Canvas API at ${path}`);
  }
  return results[0];
}

export function stripHtml(html: string | null | undefined): string {
  if (!html) return '';

  return html
    // Remove script and style blocks entirely
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
    // Remove all HTML tags
    .replace(/<[^>]+>/g, ' ')
    // Decode common HTML entities
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCharCode(parseInt(code, 10))
    )
    .replace(/&[a-z]+;/gi, ' ')
    // Collapse whitespace
    .replace(/\s+/g, ' ')
    .trim();
}
