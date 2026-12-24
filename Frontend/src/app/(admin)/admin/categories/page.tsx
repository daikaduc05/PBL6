"use client";

import { useState } from "react";
import { FolderTree, Plus, Pencil, Search, Trash2 } from "lucide-react";
import {
  useAdminCategories,
  useCreateCategory,
  useUpdateCategory,
  useDeleteCategory,
} from "@/hooks/use-admin-categories";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogIcon } from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Skeleton } from "@/components/ui/state";
import { useToast } from "@/hooks/use-toast";
import type { CategoryTreeResponse } from "@/types/content";

const TH =
  "sticky top-0 whitespace-nowrap bg-surface-2 px-4 py-3 text-left font-display text-[15px] font-bold text-text-muted";

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

export default function AdminCategoriesPage() {
  const { data: categories = [], isLoading } = useAdminCategories();
  const createMutation = useCreateCategory();
  const updateMutation = useUpdateCategory();
  const deleteMutation = useDeleteCategory();
  const { success, error } = useToast();

  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<CategoryTreeResponse | null>(null);
  const [deletingCat, setDeletingCat] = useState<CategoryTreeResponse | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [sortOrder, setSortOrder] = useState(0);

  const isSaving = createMutation.isPending || updateMutation.isPending;

  function openCreateModal() {
    setEditingCat(null);
    setName("");
    setSlug("");
    setSortOrder(0);
    setIsModalOpen(true);
  }

  function openEditModal(cat: CategoryTreeResponse) {
    setEditingCat(cat);
    setName(cat.name);
    setSlug(cat.slug);
    setSortOrder(cat.sort_order ?? 0);
    setIsModalOpen(true);
  }

  function handleNameChange(val: string) {
    setName(val);
    if (!editingCat) {
      setSlug(slugify(val));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      error("Tên danh mục không được để trống.");
      return;
    }

    try {
      if (editingCat) {
        await updateMutation.mutateAsync({
          id: editingCat.id,
          name: name.trim(),
          slug: slug.trim() || slugify(name),
          sort_order: Number(sortOrder) || 0,
        });
        success("Đã cập nhật danh mục thành công!");
      } else {
        await createMutation.mutateAsync({
          name: name.trim(),
          slug: slug.trim() || slugify(name),
          sort_order: Number(sortOrder) || 0,
        });
        success("Đã tạo danh mục mới thành công!");
      }
      setIsModalOpen(false);
    } catch {
      error("Có lỗi xảy ra khi lưu danh mục.");
    }
  }

  async function handleDelete() {
    if (!deletingCat) return;
    try {
      await deleteMutation.mutateAsync(deletingCat.id);
      success("Đã xóa danh mục thành công.");
      setDeletingCat(null);
    } catch {
      error("Không thể xóa danh mục này (có thể đang chứa bài học).");
    }
  }

  const filtered = categories.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.slug.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quản lý danh mục"
        description="Phân loại các chủ đề bài học tiếng Anh cho toàn hệ thống."
        actions={
          <Button onClick={openCreateModal}>
            <Plus className="size-5" strokeWidth={2.5} aria-hidden />
            Thêm danh mục
          </Button>
        }
      />

      <div className="relative sm:max-w-sm">
        <Search
          className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-text-muted"
          aria-hidden
        />
        <Input
          type="search"
          aria-label="Tìm danh mục"
          placeholder="Tìm theo tên hoặc slug..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-12"
        />
      </div>

      {isLoading ? (
        <Card className="space-y-3 p-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={FolderTree}
          title={search ? "Không tìm thấy danh mục" : "Chưa có danh mục nào"}
          description={
            search ? "Thử một từ khóa khác." : "Tạo danh mục đầu tiên để bắt đầu phân loại bài học."
          }
          action={
            search ? (
              <Button variant="outline" onClick={() => setSearch("")}>
                Xóa tìm kiếm
              </Button>
            ) : (
              <Button onClick={openCreateModal}>
                <Plus className="size-5" aria-hidden />
                Thêm danh mục
              </Button>
            )
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-body-sm">
              <thead>
                <tr>
                  <th className={TH}>Tên danh mục</th>
                  <th className={TH}>Slug</th>
                  <th className={`${TH} text-center`}>Thứ tự</th>
                  <th className={`${TH} text-right`}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((cat) => (
                  <tr
                    key={cat.id}
                    className="border-t-2 border-surface-2 transition-colors hover:bg-primary/5"
                  >
                    <td className="px-4 py-3 font-display text-[17px] font-bold text-text">
                      {cat.name}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-text-muted">{cat.slug}</td>
                    <td className="tabular px-4 py-3 text-center font-bold text-text-muted">
                      {cat.sort_order ?? 0}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button variant="ghost" size="sm" onClick={() => openEditModal(cat)}>
                          <Pencil className="size-4" aria-hidden />
                          Sửa
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-danger hover:bg-danger/10 hover:text-danger"
                          onClick={() => setDeletingCat(cat)}
                        >
                          <Trash2 className="size-4" aria-hidden />
                          Xóa
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create / Edit */}
      <Dialog
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        dismissible={!isSaving}
        title={editingCat ? "Chỉnh sửa danh mục" : "Tạo danh mục mới"}
        icon={
          <DialogIcon tone="primary">
            <FolderTree aria-hidden />
          </DialogIcon>
        }
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={() => setIsModalOpen(false)}
            >
              Hủy
            </Button>
            <Button type="submit" form="category-form" loading={isSaving}>
              {editingCat ? "Cập nhật" : "Tạo mới"}
            </Button>
          </>
        }
      >
        <form id="category-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="cat-name">
              Tên danh mục <span className="text-danger">*</span>
            </Label>
            <Input
              id="cat-name"
              data-autofocus
              type="text"
              placeholder="VD: Ngữ pháp tiếng Anh"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cat-slug">Slug (dùng trong đường dẫn)</Label>
            <Input
              id="cat-slug"
              type="text"
              placeholder="VD: ngu-phap-tieng-anh"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cat-order">Thứ tự hiển thị</Label>
            <Input
              id="cat-order"
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value))}
            />
          </div>
        </form>
      </Dialog>

      {/* Delete confirm (replaces the browser confirm()) */}
      <Dialog
        open={deletingCat !== null}
        onClose={() => setDeletingCat(null)}
        dismissible={!deleteMutation.isPending}
        title="Xóa danh mục?"
        description={
          <>
            Danh mục <span className="font-bold text-text">{deletingCat?.name}</span> sẽ bị xóa vĩnh
            viễn. Không thể xóa nếu danh mục vẫn còn bài học.
          </>
        }
        icon={
          <DialogIcon tone="danger">
            <Trash2 aria-hidden />
          </DialogIcon>
        }
        footer={
          <>
            <Button
              variant="outline"
              disabled={deleteMutation.isPending}
              onClick={() => setDeletingCat(null)}
            >
              Hủy
            </Button>
            <Button variant="destructive" loading={deleteMutation.isPending} onClick={handleDelete}>
              Xóa danh mục
            </Button>
          </>
        }
      />
    </div>
  );
}
