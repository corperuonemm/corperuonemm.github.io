
"use client";

import type React from 'react';
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useAuth, type UserRoleType } from '@/hooks/useAuth'; // Added UserRoleType
import { db } from '@/lib/firebase';
import { collection, getDocs, query, where, Timestamp } from 'firebase/firestore';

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
  metrajeCondominio?: number | null; // Added from other files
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

  useEffect(() => {
    const loadContextData = async () => {
      setIsLoadingCondominio(true);
      setAllCondominios([]); 
      setSelectedCondominioState(null); 

      // Wait for auth to resolve and ensure user object and UID exist
      if (auth.loading || !auth.user || !auth.user.uid) {
        localStorage.removeItem(SELECTED_CONDOMINIO_NAME_KEY);
        setIsLoadingCondominio(false);
        return;
      }
      
      // Also wait for the role to be determined
      if (auth.role === null && !auth.loading) { // If role is still null after auth loading is done, it might be a new user or error
        setIsLoadingCondominio(false);
        return;
      }


      const fetchedList = await fetchAllCondominios();
      setAllCondominios(fetchedList);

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
        if (fetchedList.length === 0 && !auth.loading) { // Check !auth.loading to avoid premature toast
          toast({
            title: "Error al Cargar Lista de Condominios",
            description: "No se pudieron obtener los condominios. No podrás seleccionar uno.",
            variant: "destructive",
          });
        }
      } else if ((userRole === 'administrador' || userRole === 'agente_lecturas') && userEmail) {
        const emailLower = userEmail.toLowerCase();
        const assigned = fetchedList.find(c => c.adminEmail?.toLowerCase() === emailLower);
        determinedSelectedCondo = assigned || null;

        if (!assigned) {
          if (fetchedList.length === 0 && !auth.loading) { 
            toast({
              title: "Error al Cargar Condominio Asignado",
              description: "No se pudo obtener la lista de condominios para encontrar tu asignación.",
              variant: "destructive",
            });
          } else if (fetchedList.length > 0 && !auth.loading) { 
            toast({
              title: "Condominio No Asignado",
              description: `Tu cuenta (${userEmail}) no está asignada a ningún condominio. Contacta a un gerente.`,
              variant: "destructive",
            });
          }
        }
      }
      
      setSelectedCondominioState(determinedSelectedCondo);
      setIsLoadingCondominio(false);
    };

    // Trigger loadContextData only when auth.loading is false, and user/role might be available.
    if (!auth.loading) {
      loadContextData();
    } else {
      // If auth is still loading, keep CondominioContext loading as well
      setIsLoadingCondominio(true);
    }
  // Include auth.role in dependencies to re-run when role changes after initial load.
  }, [auth.loading, auth.user, auth.role, fetchAllCondominios, toast]);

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
