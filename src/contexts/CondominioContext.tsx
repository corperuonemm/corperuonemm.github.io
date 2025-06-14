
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
    // Removed setIsLoadingCondominio(true) from here; managed by useEffect
    try {
      const querySnapshot = await getDocs(collection(db, "condominios"));
      const fetchedCondominios: CondominioDisplayData[] = [];
      querySnapshot.forEach((docSnap) => {
        fetchedCondominios.push({ id: docSnap.id, ...docSnap.data() } as CondominioDisplayData);
      });
      setAllCondominios(fetchedCondominios); // Update the context's list
      return fetchedCondominios;
    } catch (error) {
      console.error("Error fetching all condominios from Firestore:", error);
      // This toast will only show if fetchAllCondominios is called (i.e., user is authenticated)
      toast({
        title: "Error al Cargar Lista de Condominios",
        description: "No se pudieron obtener los condominios desde Firestore.",
        variant: "destructive",
      });
      setAllCondominios([]); // Reset on error
      return []; // Return empty array on error
    }
  }, [toast]);

  useEffect(() => {
    const loadContextData = async () => {
      setIsLoadingCondominio(true);

      if (!auth.user) {
        // No user authenticated, so clear condominio related data
        setAllCondominios([]);
        setSelectedCondominioState(null);
        localStorage.removeItem(SELECTED_CONDOMINIO_NAME_KEY); // Clear stored selection too
        setIsLoadingCondominio(false); // Context loading complete for unauthenticated state
        return;
      }

      // User is authenticated, proceed to fetch and process condominios
      const currentCondominios = await fetchAllCondominios();
      // fetchAllCondominios updates `allCondominios` state internally via setAllCondominios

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
                 localStorage.removeItem(SELECTED_CONDOMINIO_NAME_KEY); // Clean up if stored name is invalid
            }
          } else {
            setSelectedCondominioState(null);
          }
        } else {
          // For other roles or if no specific logic applies to determine selected condominio
          setSelectedCondominioState(null);
        }
      } catch (error) {
        console.error("Error setting selected condominio (CondominioContext):", error);
        setSelectedCondominioState(null);
        // This toast will only show if there was an error in the "selection" logic part
        toast({
          title: "Error al Procesar Condominio Activo",
          description: "Hubo un problema al determinar el condominio activo.",
          variant: "destructive",
        });
      } finally {
        setIsLoadingCondominio(false); // Context loading complete for authenticated state
      }
    };

    if (!auth.loading) { // Only run if Firebase auth state is resolved
      loadContextData();
    } else {
      // If auth is still loading, ensure context is also marked as loading
      // and clear any stale data from a previous session if user logs out.
      setIsLoadingCondominio(true);
      if (!auth.user) { // If auth is loading but user is already null (e.g. initial load no user)
        setAllCondominios([]);
        setSelectedCondominioState(null);
      }
    }
  }, [auth.loading, auth.user, auth.role, toast, fetchAllCondominios]);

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
    
