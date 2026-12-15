import React, { createContext, useCallback, useContext, useState } from 'react';
import DeleteConfirmDialog from '../components/DeleteConfirmDialog';

export interface ConfirmDeleteRequest {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  requiredPassword?: string;
  passwordLabel?: string;
  passwordPlaceholder?: string;
  onConfirm: () => Promise<void> | void;
}

interface ConfirmDeleteContextValue {
  confirmDelete: (req: ConfirmDeleteRequest) => void;
}

const ConfirmDeleteContext = createContext<ConfirmDeleteContextValue | undefined>(undefined);

export function ConfirmDeleteProvider({ children }: { children: React.ReactNode }) {
  const [request, setRequest] = useState<ConfirmDeleteRequest | null>(null);

  const confirmDelete = useCallback((req: ConfirmDeleteRequest) => {
    setRequest(req);
  }, []);

  const handleClose = useCallback(() => {
    setRequest(null);
  }, []);

  return (
    <ConfirmDeleteContext.Provider value={{ confirmDelete }}>
      {children}
      <DeleteConfirmDialog
        open={Boolean(request)}
        title={request?.title ?? ''}
        description={request?.description ?? ''}
        confirmLabel={request?.confirmLabel ?? 'Xóa'}
        cancelLabel={request?.cancelLabel ?? 'Hủy'}
        requiredPassword={request?.requiredPassword}
        passwordLabel={request?.passwordLabel}
        passwordPlaceholder={request?.passwordPlaceholder}
        onConfirm={() => request?.onConfirm()}
        onClose={handleClose}
      />
    </ConfirmDeleteContext.Provider>
  );
}

export function useConfirmDelete() {
  const ctx = useContext(ConfirmDeleteContext);
  if (!ctx) throw new Error('useConfirmDelete must be used within ConfirmDeleteProvider');
  return ctx;
}
