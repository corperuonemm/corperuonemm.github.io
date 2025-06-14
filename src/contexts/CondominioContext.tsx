
"use client";

import type React from 'react';
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { db } from '@/lib/firebase';
import { collection, getDocs, query, where, Timestamp } from 'firebase/firestore';

export interface CondominioDisplayData {
  id?: string; 
  nombre: string;
  direccion: string;
  cuentaRecaudacion?: string;
  cci?: string; // Added for consistency with edit form
  nombreTitularCuenta?: string; // Added
  bancoRecaudacion?: string;
  numeroEtapas?: number;
  numeroTorres?: number;
  numeroUnidades?: number; // Made optional to match create form changes
  adminEmail?: string;
  createdAt?: Timestamp; 
  updatedAt?: Timestamp; 
  porcentaje?: boolean; // Added
  mancomunado?: boolean; // Added
  logoReciboUrl?: string;
}

interface CondominioContextType {
  selectedCondominio: CondominioDisplayData | null;
  setSelectedCondominio: (condominio: CondominioDisplayData | null) => void;
  isLoadingCondominio: boolean;
  clearSelectedCondominio: () => void;
  allCondominios: CondominioDisplayData[]; 
}

const CondominioContext = createContext<CondominioContextType | undefined>(undefined);

const SELECTED_CONDOMINIO_NAME_KEY = 'kosslisoft_selected_condominio_name'; 

export const CondominioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [selectedCondominio, setSelectedCondominioState] = useState<CondominioDisplayData | null>(null);
  const [allCondominios, setAllCondominios] = useState<CondominioDisplayData[]>([]);
  const [isLoadingCondominio, setIsLoadingCondominio] = useState(true);
  const { toast } = useToast();
  const auth = useAuth();

  const fetchAllCondominios = useCallback(async (): Promise<CondominioDisplayData[]> => {
    try {
      const querySnapshot = await getDocs(collection(db, "condominios"));
      const fetchedCondominios: CondominioDisplayData[] = [];
      querySnapshot.forEach((docSnap) => {
        fetchedCondominios.push({ id: docSnap.id, ...docSnap.data() } as CondominioDisplayData);
      });
      setAllCondominios(fetchedCondominios);
      return fetchedCondominios;
    } catch (error) {
      console.error("Error fetching all condominios from Firestore:", error);
      toast({
        title: "Error al Cargar Lista de Condominios",
        description: "No se pudieron obtener los condominios desde Firestore.",
        variant: "destructive",
      });
      setAllCondominios([]);
      return [];
    }
  }, [toast]);

  useEffect(() => {
    const loadContextData = async () => {
      setIsLoadingCondominio(true);

      if (!auth.user?.uid) { // Check for uid specifically
        setAllCondominios([]);
        setSelectedCondominioState(null);
        localStorage.removeItem(SELECTED_CONDOMINIO_NAME_KEY);
        setIsLoadingCondominio(false);
        return;
      }

      const currentCondominios = await fetchAllCondominios();

      try {
        if (auth.role === 'admin' && auth.user.email) {
          const adminEmailLower = auth.user.email.toLowerCase();
          const assignedCondominio = currentCondominios.find(
            c => c.adminEmail?.toLowerCase() === adminEmailLower
          );
          setSelectedCondominioState(assignedCondominio || null);
        } else if (auth.role === 'manager') {
          const storedSelectedName = localStorage.getItem(SELECTED_CONDOMINIO_NAME_KEY);
          if (storedSelectedName && currentCondominios.length > 0) {
            const foundCondominio = currentCondominios.find(c => c.nombre === storedSelectedName);
            setSelectedCondominioState(foundCondominio || null);
            if (!foundCondominio) {
                 localStorage.removeItem(SELECTED_CONDOMINIO_NAME_KEY);
            }
          } else {
            setSelectedCondominioState(null);
          }
        } else {
          setSelectedCondominioState(null);
        }
      } catch (error) {
        console.error("Error setting selected condominio (CondominioContext):", error);
        setSelectedCondominioState(null);
        toast({
          title: "Error al Procesar Condominio Activo",
          description: "Hubo un problema al determinar el condominio activo.",
          variant: "destructive",
        });
      } finally {
        setIsLoadingCondominio(false);
      }
    };

    if (!auth.loading) { 
      loadContextData();
    } else {
      setIsLoadingCondominio(true);
      if (!auth.user) { 
        setAllCondominios([]);
        setSelectedCondominioState(null);
      }
    }
  // Key change: depend on auth.user?.uid and auth.role instead of the whole auth.user object
  // and removed toast and fetchAllCondominios as direct dependencies of this main effect,
  // as fetchAllCondominios is stable via useCallback and toast should be stable.
  // The re-fetch of allCondominios is now primarily tied to auth state changes (user ID, role, loading status).
  }, [auth.loading, auth.user?.uid, auth.role, fetchAllCondominios]);

  const setSelectedCondominio = useCallback((condominio: CondominioDisplayData | null) => {
    if (condominio) {
      localStorage.setItem(SELECTED_CONDOMINIO_NAME_KEY, condominio.nombre);
      setSelectedCondominioState(condominio);
      if (auth.role === 'manager') {
        toast({
          title: "Condominio Seleccionado",
          description: `"${condominio.nombre}" es ahora el condominio activo.`,
        });
      }
    } else {
      localStorage.removeItem(SELECTED_CONDOMINIO_NAME_KEY);
      setSelectedCondominioState(null);
    }
  }, [toast, auth.role]);

  const clearSelectedCondominio = useCallback(() => {
    localStorage.removeItem(SELECTED_CONDOMINIO_NAME_KEY);
    setSelectedCondominioState(null);
     if (auth.role === 'manager') {
        toast({
            title: "Selección de Condominio Limpiada",
            description: "Ya no hay un condominio activo seleccionado.",
        });
     }
  }, [toast, auth.role]);


  return (
    <CondominioContext.Provider value={{ selectedCondominio, setSelectedCondominio, isLoadingCondominio, clearSelectedCondominio, allCondominios }}>
      {children}
    </CondominioContext.Provider>
  );
};

export const useCondominio = (): CondominioContextType => {
  const context = useContext(CondominioContext);
  if (context === undefined) {
    throw new Error('useCondominio must be used within a CondominioProvider');
  }
  return context;
};
    
