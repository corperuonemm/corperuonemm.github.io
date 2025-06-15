
"use client";

import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { User, ShieldAlert, UserCheck, UserX, Building, Coins, Droplets, FileCog, UsersRound, Settings2, AlertTriangle, LayoutGrid, BarChart3, Megaphone } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import * as React from "react";
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, updateDoc, Timestamp } from 'firebase/firestore';
import Link from "next/link";
import { useCondominio } from "@/contexts/CondominioContext"; // Import useCondominio

interface PendingAdmin {
  id: string;
  email: string;
  name?: string;
  requestDate?: string;
}

interface DashboardCardProps {
  title: string;
  description: string;
  icon: React.ElementType;
  link?: string;
  buttonText?: string;
  className?: string;
  action?: () => void;
}

const DashboardCard: React.FC<DashboardCardProps> = ({ title, description, icon: Icon, link, buttonText, className, action }) => (
  <Card className={cn("shadow-lg rounded-xl hover:shadow-2xl transition-shadow duration-300 flex flex-col", className)}>
    <CardHeader className="flex flex-row items-center justify-between pb-3 pt-4 px-4">
      <CardTitle className="text-base font-semibold text-foreground">{title}</CardTitle>
      <Icon className="h-5 w-5 text-primary" />
    </CardHeader>
    <CardContent className="px-4 pb-4 flex-grow">
      <p className="text-xs text-muted-foreground text-justify">{description}</p>
    </CardContent>
    {(link || action) && (
      <CardFooter className="px-4 pb-4 pt-0 mt-auto">
        {link && !action ? (
          <Link href={link} className="w-full">
            <Button variant="outline" size="sm" className="w-full rounded-lg text-xs py-1 h-auto">
              {buttonText || "Ir a la sección"}
            </Button>
          </Link>
        ) : action ? (
          <Button variant="outline" size="sm" className="w-full rounded-lg text-xs py-1 h-auto" onClick={action}>
            {buttonText || "Realizar acción"}
          </Button>
        ) : null}
      </CardFooter>
    )}
  </Card>
);


export default function ManagerDashboardPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { selectedCondominio, isLoadingCondominio } = useCondominio(); // Get selectedCondominio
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
      await updateDoc(adminDocRef, { role: "rejected" });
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
        <div className="bg-secondary p-4 rounded-2xl shadow-md">
          <div className="flex items-center gap-3">
            <LayoutGrid className="h-7 w-7 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Central de Operaciones</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Bienvenido, {user?.email?.split('@')[0] || 'Gerente'}. Desde aquí puedes supervisar y gestionar los condominios.
          </p>
        </div>

        {isLoadingCondominio ? (
          <Card className="shadow-lg rounded-2xl p-6 text-center">
             <UserX className="mx-auto h-10 w-10 text-muted-foreground animate-pulse" />
            <p className="text-muted-foreground mt-2">Cargando estado del condominio...</p>
          </Card>
        ) : selectedCondominio ? (
          <Card className="shadow-lg rounded-2xl border-2 border-primary/50 bg-primary/5">
            <CardHeader>
              <CardTitle className="text-xl text-primary flex items-center gap-2">
                <Building className="h-6 w-6" />
                Condominio Activo: {selectedCondominio.nombre}
              </CardTitle>
              <CardDescription className="text-primary/80">
                {selectedCondominio.direccion}. Actualmente gestionando este condominio.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
              <p><span className="font-semibold text-primary/90">Etapas:</span> {selectedCondominio.numeroEtapas || 0}</p>
              <p><span className="font-semibold text-primary/90">Torres:</span> {selectedCondominio.numeroTorres || 0}</p>
              <p><span className="font-semibold text-primary/90">Unidades:</span> {selectedCondominio.numeroUnidades || 0}</p>
            </CardContent>
            <CardFooter>
               <Link href="/condominio">
                 <Button variant="outline" size="sm" className="rounded-lg border-primary/50 text-primary hover:bg-primary/10">Cambiar / Ver Detalles</Button>
               </Link>
            </CardFooter>
          </Card>
        ) : (
           <Card className="shadow-lg rounded-2xl p-6 text-center bg-amber-50 border-amber-300">
             <AlertTriangle className="mx-auto h-10 w-10 text-amber-600" />
            <p className="mt-2 font-semibold text-amber-700">Ningún condominio activo seleccionado</p>
            <p className="text-sm text-amber-600">Selecciona un condominio para activar todas las funciones.</p>
             <Link href="/condominio" className="mt-3 inline-block">
                <Button variant="outline" className="rounded-lg border-amber-500 text-amber-700 hover:bg-amber-100">
                    Ir a Gestión de Condominios
                </Button>
            </Link>
          </Card>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <DashboardCard
            title="Gestión de Condominios"
            description="Crea, edita, elimina y selecciona el condominio activo para la gestión."
            icon={Building}
            link="/condominio"
            buttonText="Administrar Condominios"
          />
          <DashboardCard
            title="Configurar Estructura"
            description="Define etapas, torres y departamentos para el condominio activo."
            icon={UsersRound}
            link={selectedCondominio ? `/condominio/${encodeURIComponent(selectedCondominio.id || selectedCondominio.nombre)}/etapas` : "/condominio"}
            buttonText="Gestionar Estructura"
          />
          <DashboardCard
            title="Configuración de Recibos"
            description="Establece las fechas de emisión, vencimiento y otros parámetros para la facturación."
            icon={FileCog}
            link="/mi-edificio"
            buttonText="Configurar Ciclo de Facturación"
          />
          <DashboardCard
            title="Registro de Consumos"
            description="Ingresa las lecturas de los contometros de agua para cada departamento."
            icon={Droplets}
            link="/facturacion-agua"
            buttonText="Registrar Lecturas"
          />
          <DashboardCard
            title="Conceptos de Gasto"
            description="Define y gestiona los conceptos de gasto recurrentes o únicos para la facturación."
            icon={Coins}
            link="/facturacion-individual"
            buttonText="Gestionar Conceptos"
          />
           <DashboardCard
            title="Emitir y Ver Recibos"
            description="Genera, visualiza y descarga los recibos de los residentes."
            icon={Settings2} // Using Settings2 for process/generation
            link="/recibo-usuario" // Placeholder link, may need to be more specific
            buttonText="Procesar Recibos"
          />
        </div>
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-1">
            <DashboardCard
              title="Reportes y Estadísticas"
              description="Visualiza informes sobre pagos, morosidad, consumos y más. (Próximamente)"
              icon={BarChart3}
              buttonText="Ver Reportes"
              // link="/ruta-reportes" // Link a la futura página de reportes
            />
            <DashboardCard
              title="Comunicados"
              description="Envía anuncios y notificaciones a los residentes del condominio. (Próximamente)"
              icon={Megaphone}
              buttonText="Gestionar Comunicados"
              // link="/ruta-comunicados" // Link a la futura página de comunicados
            />
        </div>


        <Card className="shadow-lg w-full rounded-2xl">
          <CardHeader className="flex flex-row items-center gap-2 px-4 pt-4 pb-3">
            <ShieldAlert className="h-5 w-5 text-primary" />
            <CardTitle className="text-base font-semibold">Aprobaciones de Administradores Pendientes</CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            {isLoadingAdmins ? (
              <p className="text-xs text-muted-foreground text-center py-3">Cargando solicitudes...</p>
            ) : pendingAdmins.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-3">
                No hay solicitudes de aprobación de administrador pendientes en este momento.
              </p>
            ) : (
              <div className="space-y-3">
                {pendingAdmins.map((admin) => (
                  <Card key={admin.id} className="p-3 shadow-sm rounded-lg">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                      <div>
                        <p className="text-sm font-medium text-foreground">{admin.name || 'Sin nombre asignado'}</p>
                        <p className="text-xs text-muted-foreground">{admin.email}</p>
                        {admin.requestDate && (
                          <p className="text-[10px] text-muted-foreground/80">Solicitado: {admin.requestDate}</p>
                        )}
                      </div>
                      <div className="flex gap-2 mt-2 sm:mt-0 flex-shrink-0">
                        <Button onClick={() => handleApproveAdmin(admin.id, admin.email)} size="sm" className="rounded-md text-xs py-1 h-auto">
                          <UserCheck className="mr-1.5 h-3.5 w-3.5" />
                          Aprobar
                        </Button>
                        <Button onClick={() => handleRejectAdmin(admin.id, admin.email)} size="sm" variant="outline" className="rounded-md text-xs py-1 h-auto">
                          <UserX className="mr-1.5 h-3.5 w-3.5" />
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

// Helper cn function if not already globally available
// You can put this in your lib/utils.ts
import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
