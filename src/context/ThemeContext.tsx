import React, { createContext, useContext, useState, useEffect } from 'react';
import { db, auth } from '../firebase';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';

type ThemeColor = 'blue' | 'green' | 'purple' | 'orange';
type ThemeMode = 'light' | 'dark';

interface ThemeContextType {
  themeColor: ThemeColor;
  setThemeColor: (color: ThemeColor) => void;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themeColor, setThemeColor] = useState<ThemeColor>('blue');
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');
  const [isAuthReady, setIsAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      setIsAuthReady(!!user);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!isAuthReady || !auth.currentUser) return;

    const userSettingsRef = doc(db, 'user_settings', auth.currentUser.uid);
    const unsubscribe = onSnapshot(userSettingsRef, (docSnap) => {
      const fromCache = docSnap.metadata.fromCache;
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.themeColor) setThemeColor(data.themeColor as ThemeColor);
        if (data.themeMode) setThemeMode(data.themeMode as ThemeMode);
      } else {
        // Initialize if not exists
        const defaultMode = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        setThemeMode(defaultMode);
        
        if (!fromCache) {
          setDoc(userSettingsRef, {
            themeColor: 'blue',
            themeMode: defaultMode
          }).catch(console.error);
        }
      }
    }, (error) => {
      console.error("Error fetching user settings:", error);
    });

    return () => unsubscribe();
  }, [isAuthReady]);

  const saveSettings = async (color: ThemeColor, mode: ThemeMode) => {
    if (!isAuthReady || !auth.currentUser) return;
    try {
      await setDoc(doc(db, 'user_settings', auth.currentUser.uid), {
        themeColor: color,
        themeMode: mode
      }, { merge: true });
    } catch (error) {
      console.error("Error saving user settings:", error);
    }
  };

  const handleSetThemeColor = (color: ThemeColor) => {
    setThemeColor(color);
    saveSettings(color, themeMode);
  };

  const handleSetThemeMode = (mode: ThemeMode) => {
    setThemeMode(mode);
    saveSettings(themeColor, mode);
  };

  useEffect(() => {
    const root = window.document.documentElement;
    
    // Remove old color classes
    root.classList.remove('theme-blue', 'theme-green', 'theme-purple', 'theme-orange');
    // Add new color class
    if (themeColor !== 'blue') {
      root.classList.add(`theme-${themeColor}`);
    }

    // Handle dark mode
    if (themeMode === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  }, [themeColor, themeMode]);

  return (
    <ThemeContext.Provider value={{ 
      themeColor, 
      setThemeColor: handleSetThemeColor, 
      themeMode, 
      setThemeMode: handleSetThemeMode 
    }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
