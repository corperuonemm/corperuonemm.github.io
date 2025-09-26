
"use client";

import { useAuth, type UserRoleType } from "@/hooks/useAuth";
import { useRouter, usePathname } from "next/navigation"; 
import { useEffect } from "react";
import type { Privileges } from "@/app/(authenticated)/manager-dashboard/page";

interface ProtectedRouteClientProps {
  children: React.ReactNode;
  allowedRoles?: UserRoleType[];
}

export default function ProtectedRouteClient({ children, allowedRoles }: ProtectedRouteClientProps) {
  const authInstance = useAuth();
  const { user, loading: authLoading, role, privileges } = authInstance;
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      router.push("/login");
      return;
    }

    if (role === 'pending_approval' || role === 'rejected') {
      if (pathname !== '/') router.push('/'); 
      return;
    }

    // Default redirect logic based on role
    const redirectToDashboard = () => {
      if (authInstance.role === 'gerente') router.push('/manager-dashboard');
      else if (authInstance.role === 'administrador') router.push('/admin-dashboard');
      else if (authInstance.role === 'supervisor') router.push('/manager-dashboard');
      else if (authInstance.role === 'agente_lecturas') router.push('/facturacion-agua');
      else if (authInstance.role === 'propietario') router.push('/mi-edificio');
      else router.push('/');
    };

    // Specific logic for Supervisors based on privileges
    if (role === 'supervisor') {
      const privilegeId = pathname.substring(1).replace(/-/g, '_');
      
      // Special case: supervisor must have 'manager-dashboard' view privilege to see their dashboard
      if (pathname === '/manager-dashboard' && privileges?.['manager-dashboard']?.view !== true) {
         // If they can't see the dashboard, where do they go? Maybe just an empty page or a generic "access denied" page.
         // For now, let's redirect to a safe page like /mi-edificio if they have access, or / if not.
         if (privileges?.['mi_edificio']?.view === true) {
           router.push('/mi-edificio');
         } else {
           router.push('/'); // Fallback to a completely generic page if they have no dashboard access
         }
         return;
      }
      
      // For all other pages, check the privilege
      if (allowedRoles && allowedRoles.includes('supervisor')) {
        // The page is theoretically available to supervisors. Check specific privilege.
        // A privilege MUST exist and its `view` property must be true.
        if (privileges?.[privilegeId]?.view !== true) {
            redirectToDashboard(); // Redirect if they don't have explicit view permission
            return;
        }
      }
    }
    
    // General role check for non-supervisors
    if (allowedRoles && allowedRoles.length > 0 && role !== 'supervisor') {
      if (!role || !allowedRoles.includes(role)) {
        redirectToDashboard();
        return;
      }
    }

  }, [user, authLoading, role, router, allowedRoles, pathname, authInstance.role, privileges]);

  if (authLoading) {
    return (
       <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background to-secondary"> 
        <div className="text-center">
          <div role="status">
            <svg aria-hidden="true" className="inline w-10 h-10 text-primary animate-spin fill-accent" viewBox="0 0 100 101" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M100 50.5908C100 78.2051 77.6142 100.591 50 100.591C22.3858 100.591 0 78.2051 0 50.5908C0 22.9766 22.3858 0.59082 50 0.59082C77.6142 0.59082 100 22.9766 100 50.5908ZM9.08144 50.5908C9.08144 73.1895 27.4013 91.5094 50 91.5094C72.5987 91.5094 90.9186 73.1895 90.9186 50.5908C90.9186 27.9921 72.5987 9.67226 50 9.67226C27.4013 9.67226 9.08144 27.9921 9.08144 50.5908Z" fill="currentColor"/>
                <path d="M93.9676 39.0409C96.393 38.4038 97.8624 35.9116 97.0079 33.5539C95.2932 28.8227 92.871 24.3692 89.8167 20.348C85.8452 15.1192 80.8826 10.7238 75.2124 7.41289C69.5422 4.10194 63.2754 1.94025 56.7698 1.05124C51.7666 0.367541 46.6976 0.446843 41.7345 1.27873C39.2613 1.69328 37.813 4.19778 38.4501 6.62326C39.0873 9.04874 41.5694 10.4717 44.0505 10.1071C47.8511 9.54855 51.7191 9.52689 55.5402 10.0492C60.8642 10.7766 65.9928 12.5457 70.6331 15.2552C75.2735 17.9648 79.3347 21.5619 82.5849 25.841C84.9175 28.9121 86.7997 32.2913 88.1811 35.8758C89.083 38.2158 91.5421 39.6781 93.9676 39.0409Z" fill="currentFill"/>
            </svg>
            <span className="sr-only">Cargando...</span>
            <p className="mt-2 text-muted-foreground">Cargando...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!user && !authLoading) return null; 
  if (role === 'pending_approval' || role === 'rejected') {
      if (pathname === '/') return <>{children}</>; 
      return null; 
  }
  if (allowedRoles && allowedRoles.length > 0 && (!role || !allowedRoles.includes(role))) return null; 
 
  return <>{children}</>;
}
