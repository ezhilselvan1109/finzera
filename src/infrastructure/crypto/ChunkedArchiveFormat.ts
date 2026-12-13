import { z } from 'zod';
import { BackupError, RestoreError, ValidationError } from '@core/errors/AppError';
import {
  APPROVED_GCM_IV_BYTES,
  APPROVED_GCM_TAG_BYTES,
  APPROVED_KDF_ITERATIONS,
  APPROVED_KEY_BYTES,
  APPROVED_SALT_BYTES,
  bytesToHex,
  hexToBytes,
  type NativeCryptoProvider,
} from './CryptoService';

export const FZBAK_MAGIC_BYTES = new TextEncoder().encode('FZBAK1');
export const FZBAK_ENVELOPE_VERSION = 1 as const;
export const FZBAK_DEFAULT_CHUNK_SIZE_BYTES = 1024 * 1024;
export const FZBAK_MIN_CHUNK_SIZE_BYTES = 4096;

export type FzbakKeySlotType = 'PASSPHRASE' | 'RECOVERY_KEY';

export interface FzbakKeySlot {
  readonly slotType: FzbakKeySlotType;
  readonly saltHex: string;
  readonly kekWrapIvHex: string;
  readonly wrappedDekHex: string;
  readonly wrappedDekTagHex: string;
}

export interface FzbakEnvelopeHeader {
  readonly format: 'FZBAK1';
  readonly schemeVersion: 2;
  readonly cipher: 'AES-256-GCM';
  readonly kdf: 'PBKDF2-HMAC-SHA256';
  readonly kdfIterations: number;
  readonly chunkSizeBytes: number;
  readonly totalPlaintextBytes: number;
  readonly plaintextSha256Hex: string;
  readonly chunkCount: number;
  readonly baseNonceHex: string;
  readonly createdAtUtc: string;
  readonly keySlots: readonly FzbakKeySlot[];
}

export interface ParsedFzbakEnvelope {
  readonly header: FzbakEnvelopeHeader;
  readonly headerBytes: Uint8Array;
  readonly payloadOffset: number;
}

const fzbakKeySlotSchema = z.object({
  slotType: z.enum(['PASSPHRASE', 'RECOVERY_KEY']),
  saltHex: z.string().regex(/^[0-9a-f]{32}$/i),
  kekWrapIvHex: z.string().regex(/^[0-9a-f]{24}$/i),
  wrappedDekHex: z.string().regex(/^[0-9a-f]{64}$/i),
  wrappedDekTagHex: z.string().regex(/^[0-9a-f]{32}$/i),
});

const fzbakEnvelopeHeaderSchema = z.object({
  format: z.literal('FZBAK1'),
  schemeVersion: z.literal(2),
  cipher: z.literal('AES-256-GCM'),
  kdf: z.literal('PBKDF2-HMAC-SHA256'),
  kdfIterations: z.number().int().min(APPROVED_KDF_ITERATIONS),
  chunkSizeBytes: z.number().int().min(FZBAK_MIN_CHUNK_SIZE_BYTES),
  totalPlaintextBytes: z.number().int().min(0),
  plaintextSha256Hex: z.string().regex(/^[0-9a-f]{64}$/i),
  chunkCount: z.number().int().positive(),
  baseNonceHex: z.string().regex(/^[0-9a-f]{24}$/i),
  createdAtUtc: z.string().min(1),
  keySlots: z.array(fzbakKeySlotSchema).min(1),
});

function utf8(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function writeUint16BE(target: Uint8Array, offset: number, value: number): void {
  target[offset] = (value >>> 8) & 0xff;
  target[offset + 1] = value & 0xff;
}

function writeUint32BE(target: Uint8Array, offset: number, value: number): void {
  target[offset] = (value >>> 24) & 0xff;
  target[offset + 1] = (value >>> 16) & 0xff;
  target[offset + 2] = (value >>> 8) & 0xff;
  target[offset + 3] = value & 0xff;
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset]! << 8) | bytes[offset + 1]!) >>> 0;
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset]! << 24) |
      (bytes[offset + 1]! << 16) |
      (bytes[offset + 2]! << 8) |
      bytes[offset + 3]!) >>>
    0
  );
}

function concatUint8Arrays(parts: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (const part of parts) {
    total += part.length;
  }
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const part of parts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}

/**
 * Derives a unique 96-bit GCM nonce for chunk `chunkIndex` from a 12-byte base nonce.
 */
export function deriveChunkIv96(baseNonce: Uint8Array, chunkIndex: number): Uint8Array {
  if (baseNonce.length !== APPROVED_GCM_IV_BYTES) {
    throw new BackupError(`Expected ${APPROVED_GCM_IV_BYTES}-byte base nonce, got ${baseNonce.length}.`);
  }
  if (!Number.isInteger(chunkIndex) || chunkIndex < 0) {
    throw new BackupError(`Invalid chunk index: ${chunkIndex}`);
  }
  const iv = new Uint8Array(baseNonce);
  const idx = chunkIndex >>> 0;
  iv[8] ^= (idx >>> 24) & 0xff;
  iv[9] ^= (idx >>> 16) & 0xff;
  iv[10] ^= (idx >>> 8) & 0xff;
  iv[11] ^= idx & 0xff;
  return iv;
}

/**
 * Binds archive header SHA-256 + chunk index into every GCM authentication tag so
 * header tampering, chunk reordering, or chunk splicing immediately fails verification.
 */
export function buildChunkAad(headerSha256: Uint8Array, chunkIndex: number): Uint8Array {
  if (headerSha256.length !== 32) {
    throw new BackupError('Header digest for AAD must be 32 bytes.');
  }
  const aad = new Uint8Array(36);
  aad.set(headerSha256, 0);
  writeUint32BE(aad, 32, chunkIndex);
  return aad;
}

async function wrapDekForSecret(
  crypto: NativeCryptoProvider,
  dek: Uint8Array,
  secret: string,
  slotType: FzbakKeySlotType,
  kdfIterations: number
): Promise<FzbakKeySlot> {
  if (secret.length === 0) {
    throw new ValidationError(`${slotType} secret cannot be empty.`);
  }
  const salt = await crypto.randomBytes(APPROVED_SALT_BYTES);
  const kek = await crypto.pbkdf2HmacSha256(utf8(secret), salt, kdfIterations, APPROVED_KEY_BYTES);
  const kekWrapIv = await crypto.randomBytes(APPROVED_GCM_IV_BYTES);
  const wrapped = await crypto.aes256GcmEncrypt({
    key: kek,
    iv: kekWrapIv,
    plaintext: dek,
    aad: utf8(`FZBAK1-KEYWRAP:${slotType}`),
  });
  return {
    slotType,
    saltHex: bytesToHex(salt),
    kekWrapIvHex: bytesToHex(kekWrapIv),
    wrappedDekHex: bytesToHex(wrapped.ciphertext),
    wrappedDekTagHex: bytesToHex(wrapped.tag),
  };
}

async function unwrapDekWithSecret(
  crypto: NativeCryptoProvider,
  header: FzbakEnvelopeHeader,
  secret: string
): Promise<{ dek: Uint8Array; slotType: FzbakKeySlotType }> {
  if (!secret || secret.length === 0) {
    throw new RestoreError('Backup passphrase or recovery key is required.');
  }
  for (const slot of header.keySlots) {
    try {
      const salt = hexToBytes(slot.saltHex);
      const kek = await crypto.pbkdf2HmacSha256(
        utf8(secret),
        salt,
        header.kdfIterations,
        APPROVED_KEY_BYTES
      );
      const iv = hexToBytes(slot.kekWrapIvHex);
      const ciphertext = hexToBytes(slot.wrappedDekHex);
      const tag = hexToBytes(slot.wrappedDekTagHex);
      const dek = await crypto.aes256GcmDecrypt({
        key: kek,
        iv,
        tag,
        ciphertext,
        aad: utf8(`FZBAK1-KEYWRAP:${slot.slotType}`),
      });
      if (dek.length === APPROVED_KEY_BYTES) {
        return { dek, slotType: slot.slotType };
      }
    } catch {
      // Try next key slot before failing closed.
    }
  }
  throw new RestoreError('Incorrect backup passphrase or recovery key.');
}

export function inspectFzbakEnvelope(bytes: Uint8Array): ParsedFzbakEnvelope {
  const minPrefix = FZBAK_MAGIC_BYTES.length + 2 + 4;
  if (bytes.length < minPrefix) {
    throw new RestoreError('File is too short to be a valid .fzbak encrypted archive.');
  }
  for (let i = 0; i < FZBAK_MAGIC_BYTES.length; i++) {
    if (bytes[i] !== FZBAK_MAGIC_BYTES[i]) {
      throw new RestoreError('Invalid backup file header (expected FZBAK1).');
    }
  }
  const formatVersion = readUint16BE(bytes, FZBAK_MAGIC_BYTES.length);
  if (formatVersion !== FZBAK_ENVELOPE_VERSION) {
    throw new RestoreError(`Unsupported .fzbak envelope version: ${formatVersion}.`);
  }
  const headerLen = readUint32BE(bytes, FZBAK_MAGIC_BYTES.length + 2);
  const headerStart = minPrefix;
  const headerEnd = headerStart + headerLen;
  if (headerLen <= 0 || headerLen > 1024 * 1024 || headerEnd > bytes.length) {
    throw new RestoreError('Corrupted .fzbak envelope header length.');
  }
  const headerBytes = bytes.slice(headerStart, headerEnd);
  let headerObj: unknown;
  try {
    headerObj = JSON.parse(new TextDecoder().decode(headerBytes));
  } catch {
    throw new RestoreError('Backup envelope header JSON is malformed.');
  }
  const parsed = fzbakEnvelopeHeaderSchema.safeParse(headerObj);
  if (!parsed.success) {
    throw new RestoreError(
      'Backup envelope header failed security schema validation.',
      parsed.error.issues[0]?.message
    );
  }
  return {
    header: parsed.data,
    headerBytes,
    payloadOffset: headerEnd,
  };
}

export interface EncryptFzbakParams {
  readonly plaintext: Uint8Array;
  readonly passphrase: string;
  readonly recoveryKey?: string | null;
  readonly createdAtUtc: string;
  readonly crypto: NativeCryptoProvider;
  readonly chunkSizeBytes?: number;
  readonly kdfIterations?: number;
}

export interface StreamingEncryptFzbakParams {
  readonly totalPlaintextBytes: number;
  readonly plaintextSha256Hex: string;
  readonly readPlaintextChunks: (
    chunkSizeBytes: number,
    onChunk: (chunk: Uint8Array) => Promise<void>
  ) => Promise<void>;
  readonly writeOutputBytes: (bytes: Uint8Array) => Promise<void>;
  readonly passphrase: string;
  readonly recoveryKey?: string | null;
  readonly createdAtUtc: string;
  readonly crypto: NativeCryptoProvider;
  readonly chunkSizeBytes?: number;
  readonly kdfIterations?: number;
}

/**
 * Streams plaintext chunks directly into an encrypted `.fzbak` (`FZBAK1`) container
 * with 600,000-iteration PBKDF2-HMAC-SHA256 KEK wrapping + AES-256-GCM chunks.
 */
export async function streamEncryptFzbakArchive(
  params: StreamingEncryptFzbakParams
): Promise<FzbakEnvelopeHeader> {
  const chunkSize = params.chunkSizeBytes ?? FZBAK_DEFAULT_CHUNK_SIZE_BYTES;
  const kdfIterations = params.kdfIterations ?? APPROVED_KDF_ITERATIONS;
  if (!Number.isInteger(chunkSize) || chunkSize < FZBAK_MIN_CHUNK_SIZE_BYTES) {
    throw new BackupError(`Invalid chunk size: ${chunkSize}`);
  }

  const dek = await params.crypto.randomBytes(APPROVED_KEY_BYTES);
  const baseNonce = await params.crypto.randomBytes(APPROVED_GCM_IV_BYTES);
  const slots: FzbakKeySlot[] = [
    await wrapDekForSecret(params.crypto, dek, params.passphrase, 'PASSPHRASE', kdfIterations),
  ];
  if (params.recoveryKey && params.recoveryKey.trim().length > 0) {
    slots.push(
      await wrapDekForSecret(params.crypto, dek, params.recoveryKey.trim(), 'RECOVERY_KEY', kdfIterations)
    );
  }

  const expectedChunkCount = Math.max(1, Math.ceil(params.totalPlaintextBytes / chunkSize));
  const header: FzbakEnvelopeHeader = {
    format: 'FZBAK1',
    schemeVersion: 2,
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-HMAC-SHA256',
    kdfIterations,
    chunkSizeBytes: chunkSize,
    totalPlaintextBytes: params.totalPlaintextBytes,
    plaintextSha256Hex: params.plaintextSha256Hex.toLowerCase(),
    chunkCount: expectedChunkCount,
    baseNonceHex: bytesToHex(baseNonce),
    createdAtUtc: params.createdAtUtc,
    keySlots: slots,
  };

  const headerBytes = utf8(JSON.stringify(header));
  const headerSha = await params.crypto.sha256(headerBytes);

  const preamble = new Uint8Array(FZBAK_MAGIC_BYTES.length + 2 + 4);
  preamble.set(FZBAK_MAGIC_BYTES, 0);
  writeUint16BE(preamble, FZBAK_MAGIC_BYTES.length, FZBAK_ENVELOPE_VERSION);
  writeUint32BE(preamble, FZBAK_MAGIC_BYTES.length + 2, headerBytes.length);

  await params.writeOutputBytes(preamble);
  await params.writeOutputBytes(headerBytes);

  let chunkIndex = 0;
  let totalSeen = 0;
  const incrementalSha = params.crypto.createSha256Hasher?.() ?? null;
  const fallbackChunks: Uint8Array[] = incrementalSha ? [] : [];

  await params.readPlaintextChunks(chunkSize, async (plainChunk) => {
    totalSeen += plainChunk.length;
    if (incrementalSha) {
      incrementalSha.update(plainChunk);
    } else {
      fallbackChunks.push(plainChunk);
    }
    const iv = deriveChunkIv96(baseNonce, chunkIndex);
    const aad = buildChunkAad(headerSha, chunkIndex);
    const sealed = await params.crypto.aes256GcmEncrypt({
      key: dek,
      iv,
      plaintext: plainChunk,
      aad,
    });
    const recordHeader = new Uint8Array(4 + APPROVED_GCM_IV_BYTES + APPROVED_GCM_TAG_BYTES + 4);
    writeUint32BE(recordHeader, 0, chunkIndex);
    recordHeader.set(iv, 4);
    recordHeader.set(sealed.tag, 4 + APPROVED_GCM_IV_BYTES);
    writeUint32BE(recordHeader, 4 + APPROVED_GCM_IV_BYTES + APPROVED_GCM_TAG_BYTES, sealed.ciphertext.length);
    await params.writeOutputBytes(recordHeader);
    await params.writeOutputBytes(sealed.ciphertext);
    chunkIndex += 1;
  });

  if (params.totalPlaintextBytes === 0 && chunkIndex === 0) {
    const empty = new Uint8Array(0);
    const iv = deriveChunkIv96(baseNonce, 0);
    const aad = buildChunkAad(headerSha, 0);
    const sealed = await params.crypto.aes256GcmEncrypt({
      key: dek,
      iv,
      plaintext: empty,
      aad,
    });
    const recordHeader = new Uint8Array(4 + APPROVED_GCM_IV_BYTES + APPROVED_GCM_TAG_BYTES + 4);
    writeUint32BE(recordHeader, 0, 0);
    recordHeader.set(iv, 4);
    recordHeader.set(sealed.tag, 4 + APPROVED_GCM_IV_BYTES);
    writeUint32BE(recordHeader, 4 + APPROVED_GCM_IV_BYTES + APPROVED_GCM_TAG_BYTES, sealed.ciphertext.length);
    await params.writeOutputBytes(recordHeader);
    await params.writeOutputBytes(sealed.ciphertext);
    chunkIndex = 1;
  }

  const computedHex = bytesToHex(
    incrementalSha ? incrementalSha.digest() : await params.crypto.sha256(concatUint8Arrays(fallbackChunks))
  );
  if (totalSeen !== params.totalPlaintextBytes || computedHex !== header.plaintextSha256Hex) {
    throw new BackupError('Streaming encryption observed plaintext size or SHA-256 mismatch.');
  }
  if (chunkIndex !== expectedChunkCount) {
    throw new BackupError('Streaming encryption chunk count did not match header metadata.');
  }

  return header;
}

export async function encryptPayloadToFzbak(params: EncryptFzbakParams): Promise<Uint8Array> {
  const plaintextSha = bytesToHex(await params.crypto.sha256(params.plaintext));
  const outParts: Uint8Array[] = [];
  await streamEncryptFzbakArchive({
    totalPlaintextBytes: params.plaintext.length,
    plaintextSha256Hex: plaintextSha,
    async readPlaintextChunks(chunkSize, onChunk) {
      if (params.plaintext.length === 0) {
        await onChunk(new Uint8Array(0));
        return;
      }
      for (let off = 0; off < params.plaintext.length; off += chunkSize) {
        await onChunk(params.plaintext.slice(off, Math.min(off + chunkSize, params.plaintext.length)));
      }
    },
    async writeOutputBytes(bytes) {
      outParts.push(bytes);
    },
    passphrase: params.passphrase,
    recoveryKey: params.recoveryKey,
    createdAtUtc: params.createdAtUtc,
    crypto: params.crypto,
    chunkSizeBytes: params.chunkSizeBytes,
    kdfIterations: params.kdfIterations,
  });
  return concatUint8Arrays(outParts);
}

export interface DecryptFzbakResult {
  readonly plaintext: Uint8Array;
  readonly header: FzbakEnvelopeHeader;
  readonly verifiedSlotType: FzbakKeySlotType;
}

export async function decryptFzbakToPayload(params: {
  readonly archiveBytes: Uint8Array;
  readonly secret: string;
  readonly crypto: NativeCryptoProvider;
}): Promise<DecryptFzbakResult> {
  const { header, headerBytes, payloadOffset } = inspectFzbakEnvelope(params.archiveBytes);
  const { dek, slotType } = await unwrapDekWithSecret(params.crypto, header, params.secret);

  const headerSha = await params.crypto.sha256(headerBytes);
  const baseNonce = hexToBytes(header.baseNonceHex);

  const decryptedChunks: Uint8Array[] = [];
  const hasher = params.crypto.createSha256Hasher?.() ?? null;
  let cursor = payloadOffset;
  let totalPlaintext = 0;

  for (let expectedIdx = 0; expectedIdx < header.chunkCount; expectedIdx++) {
    const fixedMetaLen = 4 + APPROVED_GCM_IV_BYTES + APPROVED_GCM_TAG_BYTES + 4;
    if (cursor + fixedMetaLen > params.archiveBytes.length) {
      throw new RestoreError(`Backup archive truncated inside chunk ${expectedIdx}.`);
    }
    const recordedIdx = readUint32BE(params.archiveBytes, cursor);
    cursor += 4;
    if (recordedIdx !== expectedIdx) {
      throw new RestoreError(`Backup chunk sequence mismatch at index ${expectedIdx}.`);
    }

    const storedIv = params.archiveBytes.slice(cursor, cursor + APPROVED_GCM_IV_BYTES);
    cursor += APPROVED_GCM_IV_BYTES;
    const expectedIv = deriveChunkIv96(baseNonce, expectedIdx);
    for (let b = 0; b < APPROVED_GCM_IV_BYTES; b++) {
      if (storedIv[b] !== expectedIv[b]) {
        throw new RestoreError(`Backup chunk nonce verification failed at chunk ${expectedIdx}.`);
      }
    }

    const tag = params.archiveBytes.slice(cursor, cursor + APPROVED_GCM_TAG_BYTES);
    cursor += APPROVED_GCM_TAG_BYTES;
    const cipherLen = readUint32BE(params.archiveBytes, cursor);
    cursor += 4;

    if (cursor + cipherLen > params.archiveBytes.length) {
      throw new RestoreError(`Backup chunk ciphertext truncated at index ${expectedIdx}.`);
    }
    const ciphertext = params.archiveBytes.slice(cursor, cursor + cipherLen);
    cursor += cipherLen;

    const aad = buildChunkAad(headerSha, expectedIdx);
    const plainChunk = await params.crypto.aes256GcmDecrypt({
      key: dek,
      iv: expectedIv,
      tag,
      ciphertext,
      aad,
    });
    decryptedChunks.push(plainChunk);
    hasher?.update(plainChunk);
    totalPlaintext += plainChunk.length;
  }

  if (cursor !== params.archiveBytes.length) {
    throw new RestoreError('Unexpected trailing bytes detected after encrypted backup chunks.');
  }
  if (totalPlaintext !== header.totalPlaintextBytes) {
    throw new RestoreError('Decrypted backup size does not match envelope header metadata.');
  }
  const fullPlaintext = concatUint8Arrays(decryptedChunks);
  const actualShaHex = bytesToHex(
    hasher ? hasher.digest() : await params.crypto.sha256(fullPlaintext)
  );
  if (actualShaHex !== header.plaintextSha256Hex.toLowerCase()) {
    throw new RestoreError('Decrypted backup SHA-256 integrity verification failed.');
  }

  return {
    plaintext: fullPlaintext,
    header,
    verifiedSlotType: slotType,
  };
}
