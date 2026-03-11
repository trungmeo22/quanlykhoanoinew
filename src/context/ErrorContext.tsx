import React, { createContext, useContext, useState, useEffect } from 'react';
import { ErrorReport } from '../types';
import { db, auth } from '../firebase';
import { collection, onSnapshot, addDoc, query, orderBy, doc, updateDoc, deleteDoc } from 'firebase/firestore';

interface ErrorContextType {
  errorReports: ErrorReport[];
  addErrorReports: (reports: Omit<ErrorReport, 'id' | 'created_at'>[]) => Promise<void>;
  updateErrorReport: (id: string, report: Partial<ErrorReport>) => Promise<void>;
  deleteErrorReport: (id: string) => Promise<void>;
}

const ErrorContext = createContext<ErrorContextType | undefined>(undefined);

export const ErrorProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [errorReports, setErrorReports] = useState<ErrorReport[]>([]);

  const [isAuthReady, setIsAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      setIsAuthReady(!!user);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!isAuthReady) {
      setErrorReports([]);
      return;
    }

    const q = query(collection(db, 'error_reports'), orderBy('created_at', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setErrorReports(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as ErrorReport)));
    }, (error) => {
      console.error("Error fetching error reports:", error);
    });
    return () => unsubscribe();
  }, [isAuthReady]);

  const addErrorReports = async (reports: Omit<ErrorReport, 'id' | 'created_at'>[]) => {
    try {
      await Promise.all(reports.map(async (report) => {
        const newReport = {
          ...report,
          created_at: new Date().toISOString()
        };
        await addDoc(collection(db, 'error_reports'), newReport);
      }));
    } catch (error) {
      console.error("Error adding error reports:", error);
    }
  };

  const updateErrorReport = async (id: string, report: Partial<ErrorReport>) => {
    try {
      await updateDoc(doc(db, 'error_reports', id), report);
    } catch (error) {
      console.error("Error updating error report:", error);
    }
  };

  const deleteErrorReport = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'error_reports', id));
    } catch (error) {
      console.error("Error deleting error report:", error);
    }
  };

  return (
    <ErrorContext.Provider value={{ errorReports, addErrorReports, updateErrorReport, deleteErrorReport }}>
      {children}
    </ErrorContext.Provider>
  );
};

export const useError = () => {
  const context = useContext(ErrorContext);
  if (!context) throw new Error('useError must be used within ErrorProvider');
  return context;
};
