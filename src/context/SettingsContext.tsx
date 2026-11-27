import React, { createContext, useContext, useState, useEffect } from 'react';
import { db, auth } from '../firebase';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';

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
  updateDepartment: (oldDept: string, newDept: string) => void;
  
  functionFields: Record<string, CustomField[]>;
  addField: (functionId: string, field: CustomField) => void;
  removeField: (functionId: string, fieldId: string) => void;
  updateField: (functionId: string, fieldId: string, field: CustomField) => void;
  
  haMachines: number;
  ecgMachines: number;
  updateMachines: (ha: number, ecg: number) => void;
  
  loading: boolean;
}

const defaultDepartments = ['Khoa Nội', 'Khoa Ngoại', 'Khoa Cấp cứu', 'Khoa ICU', 'Khoa Nhi', 'Khoa Sản'];

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [departments, setDepartments] = useState<string[]>(defaultDepartments);
  const [functionFields, setFunctionFields] = useState<Record<string, CustomField[]>>({});
  const [haMachines, setHaMachines] = useState<number>(1);
  const [ecgMachines, setEcgMachines] = useState<number>(2);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      setIsAuthReady(!!user);
      if (!user) setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!isAuthReady) return;

    const settingsRef = doc(db, 'app_settings', 'settings');
    const unsubscribe = onSnapshot(settingsRef, (docSnap) => {
      const fromCache = docSnap.metadata.fromCache;
      console.log("Settings Snapshot received. Exists:", docSnap.exists(), "fromCache:", fromCache);
      if (docSnap.exists()) {
        const data = docSnap.data();
        console.log("Settings data from Firestore:", data);
        setDepartments(data.departments || defaultDepartments);
        setFunctionFields(data.functionFields || {});
        const parsedHa = Number(data.haMachines);
        const parsedEcg = Number(data.ecgMachines);
        setHaMachines(data.haMachines !== undefined && !isNaN(parsedHa) ? parsedHa : 1);
        setEcgMachines(data.ecgMachines !== undefined && !isNaN(parsedEcg) ? parsedEcg : 2);
      } else {
        console.log("Settings document does not exist. Using defaults.");
        setDepartments(defaultDepartments);
        setFunctionFields({});
        setHaMachines(1);
        setEcgMachines(2);
        
        // Only initialize on server if we are sure it's not a cache miss
        if (!fromCache) {
          setDoc(settingsRef, {
            departments: defaultDepartments,
            functionFields: {},
            haMachines: 1,
            ecgMachines: 2
          }).catch(err => console.error("Error initializing settings:", err));
        }
      }
      setLoading(false);
    }, (error) => {
      console.error("Error fetching settings:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [isAuthReady]);

  const saveSettings = async (newDepartments: string[], newFunctionFields: Record<string, CustomField[]>, newHa: number, newEcg: number) => {
    console.log("saveSettings called with:", { newDepartments, newFunctionFields, newHa, newEcg, isAuthReady });
    if (!isAuthReady) {
      console.log("saveSettings aborted because not ready");
      return;
    }
    try {
      console.log("Attempting to save to Firestore...");
      await setDoc(doc(db, 'app_settings', 'settings'), {
        departments: newDepartments,
        functionFields: newFunctionFields,
        haMachines: newHa,
        ecgMachines: newEcg
      }, { merge: true });
      console.log("Successfully saved settings to Firestore");
    } catch (error) {
      console.error("Error saving settings:", error);
    }
  };

  const updateMachines = (ha: number, ecg: number) => {
    setHaMachines(ha);
    setEcgMachines(ecg);
    saveSettings(departments, functionFields, ha, ecg);
  };

  const addDepartment = (dept: string) => {
    if (!departments.includes(dept)) {
      const newDepartments = [...departments, dept];
      setDepartments(newDepartments);
      saveSettings(newDepartments, functionFields, haMachines, ecgMachines);
    }
  };

  const removeDepartment = (dept: string) => {
    const newDepartments = departments.filter(d => d !== dept);
    setDepartments(newDepartments);
    saveSettings(newDepartments, functionFields, haMachines, ecgMachines);
  };

  const updateDepartment = (oldDept: string, newDept: string) => {
    const newDepartments = departments.map(d => d === oldDept ? newDept : d);
    setDepartments(newDepartments);
    saveSettings(newDepartments, functionFields, haMachines, ecgMachines);
  };

  const addField = (functionId: string, field: CustomField) => {
    const newFunctionFields = {
      ...functionFields,
      [functionId]: [...(functionFields[functionId] || []), field]
    };
    setFunctionFields(newFunctionFields);
    saveSettings(departments, newFunctionFields, haMachines, ecgMachines);
  };

  const removeField = (functionId: string, fieldId: string) => {
    const newFunctionFields = {
      ...functionFields,
      [functionId]: (functionFields[functionId] || []).filter(f => f.id !== fieldId)
    };
    setFunctionFields(newFunctionFields);
    saveSettings(departments, newFunctionFields, haMachines, ecgMachines);
  };

  const updateField = (functionId: string, fieldId: string, field: CustomField) => {
    const newFunctionFields = {
      ...functionFields,
      [functionId]: (functionFields[functionId] || []).map(f => f.id === fieldId ? field : f)
    };
    setFunctionFields(newFunctionFields);
    saveSettings(departments, newFunctionFields, haMachines, ecgMachines);
  };

  return (
    <SettingsContext.Provider value={{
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
      loading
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
