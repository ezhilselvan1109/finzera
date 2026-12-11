import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PickedReceiptAsset } from '@infra/storage/AttachmentStoragePort';
import { AppButton, AppIcon, ListCard, StateBanner, StatusPill } from '@shared/components';
import { useAppTheme } from '@theme/theme';
import {
  classifyAttachmentKind,
  formatAttachmentSize,
  type AttachmentIntegrityStatus,
} from '../domain/AttachmentPolicy';

export interface DisplayTransactionAttachment {
  readonly id: string;
  readonly fileName: string | null;
  readonly mimeType: string;
  readonly fileSizeBytes: number;
  readonly integrityStatus: AttachmentIntegrityStatus | 'PENDING';
  readonly localUri: string;
  readonly pendingAsset?: PickedReceiptAsset;
}

interface TransactionAttachmentsCardProps {
  readonly items: readonly DisplayTransactionAttachment[];
  readonly onCaptureCamera: () => void;
  readonly onPickGallery: () => void;
  readonly onPickDocument: () => void;
  readonly onPressItem?: (item: DisplayTransactionAttachment) => void;
  readonly onRemoveItem: (item: DisplayTransactionAttachment) => void;
  readonly errorMessage?: string | null;
  readonly disabled?: boolean;
  readonly testID?: string;
}

export function TransactionAttachmentsCard({
  items,
  onCaptureCamera,
  onPickGallery,
  onPickDocument,
  onPressItem,
  onRemoveItem,
  errorMessage,
  disabled = false,
  testID = 'tx-attachments-card',
}: TransactionAttachmentsCardProps) {
  const { tokens } = useAppTheme();

  return (
    <ListCard testID={testID}>
      <View style={styles.container}>
        <View style={styles.headerRow}>
          <Text
            style={{
              color: tokens.colors.textPrimary,
              fontSize: 15,
              fontWeight: '700',
            }}
          >
            {`Receipts & Attachments (${items.length})`}
          </Text>
          <Text style={{ color: tokens.colors.textMuted, fontSize: 12 }}>Max 15 MiB · SHA-256</Text>
        </View>

        {errorMessage ? (
          <StateBanner kind="error" title="Attachment error" description={errorMessage} />
        ) : null}

        <View style={styles.pickerRow}>
          <View style={styles.pickerBtn}>
            <AppButton
              testID={`${testID}-camera-btn`}
              title="Camera"
              variant="secondary"
              disabled={disabled}
              onPress={onCaptureCamera}
            />
          </View>
          <View style={styles.pickerBtn}>
            <AppButton
              testID={`${testID}-gallery-btn`}
              title="Gallery"
              variant="secondary"
              disabled={disabled}
              onPress={onPickGallery}
            />
          </View>
          <View style={styles.pickerBtn}>
            <AppButton
              testID={`${testID}-doc-btn`}
              title="PDF / Doc"
              variant="secondary"
              disabled={disabled}
              onPress={onPickDocument}
            />
          </View>
        </View>

        {items.length === 0 ? (
          <Text style={{ color: tokens.colors.textMuted, fontSize: 13 }}>
            No receipts attached yet. Attach a photo or PDF stored strictly offline inside your encrypted app vault.
          </Text>
        ) : (
          <View style={styles.listCol}>
            {items.map((item) => {
              const kind = classifyAttachmentKind(item.mimeType);
              const badgeTone =
                item.integrityStatus === 'VERIFIED'
                  ? 'success'
                  : item.integrityStatus === 'PENDING'
                    ? 'info'
                    : item.integrityStatus === 'MISSING'
                      ? 'danger'
                      : 'warning';
              const badgeLabel =
                item.integrityStatus === 'VERIFIED'
                  ? 'Verified'
                  : item.integrityStatus === 'PENDING'
                    ? 'Ready'
                    : 'Missing/Altered';

              return (
                <View
                  key={item.id}
                  testID={`${testID}-item-${item.id}`}
                  style={[
                    styles.itemRow,
                    {
                      borderColor: tokens.colors.border,
                      backgroundColor: tokens.colors.surfaceAlt,
                      borderRadius: tokens.radius.md,
                    },
                  ]}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Preview ${item.fileName ?? 'receipt'}`}
                    style={styles.itemPress}
                    onPress={() => onPressItem?.(item)}
                  >
                    <AppIcon
                      name={kind === 'IMAGE' ? 'eye' : 'fileText'}
                      size={18}
                      color={tokens.colors.primary}
                    />
                    <View style={styles.itemText}>
                      <Text
                        numberOfLines={1}
                        style={{ color: tokens.colors.textPrimary, fontSize: 14, fontWeight: '600' }}
                      >
                        {item.fileName ?? 'Receipt'}
                      </Text>
                      <Text style={{ color: tokens.colors.textSecondary, fontSize: 12 }}>
                        {item.mimeType} · {formatAttachmentSize(item.fileSizeBytes)}
                      </Text>
                    </View>
                    <StatusPill label={badgeLabel} tone={badgeTone} />
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${item.fileName ?? 'receipt'}`}
                    testID={`${testID}-remove-${item.id}`}
                    onPress={() => onRemoveItem(item)}
                    disabled={disabled}
                    style={styles.removeBtn}
                  >
                    <AppIcon name="trash" size={18} color={tokens.colors.error} />
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </ListCard>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pickerRow: { flexDirection: 'row', gap: 8 },
  pickerBtn: { flex: 1 },
  listCol: { gap: 8 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 6,
    gap: 8,
  },
  itemPress: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  itemText: { flex: 1, gap: 2 },
  removeBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
