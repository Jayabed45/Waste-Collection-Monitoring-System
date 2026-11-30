import { type ReactNode, useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon } from './AppIcon';
import type { NotificationItem } from '../data/useNotifications';
import { forest, green, ink, mutedInk } from '../styles/portal.styles';

const ds = StyleSheet.create({
  root: {
    flex: 1,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(13, 31, 20, 0.45)',
  },
  drawer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#f7f9f7',
    borderRightWidth: 1,
    borderRightColor: '#d7e2d9',
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 4, height: 0 },
    elevation: 14,
  },
  safe: {
    flex: 1,
  },
  header: {
    backgroundColor: forest,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '700',
  },
  unreadPill: {
    backgroundColor: '#249c3d',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  unreadPillText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  toolbar: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e4ebe5',
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toolbarText: {
    fontSize: 12,
    color: mutedInk,
    fontWeight: '600',
  },
  markAllText: {
    fontSize: 12,
    color: green,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 14,
    gap: 10,
  },
  emptyBox: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e4ebe5',
    padding: 18,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: ink,
  },
  emptySub: {
    fontSize: 12,
    color: mutedInk,
    textAlign: 'center',
  },
  itemCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e4ebe5',
    padding: 12,
    gap: 6,
  },
  itemCardUnread: {
    backgroundColor: '#f1faf2',
    borderColor: '#bfe3c5',
  },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: green,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: ink,
    flex: 1,
  },
  itemBody: {
    fontSize: 13,
    lineHeight: 18,
    color: '#344038',
  },
  itemMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  itemTime: {
    fontSize: 11,
    color: mutedInk,
  },
  markReadText: {
    fontSize: 12,
    fontWeight: '700',
    color: green,
  },
  footer: {
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: '#e4ebe5',
    backgroundColor: '#ffffff',
  },
  footerBtn: {
    backgroundColor: '#edf7ee',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cce6d0',
  },
  footerBtnText: {
    color: forest,
    fontSize: 13,
    fontWeight: '700',
  },
});

export function NotificationsDrawer({
  visible,
  items,
  loading,
  unreadCount,
  onClose,
  onMarkRead,
  onViewAll,
  extraContent,
}: {
  visible: boolean;
  items: NotificationItem[];
  loading: boolean;
  unreadCount: number;
  onClose: () => void;
  onMarkRead: (id: string) => void | Promise<void>;
  onViewAll?: () => void;
  extraContent?: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const drawerWidth = Math.min(360, Math.max(270, Math.round(width * 0.82)));
  const [mounted, setMounted] = useState(visible);
  const [slideX] = useState(() => new Animated.Value(-drawerWidth));
  const [backdropOpacity] = useState(() => new Animated.Value(0));

  if (visible && !mounted) {
    setMounted(true);
  }

  useEffect(() => {
    if (visible) {
      slideX.setValue(-drawerWidth);
      backdropOpacity.setValue(0);
      Animated.parallel([
        Animated.timing(slideX, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(slideX, {
          toValue: -drawerWidth,
          duration: 220,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [visible, drawerWidth, mounted, slideX, backdropOpacity]);

  if (!mounted) return null;

  async function handleMarkAll() {
    for (const item of items) {
      if (!item.is_read) await onMarkRead(item.id);
    }
  }

  return (
    <Modal
      transparent
      visible={mounted}
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={ds.root}>
        <Animated.View style={[ds.backdrop, { opacity: backdropOpacity }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close notifications"
            style={{ flex: 1 }}
            onPress={onClose}
          />
        </Animated.View>

        <Animated.View
          style={[
            ds.drawer,
            {
              width: drawerWidth,
              transform: [{ translateX: slideX }],
            },
          ]}
        >
          <SafeAreaView style={ds.safe} edges={['top', 'bottom']}>
            <View style={ds.header}>
              <View style={ds.headerLeft}>
                <AppIcon name="bell" size={18} color="#ffffff" />
                <Text style={ds.headerTitle}>Notifications</Text>
                {unreadCount > 0 && (
                  <View style={ds.unreadPill}>
                    <Text style={ds.unreadPillText}>{unreadCount}</Text>
                  </View>
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close notifications drawer"
                onPress={onClose}
                style={({ pressed }) => [ds.closeBtn, pressed && { opacity: 0.75 }]}
              >
                <Text style={ds.closeBtnText}>✕</Text>
              </Pressable>
            </View>

            <View style={ds.toolbar}>
              <Text style={ds.toolbarText}>
                {items.length} {items.length === 1 ? 'update' : 'updates'}
              </Text>
              {unreadCount > 0 && (
                <Pressable accessibilityRole="button" onPress={() => void handleMarkAll()}>
                  <Text style={ds.markAllText}>Mark all read</Text>
                </Pressable>
              )}
            </View>

            <ScrollView contentContainerStyle={ds.scrollContent}>
              {extraContent}
              {loading && items.length === 0 ? (
                <View style={ds.emptyBox}>
                  <Text style={ds.emptySub}>Loading notifications…</Text>
                </View>
              ) : items.length === 0 ? (
                <View style={ds.emptyBox}>
                  <AppIcon name="bell" size={24} color={mutedInk} />
                  <Text style={ds.emptyTitle}>All caught up</Text>
                  <Text style={ds.emptySub}>
                    Collection updates, schedule changes, and alerts will appear here.
                  </Text>
                </View>
              ) : (
                items.map(item => (
                  <View
                    key={item.id}
                    style={[ds.itemCard, !item.is_read && ds.itemCardUnread]}
                  >
                    <View style={ds.itemTop}>
                      <View style={ds.itemTitleRow}>
                        {!item.is_read && <View style={ds.unreadDot} />}
                        <Text style={ds.itemTitle}>{item.title}</Text>
                      </View>
                    </View>
                    <Text style={ds.itemBody}>{item.message}</Text>
                    <View style={ds.itemMeta}>
                      <Text style={ds.itemTime}>
                        {new Date(item.created_at).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </Text>
                      {!item.is_read && (
                        <Pressable
                          accessibilityRole="button"
                          hitSlop={8}
                          onPress={() => void onMarkRead(item.id)}
                        >
                          <Text style={ds.markReadText}>Mark read</Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                ))
              )}
            </ScrollView>

            {onViewAll && (
              <View style={ds.footer}>
                <Pressable
                  accessibilityRole="button"
                  onPress={onViewAll}
                  style={({ pressed }) => [ds.footerBtn, pressed && { opacity: 0.78 }]}
                >
                  <Text style={ds.footerBtnText}>View all alerts ›</Text>
                </Pressable>
              </View>
            )}
          </SafeAreaView>
        </Animated.View>
      </View>
    </Modal>
  );
}
