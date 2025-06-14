
"use client";

import { useAuth, type UserRoleType } from "@/hooks/useAuth";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

interface ProtectedRouteClientProps {
  children: React.ReactNode;
  expectedRole?: UserRoleType;
}

export default function ProtectedRouteClient({ children, expectedRole }: ProtectedRouteClientProps) {
  const { user, loading: authLoading, role } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (authLoading) {
      return; // Wait for AuthProvider to resolve auth state and role
    }

    if (!user) {
      router.push("/login");
      return;
    }

    // User is authenticated with Firebase
    // Now check application-level role
    if (role === 'pending_approval' || role === 'rejected') {
      router.push('/'); // Redirect to home page which shows status messages
      return;
    }

    if (expectedRole && role !== expectedRole) {
      // Role mismatch, redirect to an appropriate default page
      if (role === 'admin') router.push('/admin-dashboard');
      else if (role === 'manager') router.push('/manager-dashboard');
      else router.push('/'); // Fallback for other roles or if current page isn't their default
      return;
    }

    // If user and role are okay for this route, no redirection needed.
    // The component will proceed to render children.

  }, [user, authLoading, role, router, expectedRole]);

  if (authLoading) {
    return (
       <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background to-secondary"> {/* Reverted to min-h-screen */}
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

  // If authLoading is false, and user is null (useEffect would have redirected to /login)
  // or if user is valid for the route, render children.
  // If redirection is in progress, children might briefly render then get unmounted.
  if (!user && !authLoading) { // Explicitly check if user is null after loading.
      return null; // Or a minimal loader if preferred, but redirect should be fast from useEffect.
  }

  // If user is present, and auth is not loading, and all role checks in useEffect passed (no redirect triggered),
  // then render children.
  if (user && !authLoading && (role === expectedRole || (!expectedRole && role !== 'pending_approval' && role !== 'rejected'))) {
    return <>{children}</>;
  }

  // Fallback, usually means redirection is happening or auth state is inconsistent.
  // A spinner here might be redundant if useEffect is handling redirects.
  return null;
}

    
