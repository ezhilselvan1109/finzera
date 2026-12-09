const SENSITIVE_KEY_PATTERN =
  /(passphrase|password|pin|secret|token|key|keyhex|dek|kek|cipher|authorization|recovery)/i;

const PRAGMA_KEY_PATTERN =
  /(PRAGMA\s+(?:rekey|key)\s*=\s*)("x'[0-9a-fA-F]+'"|'x''[0-9a-fA-F]+'''|'[^']*'|"[^"]*"|\S+)/gi;

const BEARER_PATTERN = /(Bearer\s+)[A-Za-z0-9._~+/-]+=*/gi;

const INLINE_SECRET_ASSIGNMENT_PATTERN =
  /(\b(?:passphrase|password|pin_hash|pinHash|secret|access_token|refresh_token|id_token|token|keyHex|dek|kek|cipher_key|recovery_key)\b\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;}]+)/gi;

export function redactText(input: string): string {
  return input
    .replace(PRAGMA_KEY_PATTERN, '$1[REDACTED]')
    .replace(BEARER_PATTERN, '$1[REDACTED]')
    .replace(INLINE_SECRET_ASSIGNMENT_PATTERN, '$1[REDACTED]');
}

function sanitizeValue(value: unknown, seen: WeakSet<object>): unknown {
  if (typeof value === 'string') {
    return redactText(value);
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, seen));
  }

  if (value instanceof Error) {
    return redactText(value.message);
  }

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(k)) {
      clean[k] = '[REDACTED]';
    } else {
      clean[k] = sanitizeValue(v, seen);
    }
  }
  return clean;
}

export function sanitizeMetadata(
  meta?: Record<string, unknown>
): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  return sanitizeValue(meta, new WeakSet<object>()) as Record<string, unknown>;
}

export const Logger = {
  info(scope: string, message: string, meta?: Record<string, unknown>): void {
    const safeMsg = redactText(message);
    const safeMeta = sanitizeMetadata(meta);
    if (safeMeta) {
      console.info(`[Finzera][${scope}] ${safeMsg}`, safeMeta);
    } else {
      console.info(`[Finzera][${scope}] ${safeMsg}`);
    }
  },

  warn(scope: string, message: string, meta?: Record<string, unknown>): void {
    const safeMsg = redactText(message);
    const safeMeta = sanitizeMetadata(meta);
    if (safeMeta) {
      console.warn(`[Finzera][${scope}] ${safeMsg}`, safeMeta);
    } else {
      console.warn(`[Finzera][${scope}] ${safeMsg}`);
    }
  },

  error(scope: string, message: string, err?: unknown, meta?: Record<string, unknown>): void {
    const safeMsg = redactText(message);
    const errText =
      err instanceof Error ? redactText(err.message) : err !== undefined ? redactText(String(err)) : undefined;
    const safeMeta = sanitizeMetadata(meta);
    console.error(`[Finzera][${scope}] ${safeMsg}`, {
      error: errText,
      ...safeMeta,
    });
  },
};
