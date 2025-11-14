"use client";
import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';

export interface ActionRequiredState {
  hasPendingOverdueReceipts: boolean;
}

interface AppStatusContextType {
  actionRequired: ActionRequiredState;
  setActionRequired: (update: Partial<ActionRequiredState>) => void;
  isPulsating: (key: keyof ActionRequiredState) => boolean;
}

const AppStatusContext = createContext<AppStatusContextType | undefined>(undefined);

export const AppStatusProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [actionRequired, setActionRequiredState] = useState<ActionRequiredState>({
    hasPendingOverdueReceipts: false,
  });

  const setActionRequired = useCallback((update: Partial<ActionRequiredState>) => {
    setActionRequiredState(prev => ({ ...prev, ...update }));
  }, []);

  const isPulsating = useCallback((key: keyof ActionRequiredState) => {
    return actionRequired[key] === true;
  }, [actionRequired]);

  const value = useMemo(() => ({
    actionRequired,
    setActionRequired,
    isPulsating,
  }), [actionRequired, setActionRequired, isPulsating]);

  return (
    <AppStatusContext.Provider value={value}>
      {children}
    </AppStatusContext.Provider>
  );
};

export const useAppStatus = (): AppStatusContextType => {
  const context = useContext(AppStatusContext);
  if (context === undefined) {
    throw new Error('useAppStatus must be used within an AppStatusProvider');
  }
  return context;
};
