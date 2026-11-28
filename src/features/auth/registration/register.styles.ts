import { StyleSheet } from 'react-native';

export const registrationStyles = StyleSheet.create({
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 9, borderWidth: 1, borderRadius: 8, borderColor: '#c8d2cc' },
  selected: { borderColor: '#257c33', backgroundColor: '#f1f8f1' },
  box: { width: 18, height: 18, lineHeight: 17, textAlign: 'center', borderWidth: 1, borderColor: '#718277', borderRadius: 4, color: '#fff' },
  checked: { backgroundColor: '#257c33', borderColor: '#257c33' },
  roleName: { textTransform: 'capitalize', color: '#243c2a', fontSize: 14 },
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginBottom: 8 },
  heading: { color: '#102d16', fontSize: 28, fontWeight: '700', marginBottom: 5 },
  label: { color: '#243c2a', fontSize: 14, fontWeight: '500', marginTop: 14, marginBottom: 5 },
  input: { minHeight: 48, paddingHorizontal: 14, borderWidth: 1, borderColor: '#bfc5bf', borderRadius: 12, color: '#102d16', backgroundColor: '#fafafa', fontSize: 16 },
});
