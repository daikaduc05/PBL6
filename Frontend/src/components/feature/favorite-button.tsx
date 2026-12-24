"use client";

import * as React from "react";
import { Bookmark } from "lucide-react";
import { useFavoriteStatus, useToggleFavorite } from "@/hooks/use-favorites";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export function FavoriteButton({
  lessonId,
  className,
  onClay = false,
}: {
  lessonId: string;
  className?: string;
  /** Sitting on a coloured clay cap: white tile instead of a ghost button. */
  onClay?: boolean;
}) {
  const { data } = useFavoriteStatus(lessonId);
  const toggleMutation = useToggleFavorite(lessonId);
  const { success, error } = useToast();
  const [burst, setBurst] = React.useState(0);

  const isFavorite = data?.is_favorite ?? false;

  async function handleToggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    try {
      const willBeFavorite = !isFavorite;
      if (willBeFavorite) setBurst((n) => n + 1);
      await toggleMutation.mutateAsync(isFavorite);
      if (willBeFavorite) {
        success("Đã thêm bài học vào mục yêu thích!");
      } else {
        success("Đã xóa bài học khỏi mục yêu thích.");
      }
    } catch {
      error("Có lỗi xảy ra khi cập nhật yêu thích.");
    }
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={toggleMutation.isPending}
      aria-pressed={isFavorite}
      aria-label={isFavorite ? "Bỏ yêu thích" : "Lưu vào mục yêu thích"}
      title={isFavorite ? "Bỏ yêu thích" : "Lưu vào mục yêu thích"}
      className={cn(
        "clay-press relative flex size-11 items-center justify-center rounded-full",
        "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/40 disabled:opacity-60",
        onClay ? "bg-surface shadow-sm" : "bg-surface-2 hover:bg-primary/10",
        className,
      )}
    >
      <Bookmark
        key={burst}
        className={cn(
          "size-5",
          burst > 0 && isFavorite && "animate-pop",
          isFavorite ? "fill-primary text-primary" : "text-text-muted",
        )}
        strokeWidth={2.5}
        aria-hidden
      />
    </button>
  );
}
