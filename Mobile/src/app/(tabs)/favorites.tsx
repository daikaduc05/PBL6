import { router } from "expo-router";
import { FlatList, RefreshControl, View } from "react-native";
import { LessonCard } from "@/components/feature";
import { Button, Empty, ErrorView, Loading, Page, PageHeader, styles as ui } from "@/components/ui";
import { Plop } from "@/components/motion";
import { errorMessage } from "@/lib/api";
import { useFavorites, useProfile } from "@/lib/queries";
import { formatDate, space } from "@/lib/theme";

export default function FavoritesScreen() {
  const fav = useFavorites();
  const { data: profile } = useProfile();
  if (fav.isLoading) return <Loading />;
  if (fav.isError)
    return (
      <Page>
        <ErrorView message={errorMessage(fav.error)} onRetry={() => fav.refetch()} />
      </Page>
    );

  const isVip = Boolean(profile?.is_vip);

  return (
    <Page>
      <FlatList
        style={ui.screen}
        contentContainerStyle={[ui.content, { flexGrow: 1 }]}
        data={fav.data?.items ?? []}
        keyExtractor={(l) => l.id}
        ListHeaderComponent={
          <View style={{ paddingBottom: space(1) }}>
            <PageHeader title="Bài học yêu thích" description="Những bài bạn đã lưu để ôn lại bất cứ lúc nào." />
          </View>
        }
        renderItem={({ item, index }) => (
          <Plop index={index}>
            <LessonCard
              lesson={item}
              locked={item.access === "vip" && profile !== undefined && !isVip}
              subtitle={item.favorited_at ? `Đã lưu ngày ${formatDate(item.favorited_at)}` : undefined}
            />
          </Plop>
        )}
        ListEmptyComponent={
          <Empty
            title="Chưa có bài học yêu thích"
            hint="Bấm biểu tượng dấu trang trên bài học để lưu lại."
            icon="bookmark"
            action={<Button title="Khám phá bài học" onPress={() => router.push("/")} />}
          />
        }
        refreshControl={<RefreshControl refreshing={fav.isRefetching} onRefresh={() => void fav.refetch()} />}
      />
    </Page>
  );
}
