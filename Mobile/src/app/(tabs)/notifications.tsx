import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import * as React from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { Card, Chip, Empty, ErrorView, Loading, styles as ui } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useDeleteNotification, useMarkAllRead, useMarkRead, useNotifications } from "@/lib/queries";
import { colors, formatDateTime, space } from "@/lib/theme";
import type { NotificationItem, NotificationType } from "@/types/api";

const ICON: Record<NotificationType, { name: keyof typeof Ionicons.glyphMap; color: string }> = {
  STUDY_REMINDER: { name: "alarm-outline", color: colors.primary },
  PAYMENT_SUCCEEDED: { name: "card-outline", color: colors.success },
  VIP_EXPIRED: { name: "star-outline", color: colors.secondary },
  ACCOUNT_LOCKED: { name: "lock-closed-outline", color: colors.danger },
  ACCOUNT_UNLOCKED: { name: "lock-open-outline", color: colors.success },
  LESSON_PUBLISHED: { name: "book-outline", color: colors.info },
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
      <View style={{ flexDirection: "row", gap: space(2), alignItems: "center" }}>
        <Chip label="Tất cả" active={!unreadOnly} onPress={() => setUnreadOnly(false)} />
        <Chip label={`Chưa đọc (${unread})`} active={unreadOnly} onPress={() => setUnreadOnly(true)} />
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => router.push("/notification-settings")} hitSlop={8} accessibilityLabel="Cài đặt nhắc học">
          <Ionicons name="settings-outline" size={22} color={colors.textMuted} />
        </Pressable>
      </View>
      {unread > 0 ? (
        <Pressable onPress={() => markAll.mutate()} disabled={markAll.isPending}>
          <Text style={{ color: colors.primary, fontWeight: "600" }}>Đánh dấu tất cả đã đọc</Text>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <FlatList
      style={ui.screen}
      contentContainerStyle={[ui.content, { flexGrow: 1 }]}
      data={items}
      keyExtractor={(n) => n.id}
      ListHeaderComponent={header}
      renderItem={({ item }) => {
        const ic = ICON[item.type] ?? { name: "notifications-outline", color: colors.textMuted };
        return (
          <Pressable onPress={() => !item.is_read && markRead.mutate(item.id)} onLongPress={() => confirmDelete(item)}>
            <Card
              style={{
                flexDirection: "row",
                gap: space(3),
                backgroundColor: item.is_read ? colors.background : colors.primarySoft,
              }}
            >
              <Ionicons name={ic.name} size={24} color={ic.color} />
              <View style={{ flex: 1, gap: space(1) }}>
                <Text style={[ui.h3, { fontWeight: item.is_read ? "500" : "700" }]}>{item.title}</Text>
                <Text style={ui.body}>{item.content}</Text>
                <Text style={ui.muted}>{formatDateTime(item.created_at)}</Text>
              </View>
              {!item.is_read ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary, marginTop: 6 }} /> : null}
            </Card>
          </Pressable>
        );
      }}
      ListEmptyComponent={
        list.isLoading ? (
          <Loading />
        ) : list.isError ? (
          <ErrorView message={errorMessage(list.error)} onRetry={() => list.refetch()} />
        ) : (
          <Empty title={unreadOnly ? "Không có thông báo chưa đọc" : "Chưa có thông báo nào"} />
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
      refreshControl={<RefreshControl refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => void list.refetch()} />}
    />
  );
}
