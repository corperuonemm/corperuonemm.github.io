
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

export type UserRoleType = 'gerente' | 'supervisor' | 'administrador' | 'agente_lecturas' | 'propietario' | 'pending_approval' | 'rejected' | null;

export interface AuthContextType {
  user: User | null;
  loading: boolean; // Represents initial auth state resolution
  role: UserRoleType;
  signInUser: (email: string, pass: string) => Promise<User | null>;
  signOutUser: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signUpUser: (
    email: string, 
    pass: string, 
    role: Extract<UserRoleType, "gerente" | "administrador" | "supervisor" | "agente_lecturas" | "propietario">, 
    managerKey?: string
  ) => Promise<{ success: boolean; user?: User | null; error?: string }>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true); 
  const [role, setRole] = useState<UserRoleType>(null);
  const router = useRouter();
  const { toast } = useToast();

  const determineRole = useCallback(async (fbUser: User | null): Promise<UserRoleType> => {
    if (!fbUser || !fbUser.email) return null;

    try {
      const userDocRef = doc(db, "users", fbUser.uid);
      const userDocSnap = await getDoc(userDocRef);

      if (userDocSnap.exists()) {
        const userData = userDocSnap.data();
        return userData.role as UserRoleType;
      } else {
        console.warn(`No user document found in Firestore for UID: ${fbUser.uid}. Defaulting role to null.`);
        return null; 
      }
    } catch (error) {
      console.error("Error fetching user role from Firestore:", error);
      toast({
        title: "Error al Cargar Rol",
        description: "No se pudo determinar tu rol desde Firestore. Intenta recargar la página o contacta a soporte.",
        variant: "destructive"
      });
      return null; 
    }
  }, [toast]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const userRole = await determineRole(fbUser); 
        setUser(fbUser); 
        setRole(userRole); 
      } else {
        setUser(null);
        setRole(null);
      }
      setLoading(false); 
    });
    return () => unsubscribe();
  }, [determineRole]);

  const signInUser = async (email: string, pass: string): Promise<User | null> => {
    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, pass);
      const determinedRoleForToast = await determineRole(userCredential.user);

      if (determinedRoleForToast === 'pending_approval') {
        toast({ 
          title: "Acceso Pendiente", 
          description: "Tu cuenta de administrador está pendiente de aprobación.", 
          variant: "default"
        });
      } else if (determinedRoleForToast === 'rejected') {
        toast({ 
          title: "Acceso Denegado", 
          description: "Tu solicitud de cuenta ha sido rechazada.", 
          variant: "destructive" 
        });
      } else if (determinedRoleForToast === null && userCredential.user.email) {
         toast({
          title: "Problema con la Cuenta",
          description: `No se pudo verificar el estado de tu cuenta (${userCredential.user.email}). Por favor, contacta a soporte.`,
          variant: "destructive",
        });
      } else if (['gerente', 'administrador', 'supervisor', 'agente_lecturas', 'propietario'].includes(determinedRoleForToast as string) ) {
        toast({ title: "Inicio de Sesión Exitoso", description: `¡Bienvenido de nuevo!` });
      } else {
         toast({ title: "Inicio de Sesión Completado", description: "No tienes un rol asignado para acceder a funciones específicas." });
      }
      return userCredential.user;

    } catch (error: any) {
      console.error("Login error:", error);
      let errorMessage = "No se pudo iniciar sesión. Por favor, verifica tus credenciales.";
      let errorTitle = "Error al Iniciar Sesión";

      if (error.code) {
        console.error("Firebase Auth Error Code:", error.code);
      }

      if (error.code === 'auth/invalid-credential' || error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password') {
        errorMessage = "Credenciales incorrectas. Verifica tu correo y contraseña.";
      } else if (error.code === 'auth/too-many-requests') {
        errorMessage = "Demasiados intentos fallidos. Intenta más tarde.";
      } else if (error.code === 'auth/network-request-failed') {
        errorMessage = "Error de red. Verifica tu conexión a internet e inténtalo de nuevo.";
      } else if (error.code === 'auth/visibility-check-was-unavailable') {
        errorTitle = "Error de Conexión con Firebase";
        errorMessage = "Firebase no pudo realizar una comprobación interna (visibility-check-was-unavailable). Por favor, inténtalo de nuevo. Si el problema persiste, revisa tu conexión y la configuración del proyecto Firebase, o contacta a soporte.";
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      toast({ title: errorTitle, description: errorMessage, variant: "destructive" });
      return null; 
    }
  };

  const signOutUser = async () => {
    try {
      await signOut(auth);
      router.push('/login'); 
      toast({ title: "Sesión Cerrada", description: "Has cerrado sesión exitosamente." });
    } catch (error: any) {
      console.error("Sign out error:", error);
      toast({ title: "Error al Cerrar Sesión", description: error.message, variant: "destructive" });
    }
  };

  const sendPasswordReset = async (email: string) => {
    try {
      await firebaseSendPasswordResetEmail(auth, email);
      toast({ title: "Correo de Restablecimiento Enviado", description: "Revisa tu bandeja de entrada para ver las instrucciones." });
    } catch (error: any)
{
      console.error("Password reset error:", error);
      toast({ title: "Error al Restablecer Contraseña", description: error.message, variant: "destructive" });
      throw error;
    }
  };

  const signUpUser = async (
    email: string, 
    pass: string, 
    selectedRole: Extract<UserRoleType, "gerente" | "administrador" | "supervisor" | "agente_lecturas" | "propietario">, 
    managerKey?: string
  ): Promise<{ success: boolean; user?: User | null; error?: string }> => {
    if (selectedRole === 'gerente' && managerKey !== "9898") {
      toast({ title: "Error de Registro", description: "Clave de Gerente incorrecta.", variant: "destructive" });
      return { success: false, error: "Clave de Gerente incorrecta." };
    }
    if (selectedRole === 'propietario') {
      toast({ title: "Registro Deshabilitado", description: "El registro de propietarios no está disponible en este momento.", variant: "default" });
      return { success: false, error: "Registro de propietarios deshabilitado." };
    }


    let userCredential;
    try {
      userCredential = await createUserWithEmailAndPassword(auth, email, pass);
      const newUser = userCredential.user;
      let userRoleInFirestore: UserRoleType = null;
      let successMessage = "";

      if (selectedRole === 'administrador') { 
        userRoleInFirestore = 'pending_approval';
        successMessage = "Tu cuenta de administrador ha sido creada y está pendiente de aprobación por un gerente.";
      } else if (selectedRole === 'gerente') {
        userRoleInFirestore = 'gerente';
        successMessage = "Tu cuenta de gerente ha sido creada exitosamente.";
      } else if (selectedRole === 'supervisor') {
        userRoleInFirestore = 'supervisor';
        successMessage = "Tu cuenta de supervisor ha sido creada exitosamente.";
      } else if (selectedRole === 'agente_lecturas') {
        userRoleInFirestore = 'agente_lecturas';
        successMessage = "Tu cuenta de agente de lecturas ha sido creada exitosamente.";
      }


      if (newUser && newUser.email && userRoleInFirestore) {
        const userDocRef = doc(db, "users", newUser.uid);
        await setDoc(userDocRef, {
          uid: newUser.uid,
          email: newUser.email,
          role: userRoleInFirestore,
          name: newUser.email.split('@')[0] || 'Usuario',
          createdAt: Timestamp.fromDate(new Date()),
        });
        toast({ title: "Cuenta Creada", description: successMessage });
      } else {
        throw new Error("No se pudo crear el perfil de usuario en Firestore. El objeto newUser o su email es nulo, o el rol no es válido.");
      }
      
      await signOut(auth); 
      return { success: true, user: newUser };

    } catch (error: any) {
      console.error("Sign up error:", error);
      let errorMessage = "No se pudo crear la cuenta.";
      if (error.code === 'auth/email-already-in-use') {
        errorMessage = "Este correo electrónico ya está registrado.";
      } else if (error.code === 'auth/weak-password') {
        errorMessage = "La contraseña es demasiado débil. Debe tener al menos 6 caracteres.";
      } else if (error.code === 'auth/invalid-email') {
        errorMessage = "El formato del correo electrónico no es válido.";
      } else if (error.code === 'auth/network-request-failed') {
        errorMessage = "Error de red. Verifica tu conexión e inténtalo de nuevo.";
      } else if (error.message?.includes("Firestore")) {
        errorMessage = `Error al guardar perfil: ${error.message}. La cuenta de autenticación podría haberse creado. Intenta iniciar sesión o contacta a soporte.`;
        if (userCredential && userCredential.user) {
            await signOut(auth); 
        }
      }
      toast({ title: "Error al Crear Cuenta", description: errorMessage, variant: "destructive" });
      return { success: false, error: errorMessage };
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, role, signInUser, signOutUser, sendPasswordReset, signUpUser }}>
      {children}
    </AuthContext.Provider>
  );
};
