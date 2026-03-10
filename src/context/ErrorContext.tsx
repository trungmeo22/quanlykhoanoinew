import React, { createContext, useContext, useState, useEffect } from 'react';
import { ErrorReport } from '../types';

interface ErrorContextType {
  errorReports: ErrorReport[];
  addErrorReports: (reports: ErrorReport[]) => void;
}

const ErrorContext = createContext<ErrorContextType | undefined>(undefined);

export const ErrorProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [errorReports, setErrorReports] = useState<ErrorReport[]>([]);

  useEffect(() => {
    const saved = localStorage.getItem('errorReports');
    if (saved) setErrorReports(JSON.parse(saved));
  }, []);

  const addErrorReports = (reports: ErrorReport[]) => {
    const updated = [...errorReports, ...reports];
    setErrorReports(updated);
    localStorage.setItem('errorReports', JSON.stringify(updated));
  };

  return (
    <ErrorContext.Provider value={{ errorReports, addErrorReports }}>
      {children}
    </ErrorContext.Provider>
  );
};

export const useError = () => {
  const context = useContext(ErrorContext);
  if (!context) throw new Error('useError must be used within ErrorProvider');
  return context;
};
