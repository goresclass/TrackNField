import React, { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { AppState, Student, Event, Settings } from "../types";

const defaultSettings: Settings = {
  statusCodes: ["DNS", "DNF", "DQ", "SCR", "ABS", "NM"],
};

const initialState: AppState = {
  students: [],
  events: [],
  settings: defaultSettings,
};

type AppContextType = {
  state: AppState;
  updateState: (newState: Partial<AppState>) => void;
  resetState: (newState: AppState) => void;
};

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(initialState);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const savedState = localStorage.getItem("trackfield_state");
    if (savedState) {
      try {
        const parsed = JSON.parse(savedState);
        setState({
          students: parsed.students || [],
          events: parsed.events || [],
          settings: parsed.settings || defaultSettings,
        });
      } catch (e) {
        console.error("Failed to load state", e);
      }
    }
    setIsLoaded(true);
  }, []);

  const updateState = (newState: Partial<AppState>) => {
    setState((prev) => {
      const updated = { ...prev, ...newState };
      localStorage.setItem("trackfield_state", JSON.stringify(updated));
      return updated;
    });
  };

  const resetState = (newState: AppState) => {
    setState(newState);
    localStorage.setItem("trackfield_state", JSON.stringify(newState));
  };

  if (!isLoaded) return null;

  return (
    <AppContext.Provider value={{ state, updateState, resetState }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppState() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useAppState must be used within an AppStateProvider");
  }
  return context;
}
