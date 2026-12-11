import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { HolterRecord } from '../types';
import { db, auth } from '../firebase';
import { collection, onSnapshot } from 'firebase/firestore';

interface HolterContextType {
  haRecords: HolterRecord[];
  setHaRecords: React.Dispatch<React.SetStateAction<HolterRecord[]>>;
  ecgRecords: HolterRecord[];
  setEcgRecords: React.Dispatch<React.SetStateAction<HolterRecord[]>>;
  loading: boolean;
  error: string | null;
  retry: () => void;
}

const HolterContext = createContext<HolterContextType | undefined>(undefined);

function formatHolterError(error: any): string {
  const code = error?.code || '';
  const message = error?.message || String(error);
  if (code === 'resource-exhausted' || message.includes('Quota') || message.includes('resource-exhausted')) {
    return 'Cơ sở dữ liệu Firebase đã vượt hạn mức đọc trong ngày (resource-exhausted). Vui lòng chờ hạn mức đặt lại hoặc nâng cấp Firestore.';
  }
  if (code === 'permission-denied' || message.includes('permission')) {
    return 'Không có quyền truy cập dữ liệu Holter. Vui lòng đăng xuất và đăng nhập lại.';
  }
  if (code === 'unavailable' || message.includes('offline')) {
    return 'Không thể kết nối máy chủ Firebase. Vui lòng kiểm tra kết nối mạng và thử lại.';
  }
  return `Lỗi tải dữ liệu Holter: ${message}`;
}

export function HolterProvider({ children }: { children: React.ReactNode }) {
  const [haRecords, setHaRecords] = useState<HolterRecord[]>([]);
  const [ecgRecords, setEcgRecords] = useState<HolterRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState<number>(0);

  const [isAuthReady, setIsAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      setIsAuthReady(!!user);
      if (!user) {
        setLoading(false);
        setError(null);
      }
    });
    return () => unsubscribe();
  }, []);

  const retry = useCallback(() => {
    setError(null);
    setLoading(true);
    setRetryCount((c) => c + 1);
  }, []);

  useEffect(() => {
    if (!isAuthReady) {
      setHaRecords([]);
      setEcgRecords([]);
      return;
    }

    setLoading(true);
    setError(null);

    const holterCol = collection(db, 'holter_records');
    const unsubscribe = onSnapshot(
      holterCol,
      (snapshot) => {
        const nextHa: HolterRecord[] = [];
        const nextEcg: HolterRecord[] = [];

        snapshot.docs.forEach((d) => {
          const data = d.data();
          const record = { ...data, id: d.id } as HolterRecord;
          const normalizedType = String(data.type || '').trim().toUpperCase();
          if (normalizedType === 'HA') {
            nextHa.push(record);
          } else if (normalizedType === 'ECG') {
            nextEcg.push(record);
          }
        });

        setHaRecords(nextHa);
        setEcgRecords(nextEcg);
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error(
          'Firestore Error (holter_records):',
          JSON.stringify({
            error: err instanceof Error ? err.message : String(err),
            code: (err as any)?.code,
            operationType: 'list',
            path: 'holter_records',
            authInfo: {
              userId: auth.currentUser?.uid ?? null,
              isAnonymous: auth.currentUser?.isAnonymous ?? null,
            },
          })
        );
        setError(formatHolterError(err));
        setLoading(false);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [isAuthReady, retryCount]);

  return (
    <HolterContext.Provider
      value={{ haRecords, setHaRecords, ecgRecords, setEcgRecords, loading, error, retry }}
    >
      {children}
    </HolterContext.Provider>
  );
}

export function useHolter() {
  const context = useContext(HolterContext);
  if (context === undefined) {
    throw new Error('useHolter must be used within a HolterProvider');
  }
  return context;
}
