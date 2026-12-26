import { cn } from "@/lib/utils";
import type { CategoryTreeResponse } from "@/types/content";

export interface CategoryFilterProps {
  categories: CategoryTreeResponse[];
  selectedCategoryId: string | null;
  onSelectCategory: (id: string | null) => void;
  className?: string;
}

/** Shared chip look for every single-choice filter row: a white clay pill
 * that turns violet and sinks in when chosen. */
export function chipClass(active: boolean) {
  return cn(
    "clay-press h-11 whitespace-nowrap rounded-full px-5 font-display text-[16px] font-bold",
    "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30",
    active
      ? "bg-primary text-primary-foreground clay-fill"
      : "bg-surface text-text shadow-sm hover:text-primary",
  );
}

export function CategoryFilter({
  categories,
  selectedCategoryId,
  onSelectCategory,
  className,
}: CategoryFilterProps) {
  return (
    <div
      role="group"
      aria-label="Chủ đề"
      className={cn("flex flex-wrap items-center gap-2.5", className)}
    >
      <button
        type="button"
        aria-pressed={selectedCategoryId === null}
        onClick={() => onSelectCategory(null)}
        className={chipClass(selectedCategoryId === null)}
      >
        Tất cả chủ đề
      </button>

      {categories.map((cat) => (
        <button
          key={cat.id}
          type="button"
          aria-pressed={selectedCategoryId === cat.id}
          onClick={() => onSelectCategory(cat.id)}
          className={chipClass(selectedCategoryId === cat.id)}
        >
          {cat.name}
        </button>
      ))}
    </div>
  );
}
