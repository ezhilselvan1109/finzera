import fs from 'node:fs';
import path from 'node:path';

describe('CNG Android Config Plugins (TSK-0000-02, TC-MNT-001)', () => {
  const pluginsDir = path.resolve(__dirname, '../../../plugins');

  it('adapts all three CNG plugins strictly to Finzera package and native module names', () => {
    const sqlCipher = fs.readFileSync(path.join(pluginsDir, 'withSqlCipherOpenSsl.js'), 'utf8');
    const flagSecure = fs.readFileSync(path.join(pluginsDir, 'withFlagSecure.js'), 'utf8');
    const googleDrive = fs.readFileSync(path.join(pluginsDir, 'withGoogleDriveAuth.js'), 'utf8');

    expect(sqlCipher).toContain('@finzera/sqlcipher-openssl-start');
    expect(sqlCipher).toContain('finzeraOpensslPackage');
    expect(sqlCipher).not.toMatch(/ruvilo/i);

    expect(flagSecure).toContain('@finzera/flag-secure');
    expect(flagSecure).toContain('FinzeraFlagSecure');
    expect(flagSecure).toContain('com.finzera.app');
    expect(flagSecure).not.toMatch(/ruvilo/i);

    expect(googleDrive).toContain('@finzera/google-drive-auth-start');
    expect(googleDrive).toContain('FinzeraGoogleAuth');
    expect(googleDrive).toContain('com.finzera.app');
    expect(googleDrive).not.toMatch(/ruvilo/i);
  });
});
