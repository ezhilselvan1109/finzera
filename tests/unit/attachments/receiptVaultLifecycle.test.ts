jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));
jest.mock('expo-file-system', () => ({ Directory: jest.fn(), File: jest.fn(), Paths: {} }));
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn().mockResolvedValue(false),
  isEnrolledAsync: jest.fn().mockResolvedValue(false),
  authenticateAsync: jest.fn().mockResolvedValue({ success: false }),
}));

/* eslint-disable @typescript-eslint/no-explicit-any */
import React from 'react';

jest.mock('react', () => {
  const actual = jest.requireActual<typeof import('react')>('react');
  return {
    ...actual,
    useState: <T,>(initial: T | (() => T)) => [
      typeof initial === 'function' ? (initial as () => T)() : initial,
      jest.fn(),
    ],
    useEffect: () => undefined,
    useLayoutEffect: () => undefined,
    useRef: <T,>(initial: T) => ({ current: initial }),
    useCallback: <T extends (...args: any[]) => unknown>(fn: T) => fn,
    useMemo: <T,>(factory: () => T) => factory(),
    useContext: <T,>(context: React.Context<T> & { _currentValue?: T }) =>
      context._currentValue as T,
    useSyncExternalStore: <T,>(_subscribe: () => () => void, getSnapshot: () => T) =>
      getSnapshot(),
    useDebugValue: () => undefined,
    useId: () => ':finzera-att-test:',
  };
});

jest.mock('react-native', () => {
  const mk = (name: string) => {
    const Comp = (props: Record<string, unknown>) =>
      React.createElement(name, props, props?.children as React.ReactNode);
    Comp.displayName = name;
    return Comp;
  };
  return {
    Platform: { OS: 'android' },
    StyleSheet: {
      create: <T extends Record<string, unknown>>(s: T) => s,
      flatten: (s: unknown) => s,
      absoluteFill: {},
      absoluteFillObject: {},
    },
    Appearance: { getColorScheme: () => 'light', addChangeListener: () => ({ remove: jest.fn() }) },
    Dimensions: { get: () => ({ width: 390, height: 844 }) },
    Keyboard: { metrics: () => undefined, addListener: () => ({ remove: jest.fn() }), dismiss: jest.fn() },
    BackHandler: { addEventListener: () => ({ remove: jest.fn() }), exitApp: jest.fn() },
    AppState: { currentState: 'active', addEventListener: () => ({ remove: jest.fn() }) },
    NativeModules: {},
    ActivityIndicator: mk('ActivityIndicator'),
    Image: mk('Image'),
    Modal: mk('Modal'),
    Pressable: mk('Pressable'),
    ScrollView: mk('ScrollView'),
    Text: mk('Text'),
    TextInput: mk('TextInput'),
    View: mk('View'),
  };
});

jest.mock('react-native-svg', () => {
  const mk = (name: string) => {
    const Comp = (props: Record<string, unknown>) =>
      React.createElement(name, props, props?.children as React.ReactNode);
    Comp.displayName = name;
    return Comp;
  };
  return {
    __esModule: true,
    default: mk('Svg'),
    Svg: mk('Svg'),
    Circle: mk('Circle'),
    Line: mk('Line'),
    Path: mk('Path'),
    Polyline: mk('Polyline'),
    Rect: mk('Rect'),
  };
});

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: (props: Record<string, unknown>) =>
    React.createElement('LinearGradient', props, props?.children as React.ReactNode),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaInsetsContext: React.createContext({ top: 24, bottom: 16, left: 0, right: 0 }),
}));

import { initializeAppContainer, resetAppContainerForTests } from '@app/container';
import type { LocalDate } from '@core/domain/LocalDate';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { SQLiteConnection } from '@database/types';
import { AttachmentFullscreenModal } from '@features/attachments/components/AttachmentFullscreenModal';
import { TransactionAttachmentsCard } from '@features/attachments/components/TransactionAttachmentsCard';
import { MAX_ATTACHMENT_SIZE_BYTES } from '@features/attachments/domain/AttachmentPolicy';
import { ReceiptsVaultScreen } from '@features/attachments/screens/ReceiptsVaultScreen';
import {
  ExpoAttachmentStorageAdapter,
  type PickedReceiptAsset,
  type ReceiptPickerPort,
} from '@infra/storage/AttachmentStoragePort';
import type { FileSystemPort } from '@infra/storage/FileSystemPort';
import {
  InMemorySecureStore,
  createNodeSqliteConnection,
  createNodeTestCryptoProvider,
} from '../../helpers/nodeSqliteConnection';

class InMemoryFileSystemPort implements FileSystemPort {
  readonly files = new Map<string, Uint8Array>();

  async exists(path: string): Promise<boolean> {
    return this.files.has(path);
  }
  async readText(path: string): Promise<string> {
    return Buffer.from(this.files.get(path) ?? []).toString('utf8');
  }
  async writeTextAtomic(path: string, contents: string): Promise<void> {
    this.files.set(path, new Uint8Array(Buffer.from(contents, 'utf8')));
  }
  async copyFile(fromPath: string, toPath: string): Promise<void> {
    const src = this.files.get(fromPath);
    if (!src) throw new Error(`Missing source ${fromPath}`);
    this.files.set(toPath, new Uint8Array(src));
  }
  async deleteFileIfExists(path: string): Promise<void> {
    this.files.delete(path);
  }
  async ensureDirectory(): Promise<void> {}
  async readBytes(path: string): Promise<Uint8Array> {
    const bytes = this.files.get(path);
    if (!bytes) throw new Error(`Missing ${path}`);
    return bytes;
  }
  async writeBytesAtomic(path: string, bytes: Uint8Array): Promise<void> {
    this.files.set(path, new Uint8Array(bytes));
  }
  async getFileSize(path: string): Promise<number | null> {
    return this.files.get(path)?.length ?? null;
  }
  async readFileInChunks(
    path: string,
    chunkBytes: number,
    onChunk: (chunk: Uint8Array) => Promise<void> | void
  ): Promise<void> {
    const full = this.files.get(path);
    if (!full) throw new Error(`Missing ${path}`);
    for (let offset = 0; offset < full.length; offset += chunkBytes) {
      await onChunk(full.subarray(offset, Math.min(full.length, offset + chunkBytes)));
    }
  }
  async listFilesRecursive(dirPath: string): Promise<string[]> {
    const prefix = dirPath.replace(/\/+$/, '') + '/';
    const out: string[] = [];
    for (const k of this.files.keys()) {
      if (k.startsWith(prefix)) {
        out.push(k.slice(prefix.length));
      }
    }
    return out;
  }
}

function collectText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(' ');
  if (React.isValidElement(node)) {
    const el = node as React.ReactElement<any>;
    if (typeof el.type === 'function') {
      try {
        return collectText((el.type as (p: any) => React.ReactNode)(el.props));
      } catch {
        return '';
      }
    }
    return collectText(el.props?.children);
  }
  return '';
}

describe('TSK-1801-01 / FEAT-18-01: Receipt Attachments & SHA-256 Vault (TC-RCP-001, TC-BAK-003)', () => {
  let conn: SQLiteConnection;
  let memFs: InMemoryFileSystemPort;

  beforeEach(async () => {
    resetAppContainerForTests();
    useSessionStore.getState().resetSessionState();
    conn = await createNodeSqliteConnection();
    memFs = new InMemoryFileSystemPort();
  });

  afterEach(async () => {
    await conn.closeAsync();
    resetAppContainerForTests();
  });

  it('stores JPEG/PDF receipts <= 15 MiB with SHA-256, rejects > 15 MiB or disallowed MIME, detects missing/tampered files, and cleans orphans', async () => {
    const docRoot = 'file:///finzera-doc';
    const crypto = createNodeTestCryptoProvider();
    const storage = new ExpoAttachmentStorageAdapter(docRoot, memFs, crypto);

    const pickerStub: ReceiptPickerPort = {
      captureFromCamera: async () => ({
        uri: 'file:///cache/camera_bill.jpg',
        fileName: 'dinner_bill.jpg',
        mimeType: 'image/jpeg',
        fileSizeBytes: 256,
      }),
      pickFromGallery: async () => ({
        uri: 'file:///cache/warranty.png',
        fileName: 'warranty.png',
        mimeType: 'image/png',
        fileSizeBytes: 128,
      }),
      pickDocument: async () => ({
        uri: 'file:///cache/invoice.pdf',
        fileName: 'invoice_2026.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 512,
      }),
    };

    memFs.files.set('file:///cache/camera_bill.jpg', new Uint8Array(256).fill(0xab));
    memFs.files.set('file:///cache/warranty.png', new Uint8Array(128).fill(0xcd));
    memFs.files.set('file:///cache/invoice.pdf', new Uint8Array(512).fill(0xef));

    const container = await initializeAppContainer({
      connectionOverride: conn,
      sqlCipherVersionOverride: '4.7.0 community',
      keyStore: new InMemorySecureStore(),
      crypto,
      fs: memFs,
      attachmentStoragePort: storage,
      receiptPickerPort: pickerStub,
      documentDirectoryUri: docRoot,
      cacheDirectoryUri: 'file:///finzera-cache',
    });
    await container.ledger.categoryUseCases.seedDefaultCategories();
    const expCat = (await container.ledger.categoryUseCases.listCategories()).find(
      (c) => c.txType === 'EXPENSE'
    )!;
    const bank = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'Main Bank',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(200_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const tx = await container.ledger.txUseCases.createExpense({
      amountMinor: toMoneyMinorUnits(45_000),
      accountId: bank.id,
      categoryId: expCat.id,
      txDate: '2026-04-10' as LocalDate,
      txTime: '14:15',
      title: 'Hotel Dinner',
    });

    const camAtt = await container.ledger.attachmentUseCases.pickCameraAndAttach(tx.id);
    const pdfAtt = await container.ledger.attachmentUseCases.pickDocumentAndAttach(tx.id);
    expect(camAtt).not.toBeNull();
    expect(pdfAtt).not.toBeNull();
    expect(camAtt!.relativePath).toMatch(/^attachments\/2026\/.+\.jpg$/);
    expect(pdfAtt!.relativePath).toMatch(/^attachments\/2026\/.+\.pdf$/);
    expect(camAtt!.sha256Hex).toHaveLength(64);
    expect(camAtt!.integrityStatus).toBe('VERIFIED');

    // Reject oversized > 15 MiB before copying
    await expect(
      container.ledger.attachmentUseCases.attachPickedAsset({
        transactionId: tx.id,
        asset: {
          uri: 'file:///cache/huge.jpg',
          fileName: 'huge.jpg',
          mimeType: 'image/jpeg',
          fileSizeBytes: MAX_ATTACHMENT_SIZE_BYTES + 1,
        } satisfies PickedReceiptAsset,
      })
    ).rejects.toThrow(/15 MiB/i);

    // Reject disallowed MIME type (executable/apk)
    memFs.files.set('file:///cache/evil.apk', new Uint8Array(64).fill(0x01));
    await expect(
      container.ledger.attachmentUseCases.attachPickedAsset({
        transactionId: tx.id,
        asset: {
          uri: 'file:///cache/evil.apk',
          fileName: 'payload.apk',
          mimeType: 'application/vnd.android.package-archive',
          fileSizeBytes: 64,
        },
      })
    ).rejects.toThrow(/Unsupported attachment format/i);

    // Corrupted / altered file on disk -> TAMPERED
    const storedPdfUri = `${docRoot}/${pdfAtt!.relativePath}`;
    const tampered = new Uint8Array(memFs.files.get(storedPdfUri)!);
    tampered[0] = tampered[0]! ^ 0xff;
    memFs.files.set(storedPdfUri, tampered);

    // Missing file on disk -> MISSING
    const storedCamUri = `${docRoot}/${camAtt!.relativePath}`;
    memFs.files.delete(storedCamUri);

    const vaultAfterCorruption = await container.ledger.attachmentUseCases.listVault({
      kind: 'ALL',
    });
    const camRow = vaultAfterCorruption.find((i) => i.id === camAtt!.id)!;
    const pdfRow = vaultAfterCorruption.find((i) => i.id === pdfAtt!.id)!;
    expect(camRow.integrityStatus).toBe('MISSING');
    expect(pdfRow.integrityStatus).toBe('TAMPERED');

    // Retained relative path index for TC-BAK-003 backup archival + orphan disk cleanup
    const activeRel = await container.ledger.attachmentRepo.listAllReferencedRelativePaths();
    expect(activeRel.has(pdfAtt!.relativePath)).toBe(true);

    memFs.files.set(`${docRoot}/attachments/2026/orphan_leftover.jpg`, new Uint8Array(32));
    const cleaned = await container.ledger.attachmentUseCases.cleanupOrphanFiles();
    expect(cleaned).toBe(1);
    expect(memFs.files.has(`${docRoot}/attachments/2026/orphan_leftover.jpg`)).toBe(false);

    // Delete PDF attachment removes metadata & file
    await container.ledger.attachmentUseCases.removeAttachment(pdfAtt!.id, true);
    expect(memFs.files.has(storedPdfUri)).toBe(false);
    expect((await container.ledger.attachmentRepo.listByTransactionId(tx.id)).map((a) => a.id)).toEqual([
      camAtt!.id,
    ]);
  });

  it('renders ReceiptsVaultScreen, TransactionAttachmentsCard, and AttachmentFullscreenModal cleanly', () => {
    const vaultText = collectText(
      ReceiptsVaultScreen({
        navigation: { navigate: jest.fn(), goBack: jest.fn() } as any,
        route: { key: 'rv', name: 'ReceiptsVault', params: undefined } as any,
      })
    );
    expect(vaultText).toContain('Receipts & Documents');
    expect(vaultText).toContain('No receipts yet');

    const cardText = collectText(
      TransactionAttachmentsCard({
        items: [
          {
            id: 'att-1',
            fileName: 'coffee_bill.jpg',
            mimeType: 'image/jpeg',
            fileSizeBytes: 2048,
            integrityStatus: 'VERIFIED',
            localUri: 'file:///doc/attachments/2026/att-1.jpg',
          },
          {
            id: 'att-2',
            fileName: 'damaged.pdf',
            mimeType: 'application/pdf',
            fileSizeBytes: 4096,
            integrityStatus: 'MISSING',
            localUri: 'file:///doc/attachments/2026/att-2.pdf',
          },
        ],
        onCaptureCamera: jest.fn(),
        onPickGallery: jest.fn(),
        onPickDocument: jest.fn(),
        onRemoveItem: jest.fn(),
      })
    );
    expect(cardText).toContain('Receipts & Attachments (2)');
    expect(cardText).toContain('coffee_bill.jpg');
    expect(cardText).toContain('Verified');
    expect(cardText).toContain('Missing/Altered');

    const modalText = collectText(
      AttachmentFullscreenModal({
        visible: true,
        item: {
          id: 'att-2',
          transactionId: 'tx-1',
          fileName: 'damaged.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: 4096,
          sha256Hex: 'a'.repeat(64),
          integrityStatus: 'MISSING',
          localUri: 'file:///doc/attachments/2026/att-2.pdf',
          txTitle: 'Lunch',
        },
        onClose: jest.fn(),
      })
    );
    expect(modalText).toContain('File Missing or Altered');
    expect(modalText).toContain('PDF Document');
  });

  it('preserves soft-deleted transaction receipts during orphan cleanup and rejects duplicate active SHA-256 on same tx (DEF-005, DEF-006)', async () => {
    const docRoot = 'file:///finzera-doc-2';
    const crypto = createNodeTestCryptoProvider();
    const storage = new ExpoAttachmentStorageAdapter(docRoot, memFs, crypto);
    const receiptBytes = new Uint8Array(256).fill(0xcd);
    memFs.files.set('file:///cache/warranty_a.png', receiptBytes);
    memFs.files.set('file:///cache/warranty_dup.png', new Uint8Array(receiptBytes));

    const pickerStub: ReceiptPickerPort = {
      captureFromCamera: async () => null,
      pickFromGallery: async () => ({
        uri: 'file:///cache/warranty_a.png',
        fileName: 'warranty.png',
        mimeType: 'image/png',
        fileSizeBytes: 256,
      }),
      pickDocument: async () => null,
    };

    const container = await initializeAppContainer({
      connectionOverride: conn,
      sqlCipherVersionOverride: '4.7.0 community',
      keyStore: new InMemorySecureStore(),
      crypto,
      fs: memFs,
      attachmentStoragePort: storage,
      receiptPickerPort: pickerStub,
      documentDirectoryUri: docRoot,
      cacheDirectoryUri: 'file:///finzera-cache',
    });
    await container.ledger.categoryUseCases.seedDefaultCategories();
    const expCat = (await container.ledger.categoryUseCases.listCategories()).find(
      (c) => c.txType === 'EXPENSE'
    )!;
    const bank = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'HDFC',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(200_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const tx = await container.ledger.txUseCases.createExpense({
      amountMinor: toMoneyMinorUnits(15_000),
      accountId: bank.id,
      categoryId: expCat.id,
      txDate: '2026-04-11' as LocalDate,
      txTime: '11:00',
      title: 'Warranty Item',
    });

    const att = await container.ledger.attachmentUseCases.pickGalleryAndAttach(tx.id);
    expect(att).not.toBeNull();
    const attDiskUri = `${docRoot}/${att!.relativePath}`;
    expect(memFs.files.has(attDiskUri)).toBe(true);

    // DEF-006: Duplicate active attachment (same SHA-256) on same tx is rejected & leaves no orphan copy
    const filesCountBeforeDup = Array.from(memFs.files.keys()).filter((k) =>
      k.startsWith(`${docRoot}/attachments/`)
    ).length;
    await expect(
      container.ledger.attachmentUseCases.attachPickedAsset({
        transactionId: tx.id,
        asset: {
          uri: 'file:///cache/warranty_dup.png',
          fileName: 'warranty_dup.png',
          mimeType: 'image/png',
          fileSizeBytes: 256,
        },
      })
    ).rejects.toThrow(/already attached/i);
    const filesAfterDup = Array.from(memFs.files.keys()).filter((k) =>
      k.startsWith(`${docRoot}/attachments/`)
    );
    expect(filesAfterDup).toHaveLength(filesCountBeforeDup);
    expect(memFs.files.has(attDiskUri)).toBe(true);

    // DEF-005: Soft-delete tx -> cleanupOrphanFiles -> restore -> integrity remains VERIFIED
    await container.ledger.txUseCases.softDeleteTransaction(tx.id);
    const removedCount = await container.ledger.attachmentUseCases.cleanupOrphanFiles();
    expect(removedCount).toBe(0);
    expect(memFs.files.has(attDiskUri)).toBe(true);

    await container.ledger.txUseCases.restoreSoftDeletedTransaction(tx.id);
    const restoredAtts = await container.ledger.attachmentUseCases.listForTransaction(tx.id);
    expect(restoredAtts).toHaveLength(1);
    expect(restoredAtts[0]?.id).toBe(att!.id);
    expect(restoredAtts[0]?.integrityStatus).toBe('VERIFIED');
  });
});
