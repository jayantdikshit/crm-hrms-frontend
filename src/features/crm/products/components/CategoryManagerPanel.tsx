"use client";

import * as React from "react";
import { FolderTree, Plus, Edit2, Trash2, AlertCircle, Power } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmActionModal } from "@/components/ui/confirm-modal";
import {
  createProductCategory,
  deleteProductCategory,
  updateProductCategory,
} from "../productsService";
import type { ProductCategory, ProductCategoryTreeNode } from "../types";

interface CategoryManagerPanelProps {
  categories: ProductCategory[];
  tree: ProductCategoryTreeNode[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onRefresh: () => Promise<void> | void;
  externalCreateSignal?: number;
}

export function CategoryManagerPanel({
  categories,
  tree,
  canCreate,
  canEdit,
  canDelete,
  onRefresh,
  externalCreateSignal,
}: CategoryManagerPanelProps) {
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ProductCategory | null>(null);
  const [name, setName] = React.useState("");
  const [code, setCode] = React.useState("");
  const [parentCategoryId, setParentCategoryId] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [confirmDeleteCat, setConfirmDeleteCat] =
    React.useState<ProductCategory | null>(null);
  const [deletingCat, setDeletingCat] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const openCreate = React.useCallback(() => {
    setEditing(null);
    setName("");
    setCode("");
    setParentCategoryId("");
    setDescription("");
    setError(null);
    setModalOpen(true);
  }, []);

  React.useEffect(() => {
    if (externalCreateSignal && externalCreateSignal > 0 && canCreate) {
      openCreate();
    }
  }, [externalCreateSignal, canCreate, openCreate]);

  const openEdit = (cat: ProductCategory) => {
    setEditing(cat);
    setName(cat.name);
    setCode(cat.code);
    setParentCategoryId(cat.parentCategoryId || "");
    setDescription(cat.description || "");
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      if (editing) {
        await updateProductCategory(editing.id, {
          name: name.trim(),
          description: description.trim() || undefined,
          parentCategoryId: parentCategoryId || null,
        });
        toast.success("Category updated");
      } else {
        await createProductCategory({
          name: name.trim(),
          code: code.trim().toUpperCase(),
          description: description.trim() || undefined,
          ...(parentCategoryId ? { parentCategoryId } : {}),
        });
        toast.success("Category created");
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save category");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (cat: ProductCategory) => {
    try {
      await updateProductCategory(cat.id, { isActive: !cat.isActive });
      toast.success(`Category ${!cat.isActive ? "activated" : "deactivated"}`);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status");
    }
  };

  const handleDelete = (cat: ProductCategory) => {
    setConfirmDeleteCat(cat);
  };

  const executeDeleteCategory = async () => {
    if (!confirmDeleteCat || deletingCat) return;
    setDeletingCat(true);
    try {
      await deleteProductCategory(confirmDeleteCat.id);
      toast.success("Category deleted");
      setConfirmDeleteCat(null);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Cannot delete category");
    } finally {
      setDeletingCat(false);
    }
  };

  const renderTreeNodes = (nodes: ProductCategoryTreeNode[], depth = 0) => {
    return nodes.map((node) => (
      <div key={node.id} className="space-y-1.5">
        <div
          className="flex items-center justify-between p-2.5 rounded-lg border border-border bg-card/60 text-xs"
          style={{ marginLeft: `${depth * 20}px` }}
        >
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono text-[10px]">
              {node.code}
            </Badge>
            <span className="font-semibold">{node.name}</span>
          </div>
          <Badge variant={node.isActive ? "success" : "secondary"}>
            {node.isActive ? "Active" : "Inactive"}
          </Badge>
        </div>
        {node.children?.length > 0 && renderTreeNodes(node.children, depth + 1)}
      </div>
    ));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <Card>
        <CardHeader className="pb-3 border-b border-border flex flex-row items-center justify-between">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <FolderTree className="h-4 w-4 text-primary" />
            Hierarchical Category Tree (?tree=true)
          </CardTitle>
          {canCreate && (
            <Button size="sm" onClick={openCreate} className="gap-1">
              <Plus className="h-3.5 w-3.5" /> Add Category
            </Button>
          )}
        </CardHeader>
        <CardContent className="pt-4 space-y-2">
          {tree.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No active categories configured yet.
            </p>
          ) : (
            renderTreeNodes(tree)
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3 border-b border-border">
          <CardTitle className="text-sm font-bold">
            All Categories &amp; Linked Product Counts ({categories.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4 space-y-2 max-h-[460px] overflow-y-auto">
          {categories.length === 0 ? (
            <p className="text-xs text-muted-foreground">No categories found.</p>
          ) : (
            categories.map((cat) => (
              <div
                key={cat.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg border border-border text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{cat.name}</span>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {cat.code}
                    </Badge>
                    <Badge variant={cat.isActive ? "success" : "secondary"}>
                      {cat.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Active Products Linked: <strong>{cat.productCount ?? 0}</strong>
                    {cat.description ? ` • ${cat.description}` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {canEdit && (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => openEdit(cat)}
                        title="Edit category"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleToggle(cat)}
                        title={cat.isActive ? "Deactivate" : "Activate"}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                  {canDelete && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-rose-600"
                      onClick={() => void handleDelete(cat)}
                      title="Delete category"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Category — ${editing.code}` : "Create Category"}
        description="Categories organize products, services, and SKU generation prefixes."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-600">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Category Name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. SaaS Subscriptions"
            />
            <Input
              label="Category Code"
              required
              disabled={Boolean(editing)}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. SAAS"
            />
          </div>

          <Select
            label="Parent Category (Optional)"
            value={parentCategoryId}
            onChange={(e) => setParentCategoryId(e.target.value)}
          >
            <option value="">None (Root Category)</option>
            {categories
              .filter((c) => !editing || c.id !== editing.id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
          </Select>

          <Textarea
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Category summary..."
          />

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? "Saving..." : editing ? "Save Changes" : "Create Category"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmActionModal
        isOpen={Boolean(confirmDeleteCat)}
        onClose={() => setConfirmDeleteCat(null)}
        onConfirm={executeDeleteCategory}
        isPending={deletingCat}
        title="Delete Product Category"
        description={
          confirmDeleteCat
            ? `Delete category "${confirmDeleteCat.name}" (${confirmDeleteCat.code})?`
            : ""
        }
        confirmLabel="Delete Category"
      />
    </div>
  );
}
