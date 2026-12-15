import { useCallback, useRef } from 'react';
import { collection, doc } from 'firebase/firestore';
import { db } from '../firebase';

/**
 * Generates a Firestore-compatible document ID upfront so an "Add new" session
 * writes idempotently via `setDoc(doc(db, col, id), ..., { merge: true })`.
 * Even under severe network lag or retries, writing to the same document ID
 * cannot produce duplicate records.
 */
export function createDraftDocId(collectionName: string): string {
  return doc(collection(db, collectionName)).id;
}

/**
 * Synchronous in-flight mutex for React form submissions and mutations.
 * Blocks double-clicks, Enter+Click bursts, or mobile double-taps before
 * React re-renders `disabled={saving}`.
 */
export function useSubmitLock() {
  const lockedRef = useRef(false);

  const runWithLock = useCallback(async <T>(fn: () => Promise<T>): Promise<T | undefined> => {
    if (lockedRef.current) return undefined;
    lockedRef.current = true;
    try {
      return await fn();
    } finally {
      lockedRef.current = false;
    }
  }, []);

  return { runWithLock, isLockedRef: lockedRef };
}
