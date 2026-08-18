import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { branding } from '../branding.config';

type Props = {
  requestedElements: string[];
  onApprove: () => void;
  onReject: () => void;
};

/**
 * Consent screen for an mDL presentation request (spec §S-3 / criterion (c):
 * "no se envía sin aprobación del usuario"). The holder sees exactly which
 * elements were requested before anything is signed or transmitted —
 * filterByRequest (presentMdoc.ts) only ever sees the approved list, never
 * the full stored credential.
 */
export default function PresentMdlConsent({ requestedElements, onApprove, onReject }: Props) {
  const { t } = useTranslation();
  const [approving, setApproving] = useState(false);

  const handleApprove = () => {
    setApproving(true);
    onApprove();
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.label}>{t('presentMdl.label_requested')}</Text>
        {requestedElements.map((name) => (
          <View key={name} style={styles.elementRow}>
            <Text style={styles.elementName}>{name}</Text>
          </View>
        ))}
      </View>
      <TouchableOpacity
        style={[styles.btn, { backgroundColor: branding.primaryColor }, approving && styles.btnDisabled]}
        disabled={approving}
        onPress={handleApprove}
      >
        <Text style={styles.btnText}>{t('presentMdl.approve_btn')}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.cancelBtn} onPress={onReject}>
        <Text style={styles.cancelText}>{t('common.cancel')}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  content: { flexGrow: 1, padding: 24 },
  card: { backgroundColor: '#F9FAFB', borderRadius: 12, padding: 20, marginBottom: 16 },
  label: { fontSize: 11, fontWeight: '700', color: '#9CA3AF', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 },
  elementRow: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#E5E7EB' },
  elementName: { fontSize: 15, color: '#111827' },
  btn: { height: 52, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  btnDisabled: { opacity: 0.4 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  cancelBtn: { height: 44, justifyContent: 'center', alignItems: 'center' },
  cancelText: { color: '#6B7280', fontSize: 15 },
});
