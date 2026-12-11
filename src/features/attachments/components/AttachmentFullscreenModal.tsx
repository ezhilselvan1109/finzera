import { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  AppButton,
  AppIcon,
  ConfirmationModal,
  KeyValueRow,
  StateBanner,
  StatusPill,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';
import {
  classifyAttachmentKind,
  formatAttachmentSize,
  type AttachmentIntegrityStatus,
} from '../domain/AttachmentPolicy';

export interface PreviewableAttachment {
  readonly id: string;
  readonly transactionId: string;
  readonly fileName: string | null;
  readonly mimeType: string;
  readonly fileSizeBytes: number;
  readonly sha256Hex: string;
  readonly integrityStatus: AttachmentIntegrityStatus;
  readonly localUri: string;
  readonly txTitle?: string | null;
}

interface AttachmentFullscreenModalProps {
  readonly visible: boolean;
  readonly item: PreviewableAttachment | null;
  readonly onClose: () => void;
  readonly onOpenTransaction?: (transactionId: string) => void;
  readonly onDeleteAttachment?: (attachmentId: string) => Promise<void>;
  readonly testID?: string;
}

export function AttachmentFullscreenModal({
  visible,
  item,
  onClose,
  onOpenTransaction,
  onDeleteAttachment,
  testID = 'attachment-viewer-modal',
}: AttachmentFullscreenModalProps) {
  const { tokens } = useAppTheme();
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!visible || !item) {
    return null;
  }

  const kind = classifyAttachmentKind(item.mimeType);
  const statusTone =
    item.integrityStatus === 'VERIFIED'
      ? 'success'
      : item.integrityStatus === 'MISSING'
        ? 'danger'
        : 'warning';
  const statusLabel =
    item.integrityStatus === 'VERIFIED'
      ? 'SHA-256 Verified'
      : item.integrityStatus === 'MISSING'
        ? 'File Missing or Altered'
        : 'Checksum Mismatch';

  const handleShareExternally = async () => {
    try {
      setActionError(null);
      if (item.integrityStatus !== 'VERIFIED') {
        setActionError('Cannot share a missing or altered receipt file.');
        return;
      }
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Sharing = require('expo-sharing') as typeof import('expo-sharing');
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        setActionError('Android share dialog is unavailable on this runtime.');
        return;
      }
      await Sharing.shareAsync(item.localUri, {
        mimeType: item.mimeType,
        dialogTitle: item.fileName ?? 'Receipt Attachment',
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to open or share file.');
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View
        testID={testID}
        style={[styles.root, { backgroundColor: tokens.colors.background }]}
      >
        <View
          style={[
            styles.topBar,
            {
              backgroundColor: tokens.colors.surface,
              borderBottomColor: tokens.colors.border,
            },
          ]}
        >
          <View style={styles.titleBlock}>
            <Text
              numberOfLines={1}
              style={{
                color: tokens.colors.textPrimary,
                fontSize: tokens.typography.headingMd.fontSize,
                fontWeight: '700',
              }}
            >
              {item.fileName ?? 'Receipt Document'}
            </Text>
            <StatusPill label={statusLabel} tone={statusTone} />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close attachment preview"
            testID={`${testID}-close`}
            onPress={onClose}
            style={styles.closeBtn}
          >
            <AppIcon name="close" size={22} color={tokens.colors.textPrimary} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scrollBody}>
          {item.integrityStatus !== 'VERIFIED' ? (
            <StateBanner
              kind="warning"
              title="File Missing or Altered"
              description="The local receipt file failed SHA-256 verification or is no longer present on disk."
            />
          ) : null}

          {actionError ? (
            <StateBanner kind="error" title="Action unavailable" description={actionError} />
          ) : null}

          {kind === 'IMAGE' && item.integrityStatus === 'VERIFIED' ? (
            <View
              style={[
                styles.imageWrap,
                {
                  backgroundColor: tokens.colors.surface,
                  borderColor: tokens.colors.border,
                  borderRadius: tokens.radius.lg,
                },
              ]}
            >
              <Image
                source={{ uri: item.localUri }}
                style={styles.previewImage}
                resizeMode="contain"
                accessibilityLabel={item.fileName ?? 'Receipt image'}
              />
            </View>
          ) : (
            <View
              style={[
                styles.docCard,
                {
                  backgroundColor: tokens.colors.surface,
                  borderColor: tokens.colors.border,
                  borderRadius: tokens.radius.lg,
                },
              ]}
            >
              <AppIcon
                name="fileText"
                size={44}
                color={
                  item.integrityStatus === 'VERIFIED'
                    ? tokens.colors.primary
                    : tokens.colors.error
                }
              />
              <Text
                style={{
                  color: tokens.colors.textPrimary,
                  fontSize: tokens.typography.headingMd.fontSize,
                  fontWeight: '700',
                  marginTop: 8,
                }}
              >
                {kind === 'PDF' ? 'PDF Document' : kind === 'TEXT' ? 'Text Receipt' : 'Receipt File'}
              </Text>
              <Text style={{ color: tokens.colors.textSecondary, fontSize: 13, marginTop: 4 }}>
                {item.mimeType} · {formatAttachmentSize(item.fileSizeBytes)}
              </Text>
            </View>
          )}

          <View
            style={[
              styles.metaBox,
              {
                backgroundColor: tokens.colors.surface,
                borderColor: tokens.colors.border,
                borderRadius: tokens.radius.lg,
              },
            ]}
          >
            <KeyValueRow label="Format" value={item.mimeType} />
            <KeyValueRow label="Size" value={formatAttachmentSize(item.fileSizeBytes)} />
            <KeyValueRow
              label="SHA-256"
              value={`${item.sha256Hex.slice(0, 12)}...${item.sha256Hex.slice(-8)}`}
            />
            {item.txTitle ? <KeyValueRow label="Transaction" value={item.txTitle} /> : null}
          </View>

          <View style={styles.actionsCol}>
            {item.integrityStatus === 'VERIFIED' ? (
              <AppButton
                testID={`${testID}-share`}
                title={kind === 'IMAGE' ? 'Share Receipt' : 'Open / Share Document'}
                variant="primary"
                onPress={() => {
                  void handleShareExternally();
                }}
              />
            ) : null}
            {onOpenTransaction ? (
              <AppButton
                testID={`${testID}-open-tx`}
                title="View Linked Transaction"
                variant="secondary"
                onPress={() => {
                  onClose();
                  onOpenTransaction(item.transactionId);
                }}
              />
            ) : null}
            {onDeleteAttachment ? (
              <AppButton
                testID={`${testID}-delete`}
                title="Delete Attachment"
                variant="destructive"
                loading={busy}
                onPress={() => setConfirmDeleteOpen(true)}
              />
            ) : null}
          </View>
        </ScrollView>

        <ConfirmationModal
          visible={confirmDeleteOpen}
          tone="danger"
          title="Delete receipt attachment?"
          description="This permanently removes the receipt file from your Finzera vault. The transaction itself remains intact."
          confirmLabel="Delete"
          loading={busy}
          onCancel={() => setConfirmDeleteOpen(false)}
          onConfirm={() => {
            if (!onDeleteAttachment) return;
            setBusy(true);
            void onDeleteAttachment(item.id)
              .then(() => {
                setConfirmDeleteOpen(false);
                onClose();
              })
              .catch((err) => {
                setActionError(err instanceof Error ? err.message : 'Unable to delete.');
                setConfirmDeleteOpen(false);
              })
              .finally(() => setBusy(false));
          }}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  titleBlock: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  closeBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: { padding: 16, gap: 16, paddingBottom: 40 },
  imageWrap: { borderWidth: 1, padding: 8, minHeight: 280, justifyContent: 'center' },
  previewImage: { width: '100%', height: 320 },
  docCard: { borderWidth: 1, padding: 28, alignItems: 'center', justifyContent: 'center' },
  metaBox: { borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8 },
  actionsCol: { gap: 10 },
});
