import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  banner: {
    position: 'absolute', left: 12, right: 12, zIndex: 10, elevation: 6,
    flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 4,
    backgroundColor: '#fff', borderRadius: 12, borderLeftWidth: 4, borderLeftColor: '#267246',
    boxShadow: '0 3px 12px rgba(20, 56, 36, 0.18)',
  },
  content: { flex: 1, paddingVertical: 12, gap: 2 },
  title: { fontSize: 16, fontWeight: '700', color: '#173421' },
  body: { fontSize: 14, color: '#425147' },
  dismiss: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  close: { fontSize: 24, color: '#526157' },
});
