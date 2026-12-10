import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';
import { getAppContainer } from '@app/container';
import type { ContactRecord } from '@features/contacts/domain/ContactPolicy';
import {
  AppButton,
  AppInput,
  BottomSheetModal,
  StateBanner,
} from '@shared/components';
import { useControlledForm } from '@shared/hooks/useControlledForm';

export interface AddContactSheetProps {
  readonly visible: boolean;
  readonly existingContact?: ContactRecord | null;
  readonly onSaved: (contact: ContactRecord) => void;
  readonly onClose: () => void;
  readonly testID?: string;
}

type ContactFormValues = {
  readonly name: string;
  readonly phone: string;
  readonly email: string;
  readonly notes: string;
};

const contactFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter contact name.')
    .max(80, 'Contact name must be 80 characters or fewer.'),
  phone: z.string().max(30),
  email: z.string().max(100),
  notes: z.string().max(500),
});

export function AddContactSheet({
  visible,
  existingContact,
  onSaved,
  onClose,
  testID,
}: AddContactSheetProps) {
  const isEditing = Boolean(existingContact);

  const {
    values,
    errors,
    submitError,
    submitting,
    setField,
    setSubmitError,
    setSubmitting,
    resetForm,
    validateAll,
  } = useControlledForm<ContactFormValues>(
    {
      name: '',
      phone: '',
      email: '',
      notes: '',
    },
    contactFormSchema
  );

  useEffect(() => {
    if (!visible) return;
    if (existingContact) {
      resetForm({
        name: existingContact.name,
        phone: existingContact.phone ?? '',
        email: existingContact.email ?? '',
        notes: existingContact.notes ?? '',
      });
    } else {
      resetForm({ name: '', phone: '', email: '', notes: '' });
    }
  }, [existingContact, resetForm, visible]);

  const handleSave = async () => {
    if (submitting) return;
    if (!validateAll()) return;

    try {
      setSubmitting(true);
      setSubmitError(null);
      const payload = {
        name: values.name,
        phone: values.phone.trim() || null,
        email: values.email.trim() || null,
        notes: values.notes.trim() || null,
      };
      const { contactUseCases } = getAppContainer().ledger;
      const saved = existingContact
        ? await contactUseCases.updateContact(existingContact.id, payload)
        : await contactUseCases.createContact(payload);
      onSaved(saved);
      onClose();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to save contact.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      testID={testID}
      visible={visible}
      title={isEditing ? 'Edit Contact' : 'New Contact'}
      subtitle="Stored locally on this device"
      onClose={onClose}
    >
      <View style={styles.formGap}>
        {submitError ? (
          <StateBanner kind="error" title="Invalid contact" description={submitError} />
        ) : null}

        <AppInput
          testID="contact-name-input"
          label="Full Name"
          placeholder="e.g., Arjun Mehta"
          value={values.name}
          onChangeText={(t) => setField('name', t)}
          error={errors.name}
          maxLength={80}
          required
        />

        <AppInput
          testID="contact-phone-input"
          label="Phone Number (Optional)"
          keyboardType="phone-pad"
          value={values.phone}
          onChangeText={(t) => setField('phone', t)}
          maxLength={30}
        />

        <AppInput
          testID="contact-email-input"
          label="Email (Optional)"
          keyboardType="email-address"
          value={values.email}
          onChangeText={(t) => setField('email', t)}
          maxLength={100}
        />

        <AppInput
          testID="contact-notes-input"
          label="Notes (Optional)"
          multiline
          value={values.notes}
          onChangeText={(t) => setField('notes', t)}
          maxLength={500}
        />

        <AppButton
          testID="save-contact-btn"
          title={isEditing ? 'Save Contact' : 'Add Contact'}
          loading={submitting}
          onPress={handleSave}
          fullWidth
        />
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  formGap: {
    gap: 12,
    paddingBottom: 16,
  },
});
