import React, { createContext, useContext, useState, useEffect } from 'react';

export interface CustomField {
  id: string;
  name: string;
  type: 'text' | 'number' | 'date' | 'textarea';
  required: boolean;
}

interface SettingsContextType {
  departments: string[];
  addDepartment: (dept: string) => void;
  removeDepartment: (dept: string) => void;
  
  functionFields: Record<string, CustomField[]>;
  addField: (functionId: string, field: CustomField) => void;
  removeField: (functionId: string, fieldId: string) => void;
  updateField: (functionId: string, fieldId: string, field: CustomField) => void;
}

const defaultDepartments = ['Khoa Nội', 'Khoa Ngoại', 'Khoa Cấp cứu', 'Khoa ICU', 'Khoa Nhi', 'Khoa Sản'];

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [departments, setDepartments] = useState<string[]>(() => {
    const saved = localStorage.getItem('departments');
    return saved ? JSON.parse(saved) : defaultDepartments;
  });

  const [functionFields, setFunctionFields] = useState<Record<string, CustomField[]>>(() => {
    const saved = localStorage.getItem('functionFields');
    return saved ? JSON.parse(saved) : {};
  });

  useEffect(() => {
    localStorage.setItem('departments', JSON.stringify(departments));
  }, [departments]);

  useEffect(() => {
    localStorage.setItem('functionFields', JSON.stringify(functionFields));
  }, [functionFields]);

  const addDepartment = (dept: string) => {
    if (!departments.includes(dept)) {
      setDepartments([...departments, dept]);
    }
  };

  const removeDepartment = (dept: string) => {
    setDepartments(departments.filter(d => d !== dept));
  };

  const addField = (functionId: string, field: CustomField) => {
    setFunctionFields(prev => ({
      ...prev,
      [functionId]: [...(prev[functionId] || []), field]
    }));
  };

  const removeField = (functionId: string, fieldId: string) => {
    setFunctionFields(prev => ({
      ...prev,
      [functionId]: (prev[functionId] || []).filter(f => f.id !== fieldId)
    }));
  };

  const updateField = (functionId: string, fieldId: string, field: CustomField) => {
    setFunctionFields(prev => ({
      ...prev,
      [functionId]: (prev[functionId] || []).map(f => f.id === fieldId ? field : f)
    }));
  };

  return (
    <SettingsContext.Provider value={{
      departments,
      addDepartment,
      removeDepartment,
      functionFields,
      addField,
      removeField,
      updateField
    }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (context === undefined) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
}
