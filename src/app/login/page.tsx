
"use client";

import LoginForm from "@/components/auth/LoginForm";
import { useAuth } from "@/hooks/useAuth";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function LoginPage() {
  const { user, loading: authLoading, role } = useAuth(); 
  const router = useRouter();

  useEffect(() => {
    if (!authLoading && user) {
      if (role === 'gerente') {
        router.push('/manager-dashboard');
      } else if (role === 'administrador') {
        router.push('/admin-dashboard');
      } else if (role === 'supervisor') {
        router.push('/manager-dashboard'); // Supervisor now goes to manager-dashboard
      } else if (role === 'agente_lecturas') {
        router.push('/facturacion-agua'); 
      } else if (role === 'propietario') {
        router.push('/mi-edificio');
      } else if (role && role !== 'pending_approval' && role !== 'rejected') { 
        router.push('/manager-dashboard'); // Fallback for other valid roles to the main dashboard
      } else {
        router.push('/'); // For pending_approval, rejected, or null role after login
      }
    }
  }, [user, authLoading, role, router]);
 
  const bucketName = "condocentral-rfek2-ct5ox.firebasestorage.app";
  const imageName = "buildings-1920-x-1200-background-o64don9s6g1owrbd.jpg";
  const token = "64722134-70f4-4188-8e5a-b4d0db260d94";
  const backgroundImageUrl = `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodeURIComponent(imageName)}?alt=media&token=${token}`;


  if (authLoading || (!authLoading && user)) { 
    return (
      <div 
        className="flex min-h-screen items-center justify-center"
        style={{
          backgroundImage: `url('${backgroundImageUrl}')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          backgroundColor: 'hsl(var(--secondary))', 
          padding: '1rem', 
        }}
      >
        <div className="text-center p-4 bg-background/70 dark:bg-background/80 backdrop-blur-sm rounded-lg">
          <div role="status">
            <svg aria-hidden="true" className="inline w-10 h-10 text-primary animate-spin fill-accent" viewBox="0 0 100 101" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M100 50.5908C100 78.2051 77.6142 100.591 50 100.591C22.3858 100.591 0 78.2051 0 50.5908C0 22.9766 22.3858 0.59082 50 0.59082C77.6142 0.59082 100 22.9766 100 50.5908ZM9.08144 50.5908C9.08144 73.1895 27.4013 91.5094 50 91.5094C72.5987 91.5094 90.9186 73.1895 90.9186 50.5908C90.9186 27.9921 72.5987 9.67226 50 9.67226C27.4013 9.67226 9.08144 27.9921 9.08144 50.5908Z" fill="currentColor"/>
                <path d="M93.9676 39.0409C96.393 38.4038 97.8624 35.9116 97.0079 33.5539C95.2932 28.8227 92.871 24.3692 89.8167 20.348C85.8452 15.1192 80.8826 10.7238 75.2124 7.41289C69.5422 4.10194 63.2754 1.94025 56.7698 1.05124C51.7666 0.367541 46.6976 0.446843 41.7345 1.27873C39.2613 1.69328 37.813 4.19778 38.4501 6.62326C39.0873 9.04874 41.5694 10.4717 44.0505 10.1071C47.8511 9.54855 51.7191 9.52689 55.5402 10.0492C60.8642 10.7766 65.9928 12.5457 70.6331 15.2552C75.2735 17.9648 79.3347 21.5619 82.5849 25.841C84.9175 28.9121 86.7997 32.2913 88.1811 35.8758C89.083 38.2158 91.5421 39.6781 93.9676 39.0409Z" fill="currentFill"/>
            </svg>
            <span className="sr-only">{authLoading ? "Cargando sesión..." : "Redirigiendo..."}</span>
            <p className="mt-2 text-muted-foreground">
              {authLoading ? "Cargando sesión..." : "Redirigiendo..."}
            </p>
          </div>
        </div>
      </div>
    );
  }
  
  return (
    <div 
      className="flex min-h-screen flex-col items-center justify-center" 
      style={{
        backgroundImage: `url('${backgroundImageUrl}')`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
        backgroundColor: 'hsl(var(--secondary))', 
        padding: '1rem', 
      }}
    >
      <LoginForm />
    </div>
  );
}
