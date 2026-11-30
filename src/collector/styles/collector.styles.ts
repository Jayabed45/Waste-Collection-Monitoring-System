import { StyleSheet } from 'react-native';
import { forest, green, ink, mutedInk } from '@/shared/styles/portal.styles';

export const styles = StyleSheet.create({
  dispatchHero: {
    backgroundColor: forest,
    borderRadius: 16,
    padding: 16,
    gap: 10,
    boxShadow: '0 4px 10px rgba(22, 89, 50, 0.2)',
  },
  dispatchPaused: { backgroundColor: '#7b5212' },
  dispatchIdle: { backgroundColor: '#213c29' },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  heroEyebrow: { color: '#cfe7d4', fontSize: 11, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  heroPill: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4,
  },
  heroDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#b7e9ab' },
  heroPillText: { color: '#ffffff', fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  heroTitle: { color: '#ffffff', fontSize: 20, fontWeight: '700' },
  heroSub: { color: '#e2f0e5', fontSize: 13 },
  heroTimer: { color: '#b7e9ab', fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'] },
  heroCta: {
    marginTop: 4, minHeight: 44, borderRadius: 10, backgroundColor: '#ffffff',
    paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center', justifyContent: 'center',
  },
  heroCtaText: { color: forest, fontSize: 14, fontWeight: '700' },

  truckStrip: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#ffffff', borderRadius: 14, borderWidth: 1, borderColor: '#dfe5e6', padding: 12,
  },
  plateTag: {
    backgroundColor: '#18241b', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start',
  },
  plateTagText: { color: '#ffffff', fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },

  segmented: {
    flexDirection: 'row', backgroundColor: '#e6ece7', borderRadius: 12, padding: 4, gap: 4,
  },
  segmentItem: { flex: 1, minHeight: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segmentActive: { backgroundColor: '#ffffff', boxShadow: '0 1px 3px rgba(16, 45, 22, 0.12)' },
  segmentText: { fontSize: 12, fontWeight: '600', color: mutedInk },
  segmentTextActive: { color: forest, fontWeight: '700' },

  queueRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10,
    borderBottomColor: '#edf0ed', borderBottomWidth: StyleSheet.hairlineWidth,
  },
  queueScroll: { maxHeight: 208, flexGrow: 0 },
  queueContent: { paddingVertical: 2 },
  queueRowCompleted: {
    minHeight: 54, marginVertical: 3, paddingHorizontal: 8, borderRadius: 10,
    backgroundColor: '#f1f8f1', borderBottomWidth: 0,
  },
  queueTitleCompleted: { color: '#146525', fontWeight: '700' },
  queueIndex: {
    width: 30, height: 30, borderRadius: 8, backgroundColor: '#edf8ee',
    alignItems: 'center', justifyContent: 'center',
  },
  queueIndexCompleted: { backgroundColor: green },
  queueIndexText: { color: green, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  queueIndexTextCompleted: { color: '#ffffff' },

  taskCard: {
    backgroundColor: '#ffffff', borderRadius: 14, borderWidth: 1, borderColor: '#e2e8e1',
    borderLeftWidth: 4, borderLeftColor: green, padding: 12, gap: 8,
  },
  taskCardMuted: { borderLeftColor: '#a5b4ab' },

  assignmentPage: { gap: 12, paddingBottom: 22 },
  assignmentSegmented: {
    flexDirection: 'row', backgroundColor: '#e6ece7', borderRadius: 13, padding: 4, gap: 4,
  },
  assignmentSegmentItem: {
    flex: 1, minHeight: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5,
  },
  assignmentSegmentActive: {
    backgroundColor: '#ffffff', boxShadow: '0 1px 3px rgba(16, 45, 22, 0.12)',
  },
  assignmentSegmentText: { fontSize: 11, fontWeight: '600', color: mutedInk },
  assignmentSegmentTextActive: { color: forest, fontWeight: '700' },
  assignmentCard: {
    backgroundColor: '#ffffff', borderRadius: 14, borderWidth: 1, borderColor: '#dfe7e0',
    padding: 11, gap: 9,
  },
  assignmentCardMuted: { borderColor: '#dfe7e0' },
  assignmentTitle: { color: '#18241b', fontSize: 15, fontWeight: '700' },
  assignmentArea: { color: mutedInk, fontSize: 12 },
  assignmentHint: { color: mutedInk, fontSize: 11, lineHeight: 16 },
  assignmentStatus: {
    flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 16,
    paddingHorizontal: 8, paddingVertical: 4, backgroundColor: '#e6f7e6',
  },
  assignmentStatusDone: { backgroundColor: '#edf0ed' },
  assignmentStatusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#18812d' },
  assignmentStatusDotDone: { backgroundColor: '#6b7a70' },
  assignmentStatusText: { color: '#146525', fontSize: 10, fontWeight: '700' },
  assignmentStatusTextDone: { color: '#405046' },
  assignmentDetails: { gap: 0 },
  assignmentAction: {
    minHeight: 42, borderRadius: 9, backgroundColor: green, paddingHorizontal: 12,
    paddingVertical: 9, alignItems: 'center', justifyContent: 'center',
  },
  assignmentActionDone: { backgroundColor: '#edf8ee', borderWidth: 1, borderColor: green },
  assignmentActionText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  assignmentActionTextDone: { color: green },

  progressTrack: {
    height: 16, borderRadius: 8, backgroundColor: '#e6ece7', overflow: 'hidden', flexDirection: 'row',
    borderWidth: 1, borderColor: '#d7e1d8', marginVertical: 4,
  },
  progressCollected: { backgroundColor: green, height: '100%' },
  progressMissed: { backgroundColor: '#c64b37', height: '100%' },
  progressSkipped: { backgroundColor: '#9aa79e', height: '100%' },
  statRow: { flexDirection: 'row', gap: 8 },
  statBox: {
    flex: 1, backgroundColor: '#f8fbf8', borderRadius: 10, borderWidth: 1, borderColor: '#e2e8e1',
    paddingVertical: 10, paddingHorizontal: 8, alignItems: 'center', gap: 2,
  },
  statValue: { fontSize: 20, fontWeight: '700', color: ink, fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 11, color: mutedInk, fontWeight: '600' },

  actionPause: {
    flex: 1, minHeight: 46, borderRadius: 10, backgroundColor: '#b7791f',
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12,
  },
  actionComplete: {
    flex: 1, minHeight: 46, borderRadius: 10, backgroundColor: '#102d16',
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12,
  },
  actionTextWhite: { color: '#ffffff', fontSize: 14, fontWeight: '700' },

  stopBtnRow: { flexDirection: 'row', gap: 8 },
  stopBtnCollected: {
    flex: 1, minHeight: 42, borderRadius: 10, backgroundColor: '#e6f7e6',
    borderWidth: 1, borderColor: '#248c36', alignItems: 'center', justifyContent: 'center',
  },
  stopBtnMissed: {
    flex: 1, minHeight: 42, borderRadius: 10, backgroundColor: '#fde8e4',
    borderWidth: 1, borderColor: '#b43c24', alignItems: 'center', justifyContent: 'center',
  },
  stopBtnSkipped: {
    flex: 1, minHeight: 42, borderRadius: 10, backgroundColor: '#edf0ed',
    borderWidth: 1, borderColor: '#8d9b92', alignItems: 'center', justifyContent: 'center',
  },

  driverBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#ffffff',
    borderRadius: 14, borderWidth: 1, borderColor: '#e2e8e1', padding: 14,
  },
  avatarCircle: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: forest,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { color: '#ffffff', fontSize: 18, fontWeight: '700' },
  gpsBadgeOverlay: {
    position: 'absolute', top: 8, left: 8, flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: 'rgba(16, 45, 22, 0.85)', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4,
  },
  gpsBadgeText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
});
