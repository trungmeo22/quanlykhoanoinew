import React, { createContext, useContext, useEffect, useState } from 'react';
import { doc, getDoc, getDocFromCache, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { CustomField } from '../types';

interface SettingsContextValue {
  departments: string[];
  addDepartment: (dept: string) => Promise<void>;
  removeDepartment: (dept: string) => Promise<void>;
  updateDepartment: (oldDept: string, newDept: string) => Promise<void>;
  functionFields: Record<string, CustomField[]>;
  addField: (functionId: string, field: CustomField) => Promise<void>;
  removeField: (functionId: string, fieldId: string) => Promise<void>;
  updateField: (functionId: string, fieldId: string, field: CustomField) => Promise<void>;
  haMachines: number;
  ecgMachines: number;
  updateMachines: (ha: number, ecg: number) => Promise<void>;
  loading: boolean;
}

const DEFAULT_DEPARTMENTS = [
  'Khoa Nội',
  'Khoa Ngoại',
  'Khoa Cấp cứu',
  'Khoa ICU',
  'Khoa Nhi',
  'Khoa Sản',
];

const SettingsContext = createContext<SettingsContextValue | undefined>(undefined);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [departments, setDepartments] = useState<string[]>(DEFAULT_DEPARTMENTS);
  const [functionFields, setFunctionFields] = useState<Record<string, CustomField[]>>({});
  const [haMachines, setHaMachines] = useState<number>(1);
  const [ecgMachines, setEcgMachines] = useState<number>(2);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = auth.onAuthStateChanged((user) => {
      setIsAuthReady(!!user);
      if (!user) setLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isAuthReady) return;
    let cancelled = false;
    const settingsRef = doc(db, 'app_settings', 'settings');
    const applySettingsData = (data: Record<string, any>) => {
      if (Array.isArray(data.departments)) setDepartments(data.departments);
      if (data.functionFields && typeof data.functionFields === 'object') {
        setFunctionFields(data.functionFields);
      }
      if (typeof data.haMachines === 'number') setHaMachines(data.haMachines);
      if (typeof data.ecgMachines === 'number') setEcgMachines(data.ecgMachines);
    };

    getDoc(settingsRef)
      .then((snap) => {
        if (cancelled) return;
        if (snap.exists()) {
          applySettingsData(snap.data());
        }
        setLoading(false);
      })
      .catch(async (err) => {
        if (cancelled) return;
        try {
          const cachedSnap = await getDocFromCache(settingsRef);
          if (!cancelled && cachedSnap.exists()) {
            applySettingsData(cachedSnap.data());
          }
        } catch {
          // Cache miss ignored
        }
        if (!cancelled) {
          console.error('Error fetching app_settings:', err);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthReady]);

  const saveSettings = async (
    nextDepts: string[],
    nextFields: Record<string, CustomField[]>,
    nextHa: number,
    nextEcg: number
  ) => {
    await setDoc(
      doc(db, 'app_settings', 'settings'),
      {
        departments: nextDepts,
        functionFields: nextFields,
        haMachines: nextHa,
        ecgMachines: nextEcg,
      },
      { merge: true }
    );
  };

  const addDepartment = async (dept: string) => {
    const trimmed = dept.trim();
    if (!trimmed || departments.includes(trimmed)) return;
    const next = [...departments, trimmed];
    setDepartments(next);
    await saveSettings(next, functionFields, haMachines, ecgMachines);
  };

  const removeDepartment = async (dept: string) => {
    const next = departments.filter((d) => d !== dept);
    setDepartments(next);
    await saveSettings(next, functionFields, haMachines, ecgMachines);
  };

  const updateDepartment = async (oldDept: string, newDept: string) => {
    const trimmed = newDept.trim();
    if (!trimmed) return;
    const next = departments.map((d) => (d === oldDept ? trimmed : d));
    setDepartments(next);
    await saveSettings(next, functionFields, haMachines, ecgMachines);
  };

  const addField = async (functionId: string, field: CustomField) => {
    const next = {
      ...functionFields,
      [functionId]: [...(functionFields[functionId] || []), field],
    };
    setFunctionFields(next);
    await saveSettings(departments, next, haMachines, ecgMachines);
  };

  const removeField = async (functionId: string, fieldId: string) => {
    const next = {
      ...functionFields,
      [functionId]: (functionFields[functionId] || []).filter((f) => f.id !== fieldId),
    };
    setFunctionFields(next);
    await saveSettings(departments, next, haMachines, ecgMachines);
  };

  const updateField = async (functionId: string, fieldId: string, field: CustomField) => {
    const next = {
      ...functionFields,
      [functionId]: (functionFields[functionId] || []).map((f) => (f.id === fieldId ? field : f)),
    };
    setFunctionFields(next);
    await saveSettings(departments, next, haMachines, ecgMachines);
  };

  const updateMachines = async (ha: number, ecg: number) => {
    setHaMachines(ha);
    setEcgMachines(ecg);
    await saveSettings(departments, functionFields, ha, ecg);
  };

  return (
    <SettingsContext.Provider
      value={{
        departments,
        addDepartment,
        removeDepartment,
        updateDepartment,
        functionFields,
        addField,
        removeField,
        updateField,
        haMachines,
        ecgMachines,
        updateMachines,
        loading,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}
