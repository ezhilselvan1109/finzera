import { nowUtcIso } from '@core/domain/LocalDate';
import { generateUuidV4 } from '@shared/utils/uuid';
import { DomainRuleError } from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import type { TransactionManager } from '@database/TransactionManager';
import type { TransactionRepository } from '@features/transactions/repositories/TransactionRepository';
import type {
  AttachmentStoragePort,
  PickedReceiptAsset,
  ReceiptPickerPort,
} from '@infra/storage/AttachmentStoragePort';
import type {
  AttachmentIntegrityStatus,
  AttachmentRecord,
  AttachmentVaultItem,
} from '../domain/AttachmentPolicy';
import type { AttachmentRepository } from '../repositories/AttachmentRepository';

export interface AttachmentWithIntegrity extends AttachmentRecord {
  readonly integrityStatus: AttachmentIntegrityStatus;
  readonly localUri: string;
}

export class AttachmentUseCases {
  constructor(
    private readonly txManager: TransactionManager,
    private readonly attachmentRepo: AttachmentRepository,
    private readonly txRepo: TransactionRepository,
    private readonly storage: AttachmentStoragePort,
    private readonly picker: ReceiptPickerPort
  ) {}

  async attachPickedAsset(params: {
    readonly transactionId: string;
    readonly asset: PickedReceiptAsset;
  }): Promise<AttachmentWithIntegrity> {
    const tx = await this.txRepo.getById(params.transactionId);
    if (!tx || tx.deletedAtUtc !== null) {
      throw new DomainRuleError('Cannot attach receipt to a missing or deleted transaction.');
    }

    const attachmentId = generateUuidV4();
    const stored = await this.storage.storeReceiptFile({
      sourceUri: params.asset.uri,
      attachmentId,
      txDate: tx.txDate,
      fileName: params.asset.fileName,
      mimeType: params.asset.mimeType,
      declaredFileSizeBytes: params.asset.fileSizeBytes,
    });

    try {
      const record = await this.txManager.runInTransaction(async (conn) => {
        const freshTx = await this.txRepo.getById(params.transactionId, conn);
        if (!freshTx || freshTx.deletedAtUtc !== null) {
          throw new DomainRuleError('Transaction was deleted before receipt attachment saved.');
        }
        const existingDup = await this.attachmentRepo.findActiveByTransactionAndSha256(
          params.transactionId,
          stored.sha256Hex,
          conn
        );
        if (existingDup) {
          throw new DomainRuleError('This receipt file is already attached to this transaction.');
        }
        return this.attachmentRepo.insertInConnection(conn, {
          id: attachmentId,
          transactionId: params.transactionId,
          relativePath: stored.relativePath,
          fileName: stored.fileName,
          mimeType: stored.mimeType,
          fileSizeBytes: stored.fileSizeBytes,
          sha256Hex: stored.sha256Hex,
          nowUtc: nowUtcIso(),
        });
      });

      useSessionStore.getState().bumpFocusTick();
      return {
        ...record,
        integrityStatus: 'VERIFIED',
        localUri: stored.localUri,
      };
    } catch (error) {
      await this.storage.deleteStoredFile(stored.relativePath).catch(() => undefined);
      throw error;
    }
  }

  async pickCameraAndAttach(transactionId: string): Promise<AttachmentWithIntegrity | null> {
    const asset = await this.picker.captureFromCamera();
    if (!asset) return null;
    return this.attachPickedAsset({ transactionId, asset });
  }

  async pickGalleryAndAttach(transactionId: string): Promise<AttachmentWithIntegrity | null> {
    const asset = await this.picker.pickFromGallery();
    if (!asset) return null;
    return this.attachPickedAsset({ transactionId, asset });
  }

  async pickDocumentAndAttach(transactionId: string): Promise<AttachmentWithIntegrity | null> {
    const asset = await this.picker.pickDocument();
    if (!asset) return null;
    return this.attachPickedAsset({ transactionId, asset });
  }

  async captureFromCameraDraft(): Promise<PickedReceiptAsset | null> {
    return this.picker.captureFromCamera();
  }

  async pickFromGalleryDraft(): Promise<PickedReceiptAsset | null> {
    return this.picker.pickFromGallery();
  }

  async pickDocumentDraft(): Promise<PickedReceiptAsset | null> {
    return this.picker.pickDocument();
  }

  async listForTransaction(transactionId: string): Promise<AttachmentWithIntegrity[]> {
    const rows = await this.attachmentRepo.listByTransactionId(transactionId);
    const enriched: AttachmentWithIntegrity[] = [];
    for (const r of rows) {
      const integrityStatus = await this.storage.verifyStoredFile({
        relativePath: r.relativePath,
        expectedSizeBytes: r.fileSizeBytes,
        expectedSha256Hex: r.sha256Hex,
      });
      enriched.push({
        ...r,
        integrityStatus,
        localUri: this.storage.resolveLocalUri(r.relativePath),
      });
    }
    return enriched;
  }

  async listVault(
    options: { readonly search?: string; readonly kind?: 'ALL' | 'IMAGE' | 'DOCUMENT' } = {}
  ): Promise<AttachmentVaultItem[]> {
    const joined = await this.attachmentRepo.listAllActiveJoined(options);
    const results: AttachmentVaultItem[] = [];
    for (const row of joined) {
      const integrityStatus = await this.storage.verifyStoredFile({
        relativePath: row.record.relativePath,
        expectedSizeBytes: row.record.fileSizeBytes,
        expectedSha256Hex: row.record.sha256Hex,
      });
      results.push({
        ...row.record,
        txTitle: row.txTitle,
        txDate: row.txDate,
        txType: row.txType,
        amountMinor: row.amountMinor,
        currencyCode: row.currencyCode,
        accountName: row.accountName,
        integrityStatus,
        localUri: this.storage.resolveLocalUri(row.record.relativePath),
      });
    }
    return results;
  }

  async removeAttachment(attachmentId: string, deleteFileFromDisk = true): Promise<void> {
    const existing = await this.attachmentRepo.getById(attachmentId);
    if (!existing) {
      throw new DomainRuleError(`Attachment "${attachmentId}" was not found.`);
    }
    await this.txManager.runInTransaction(async (conn) => {
      await this.attachmentRepo.softDeleteInConnection(conn, attachmentId, nowUtcIso());
    });
    if (deleteFileFromDisk) {
      await this.storage.deleteStoredFile(existing.relativePath).catch(() => undefined);
    }
    useSessionStore.getState().bumpFocusTick();
  }

  async cleanupOrphanFiles(): Promise<number> {
    const retained = await this.attachmentRepo.listAllReferencedRelativePaths();
    const removedCount = await this.storage.cleanupOrphanFiles(retained);
    if (removedCount > 0) {
      useSessionStore.getState().bumpFocusTick();
    }
    return removedCount;
  }
}
