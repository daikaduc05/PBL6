import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import * as React from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { Chip, Empty, ErrorView, Loading, Page, PageHeader, styles as ui } from "@/components/ui";
import { Plop } from "@/components/motion";
import { errorMessage } from "@/lib/api";
import { useDeleteNotification, useMarkAllRead, useMarkRead, useNotifications } from "@/lib/queries";
import { colors, fonts, formatDateTime, radius, shadow, space } from "@/lib/theme";
import type { NotificationItem, NotificationType } from "@/types/api";

// Keyed on `type`, as on the web: each kind gets its own paper tile.
const ICON: Record<NotificationType, { name: keyof typeof Ionicons.glyphMap; bg: string; fg: string }> = {
  STUDY_REMINDER: { name: "notifications", bg: colors.primary, fg: "#fff" },
  PAYMENT_SUCCEEDED: { name: "card", bg: colors.secondary, fg: colors.secondaryForeground },
  VIP_EXPIRED: { name: "card", bg: colors.tangerine, fg: colors.text },
  ACCOUNT_LOCKED: { name: "lock-closed", bg: colors.danger, fg: "#fff" },
  ACCOUNT_UNLOCKED: { name: "lock-open", bg: colors.mint, fg: colors.text },
  LESSON_PUBLISHED: { name: "book", bg: colors.sky, fg: colors.text },
};

export default function NotificationsScreen() {
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const list = useNotifications(unreadOnly);
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const remove = useDeleteNotification();

  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const unread = list.data?.pages[0]?.unread_count ?? 0;

  function confirmDelete(n: NotificationItem) {
    Alert.alert("Xoá thông báo", "Bạn có chắc muốn xoá thông báo này?", [
      { text: "Huỷ", style: "cancel" },
      { text: "Xoá", style: "destructive", onPress: () => remove.mutate(n.id) },
    ]);
  }

  const header = (
    <View style={{ gap: space(3) }}>
      <PageHeader title="Thông báo" description="Nhắc học, thanh toán và bài học mới dành cho bạn." />
      <View style={{ flexDirection: "row", gap: space(2), alignItems: "center" }}>
        <Chip label="Tất cả" active={!unreadOnly} onPress={() => setUnreadOnly(false)} />
        <Chip label={`Chưa đọc (${unread})`} active={unreadOnly} onPress={() => setUnreadOnly(true)} />
        <View style={{ flex: 1 }} />
        <Pressable
          onPress={() => router.push("/notification-settings")}
          hitSlop={8}
          accessibilityLabel="Cài đặt nhắc học"
        >
          <Ionicons name="settings" size={24} color={colors.primary} />
        </Pressable>
      </View>
      {unread > 0 ? (
        <Pressable onPress={() => markAll.mutate()} disabled={markAll.isPending}>
          <Text style={{ color: colors.primary, fontFamily: fonts.bodyHeavy, fontSize: 15 }}>
            Đánh dấu tất cả đã đọc
          </Text>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <Page>
      <FlatList
        style={ui.screen}
        contentContainerStyle={[ui.content, { flexGrow: 1 }]}
        data={items}
        keyExtractor={(n) => n.id}
        ListHeaderComponent={header}
        renderItem={({ item, index }) => {
          const ic = ICON[item.type] ?? { name: "notifications" as const, bg: colors.surface2, fg: colors.textMuted };
          return (
            <Plop index={index}>
              <Pressable
                onPress={() => !item.is_read && markRead.mutate(item.id)}
                onLongPress={() => confirmDelete(item)}
                accessibilityRole="button"
                accessibilityHint="Nhấn giữ để xoá"
                style={[
                  {
                    flexDirection: "row",
                    gap: space(3.5),
                    padding: space(4),
                    borderRadius: radius.lg,
                    backgroundColor: colors.surface,
                  },
                  item.is_read ? shadow.sm : [shadow.md, { borderWidth: 3, borderColor: "rgba(98,71,224,0.25)" }],
                ]}
              >
                <View
                  style={[
                    {
                      width: 48,
                      height: 48,
                      borderRadius: radius.md,
                      backgroundColor: ic.bg,
                      alignItems: "center",
                      justifyContent: "center",
                      transform: [{ rotate: "-6deg" }],
                    },
                    shadow.fill,
                  ]}
                >
                  <Ionicons name={ic.name} size={24} color={ic.fg} />
                </View>
                <View style={{ flex: 1, gap: space(1) }}>
                  <Text style={[ui.h3, { fontFamily: item.is_read ? fonts.bodyBold : fonts.display }]}>{item.title}</Text>
                  <Text style={[ui.body, { color: colors.textMuted }]}>{item.content}</Text>
                  <Text style={ui.caption}>{formatDateTime(item.created_at)}</Text>
                </View>
                {!item.is_read ? (
                  <View
                    style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.primary, marginTop: 6 }}
                  />
                ) : null}
              </Pressable>
            </Plop>
          );
        }}
        ListEmptyComponent={
          list.isLoading ? (
            <Loading />
          ) : list.isError ? (
            <ErrorView message={errorMessage(list.error)} onRetry={() => list.refetch()} />
          ) : (
            <Empty icon="notifications" title={unreadOnly ? "Không có thông báo chưa đọc" : "Chưa có thông báo nào"} />
          )
        }
        ListFooterComponent={
          items.length ? (
            list.isFetchingNextPage ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <Text style={[ui.muted, { textAlign: "center" }]}>Nhấn giữ một thông báo để xoá.</Text>
            )
          ) : undefined
        }
        onEndReachedThreshold={0.4}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        refreshControl={
          <RefreshControl
            refreshing={list.isRefetching && !list.isFetchingNextPage}
            onRefresh={() => void list.refetch()}
          />
        }
      />
    </Page>
  );
}
