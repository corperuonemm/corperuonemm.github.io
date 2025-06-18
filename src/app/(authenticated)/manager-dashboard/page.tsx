
"use client";

import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { User, ShieldAlert, UserCheck, UserX, Building, Coins, Droplets, FileCog, UsersRound, Settings2, AlertTriangle, LayoutGrid, BarChart3, Megaphone, HelpCircle, BookOpenText, ExternalLink, Layers, Scroll, ArrowLeft, ArrowRight } from "lucide-react";
import { useAuth, type UserRoleType } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import * as React from "react";
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, updateDoc, Timestamp } from 'firebase/firestore';
import Link from "next/link";
import { useCondominio } from "@/contexts/CondominioContext"; 
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";


interface PendingAdmin {
  id: string;
  email: string;
  name?: string;
  requestDate?: string;
  requestedRole?: Extract<UserRoleType, "supervisor" | "administrador" | "agente_lecturas">; // Rol que solicitó
}

interface DashboardCardProps {
  title: string;
  description: string;
  icon: React.ElementType;
  link?: string;
  buttonText?: string;
  className?: string;
  action?: () => void;
  buttonVariant?: "default" | "outline" | "secondary" | "ghost" | "link" | "destructive";
  disabled?: boolean;
}

const DashboardCard: React.FC<DashboardCardProps> = ({ title, description, icon: Icon, link, buttonText, className, action, buttonVariant = "outline", disabled = false }) => (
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
            <Button variant={buttonVariant} size="sm" className="w-full rounded-lg text-xs py-1 h-auto" disabled={disabled}>
              {buttonText || "Ir a la sección"}
            </Button>
          </Link>
        ) : action ? (
          <Button variant={buttonVariant} size="sm" className="w-full rounded-lg text-xs py-1 h-auto" onClick={action} disabled={disabled}>
            {buttonText || "Realizar acción"}
          </Button>
        ) : null}
      </CardFooter>
    )}
  </Card>
);

interface TutorialPage {
  title: string;
  content: React.ReactNode;
}

const tutorialPages: TutorialPage[] = [
  {
    title: "1. Configuración Inicial del Condominio",
    content: (
      <section>
        <ol className="list-decimal list-inside space-y-3 pl-4">
          <li>
            <strong className="text-[0.9rem] underline text-primary hover:text-primary/80"><Link href="/condominio/crear">Crear un Condominio</Link>:</strong>
            <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground space-y-0.5">
              <li>Ve a <Link href="/condominio" className="text-[0.9rem] underline text-primary hover:text-primary/80">Gestión de Condominios</Link>.</li>
              <li>Haz clic en <strong className="text-foreground/80">Crear Nuevo Condominio</strong>.</li>
              <li>Completa los detalles: nombre (único), dirección. Opcionalmente: datos bancarios, email del admin, opciones de cálculo.</li>
              <li>Guarda. El condominio recién creado se volverá el activo.</li>
            </ul>
          </li>
          <li>
            <strong className="text-[0.9rem] underline text-primary hover:text-primary/80">Definir Estructura (Etapas, Torres, Departamentos)</strong>:
            <p className="text-sm text-foreground/90 mt-2 mb-1"><strong>Opción A: Configuración Manual</strong></p>
            <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground space-y-0.5">
               <li>En <Link href="/condominio" className="text-[0.9rem] underline text-primary hover:text-primary/80">Gestión de Condominios</Link>, para el condominio activo, haz clic en el botón que te lleva a <strong className="text-foreground/80">Gestionar Etapas</strong>.</li>
              <li><strong className="text-foreground/80">Crear Etapa:</strong> Ingresa un identificador (ej: "1"). Haz clic en <strong className="text-foreground/80">Añadir Etapa</strong>.</li>
              <li><strong className="text-foreground/80">Crear Torres:</strong> En la lista de etapas, haz clic en <strong className="text-foreground/80">Gestionar Torres</strong>. Ingresa un identificador para la torre (ej: "A"). El nombre final será "Torre A". Haz clic en <strong className="text-foreground/80">Añadir Torre</strong>.</li>
              <li><strong className="text-foreground/80">Crear Departamentos:</strong> En la lista de torres, haz clic en <strong className="text-foreground/80">Gestionar Departamentos</strong>.
                <ul className="list-circle list-inside pl-4 mt-1 space-y-0.5">
                  <li>Ingresa el número de departamento que se usará como ID (ej: "101", el ID final será "A-101" si la torre es "A").</li>
                  <li>Completa datos del propietario, etc.</li>
                  <li><strong className="text-foreground/80">Importante:</strong> Registra el área del depto. principal como una "Unidad Adicional" de tipo "departamento". También puedes añadir estacionamientos o depósitos.</li>
                  <li>Guarda. Repite para todos los deptos.</li>
                </ul>
              </li>
            </ul>
             <p className="text-sm text-foreground/90 mt-3 mb-1"><strong>Opción B: Carga Masiva con Excel</strong></p>
            <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground space-y-0.5">
              <li>En la sección <Link href="/condominio" className="text-[0.9rem] underline text-primary hover:text-primary/80">Gestionar Etapas</Link>, descarga la <strong className="text-foreground/80">Plantilla Excel (Estructura Completa)</strong>.</li>
              <li>Completa la plantilla. <strong className="text-foreground/80">Columnas clave</strong>: Etapa, Torre, Numero de departamento, Propietario, Correo, Celular, Tipo Unidad 1, Numero Unidad 1, m2 Unidad 1 (y así para unidades 2 y 3).</li>
              <li>El área del depto. principal debe ir como una unidad (Ej: Tipo: "departamento", Numero: "101", m2: "75.5").</li>
              <li>Los identificadores de Etapa y Torre en el Excel son solo los números o letras (Ej: Etapa '1', Torre 'A'). El sistema añadirá "Etapa " y "Torre " automáticamente.</li>
              <li>El "Numero de departamento" en el Excel será el ID del departamento dentro de la torre.</li>
              <li>Sube el archivo y procesa. El sistema creará/omitirá la estructura según la data (etapas, torres y departamentos).</li>
            </ul>
          </li>
        </ol>
      </section>
    )
  },
  {
    title: "2. Registro de Consumos y Facturación",
    content: (
      <section>
        <ol className="list-decimal list-inside space-y-3 pl-4">
          <li>
            <strong><Link href="/mi-edificio" className="text-[0.9rem] underline text-primary hover:text-primary/80">Configurar Días de Facturación</Link>:</strong>
            <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground">
              <li>Ve a <Link href="/mi-edificio" className="text-[0.9rem] underline text-primary hover:text-primary/80">Mi Condominio</Link>.</li>
              <li>Establece los días de emisión, vencimiento, inicio de morosidad y plazo de corte de servicios. Esto es crucial para las fechas estimadas de los conceptos de gasto.</li>
            </ul>
          </li>
          <li>
            <strong><Link href="/facturacion-agua" className="text-[0.9rem] underline text-primary hover:text-primary/80">Registro de Contómetro (Consumo de Agua)</Link>:</strong>
            <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground">
              <li>Ve a <Link href="/facturacion-agua" className="text-[0.9rem] underline text-primary hover:text-primary/80">Registro Contómetro</Link>.</li>
              <li>Selecciona el departamento, ingresa la lectura actual y/o la anterior, y adjunta las fotos correspondientes.</li>
            </ul>
          </li>
          <li>
            <strong><Link href="/facturacion-individual" className="text-[0.9rem] underline text-primary hover:text-primary/80">Facturación Individual (Conceptos de Gasto)</Link>:</strong>
            <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground">
              <li>Ve a <Link href="/facturacion-individual" className="text-[0.9rem] underline text-primary hover:text-primary/80">Facturación Individual</Link>.</li>
              <li>Crea nuevos conceptos: nombre, tipo (suministro, cuota, otros), alcance (condominio, etapa específica, torre específica), monto total del gasto, y opcionalmente el número de departamentos entre los que se dividirá este monto (N° Deptos. para División). Define la frecuencia (eliminar al facturar o renovar mensual). La fecha estimada de procesamiento se basa en el día de emisión configurado en "Mi Condominio".</li>
            </ul>
          </li>
        </ol>
      </section>
    )
  },
  {
    title: "3. Generación de Recibos y Personalización",
    content: (
      <section>
        <ol className="list-decimal list-inside space-y-3 pl-4">
           <li>
            <strong>Procesar Recibos / Emisión:</strong>
             <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground">
                <li>(Funcionalidad futura) La generación y envío automático de recibos masivos se implementará próximamente.</li>
             </ul>
          </li>
          <li>
            <strong><Link href="/recibo-usuario" className="text-[0.9rem] underline text-primary hover:text-primary/80">Visualización y Descarga de Recibo (jsPDF)</Link>:</strong>
            <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground">
              <li>Ve a <Link href="/recibo-usuario" className="text-[0.9rem] underline text-primary hover:text-primary/80">Recibo Usuario</Link>.</li>
              <li>Selecciona el departamento. Visualiza el recibo y luego descárgalo en formato PDF. También puedes abrir tu cliente de correo para enviarlo.</li>
            </ul>
          </li>
          <li>
            <strong>Personalización de la Aplicación:</strong>
            <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground">
              <li><strong>Cambiar Tema (Claro/Oscuro/Sistema):</strong> Usa el botón de sol/luna en la parte inferior de la barra lateral.</li>
              <li><strong>Ajustes de Menú (<Settings2 className="inline h-3.5 w-3.5 text-muted-foreground"/>):</strong> Haz clic en "Ajustes Menú" en la barra lateral.
                <ul className="list-circle list-inside pl-4 mt-1">
                  <li><strong className="text-foreground/80">Paletas de Colores:</strong> Selecciona tu preferida.</li>
                  <li><strong className="text-foreground/80">Ancho de Barra Lateral:</strong> Ajusta los anchos.</li>
                  <li><strong className="text-foreground/80">Subir Logo para Recibos:</strong> Sube o elimina el logo para los PDF (requiere un condominio activo).</li>
                </ul>
              </li>
            </ul>
          </li>
        </ol>
        <p className="text-xs text-center text-muted-foreground pt-4">
          ¡Explora las demás secciones a medida que se completen sus funcionalidades!
        </p>
      </section>
    )
  }
];


export default function ManagerDashboardPage() {
  const { user, role } = useAuth();
  const { toast } = useToast();
  const { selectedCondominio, isLoadingCondominio } = useCondominio(); 
  const [pendingAdmins, setPendingAdmins] = React.useState<PendingAdmin[]>([]);
  const [isLoadingAdmins, setIsLoadingAdmins] = React.useState(true);
  const [isTutorialOpen, setIsTutorialOpen] = React.useState(false);
  const [currentTutorialPage, setCurrentTutorialPage] = React.useState(0);
  const [isApprovalDialogOpen, setIsApprovalDialogOpen] = React.useState(false);
  const [adminToApprove, setAdminToApprove] = React.useState<PendingAdmin | null>(null);
  const [selectedFinalRole, setSelectedFinalRole] = React.useState<UserRoleType | null>(null);

  const isGerente = role === 'gerente';

  const fetchPendingAdmins = React.useCallback(async () => {
    if (!isGerente) { 
        setIsLoadingAdmins(false);
        setPendingAdmins([]);
        return;
    }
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
          requestedRole: data.requestedRole as PendingAdmin['requestedRole'] // Castear a tipo esperado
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
  }, [toast, isGerente]);

  React.useEffect(() => {
    fetchPendingAdmins();
  }, [fetchPendingAdmins]);

  const handleOpenApprovalDialog = (admin: PendingAdmin) => {
    setAdminToApprove(admin);
    setSelectedFinalRole(admin.requestedRole || 'administrador'); // Preseleccionar el rol solicitado o default
    setIsApprovalDialogOpen(true);
  };
  
  const handleConfirmApproval = async () => {
    if (!isGerente || !adminToApprove || !selectedFinalRole || selectedFinalRole === 'pending_approval' || selectedFinalRole === 'rejected' || selectedFinalRole === 'gerente' || selectedFinalRole === 'propietario') {
      toast({ title: "Error de Aprobación", description: "Rol final no válido o datos incompletos.", variant: "destructive" });
      return;
    }
    try {
      const adminDocRef = doc(db, "users", adminToApprove.id);
      await updateDoc(adminDocRef, { 
        role: selectedFinalRole,
        requestedRole: null // Limpiar el campo requestedRole
      });
      setPendingAdmins(prevAdmins => prevAdmins.filter(admin => admin.id !== adminToApprove.id));
      toast({
        title: "Usuario Aprobado",
        description: `El usuario ${adminToApprove.email} ha sido aprobado con el rol de ${selectedFinalRole}.`,
      });
    } catch (error) {
      console.error("Error approving admin in Firestore:", error);
      toast({
        title: "Error al Aprobar",
        description: "No se pudo aprobar al usuario en Firestore.",
        variant: "destructive",
      });
    } finally {
      setIsApprovalDialogOpen(false);
      setAdminToApprove(null);
      setSelectedFinalRole(null);
    }
  };


  const handleRejectAdmin = async (adminId: string, adminEmail: string) => {
     if (!isGerente) return;
     try {
      const adminDocRef = doc(db, "users", adminId);
      await updateDoc(adminDocRef, { 
          role: "rejected",
          requestedRole: null // Limpiar el campo requestedRole
        });
      setPendingAdmins(prevAdmins => prevAdmins.filter(admin => admin.id !== adminId));
      toast({
        title: "Solicitud Rechazada",
        description: `La solicitud del usuario ${adminEmail} ha sido rechazada.`,
        variant: "default",
      });
    } catch (error) {
      console.error("Error rejecting admin in Firestore:", error);
      toast({
        title: "Error al Rechazar",
        description: "No se pudo rechazar la solicitud del usuario en Firestore.",
        variant: "destructive",
      });
    }
  };

  const isAnyFunctionDisabled = !selectedCondominio;

  const handleNextTutorialPage = () => {
    setCurrentTutorialPage(prev => Math.min(prev + 1, tutorialPages.length - 1));
  };

  const handlePrevTutorialPage = () => {
    setCurrentTutorialPage(prev => Math.max(prev - 1, 0));
  };


  return (
    <ProtectedRouteClient expectedRole={role === 'supervisor' ? "supervisor" : "gerente"}>
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-2xl shadow-md">
          <div className="flex items-center gap-3">
            <LayoutGrid className="h-7 w-7 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Central de Operaciones</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Bienvenido, {user?.email?.split('@')[0] || 'Usuario'}. Rol: {role}. Desde aquí puedes supervisar y gestionar los condominios.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {isLoadingCondominio ? (
            <Card className="shadow-lg rounded-2xl p-6 text-center lg:col-span-1">
              <UserX className="mx-auto h-10 w-10 text-muted-foreground animate-pulse" />
              <p className="text-muted-foreground mt-2">Cargando estado del condominio...</p>
            </Card>
          ) : selectedCondominio ? (
            <Card className="shadow-lg rounded-2xl border-2 border-primary/50 bg-primary/5 lg:col-span-1">
              <CardHeader>
                <CardTitle className="text-xl text-primary flex items-center gap-2">
                  <Building className="h-6 w-6" />
                  Condominio Activo: {selectedCondominio.nombre}
                </CardTitle>
                <CardDescription className="text-primary/80">
                  {selectedCondominio.direccion}
                </CardDescription>
              </CardHeader>
              <CardFooter>
                <Link href="/condominio">
                  <Button variant="outline" size="sm" className="rounded-lg border-primary/50 text-primary hover:bg-primary/10">Cambiar / Ver Detalles</Button>
                </Link>
              </CardFooter>
            </Card>
          ) : (
            <Card className="shadow-lg rounded-2xl p-6 text-center bg-amber-50 border-amber-300 lg:col-span-1">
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

          <Card className="shadow-lg rounded-2xl lg:col-span-1">
            <CardHeader>
                <CardTitle className="text-xl text-accent-foreground flex items-center gap-2">
                    <BookOpenText className="h-6 w-6 text-accent" />
                    Guía Rápida
                </CardTitle>
                <CardDescription className="text-accent-foreground/80">
                    Aprende a usar las funciones principales de CorperuOne.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <p className="text-xs text-muted-foreground text-justify mb-3">
                    Consulta el tutorial paso a paso para configurar tu condominio, registrar consumos, gestionar la facturación y personalizar la aplicación.
                </p>
            </CardContent>
            <CardFooter>
                <Button onClick={() => { setIsTutorialOpen(true); setCurrentTutorialPage(0); }} variant="outline" size="sm" className="w-full rounded-lg">
                    <HelpCircle className="mr-2 h-4 w-4" /> Abrir Tutorial
                </Button>
            </CardFooter>
          </Card>
        </div>


        <Dialog open={isTutorialOpen} onOpenChange={setIsTutorialOpen}>
            <DialogContent className="sm:max-w-3xl max-h-[90vh] flex flex-col">
                <DialogHeader>
                    <DialogTitle className="text-2xl">Guía Rápida: {tutorialPages[currentTutorialPage].title}</DialogTitle>
                    <DialogDescription>Página {currentTutorialPage + 1} de {tutorialPages.length}</DialogDescription>
                </DialogHeader>
                
                <div className="flex-1 min-h-0 overflow-y-auto p-4">
                    {tutorialPages[currentTutorialPage].content}
                </div>

                <DialogFooter className="pt-2 flex-col sm:flex-row sm:justify-between">
                    <div className="flex gap-2">
                        <Button 
                            variant="outline" 
                            onClick={handlePrevTutorialPage} 
                            disabled={currentTutorialPage === 0}
                            className="rounded-lg"
                        >
                            <ArrowLeft className="mr-2 h-4 w-4"/> Anterior
                        </Button>
                        <Button 
                            onClick={handleNextTutorialPage} 
                            disabled={currentTutorialPage === tutorialPages.length - 1}
                            className="rounded-lg"
                        >
                            Siguiente <ArrowRight className="ml-2 h-4 w-4"/>
                        </Button>
                    </div>
                    <DialogClose asChild>
                        <Button variant="outline" className="rounded-lg mt-2 sm:mt-0">Cerrar Tutorial</Button>
                    </DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <DashboardCard
            title="Gestión de Condominios"
            description="Crea, edita, elimina y selecciona el condominio activo para la gestión."
            icon={Building}
            link="/condominio"
            buttonText="Administrar Condominios"
            disabled={role === 'supervisor'}
          />
          <DashboardCard
            title="Configurar Estructura"
            description="Define etapas, torres y departamentos para el condominio activo."
            icon={Layers}
            link={selectedCondominio ? `/condominio/${encodeURIComponent(selectedCondominio.id || selectedCondominio.nombre)}/etapas` : "/condominio"}
            buttonText="Gestionar Etapas"
            disabled={isAnyFunctionDisabled} 
          />
          <DashboardCard
            title="Configuración de Recibos"
            description="Establece las fechas de emisión, vencimiento y otros parámetros para la facturación."
            icon={FileCog}
            link="/mi-edificio"
            buttonText="Configurar Ciclo de Facturación"
            disabled={isAnyFunctionDisabled}
          />
          <DashboardCard
            title="Registro de Consumos"
            description="Ingresa las lecturas de los contometros de agua para cada departamento."
            icon={Droplets}
            link="/facturacion-agua"
            buttonText="Registrar Lecturas"
            disabled={isAnyFunctionDisabled}
          />
          <DashboardCard
            title="Conceptos de Gasto"
            description="Define y gestiona los conceptos de gasto recurrentes o únicos para la facturación."
            icon={Coins}
            link="/facturacion-individual"
            buttonText="Gestionar Conceptos"
            disabled={isAnyFunctionDisabled}
          />
           <DashboardCard
            title="Emitir y Ver Recibos"
            description="Genera, visualiza y descarga los recibos de los residentes."
            icon={Scroll} 
            link="/recibo-usuario" 
            buttonText="Procesar Recibos"
            disabled={isAnyFunctionDisabled}
          />
        </div>
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-1">
            <DashboardCard
              title="Reportes y Estadísticas"
              description="Visualiza informes sobre pagos, morosidad, consumos y más. (Próximamente)"
              icon={BarChart3}
              buttonText="Ver Reportes"
              buttonVariant="outline"
              disabled={true}
            />
            <DashboardCard
              title="Comunicados"
              description="Envía anuncios y notificaciones a los residentes del condominio. (Próximamente)"
              icon={Megaphone}
              buttonText="Gestionar Comunicados"
              buttonVariant="outline"
              disabled={true}
            />
        </div>

        {isGerente && (
          <Card className="shadow-lg w-full rounded-2xl">
            <CardHeader className="flex flex-row items-center gap-2 px-4 pt-4 pb-3">
              <ShieldAlert className="h-5 w-5 text-primary" />
              <CardTitle className="text-base font-semibold">Aprobaciones de Roles Pendientes</CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              {isLoadingAdmins ? (
                <p className="text-xs text-muted-foreground text-center py-3">Cargando solicitudes...</p>
              ) : pendingAdmins.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-3">
                  No hay solicitudes de aprobación pendientes en este momento.
                </p>
              ) : (
                <div className="space-y-3">
                  {pendingAdmins.map((admin) => (
                    <Card key={admin.id} className="p-3 shadow-sm rounded-lg">
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                        <div>
                          <p className="text-sm font-medium text-foreground">{admin.name || 'Sin nombre asignado'}</p>
                          <p className="text-xs text-muted-foreground">{admin.email}</p>
                           {admin.requestedRole && (
                            <p className="text-xs text-muted-foreground/80">
                                Solicitó rol: <span className="font-medium text-foreground/90">{admin.requestedRole}</span>
                            </p>
                          )}
                          {admin.requestDate && (
                            <p className="text-[10px] text-muted-foreground/80">Solicitado: {admin.requestDate}</p>
                          )}
                        </div>
                        <div className="flex gap-2 mt-2 sm:mt-0 flex-shrink-0">
                          <Button onClick={() => handleOpenApprovalDialog(admin)} size="sm" className="rounded-md text-xs py-1 h-auto">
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
        )}
      </div>
      
      {adminToApprove && (
        <Dialog open={isApprovalDialogOpen} onOpenChange={setIsApprovalDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Aprobar Usuario: {adminToApprove.email}</DialogTitle>
              <DialogDescription>
                Confirma el rol final para este usuario. Solicitó: <strong className="text-foreground">{adminToApprove.requestedRole || 'No especificado'}</strong>.
              </DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-2">
              <Label htmlFor="final-role-select">Asignar Rol Final</Label>
              <Select
                value={selectedFinalRole || ""}
                onValueChange={(value) => setSelectedFinalRole(value as UserRoleType)}
              >
                <SelectTrigger id="final-role-select">
                  <SelectValue placeholder="Seleccionar rol final" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="supervisor">Supervisor</SelectItem>
                  <SelectItem value="administrador">Administrador</SelectItem>
                  <SelectItem value="agente_lecturas">Agente de Lecturas</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancelar</Button>
              </DialogClose>
              <Button onClick={handleConfirmApproval} disabled={!selectedFinalRole || selectedFinalRole === 'pending_approval' || selectedFinalRole === 'rejected' || selectedFinalRole === 'gerente' || selectedFinalRole === 'propietario'}>
                Confirmar Aprobación
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </ProtectedRouteClient>
  );
}
