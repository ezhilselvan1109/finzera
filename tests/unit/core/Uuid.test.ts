import { formatUuidV4FromBytes, generateUuidV4 } from '@shared/utils/uuid';

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('UUID v4 CSPRNG helper', () => {
  const originalCryptoDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');

  afterEach(() => {
    jest.resetModules();
    jest.dontMock('react-native-quick-crypto');
    if (originalCryptoDescriptor) {
      Object.defineProperty(globalThis, 'crypto', originalCryptoDescriptor);
    }
  });

  it('sets RFC 4122 version 4 and variant bits when formatting 16 bytes', () => {
    const bytes = new Uint8Array(16).fill(0xff);
    const formatted = formatUuidV4FromBytes(bytes);

    expect(formatted).toMatch(UUID_V4_REGEX);
    expect(formatted).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
  });

  it('uses react-native-quick-crypto randomBytes(16) when globalThis.crypto is undefined', () => {
    Object.defineProperty(globalThis, 'crypto', {
      configurable: true,
      writable: true,
      value: undefined,
    });

    const randomBytesMock = jest.fn((size: number) => {
      const out = new Uint8Array(size);
      for (let i = 0; i < size; i++) {
        out[i] = i + 1;
      }
      return out;
    });

    jest.resetModules();
    jest.doMock('react-native-quick-crypto', () => ({
      randomBytes: randomBytesMock,
    }));

    let isolatedGenerateUuidV4: () => string = () => '';
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('@shared/utils/uuid') as { generateUuidV4: () => string };
      isolatedGenerateUuidV4 = mod.generateUuidV4;
    });

    const uuid = isolatedGenerateUuidV4();
    expect(randomBytesMock).toHaveBeenCalledWith(16);
    expect(uuid).toMatch(UUID_V4_REGEX);
  });

  it('fails closed with StorageError when both globalThis.crypto and quick-crypto are unavailable', () => {
    Object.defineProperty(globalThis, 'crypto', {
      configurable: true,
      writable: true,
      value: undefined,
    });

    jest.resetModules();
    jest.doMock('react-native-quick-crypto', () => {
      throw new Error('Native module unavailable');
    });

    let isolatedGenerateUuidV4: () => string = () => '';
    let IsolatedStorageError: new (msg: string) => Error;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const errorsMod = require('@core/errors/AppError') as {
        StorageError: new (msg: string) => Error;
      };
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('@shared/utils/uuid') as { generateUuidV4: () => string };
      IsolatedStorageError = errorsMod.StorageError;
      isolatedGenerateUuidV4 = mod.generateUuidV4;
    });

    expect(() => isolatedGenerateUuidV4()).toThrow(IsolatedStorageError!);
    expect(() => isolatedGenerateUuidV4()).toThrow(
      'No CSPRNG source available for UUID generation.',
    );
  });

  it('uses provided 16-byte entropy before consulting quick-crypto', () => {
    Object.defineProperty(globalThis, 'crypto', {
      configurable: true,
      writable: true,
      value: undefined,
    });

    const sample = new Uint8Array(16);
    const uuid = generateUuidV4(sample);
    expect(uuid).toBe('00000000-0000-4000-8000-000000000000');
  });
});
