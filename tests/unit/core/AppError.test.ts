import {
  AppError,
  BackupError,
  CryptoProviderNotConfiguredError,
  DatabaseError,
  DomainRuleError,
  EncryptionKeyError,
  FxRateUnavailableError,
  MigrationError,
  RestoreError,
  SecurityError,
  StorageError,
  ValidationError,
} from '@core/errors/AppError';

describe('AppError hierarchy', () => {
  it('preserves prototype chain, error code, name, and optional causeDetail across subclasses', () => {
    const cases: Array<{ err: AppError; code: AppError['code']; name: string }> = [
      { err: new ValidationError('bad input', 'field=amount'), code: 'VALIDATION_ERROR', name: 'ValidationError' },
      { err: new DomainRuleError('from === to'), code: 'DOMAIN_RULE_ERROR', name: 'DomainRuleError' },
      { err: new DatabaseError('locked'), code: 'DATABASE_ERROR', name: 'DatabaseError' },
      { err: new EncryptionKeyError('bad key'), code: 'ENCRYPTION_KEY_ERROR', name: 'EncryptionKeyError' },
      { err: new MigrationError('gap'), code: 'MIGRATION_ERROR', name: 'MigrationError' },
      { err: new StorageError('io'), code: 'STORAGE_ERROR', name: 'StorageError' },
      { err: new SecurityError('lockout'), code: 'SECURITY_ERROR', name: 'SecurityError' },
      {
        err: new CryptoProviderNotConfiguredError('missing jsi'),
        code: 'CRYPTO_PROVIDER_NOT_CONFIGURED',
        name: 'CryptoProviderNotConfiguredError',
      },
      { err: new BackupError('upload fail'), code: 'BACKUP_ERROR', name: 'BackupError' },
      { err: new RestoreError('bad tag'), code: 'RESTORE_ERROR', name: 'RestoreError' },
    ];

    for (const item of cases) {
      expect(item.err).toBeInstanceOf(Error);
      expect(item.err).toBeInstanceOf(AppError);
      expect(item.err.code).toBe(item.code);
      expect(item.err.name).toBe(item.name);
    }

    expect(cases[0].err.causeDetail).toBe('field=amount');
  });

  it('tracks currency pair context cleanly on FxRateUnavailableError', () => {
    const fxErr = new FxRateUnavailableError('EUR', 'INR');
    expect(fxErr).toBeInstanceOf(AppError);
    expect(fxErr.code).toBe('FX_RATE_UNAVAILABLE');
    expect(fxErr.fromCurrency).toBe('EUR');
    expect(fxErr.toCurrency).toBe('INR');
    expect(fxErr.message).toContain('EUR -> INR');
  });
});
