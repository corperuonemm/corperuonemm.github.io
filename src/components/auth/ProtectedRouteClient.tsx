
"use client";

import { useAuth, type UserRoleType } from "@/hooks/useAuth";
import { useRouter, usePathname } from "next/navigation"; 
import { useEffect } from "react";

interface ProtectedRouteClientProps {
  children: React.ReactNode;
  allowedRoles?: UserRoleType[]; // Changed from expectedRole
}

export default function ProtectedRouteClient({ children, allowedRoles }: ProtectedRouteClientProps) {
  const authInstance = useAuth(); // Use a different name to avoid conflict with the `auth` object from firebase
  const { user, loading: authLoading, role } = authInstance;
  const router = useRouter();
  const pathname = usePathname(); 

  useEffect(() => {
    if (authLoading) {
      return; 
    }

    if (!user) { 
      router.push("/login");
      return;
    }

    if (role === 'pending_approval' || role === 'rejected') {
      if (pathname !== '/') router.push('/'); 
      return;
    }

    // If allowedRoles are specified, check against them
    if (allowedRoles && allowedRoles.length > 0) {
      if (!role || !allowedRoles.includes(role)) {
        // User's role is not in the allowed list, redirect to their default dashboard
        // Use authInstance.role for redirection logic to ensure it's the current user's actual role
        if (authInstance.role === 'gerente') router.push('/manager-dashboard');
        else if (authInstance.role === 'administrador') router.push('/admin-dashboard');
        else if (authInstance.role === 'supervisor') router.push('/manager-dashboard');
        else if (authInstance.role === 'agente_lecturas') router.push('/facturacion-agua');
        else if (authInstance.role === 'propietario') router.push('/mi-edificio');
        else router.push('/'); // Fallback
        return;
      }
    }
    // If no allowedRoles are specified, or if the role check passed, the user can access.
  }, [user, authLoading, role, router, allowedRoles, pathname, authInstance.role]); 

  if (authLoading) {
    return (
       <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background to-secondary"> 
        <div className="text-center">
          <div role="status">
            <svg aria-hidden="true" className="inline w-10 h-10 text-primary animate-spin fill-accent" viewBox="0 0 100 101" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M100 50.5908C100 78.2051 77.6142 100.591 50 100.591C22.3858 100.591 0 78.2051 0 50.5908C0 22.9766 22.3858 0.59082 50 0.59082C77.6142 0.59082 100 22.9766 100 50.5908ZM9.08144 50.5908C9.08144 73.1895 27.4013 91.5094 50 91.5094C72.5987 91.5094 90.9186 73.1895 90.9186 50.5908C90.9186 27.9921 72.5987 9.67226 50 9.67226C27.4013 9.67226 9.08144 27.9921 9.08144 50.5908Z" fill="currentColor"/>
                <path d="M93.9676 39.0409C96.393 38.4038 97.8624 35.9116 97.0079 33.5539C95.2932 28.8227 92.871 24.3692 89.8167 20.348C85.8452 15.1192 80.8826 10.7238 75.2124 7.41289C69.5422 4.10194 63.2754 1.94025 56.7698 1.05124C51.7666 0.367541 46.6976 0.446843 41.7345 1.27873C39.2613 1.69328 37.813 4.19778 38.4501 6.62326C39.0873 9.04874 41.5694 10.4717 44.0505 10.1071C47.8511 9.54855 51.7191 9.52689 55.5402 10.0492C60.8642 10.7766 65.9928 12.5457 70.6331 15.2552C75.2735 17.9648 79.3347 21.5619 82.5849 25.841C84.9175 28.9121 86.7997 32.2913 88.1811 35.8758C89.083 38.2158 91.5421 39.6781 93.9676 39.0409Z" fill="currentFill"/>
            </svg>
            <span className="sr-only">Cargando autorización...</span>
            <p className="mt-2 text-muted-foreground">Cargando autorización...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!user && !authLoading) { 
      return null; 
  }
  
  if (role === 'pending_approval' || role === 'rejected') {
      if (pathname === '/') return <>{children}</>; 
      return null; 
  }

  if (allowedRoles && allowedRoles.length > 0) {
    if (!role || !allowedRoles.includes(role)) {
      return null; 
    }
  }
 
  return <>{children}</>;
}
