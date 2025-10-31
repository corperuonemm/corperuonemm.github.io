
"use client";

import type React from 'react';
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useAuth, type UserRoleType } from '@/hooks/useAuth'; // Added UserRoleType
import { db } from '@/lib/firebase';
import { collection, getDocs, query, where, Timestamp, orderBy } from 'firebase/firestore';

export interface CondominioDisplayData {
  id?: string; 
  nombre: string;
  direccion: string;
  cuentaRecaudacion?: string;
  cci?: string; 
  nombreTitularCuenta?: string; 
  bancoRecaudacion?: string;
  numeroEtapas?: number;
  numeroTorres?: number;
  numeroUnidades?: number; 
  adminEmail?: string;
  createdAt?: Timestamp; 
  updatedAt?: Timestamp; 
  porcentaje?: boolean; 
  mancomunado?: boolean; 
  logoReciboUrl?: string;
  metrajeCondominio?: number | null;
  cobros?: 'condominio' | 'etapa' | 'torre'; // Renamed field
}

interface CondominioContextType {
  selectedCondominio: CondominioDisplayData | null;
  setSelectedCondominio: (condominio: CondominioDisplayData | null) => void;
  isLoadingCondominio: boolean;
  clearSelectedCondominio: () => void;
  allCondominios: CondominioDisplayData[]; 
  refreshCondominios: () => Promise<void>; // New function exposed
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
      const condominiosCollectionRef = collection(db, "condominios");
      const q = query(condominiosCollectionRef, orderBy("createdAt", "asc")); // Order by creation date, oldest first
      const querySnapshot = await getDocs(q);
      const fetchedCondominiosData: CondominioDisplayData[] = [];
      querySnapshot.forEach((docSnap) => {
        fetchedCondominiosData.push({ id: docSnap.id, ...docSnap.data() } as CondominioDisplayData);
      });
      return fetchedCondominiosData;
    } catch (error) {
      console.error("Error fetching all condominios from Firestore:", error);
      return []; 
    }
  }, []);

  const refreshCondominios = useCallback(async () => {
    setIsLoadingCondominio(true);
    
    // Always fetch the list of condominios, regardless of auth state.
    const fetchedList = await fetchAllCondominios();
    setAllCondominios(fetchedList);

    // Logic that depends on authentication runs only if user is logged in.
    if (!auth.loading && auth.user && auth.user.uid) {
        if (auth.role === null) {
            setSelectedCondominioState(null);
        } else {
            let determinedSelectedCondo: CondominioDisplayData | null = null;
            const userRole = auth.role;
            const userEmail = auth.user.email;

            if (userRole === 'gerente' || userRole === 'supervisor') {
                const storedSelectedName = localStorage.getItem(SELECTED_CONDOMINIO_NAME_KEY);
                if (storedSelectedName && fetchedList.length > 0) {
                    const found = fetchedList.find(c => c.nombre === storedSelectedName);
                    determinedSelectedCondo = found || null;
                    if (!found) {
                        localStorage.removeItem(SELECTED_CONDOMINIO_NAME_KEY);
                    }
                }
            } else if ((userRole === 'administrador' || userRole === 'agente_lecturas') && userEmail) {
                const emailLower = userEmail.toLowerCase();
                const assigned = fetchedList.find(c => c.adminEmail?.toLowerCase() === emailLower);
                determinedSelectedCondo = assigned || null;

                if (!assigned && fetchedList.length > 0 && !auth.loading) {
                    toast({
                        title: "Condominio No Asignado",
                        description: `Tu cuenta (${userEmail}) no está asignada a ningún condominio. Contacta a un gerente.`,
                        variant: "destructive",
                    });
                }
            }
            setSelectedCondominioState(determinedSelectedCondo);
        }
    } else {
        // If there's no user, ensure no condominio is selected.
        setSelectedCondominioState(null);
    }
    
    setIsLoadingCondominio(false);
}, [auth.loading, auth.user, auth.role, fetchAllCondominios, toast]);


  useEffect(() => {
    // We run refreshCondominios regardless of the auth state, 
    // but the inner logic of refreshCondominios handles auth specifics.
    // The dependency on auth.loading ensures it re-runs when auth state is resolved.
    refreshCondominios();
  }, [auth.loading, refreshCondominios]);

  const setSelectedCondominio = useCallback((condominio: CondominioDisplayData | null) => {
    if (condominio) {
      localStorage.setItem(SELECTED_CONDOMINIO_NAME_KEY, condominio.nombre);
      setSelectedCondominioState(condominio);
      if (auth.role === 'gerente' || auth.role === 'supervisor') {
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
    if (auth.role === 'gerente' || auth.role === 'supervisor') {
        toast({
            title: "Selección de Condominio Limpiada",
            description: "Ya no hay un condominio activo seleccionado.",
        });
    }
  }, [toast, auth.role]);


  return (
    <CondominioContext.Provider value={{ selectedCondominio, setSelectedCondominio, isLoadingCondominio, clearSelectedCondominio, allCondominios, refreshCondominios }}>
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
