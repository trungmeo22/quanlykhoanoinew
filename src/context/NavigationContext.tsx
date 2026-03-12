import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

interface NavigationContextType {
  currentView: string;
  setCurrentView: (view: string) => void;
  registerSaveDraft: (view: string, saveFn: () => Promise<void>, isDirty: () => boolean) => void;
  unregisterSaveDraft: (view: string) => void;
  goBack: () => Promise<void>;
}

const NavigationContext = createContext<NavigationContextType | undefined>(undefined);

export const NavigationProvider: React.FC<{ children: React.ReactNode, initialView: string }> = ({ children, initialView }) => {
  const [currentView, setCurrentViewInternal] = useState(initialView);
  const [history, setHistory] = useState<string[]>([initialView]);
  const [saveDrafts, setSaveDrafts] = useState<Record<string, { saveFn: () => Promise<void>, isDirty: () => boolean }>>({});
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showAutoSaveToast, setShowAutoSaveToast] = useState(false);

  const setCurrentView = useCallback((view: string) => {
    if (view === currentView) return;
    setCurrentViewInternal(view);
    setHistory(prev => [...prev, view]);
    window.history.pushState({ view }, '', '');
  }, [currentView]);

  const registerSaveDraft = useCallback((view: string, saveFn: () => Promise<void>, isDirty: () => boolean) => {
    setSaveDrafts(prev => ({ ...prev, [view]: { saveFn, isDirty } }));
  }, []);

  const unregisterSaveDraft = useCallback((view: string) => {
    setSaveDrafts(prev => {
      const next = { ...prev };
      delete next[view];
      return next;
    });
  }, []);

  const goBack = useCallback(async () => {
    if (history.length > 1) {
      const viewToSave = currentView;
      const draftInfo = saveDrafts[viewToSave];
      
      if (draftInfo && draftInfo.isDirty()) {
        try {
          await draftInfo.saveFn();
          setShowAutoSaveToast(true);
          setTimeout(() => setShowAutoSaveToast(false), 2000);
        } catch (error) {
          console.error("Auto-save failed:", error);
        }
      }

      const newHistory = [...history];
      newHistory.pop();
      const prevView = newHistory[newHistory.length - 1];
      setHistory(newHistory);
      setCurrentViewInternal(prevView);
    } else {
      setShowExitConfirm(true);
    }
  }, [history, currentView, saveDrafts]);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      // Prevent default browser back behavior
      // Instead we use our own navigation logic
      goBack();
      // Re-push state to keep the history stack consistent if we didn't actually navigate (e.g. exit confirm)
      window.history.pushState({ view: currentView }, '', '');
    };

    window.addEventListener('popstate', handlePopState);
    // Initial state
    window.history.replaceState({ view: currentView }, '', '');
    
    return () => window.removeEventListener('popstate', handlePopState);
  }, [goBack, currentView]);

  return (
    <NavigationContext.Provider value={{ currentView, setCurrentView, registerSaveDraft, unregisterSaveDraft, goBack }}>
      {children}
      
      {/* Exit Confirmation Modal */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 max-w-sm w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">Thoát ứng dụng</h3>
            <p className="text-gray-500 dark:text-gray-400 mb-6">Bạn có muốn thoát ứng dụng không?</p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowExitConfirm(false)}
                className="flex-1 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl font-bold hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
              >
                Huỷ
              </button>
              <button
                onClick={() => {
                  // In a real mobile app, this would exit. 
                  // In a browser, we can try window.close() or just redirect.
                  window.close();
                  setShowExitConfirm(false);
                }}
                className="flex-1 py-2.5 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-colors shadow-lg shadow-red-600/20"
              >
                Thoát
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auto-save Toast */}
      {showAutoSaveToast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[100] bg-gray-900 text-white px-4 py-2 rounded-full text-sm font-medium shadow-lg animate-in fade-in slide-in-from-bottom-4 duration-300">
          Dữ liệu đã được tự động lưu
        </div>
      )}
    </NavigationContext.Provider>
  );
};

export const useNavigation = () => {
  const context = useContext(NavigationContext);
  if (!context) throw new Error('useNavigation must be used within a NavigationProvider');
  return context;
};
