import { Logger, redactText, sanitizeMetadata } from '@core/logging/Logger';

describe('Logger & Secret Redactor (TC-SEC-005)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('redacts PRAGMA key / rekey statements and Bearer tokens from text', () => {
    const pragmaHex = `Failed executing PRAGMA key = "x'0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'"`;
    expect(redactText(pragmaHex)).toBe('Failed executing PRAGMA key = [REDACTED]');

    const pragmaPlain = `PRAGMA rekey = 'super-secret-key'`;
    expect(redactText(pragmaPlain)).toBe('PRAGMA rekey = [REDACTED]');

    const bearer = 'Authorization header Bearer ya29.a0ARrdaM_secretToken123 failed';
    expect(redactText(bearer)).toBe('Authorization header Bearer [REDACTED] failed');

    const inlineSecret = 'unlock failed passphrase="my secret phrase" token=abc12345';
    expect(redactText(inlineSecret)).toBe('unlock failed passphrase=[REDACTED] token=[REDACTED]');
  });

  it('redacts sensitive metadata keys recursively including arrays and preserves safe fields', () => {
    const dirty = {
      scopeName: 'backup',
      passphrase: 'correct horse battery staple',
      pinHash: 'hash-123',
      nested: {
        dek: 'deadbeef',
        cipherText: 'aaaa',
        details: ['Bearer secret.jwt.token', { secret: 'nope', count: 3 }],
      },
      durationMs: 42,
    };

    const sanitized = sanitizeMetadata(dirty);
    expect(sanitized).toEqual({
      scopeName: 'backup',
      passphrase: '[REDACTED]',
      pinHash: '[REDACTED]',
      nested: {
        dek: '[REDACTED]',
        cipherText: '[REDACTED]',
        details: ['Bearer [REDACTED]', { secret: '[REDACTED]', count: 3 }],
      },
      durationMs: 42,
    });
  });

  it('uses the [Finzera] log prefix and sanitizes error messages', () => {
    const infoSpy = jest.spyOn(console, 'info').mockImplementation(() => undefined);
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    Logger.info('Boot', 'Database ready', { schemaVersion: 1 });
    expect(infoSpy).toHaveBeenCalledWith('[Finzera][Boot] Database ready', { schemaVersion: 1 });

    Logger.warn('Drive', 'Header Bearer abc.def.ghi rejected');
    expect(warnSpy).toHaveBeenCalledWith('[Finzera][Drive] Header Bearer [REDACTED] rejected');

    Logger.error(
      'SQLCipher',
      'Open failed',
      new Error(`PRAGMA key = "x'aabbccdd'" failed`),
      { recoveryKey: '1234', attempt: 1 }
    );
    expect(errSpy).toHaveBeenCalledWith('[Finzera][SQLCipher] Open failed', {
      error: 'PRAGMA key = [REDACTED] failed',
      recoveryKey: '[REDACTED]',
      attempt: 1,
    });
  });
});
