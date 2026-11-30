import { StyleSheet } from 'react-native';

const green = '#257c33';
const ink = '#102d16';
const muted = '#595f5a';

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  flex: { flex: 1 },
  corner: { position: 'absolute', top: 0, left: 0, width: '43%', maxWidth: 235, height: 110 },
  waves: { position: 'absolute', bottom: 0, width: '100%', height: 76 },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: '8%', paddingVertical: 60 },
  wideForm: { maxWidth: 460 },
  form: { alignSelf: 'center', width: '100%', maxWidth: 376 },
  brand: { alignItems: 'center', marginBottom: 32 },
  truck: { width: 116, height: 65 },
  brandName: { fontSize: 25, fontWeight: '700', color: ink, textAlign: 'center' },
  subtitle: { fontSize: 17, color: muted, textAlign: 'center' },
  heading: { fontSize: 28, fontWeight: '700', textAlign: 'center', color: ink },
  intro: { fontSize: 16, textAlign: 'center', color: muted, marginTop: 5, marginBottom: 16 },
  field: {
    flexDirection: 'row', alignItems: 'center', marginTop: 14, paddingLeft: 16,
    borderColor: '#bfc5bf', borderWidth: 1, borderRadius: 12, backgroundColor: '#fafafa',
  },
  icon: { width: 22, height: 22 },
  input: { flex: 1, minWidth: 0, minHeight: 47, paddingHorizontal: 14, fontSize: 16, color: ink },
  toggle: { minWidth: 48, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
  options: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 6 },
  remember: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 44 },
  check: { width: 20, height: 20, borderRadius: 4, borderWidth: 1, borderColor: muted, textAlign: 'center', color: '#fff' },
  checked: { backgroundColor: green, borderColor: green },
  small: { fontSize: 14, color: muted },
  linkButton: { minHeight: 44, justifyContent: 'center' },
  link: { color: green, fontSize: 15, fontWeight: '600' },
  message: { marginVertical: 8, color: '#903d28', fontSize: 14 },
  button: { marginTop: 16, padding: 12, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: green },
  pressed: { opacity: 0.84 },
  buttonText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  footer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', columnGap: 5, marginTop: 12 },
});
