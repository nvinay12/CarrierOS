const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function isValidEmail(email: string): boolean {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

function parseObfuscatedIpv4(host: string): number | null {
  // Single integer IP (decimal or hex, e.g. 2130706433 or 0x7f000001)
  if (/^(0x[\da-f]+|\d+)$/i.test(host)) {
    const val = host.toLowerCase().startsWith('0x') ? Number.parseInt(host, 16) : Number(host);
    if (Number.isInteger(val) && val >= 0 && val <= 0xffffffff) {
      return val;
    }
    return null;
  }

  // Dotted IPv4 allowing octal/hex octets (e.g. 127.0.0.1, 0177.0.0.1)
  const parts = host.split('.');
  if (parts.length === 4) {
    let acc = 0;
    for (const part of parts) {
      if (!part) return null;
      let num: number;
      if (/^0x[\da-f]+$/i.test(part)) {
        num = Number.parseInt(part, 16);
      } else if (/^0[0-7]+$/.test(part) && part.length > 1) {
        num = Number.parseInt(part, 8);
      } else if (/^\d+$/.test(part)) {
        num = Number(part);
      } else {
        return null;
      }
      if (!Number.isInteger(num) || num < 0 || num > 255) return null;
      acc = acc * 256 + num;
    }
    return acc;
  }
  return null;
}

function isPrivateIpv4Int(ipv4: number): boolean {
  const o1 = (ipv4 >>> 24) & 0xff;
  const o2 = (ipv4 >>> 16) & 0xff;
  if (o1 === 0) return true; // 0.0.0.0/8
  if (o1 === 10) return true; // 10.0.0.0/8
  if (o1 === 127) return true; // 127.0.0.0/8 loopback
  if (o1 === 169 && o2 === 254) return true; // 169.254.0.0/16 link-local & metadata
  if (o1 === 172 && o2 >= 16 && o2 <= 31) return true; // 172.16.0.0/12
  if (o1 === 192 && o2 === 168) return true; // 192.168.0.0/16
  if (o1 === 100 && o2 >= 64 && o2 <= 127) return true; // 100.64.0.0/10 CGNAT
  if (o1 >= 224) return true; // multicast / reserved
  return false;
}

export function isDisallowedHost(hostname: string): boolean {
  if (typeof hostname !== 'string' || !hostname.trim()) return true;
  const host = hostname.toLowerCase().trim().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (!host) return true;

  if (
    host === 'localhost' ||
    host === 'ip6-localhost' ||
    host === 'ip6-loopback' ||
    host === '::1' ||
    host === '::' ||
    host === '0:0:0:0:0:0:0:1' ||
    host === '0:0:0:0:0:0:0:0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost') ||
    host.endsWith('.localdomain') ||
    host.endsWith('.arpa')
  ) {
    return true;
  }

  // IPv6 ULA / link-local / IPv4-mapped checks
  if (
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('fe80:') ||
    host.startsWith('::ffff:')
  ) {
    if (host.startsWith('::ffff:')) {
      const mapped = host.slice('::ffff:'.length);
      const hexMatch = /^([\da-f]{1,4}):([\da-f]{1,4})$/i.exec(mapped);
      if (hexMatch) {
        const hi = Number.parseInt(hexMatch[1], 16);
        const lo = Number.parseInt(hexMatch[2], 16);
        const ipv4Int = ((hi << 16) | lo) >>> 0;
        return isPrivateIpv4Int(ipv4Int);
      }
      const mappedInt = parseObfuscatedIpv4(mapped);
      return mappedInt === null ? true : isPrivateIpv4Int(mappedInt);
    }
    return true;
  }

  const ipv4Int = parseObfuscatedIpv4(host);
  if (ipv4Int !== null) {
    return isPrivateIpv4Int(ipv4Int);
  }

  return false;
}

export function sanitizeSafeHttpUrl(raw?: string): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  const trimmed = raw.trim();
  if (trimmed.length > 500) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return undefined;
    }
    if (parsed.username || parsed.password) {
      return undefined;
    }
    if (isDisallowedHost(parsed.hostname)) {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function validatePublicRepoUrl(raw: string): {
  valid: boolean;
  url?: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true };
  if (trimmed.length > 500) {
    return { valid: false, error: 'Repository URL must be 500 characters or fewer.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      error: 'Please enter a valid repository URL (e.g. https://github.com/username/repo).',
    };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Please provide a public https:// repository URL.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Repository URLs must not contain embedded credentials.' };
  }
  if (parsed.port && parsed.port !== '443' && parsed.port !== '80') {
    return { valid: false, error: 'Custom network ports are not allowed in repository URLs.' };
  }
  if (isDisallowedHost(parsed.hostname)) {
    return { valid: false, error: 'Please provide a public https:// repository URL.' };
  }
  return { valid: true, url: parsed.toString() };
}

export function stripDangerousObjectKeys<T>(input: T, depth = 0): T {
  if (depth > 8 || input === null || typeof input !== 'object') {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => stripDangerousObjectKeys(item, depth + 1)) as unknown as T;
  }
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    if (DANGEROUS_KEYS.has(key)) continue;
    clean[key] = stripDangerousObjectKeys(val, depth + 1);
  }
  return clean as T;
}

export function wrapUntrustedPromptInput(label: string, value: string, maxLength = 2000): string {
  const sanitized = value
    .replace(/\r\n/g, '\n')
    .slice(0, maxLength)
    .trim();
  const safeTag = label.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  return `<${safeTag}>\n${sanitized}\n</${safeTag}>`;
}
