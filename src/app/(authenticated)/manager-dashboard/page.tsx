
"use client";

import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { User, ShieldAlert, UserCheck, UserX } from "lucide-react"; 
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import * as React from "react";
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, updateDoc, Timestamp } from 'firebase/firestore';

interface PendingAdmin {
  id: string; // Firestore document ID (which is user.uid)
  email: string;
  name?: string;
  requestDate?: string; // from createdAt Firestore timestamp
}

export default function ManagerDashboardPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [pendingAdmins, setPendingAdmins] = React.useState<PendingAdmin[]>([]);
  const [isLoadingAdmins, setIsLoadingAdmins] = React.useState(true);

  const fetchPendingAdmins = React.useCallback(async () => {
    setIsLoadingAdmins(true);
    try {
      const q = query(collection(db, "users"), where("role", "==", "pending_approval"));
      const querySnapshot = await getDocs(q);
      const fetchedAdmins: PendingAdmin[] = [];
      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        fetchedAdmins.push({
          id: docSnap.id,
          email: data.email,
          name: data.name || data.email.split('@')[0],
          requestDate: data.createdAt instanceof Timestamp ? data.createdAt.toDate().toLocaleDateString() : 'N/A',
        });
      });
      setPendingAdmins(fetchedAdmins);
    } catch (error) {
      console.error("Error loading pending admins from Firestore:", error);
      toast({
        title: "Error al Cargar Aprobaciones",
        description: "No se pudieron cargar las solicitudes pendientes desde Firestore.",
        variant: "destructive",
      });
      setPendingAdmins([]); 
    } finally {
      setIsLoadingAdmins(false);
    }
  }, [toast]);

  React.useEffect(() => {
    fetchPendingAdmins();
  }, [fetchPendingAdmins]); 

  const handleApproveAdmin = async (adminId: string, adminEmail: string) => {
    try {
      const adminDocRef = doc(db, "users", adminId);
      await updateDoc(adminDocRef, { role: "admin" });
      
      setPendingAdmins(prevAdmins => prevAdmins.filter(admin => admin.id !== adminId));
      toast({
        title: "Administrador Aprobado",
        description: `El administrador ${adminEmail} ha sido aprobado. Ahora podrá iniciar sesión.`,
      });
    } catch (error) {
      console.error("Error approving admin in Firestore:", error);
      toast({
        title: "Error al Aprobar",
        description: "No se pudo aprobar al administrador en Firestore.",
        variant: "destructive",
      });
    }
  };

  const handleRejectAdmin = async (adminId: string, adminEmail: string) => {
     try {
      const adminDocRef = doc(db, "users", adminId);
      await updateDoc(adminDocRef, { role: "rejected" }); // Mark as rejected

      setPendingAdmins(prevAdmins => prevAdmins.filter(admin => admin.id !== adminId));
      toast({
        title: "Solicitud Rechazada",
        description: `La solicitud del administrador ${adminEmail} ha sido rechazada.`,
        variant: "default", 
      });
    } catch (error) {
      console.error("Error rejecting admin in Firestore:", error);
      toast({
        title: "Error al Rechazar",
        description: "No se pudo rechazar la solicitud del administrador en Firestore.",
        variant: "destructive",
      });
    }
  };

  return (
    <ProtectedRouteClient expectedRole="manager">
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-lg shadow-md">
          <div className="flex items-center gap-3">
            <User className="h-7 w-7 text-primary" /> 
            <h1 className="text-2xl font-bold text-foreground">Panel de Resumen</h1>
          </div>
        </div>

        <Card className="shadow-lg max-w-5xl mx-auto w-full">
          <CardContent className="pt-6">
            <p className="text-muted-foreground mb-6 text-justify">
              Este es tu panel para gestionar las operaciones del condominio. Usuario actual: {user?.email} (Rol: Gerente)
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <Card>
                <CardHeader><CardTitle>Resumen del Condominio</CardTitle></CardHeader>
                <CardContent><p className="text-sm text-muted-foreground text-justify">Visualiza métricas y estados clave.</p></CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle>Comunicación con Residentes</CardTitle></CardHeader>
                <CardContent><p className="text-sm text-muted-foreground text-justify">Gestiona anuncios y mensajes.</p></CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle>Solicitudes de Mantenimiento</CardTitle></CardHeader>
                <CardContent><p className="text-sm text-muted-foreground text-justify">Rastrea y gestiona problemas de las instalaciones.</p></CardContent>
              </Card>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-lg max-w-5xl mx-auto w-full">
          <CardHeader className="flex flex-row items-center gap-2">
            <ShieldAlert className="h-6 w-6 text-primary" />
            <CardTitle>Aprobaciones de Administradores Pendientes</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoadingAdmins ? (
              <p className="text-muted-foreground text-center py-4 text-justify">Cargando solicitudes...</p>
            ) : pendingAdmins.length === 0 ? (
              <p className="text-muted-foreground text-center py-4 text-justify">
                No hay solicitudes de aprobación de administrador pendientes en este momento.
              </p>
            ) : (
              <div className="space-y-4">
                {pendingAdmins.map((admin) => (
                  <Card key={admin.id} className="p-4 shadow-md">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                      <div>
                        <p className="font-semibold text-foreground">{admin.name || 'Administrador sin nombre asignado'}</p>
                        <p className="text-sm text-muted-foreground">{admin.email}</p>
                        {admin.requestDate && (
                          <p className="text-xs text-muted-foreground">Solicitado el: {admin.requestDate}</p>
                        )}
                      </div>
                      <div className="flex gap-2 mt-2 sm:mt-0 flex-shrink-0">
                        <Button onClick={() => handleApproveAdmin(admin.id, admin.email)} size="sm">
                          <UserCheck className="mr-2 h-4 w-4" />
                          Aprobar
                        </Button>
                        <Button onClick={() => handleRejectAdmin(admin.id, admin.email)} size="sm" variant="outline">
                          <UserX className="mr-2 h-4 w-4" />
                          Rechazar
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </ProtectedRouteClient>
  );
}
