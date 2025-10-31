
'use client';

import type { User } from 'firebase/auth';
import { createContext, useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { auth, db } from '@/lib/firebase'; 
import { 
  onAuthStateChanged, 
  signInWithEmailAndPassword, 
  signOut, 
  sendPasswordResetEmail as firebaseSendPasswordResetEmail,
  createUserWithEmailAndPassword
} from 'firebase/auth';
import { doc, setDoc, getDoc, Timestamp, updateDoc } from 'firebase/firestore'; 
import { useToast } from '@/hooks/use-toast';
import type { Privileges } from '@/app/(authenticated)/manager-dashboard/page';

export type UserRoleType = 'gerente' | 'supervisor' | 'administrador' | 'agente_lecturas' | 'propietario' | 'pending_approval' | 'rejected' | null;

export interface AuthContextType {
  user: User | null;
  loading: boolean;
  role: UserRoleType;
  privileges: Privileges | null;
  signInUser: (email: string, pass: string) => Promise<User | null>;
  signOutUser: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signUpUser: (
    email: string, 
    pass: string, 
    role: Extract<UserRoleType, "gerente" | "administrador" | "supervisor" | "agente_lecturas" | "propietario">, 
    managerKey?: string,
    condominioId?: string,
    condominioNombre?: string
  ) => Promise<{ success: boolean; user?: User | null; error?: string }>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true); 
  const [role, setRole] = useState<UserRoleType>(null);
  const [privileges, setPrivileges] = useState<Privileges | null>(null);
  const router = useRouter();
  const { toast } = useToast();

  const fetchUserSessionData = useCallback(async (fbUser: User | null): Promise<{role: UserRoleType, privileges: Privileges | null}> => {
    if (!fbUser || !fbUser.email) return { role: null, privileges: null };

    try {
      const userDocRef = doc(db, "users", fbUser.uid);
      const userDocSnap = await getDoc(userDocRef);

      if (userDocSnap.exists()) {
        const userData = userDocSnap.data();
        return {
            role: userData.role as UserRoleType,
            privileges: userData.privileges || null
        };
      } else {
        console.warn(`No user document found in Firestore for UID: ${fbUser.uid}. Defaulting role and privileges to null.`);
        return { role: null, privileges: null };
      }
    } catch (error) {
      console.error("Error fetching user session data from Firestore:", error);
      toast({
        title: "Error al Cargar Sesión",
        description: "No se pudo cargar la información de tu rol y privilegios.",
        variant: "destructive"
      });
      return { role: null, privileges: null };
    }
  }, [toast]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const { role: userRole, privileges: userPrivileges } = await fetchUserSessionData(fbUser); 
        setUser(fbUser); 
        setRole(userRole); 
        setPrivileges(userPrivileges);
      } else {
        setUser(null);
        setRole(null);
        setPrivileges(null);
      }
      setLoading(false); 
    });
    return () => unsubscribe();
  }, [fetchUserSessionData]);

  const signInUser = async (email: string, pass: string): Promise<User | null> => {
    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, pass);
      const { role: determinedRoleForToast } = await fetchUserSessionData(userCredential.user);

      if (determinedRoleForToast === 'pending_approval') {
        toast({ title: "Acceso Pendiente", description: "Tu cuenta está pendiente de aprobación por un gerente." });
      } else if (determinedRoleForToast === 'rejected') {
        toast({ title: "Acceso Denegado", description: "Tu solicitud de cuenta ha sido rechazada.", variant: "destructive" });
      } else if (determinedRoleForToast === null && userCredential.user.email) {
         toast({ title: "Problema con la Cuenta", description: `No se pudo verificar el estado de tu cuenta (${userCredential.user.email}).`, variant: "destructive"});
      } else if (['gerente', 'administrador', 'supervisor', 'agente_lecturas', 'propietario'].includes(determinedRoleForToast as string) ) {
        toast({ title: "Inicio de Sesión Exitoso", description: `¡Bienvenido de nuevo!` });
      } else {
         toast({ title: "Inicio de Sesión Completado", description: "No tienes un rol asignado." });
      }
      return userCredential.user;

    } catch (error: any) {
      console.error("Login error:", error);
      let errorMessage = "No se pudo iniciar sesión. Por favor, verifica tus credenciales.";
      if (error.code === 'auth/invalid-credential') errorMessage = "Credenciales incorrectas.";
      else if (error.code === 'auth/too-many-requests') errorMessage = "Demasiados intentos fallidos. Intenta más tarde.";
      else if (error.code === 'auth/network-request-failed') errorMessage = "Error de red. Verifica tu conexión.";
      
      toast({ title: "Error al Iniciar Sesión", description: errorMessage, variant: "destructive" });
      return null; 
    }
  };

  const signOutUser = async () => {
    try {
      await signOut(auth);
      router.push('/login'); 
      toast({ title: "Sesión Cerrada" });
    } catch (error: any) {
      toast({ title: "Error al Cerrar Sesión", description: error.message, variant: "destructive" });
    }
  };

  const sendPasswordReset = async (email: string) => {
    try {
      await firebaseSendPasswordResetEmail(auth, email);
      toast({ title: "Correo de Restablecimiento Enviado" });
    } catch (error: any) {
      toast({ title: "Error al Restablecer Contraseña", description: error.message, variant: "destructive" });
      throw error;
    }
  };

  const signUpUser = async (
    email: string, 
    pass: string, 
    selectedRole: Extract<UserRoleType, "gerente" | "administrador" | "supervisor" | "agente_lecturas" | "propietario">, 
    managerKey?: string,
    condominioId?: string,
    condominioNombre?: string
  ): Promise<{ success: boolean; user?: User | null; error?: string }> => {
    if (selectedRole === 'gerente' && managerKey !== "9898") {
      return { success: false, error: "Clave de Gerente incorrecta." };
    }
    if (selectedRole === 'propietario' && !condominioId) {
      return { success: false, error: "Se debe seleccionar un condominio para el rol de Propietario." };
    }

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
      const newUser = userCredential.user;
      let userRoleInFirestore: UserRoleType = null;
      let successMessage = "";
      let requestedRoleForApproval: Extract<UserRoleType, "supervisor" | "administrador" | "agente_lecturas"> | undefined = undefined;

      if (['administrador', 'supervisor', 'agente_lecturas'].includes(selectedRole)) { 
        userRoleInFirestore = 'pending_approval';
        requestedRoleForApproval = selectedRole as any;
        successMessage = `Tu cuenta de ${selectedRole} ha sido creada y está pendiente de aprobación.`;
      } else if (selectedRole === 'gerente') {
        userRoleInFirestore = 'gerente';
        successMessage = "Tu cuenta de gerente ha sido creada exitosamente.";
      } else if (selectedRole === 'propietario') {
        userRoleInFirestore = 'propietario';
        successMessage = "Tu cuenta de propietario ha sido creada exitosamente.";
      }

      if (newUser && newUser.email && userRoleInFirestore) {
        const userDocData: any = {
          uid: newUser.uid,
          email: newUser.email,
          role: userRoleInFirestore,
          requestedRole: requestedRoleForApproval || null,
          name: newUser.email.split('@')[0] || 'Usuario',
          createdAt: Timestamp.fromDate(new Date()),
        };

        if (userRoleInFirestore === 'propietario') {
          userDocData.condominioId = condominioId;
          userDocData.condominioNombre = condominioNombre;
        }

        await setDoc(doc(db, "users", newUser.uid), userDocData);

        toast({ title: "Cuenta Creada", description: successMessage });
      } else {
        throw new Error("No se pudo crear el perfil de usuario en Firestore.");
      }
      
      await signOut(auth); 
      return { success: true, user: newUser };

    } catch (error: any) {
      let errorMessage = "No se pudo crear la cuenta.";
      if (error.code === 'auth/email-already-in-use') errorMessage = "Este correo ya está en uso.";
      else if (error.code === 'auth/weak-password') errorMessage = "La contraseña debe tener al menos 6 caracteres.";
      
      toast({ title: "Error al Crear Cuenta", description: errorMessage, variant: "destructive" });
      return { success: false, error: errorMessage };
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, role, privileges, signInUser, signOutUser, sendPasswordReset, signUpUser }}>
      {children}
    </AuthContext.Provider>
  );
};
