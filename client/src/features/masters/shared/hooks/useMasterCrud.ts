import { useState } from "react";

type MasterCrudOptions<T, TInput> = {
  // The rows on screen. `editingItem` is looked up here, so a record that
  // disappears (deleted elsewhere) closes the dialog instead of switching it
  // to "Add" mode.
  items: T[];
  create: (data: TInput) => Promise<unknown>;
  update: (id: number, data: TInput) => Promise<unknown>;
  remove: (id: number) => Promise<unknown>;
  // create.isPending || update.isPending, from the caller's mutations.
  isSubmitting: boolean;
  // Runs after a delete succeeds, for a page that also holds a selection of
  // the same row (distributors, groups) and must clear it.
  onDeleted?: (id: number) => void;
};

// The modal / delete-confirm scaffold that every master page repeated. The
// page keeps its own table and modal; only this state and these handlers move
// here. Behaviour is identical to the hand-written version in each page.
export function useMasterCrud<T extends { id: number }, TInput>({
  items,
  create,
  update,
  remove,
  isSubmitting,
  onDeleted,
}: MasterCrudOptions<T, TInput>) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [itemToDelete, setItemToDelete] = useState<T | null>(null);

  const editingItem = items.find((item) => item.id === editingId) ?? null;

  const isModalVisible =
    isModalOpen && (editingId === null || editingItem !== null);

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
  };

  const handleAdd = () => {
    setEditingId(null);
    setIsModalOpen(true);
  };

  const handleEdit = (id: number) => {
    setEditingId(id);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    if (isSubmitting) {
      return;
    }

    closeModal();
  };

  const handleSubmit = async (data: TInput) => {
    try {
      if (editingId === null) {
        await create(data);
      } else {
        await update(editingId, data);
      }
    } catch {
      // The mutation hook already showed the error; keep the modal open so
      // the user's input is not lost.
      return;
    }

    closeModal();
  };

  const handleDelete = (id: number) => {
    setItemToDelete(items.find((item) => item.id === id) ?? null);
  };

  const handleConfirmDelete = async () => {
    if (itemToDelete === null) {
      return;
    }

    try {
      await remove(itemToDelete.id);
      onDeleted?.(itemToDelete.id);
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setItemToDelete(null);
    }
  };

  const cancelDelete = () => setItemToDelete(null);

  return {
    editingItem,
    isModalVisible,
    itemToDelete,
    handleAdd,
    handleEdit,
    handleSubmit,
    handleCloseModal,
    handleDelete,
    handleConfirmDelete,
    cancelDelete,
  };
}
