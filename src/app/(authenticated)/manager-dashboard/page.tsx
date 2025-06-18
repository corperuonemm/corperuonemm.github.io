
"use client";

import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { User, ShieldAlert, UserCheck, UserX, Building, Coins, Droplets, FileCog, UsersRound, Settings2, AlertTriangle, LayoutGrid, BarChart3, Megaphone, HelpCircle, BookOpenText, ExternalLink, Layers, Scroll, ArrowLeft, ArrowRight, Edit3, Trash2, Briefcase, Eye as EyeIcon, UserCog as AdminIcon, User as AgentIcon, Home, Loader2 } from "lucide-react"; // Loader2 importado
import { useAuth, type UserRoleType } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import * as React from "react";
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, updateDoc, Timestamp, deleteDoc } from 'firebase/firestore';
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent as AlertDialogPrimContent,
  AlertDialogDescription as AlertDialogPrimDescription,
  AlertDialogFooter as AlertDialogPrimFooter,
  AlertDialogHeader as AlertDialogPrimHeader,
  AlertDialogTitle as AlertDialogPrimTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

interface PendingAdmin {
  id: string;
  email: string;
  name?: string;
  requestDate?: string;
  requestedRole?: Extract<UserRoleType, "supervisor" | "administrador" | "agente_lecturas">;
}

interface RegisteredUser extends PendingAdmin {
  role: UserRoleType;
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

const ROLE_DISPLAY_NAMES: Record<UserRoleType | string, string> = {
  gerente: "Gerentes",
  supervisor: "Supervisores",
  administrador: "Administradores",
  agente_lecturas: "Agentes de Lecturas",
  propietario: "Propietarios",
  pending_approval: "Pendiente Aprobación",
  rejected: "Rechazado",
};

const ROLE_ICONS: Record<UserRoleType | string, React.ElementType> = {
  gerente: Briefcase,
  supervisor: EyeIcon,
  administrador: AdminIcon,
  agente_lecturas: AgentIcon,
  propietario: Home,
};

const EDITABLE_ROLES: UserRoleType[] = ["supervisor", "administrador", "agente_lecturas", "propietario"];


export default function ManagerDashboardPage() {
  const { user, role: currentUserRole } = useAuth();
  const { toast } = useToast();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const [pendingAdmins, setPendingAdmins] = React.useState<PendingAdmin[]>([]);
  const [isLoadingPendingAdmins, setIsLoadingPendingAdmins] = React.useState(true);
  const [isTutorialOpen, setIsTutorialOpen] = React.useState(false);
  const [currentTutorialPage, setCurrentTutorialPage] = React.useState(0);
  const [isApprovalDialogOpen, setIsApprovalDialogOpen] = React.useState(false);
  const [adminToApprove, setAdminToApprove] = React.useState<PendingAdmin | null>(null);
  const [selectedFinalRoleForApproval, setSelectedFinalRoleForApproval] = React.useState<UserRoleType | null>(null);

  // State for registered users management
  const [allRegisteredUsers, setAllRegisteredUsers] = React.useState<RegisteredUser[]>([]);
  const [isLoadingRegisteredUsers, setIsLoadingRegisteredUsers] = React.useState(true);
  const [userToEditRole, setUserToEditRole] = React.useState<RegisteredUser | null>(null);
  const [isEditRoleDialogOpen, setIsEditRoleDialogOpen] = React.useState(false);
  const [selectedNewRoleForEdit, setSelectedNewRoleForEdit] = React.useState<UserRoleType | null>(null);
  const [userToDelete, setUserToDelete] = React.useState<RegisteredUser | null>(null);
  const [isDeleteUserDialogOpen, setIsDeleteUserDialogOpen] = React.useState(false);
  const [deleteUserConfirmInput, setDeleteUserConfirmInput] = React.useState("");
  const [isProcessingUserAction, setIsProcessingUserAction] = React.useState(false);

  const isGerente = currentUserRole === 'gerente';

  const fetchPendingAdmins = React.useCallback(async () => {
    if (!isGerente) {
      setIsLoadingPendingAdmins(false);
      setPendingAdmins([]);
      return;
    }
    setIsLoadingPendingAdmins(true);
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
          requestedRole: data.requestedRole as PendingAdmin['requestedRole']
        });
      });
      setPendingAdmins(fetchedAdmins);
    } catch (error) {
      console.error("Error loading pending admins:", error);
      toast({ title: "Error al Cargar Aprobaciones", variant: "destructive" });
    } finally {
      setIsLoadingPendingAdmins(false);
    }
  }, [toast, isGerente]);

  const fetchAllRegisteredUsers = React.useCallback(async () => {
    if (!isGerente) {
        setIsLoadingRegisteredUsers(false);
        setAllRegisteredUsers([]);
        return;
    }
    setIsLoadingRegisteredUsers(true);
    try {
        const usersRef = collection(db, "users");
        // Query for users whose role is NOT 'pending_approval' and NOT 'rejected'
        const q = query(usersRef, 
            where("role", "not-in", ["pending_approval", "rejected"])
        );
        const querySnapshot = await getDocs(q);
        const fetchedUsers: RegisteredUser[] = [];
        querySnapshot.forEach((docSnap) => {
            const data = docSnap.data();
            // Ensure only users with a valid, non-null role are included
            if (data.role && data.role !== null) {
                fetchedUsers.push({
                    id: docSnap.id,
                    email: data.email,
                    name: data.name || data.email.split('@')[0],
                    role: data.role as UserRoleType,
                    requestDate: data.createdAt instanceof Timestamp ? data.createdAt.toDate().toLocaleDateString() : 'N/A',
                });
            }
        });
        setAllRegisteredUsers(fetchedUsers);
    } catch (error) {
        console.error("Error fetching registered users:", error);
        toast({ title: "Error al Cargar Usuarios", description: "No se pudieron obtener los usuarios registrados.", variant: "destructive" });
    } finally {
        setIsLoadingRegisteredUsers(false);
    }
  }, [toast, isGerente]);

  React.useEffect(() => {
    fetchPendingAdmins();
    fetchAllRegisteredUsers();
  }, [fetchPendingAdmins, fetchAllRegisteredUsers]);


  const handleOpenApprovalDialog = (admin: PendingAdmin) => {
    setAdminToApprove(admin);
    setSelectedFinalRoleForApproval(admin.requestedRole || 'administrador'); // Default to 'administrador' if requestedRole is missing
    setIsApprovalDialogOpen(true);
  };

  const handleConfirmApproval = async () => {
    if (!isGerente || !adminToApprove || !selectedFinalRoleForApproval ) {
      toast({ title: "Error de Aprobación", description: "Rol final no válido o datos incompletos.", variant: "destructive" });
      return;
    }
    // Validate that the selectedFinalRoleForApproval is one of the expected approval targets
    if (!['supervisor', 'administrador', 'agente_lecturas'].includes(selectedFinalRoleForApproval)) {
         toast({ title: "Error de Aprobación", description: `El rol "${selectedFinalRoleForApproval}" no es un rol válido para aprobar.`, variant: "destructive" });
        return;
    }

    setIsProcessingUserAction(true);
    try {
      const adminDocRef = doc(db, "users", adminToApprove.id);
      await updateDoc(adminDocRef, { 
        role: selectedFinalRoleForApproval, 
        requestedRole: null // Clear the requestedRole field
      });
      setPendingAdmins(prevAdmins => prevAdmins.filter(admin => admin.id !== adminToApprove.id));
      fetchAllRegisteredUsers(); // Refresh the list of registered users
      toast({ title: "Usuario Aprobado", description: `${adminToApprove.email} aprobado como ${ROLE_DISPLAY_NAMES[selectedFinalRoleForApproval] || selectedFinalRoleForApproval}.` });
    } catch (error) {
      console.error("Error approving admin:", error);
      toast({ title: "Error al Aprobar", variant: "destructive" });
    } finally {
      setIsApprovalDialogOpen(false);
      setAdminToApprove(null);
      setSelectedFinalRoleForApproval(null);
      setIsProcessingUserAction(false);
    }
  };

  const handleRejectAdmin = async (adminId: string, adminEmail: string) => {
    if (!isGerente) return;
    setIsProcessingUserAction(true);
    try {
      const adminDocRef = doc(db, "users", adminId);
      await updateDoc(adminDocRef, { role: "rejected", requestedRole: null });
      setPendingAdmins(prevAdmins => prevAdmins.filter(admin => admin.id !== adminId));
      toast({ title: "Solicitud Rechazada", description: `Solicitud de ${adminEmail} rechazada.` });
    } catch (error) {
      console.error("Error rejecting admin:", error);
      toast({ title: "Error al Rechazar", variant: "destructive" });
    } finally {
        setIsProcessingUserAction(false);
    }
  };

  const handleOpenEditRoleDialog = (userToEdit: RegisteredUser) => {
    if (!user || userToEdit.id === user.uid) { 
        toast({ title: "Acción no permitida", description: "No puedes editar tu propio rol.", variant: "destructive" });
        return;
    }
    setUserToEditRole(userToEdit);
    setSelectedNewRoleForEdit(userToEdit.role);
    setIsEditRoleDialogOpen(true);
  };

  const handleConfirmEditRole = async () => {
    if (!isGerente || !userToEditRole || !selectedNewRoleForEdit || !EDITABLE_ROLES.includes(selectedNewRoleForEdit)) {
        toast({ title: "Error de Edición de Rol", description: "Rol seleccionado no válido o datos incompletos.", variant: "destructive" });
        return;
    }
    setIsProcessingUserAction(true);
    try {
        const userDocRef = doc(db, "users", userToEditRole.id);
        await updateDoc(userDocRef, { role: selectedNewRoleForEdit });
        fetchAllRegisteredUsers(); // Refresh list
        toast({ title: "Rol Actualizado", description: `El rol de ${userToEditRole.email} ha sido cambiado a ${ROLE_DISPLAY_NAMES[selectedNewRoleForEdit] || selectedNewRoleForEdit}.` });
    } catch (error) {
        console.error("Error updating user role:", error);
        toast({ title: "Error al Actualizar Rol", variant: "destructive" });
    } finally {
        setIsEditRoleDialogOpen(false);
        setUserToEditRole(null);
        setSelectedNewRoleForEdit(null);
        setIsProcessingUserAction(false);
    }
  };

  const handleOpenDeleteUserDialog = (userToDelete: RegisteredUser) => {
     if (!user || userToDelete.id === user.uid) {
        toast({ title: "Acción no permitida", description: "No puedes eliminar tu propia cuenta.", variant: "destructive" });
        return;
    }
    setUserToDelete(userToDelete);
    setIsDeleteUserDialogOpen(true);
    setDeleteUserConfirmInput("");
  };

  const handleConfirmDeleteUser = async () => {
    if (!isGerente || !userToDelete || deleteUserConfirmInput.toLowerCase() !== 'eliminar') {
        toast({ title: "Error de Eliminación", description: "Confirmación incorrecta o datos incompletos.", variant: "destructive" });
        return;
    }
    setIsProcessingUserAction(true);
    try {
        const userDocRef = doc(db, "users", userToDelete.id);
        await deleteDoc(userDocRef);
        fetchAllRegisteredUsers(); // Refresh list
        toast({ title: "Usuario Eliminado", description: `El usuario ${userToDelete.email} ha sido eliminado del sistema.` });
    } catch (error) {
        console.error("Error deleting user:", error);
        toast({ title: "Error al Eliminar Usuario", variant: "destructive" });
    } finally {
        setIsDeleteUserDialogOpen(false);
        setUserToDelete(null);
        setDeleteUserConfirmInput("");
        setIsProcessingUserAction(false);
    }
  };

  const isAnyFunctionDisabled = !selectedCondominio;
  const handleNextTutorialPage = () => setCurrentTutorialPage(prev => Math.min(prev + 1, tutorialPages.length - 1));
  const handlePrevTutorialPage = () => setCurrentTutorialPage(prev => Math.max(prev - 1, 0));

  const groupedUsers = React.useMemo(() => {
    return allRegisteredUsers.reduce((acc, user) => {
        const roleKey = user.role || 'otros'; // Group users with null/undefined roles under 'otros'
        if (!acc[roleKey]) {
            acc[roleKey] = [];
        }
        acc[roleKey].push(user);
        return acc;
    }, {} as Record<UserRoleType | string, RegisteredUser[]>);
  }, [allRegisteredUsers]);

  const displayOrder: UserRoleType[] = ["gerente", "supervisor", "administrador", "agente_lecturas", "propietario"];


  return (
    <ProtectedRouteClient expectedRole={currentUserRole === 'supervisor' ? "supervisor" : "gerente"}>
      <div className="flex flex-col gap-6">
        {/* Header */}
        <div className="bg-secondary p-4 rounded-2xl shadow-md">
          <div className="flex items-center gap-3"><LayoutGrid className="h-7 w-7 text-primary" /><h1 className="text-2xl font-bold text-foreground">Central de Operaciones</h1></div>
          <p className="text-sm text-muted-foreground mt-1">Bienvenido, {user?.email?.split('@')[0] || 'Usuario'}. Rol: {currentUserRole}. Desde aquí puedes supervisar y gestionar los condominios.</p>
        </div>

        {/* Condominio Activo y Guía Rápida */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Condominio Activo */}
          {isLoadingCondominio ? (
            <Card className="shadow-lg rounded-2xl p-6 text-center lg:col-span-1"><UserX className="mx-auto h-10 w-10 text-muted-foreground animate-pulse" /><p className="text-muted-foreground mt-2">Cargando estado del condominio...</p></Card>
          ) : selectedCondominio ? (
            <Card className="shadow-lg rounded-2xl border-2 border-primary/50 bg-primary/5 lg:col-span-1">
              <CardHeader><CardTitle className="text-xl text-primary flex items-center gap-2"><Building className="h-6 w-6" />Condominio Activo: {selectedCondominio.nombre}</CardTitle><CardDescription className="text-primary/80">{selectedCondominio.direccion}</CardDescription></CardHeader>
              <CardFooter><Link href="/condominio"><Button variant="outline" size="sm" className="rounded-lg border-primary/50 text-primary hover:bg-primary/10">Cambiar / Ver Detalles</Button></Link></CardFooter>
            </Card>
          ) : (
            <Card className="shadow-lg rounded-2xl p-6 text-center bg-amber-50 border-amber-300 lg:col-span-1">
              <AlertTriangle className="mx-auto h-10 w-10 text-amber-600" /><p className="mt-2 font-semibold text-amber-700">Ningún condominio activo seleccionado</p><p className="text-sm text-amber-600">Selecciona un condominio para activar todas las funciones.</p>
              <Link href="/condominio" className="mt-3 inline-block"><Button variant="outline" className="rounded-lg border-amber-500 text-amber-700 hover:bg-amber-100">Ir a Gestión de Condominios</Button></Link>
            </Card>
          )}
          {/* Guía Rápida */}
          <Card className="shadow-lg rounded-2xl lg:col-span-1">
            <CardHeader><CardTitle className="text-xl text-accent-foreground flex items-center gap-2"><BookOpenText className="h-6 w-6 text-accent" />Guía Rápida</CardTitle><CardDescription className="text-accent-foreground/80">Aprende a usar las funciones principales de CorperuOne.</CardDescription></CardHeader>
            <CardContent><p className="text-xs text-muted-foreground text-justify mb-3">Consulta el tutorial paso a paso para configurar tu condominio, registrar consumos, gestionar la facturación y personalizar la aplicación.</p></CardContent>
            <CardFooter><Button onClick={() => { setIsTutorialOpen(true); setCurrentTutorialPage(0); }} variant="outline" size="sm" className="w-full rounded-lg"><HelpCircle className="mr-2 h-4 w-4" /> Abrir Tutorial</Button></CardFooter>
          </Card>
        </div>

        {/* Tutorial Dialog */}
        <Dialog open={isTutorialOpen} onOpenChange={setIsTutorialOpen}>
            <DialogContent className="sm:max-w-3xl max-h-[90vh] flex flex-col"><DialogHeader><DialogTitle className="text-2xl">Guía Rápida: {tutorialPages[currentTutorialPage].title}</DialogTitle><DialogDescription>Página {currentTutorialPage + 1} de {tutorialPages.length}</DialogDescription></DialogHeader><div className="flex-1 min-h-0 overflow-y-auto p-4">{tutorialPages[currentTutorialPage].content}</div><DialogFooter className="pt-2 flex-col sm:flex-row sm:justify-between"><div className="flex gap-2"><Button variant="outline" onClick={handlePrevTutorialPage} disabled={currentTutorialPage === 0} className="rounded-lg"><ArrowLeft className="mr-2 h-4 w-4"/> Anterior</Button><Button onClick={handleNextTutorialPage} disabled={currentTutorialPage === tutorialPages.length - 1} className="rounded-lg">Siguiente <ArrowRight className="ml-2 h-4 w-4"/></Button></div><DialogClose asChild><Button variant="outline" className="rounded-lg mt-2 sm:mt-0">Cerrar Tutorial</Button></DialogClose></DialogFooter></DialogContent>
        </Dialog>

        {/* Tarjetas de Acceso Rápido */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <DashboardCard title="Gestión de Condominios" description="Crea, edita, elimina y selecciona el condominio activo para la gestión." icon={Building} link="/condominio" buttonText="Administrar Condominios" disabled={currentUserRole === 'supervisor'} />
          <DashboardCard title="Configurar Estructura" description="Define etapas, torres y departamentos para el condominio activo." icon={Layers} link={selectedCondominio ? `/condominio/${encodeURIComponent(selectedCondominio.id || selectedCondominio.nombre)}/etapas` : "/condominio"} buttonText="Gestionar Etapas" disabled={isAnyFunctionDisabled} />
          <DashboardCard title="Configuración de Recibos" description="Establece las fechas de emisión, vencimiento y otros parámetros para la facturación." icon={FileCog} link="/mi-edificio" buttonText="Configurar Ciclo de Facturación" disabled={isAnyFunctionDisabled} />
          <DashboardCard title="Registro de Consumos" description="Ingresa las lecturas de los contometros de agua para cada departamento." icon={Droplets} link="/facturacion-agua" buttonText="Registrar Lecturas" disabled={isAnyFunctionDisabled} />
          <DashboardCard title="Conceptos de Gasto" description="Define y gestiona los conceptos de gasto recurrentes o únicos para la facturación." icon={Coins} link="/facturacion-individual" buttonText="Gestionar Conceptos" disabled={isAnyFunctionDisabled} />
          <DashboardCard title="Emitir y Ver Recibos" description="Genera, visualiza y descarga los recibos de los residentes." icon={Scroll} link="/recibo-usuario" buttonText="Procesar Recibos" disabled={isAnyFunctionDisabled} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-1">
            <DashboardCard title="Reportes y Estadísticas" description="Visualiza informes sobre pagos, morosidad, consumos y más. (Próximamente)" icon={BarChart3} buttonText="Ver Reportes" buttonVariant="outline" disabled={true} />
            <DashboardCard title="Comunicados" description="Envía anuncios y notificaciones a los residentes del condominio. (Próximamente)" icon={Megaphone} buttonText="Gestionar Comunicados" buttonVariant="outline" disabled={true} />
        </div>

        {/* Aprobaciones Pendientes (Solo Gerente) */}
        {isGerente && (
          <Card className="shadow-lg w-full rounded-2xl">
            <CardHeader className="flex flex-row items-center gap-2 px-4 pt-4 pb-3"><ShieldAlert className="h-5 w-5 text-primary" /><CardTitle className="text-base font-semibold">Aprobaciones de Roles Pendientes</CardTitle></CardHeader>
            <CardContent className="px-4 pb-4">
              {isLoadingPendingAdmins ? (<p className="text-xs text-muted-foreground text-center py-3">Cargando solicitudes...</p>)
              : pendingAdmins.length === 0 ? (<p className="text-xs text-muted-foreground text-center py-3">No hay solicitudes de aprobación pendientes.</p>)
              : (<div className="space-y-3">
                  {pendingAdmins.map((admin) => (
                    <Card key={admin.id} className="p-3 shadow-sm rounded-lg"><div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2"><div>
                        <p className="text-sm font-medium text-foreground">{admin.name || 'Sin nombre'}</p>
                        <p className="text-xs text-muted-foreground">{admin.email}</p>
                        {admin.requestedRole && (<p className="text-xs text-muted-foreground/80">Solicitó rol: <span className="font-medium text-foreground/90">{ROLE_DISPLAY_NAMES[admin.requestedRole] || admin.requestedRole}</span></p>)}
                        {admin.requestDate && (<p className="text-[10px] text-muted-foreground/80">Solicitado: {admin.requestDate}</p>)}
                    </div><div className="flex gap-2 mt-2 sm:mt-0 flex-shrink-0">
                        <Button onClick={() => handleOpenApprovalDialog(admin)} size="sm" className="rounded-md text-xs py-1 h-auto" disabled={isProcessingUserAction}><UserCheck className="mr-1.5 h-3.5 w-3.5" />Aprobar</Button>
                        <Button onClick={() => handleRejectAdmin(admin.id, admin.email)} size="sm" variant="outline" className="rounded-md text-xs py-1 h-auto" disabled={isProcessingUserAction}><UserX className="mr-1.5 h-3.5 w-3.5" />Rechazar</Button>
                    </div></div></Card>
                  ))}
                </div>)}
            </CardContent>
          </Card>
        )}
         {/* Gestión de Usuarios Registrados (Solo Gerente) */}
        {isGerente && (
            <Card className="shadow-lg w-full rounded-2xl mt-4">
                <CardHeader className="flex flex-row items-center gap-2 px-4 pt-4 pb-3">
                    <UsersRound className="h-5 w-5 text-primary" />
                    <CardTitle className="text-base font-semibold">Gestión de Usuarios Registrados</CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 space-y-4">
                    {isLoadingRegisteredUsers ? (
                        <p className="text-xs text-muted-foreground text-center py-3">Cargando usuarios registrados...</p>
                    ) : allRegisteredUsers.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-3">No hay usuarios registrados (además de los pendientes).</p>
                    ) : (
                        displayOrder.map(roleKey => {
                            const usersInRole = groupedUsers[roleKey];
                            if (!usersInRole || usersInRole.length === 0) return null;
                            const RoleIcon = ROLE_ICONS[roleKey] || User;
                            return (
                                <Card key={roleKey} className="rounded-xl overflow-hidden shadow-md">
                                    <CardHeader className="bg-muted/50 p-3">
                                        <CardTitle className="text-sm font-semibold flex items-center gap-2">
                                            <RoleIcon className="h-4 w-4 text-muted-foreground" />
                                            {ROLE_DISPLAY_NAMES[roleKey] || roleKey} ({usersInRole.length})
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent className="p-0">
                                        <div className="max-h-60 overflow-y-auto">
                                            {usersInRole.map(u => (
                                                <div key={u.id} className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 p-3 border-b last:border-b-0">
                                                    <div>
                                                        <p className="text-sm font-medium text-foreground">{u.name}</p>
                                                        <p className="text-xs text-muted-foreground">{u.email}</p>
                                                        <p className="text-[10px] text-muted-foreground/80">ID: {u.id}</p>
                                                    </div>
                                                    <div className="flex gap-2 mt-2 sm:mt-0 flex-shrink-0">
                                                        {user && u.id !== user.uid && EDITABLE_ROLES.includes(u.role || "") && u.role !== 'gerente' && ( 
                                                          <Button onClick={() => handleOpenEditRoleDialog(u)} variant="outline" size="sm" className="rounded-md text-xs py-1 h-auto" disabled={isProcessingUserAction}>
                                                              <Edit3 className="mr-1.5 h-3.5 w-3.5" /> Editar Rol
                                                          </Button>
                                                        )}
                                                        {user && u.id !== user.uid && u.role !== 'gerente' && ( 
                                                            <Button onClick={() => handleOpenDeleteUserDialog(u)} variant="destructive" size="sm" className="rounded-md text-xs py-1 h-auto" disabled={isProcessingUserAction}>
                                                                <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Eliminar
                                                            </Button>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </CardContent>
                                </Card>
                            );
                        })
                    )}
                </CardContent>
            </Card>
        )}
      </div>

      {/* Diálogo de Aprobación */}
      {adminToApprove && (
        <Dialog open={isApprovalDialogOpen} onOpenChange={setIsApprovalDialogOpen}>
          <DialogContent><DialogHeader><DialogTitle>Aprobar Usuario: {adminToApprove.email}</DialogTitle>
            <DialogDescription>Confirma el rol final para este usuario. Solicitó: <strong className="text-foreground">{ROLE_DISPLAY_NAMES[adminToApprove.requestedRole || ''] || adminToApprove.requestedRole || 'No especificado'}</strong>.</DialogDescription>
          </DialogHeader><div className="py-4 space-y-2"><Label htmlFor="final-role-select-approval">Asignar Rol Final</Label>
            <Select value={selectedFinalRoleForApproval || ""} onValueChange={(value) => setSelectedFinalRoleForApproval(value as UserRoleType)}>
              <SelectTrigger id="final-role-select-approval"><SelectValue placeholder="Seleccionar rol final" /></SelectTrigger>
              <SelectContent>
                {['supervisor', 'administrador', 'agente_lecturas'].map(r => (
                    <SelectItem key={r} value={r}>{ROLE_DISPLAY_NAMES[r] || r}</SelectItem>
                ))}
              </SelectContent>
            </Select></div><DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline" disabled={isProcessingUserAction}>Cancelar</Button></DialogClose>
            <Button onClick={handleConfirmApproval} disabled={isProcessingUserAction || !selectedFinalRoleForApproval || !['supervisor', 'administrador', 'agente_lecturas'].includes(selectedFinalRoleForApproval)}>
                {isProcessingUserAction && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Confirmar Aprobación
            </Button>
          </DialogFooter></DialogContent>
        </Dialog>
      )}

      {/* Diálogo Editar Rol de Usuario Registrado */}
      {userToEditRole && (
        <Dialog open={isEditRoleDialogOpen} onOpenChange={setIsEditRoleDialogOpen}>
            <DialogContent>
                <DialogHeader><DialogTitle>Editar Rol de: {userToEditRole.email}</DialogTitle>
                <DialogDescription>Selecciona el nuevo rol para este usuario.</DialogDescription></DialogHeader>
                <div className="py-4 space-y-2">
                    <Label htmlFor="edit-role-select">Nuevo Rol</Label>
                    <Select value={selectedNewRoleForEdit || ""} onValueChange={(value) => setSelectedNewRoleForEdit(value as UserRoleType)}>
                        <SelectTrigger id="edit-role-select"><SelectValue placeholder="Seleccionar nuevo rol" /></SelectTrigger>
                        <SelectContent>
                            {EDITABLE_ROLES.map(r => (
                                <SelectItem key={r} value={r}>{ROLE_DISPLAY_NAMES[r] || r}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <DialogFooter>
                    <DialogClose asChild><Button type="button" variant="outline" disabled={isProcessingUserAction}>Cancelar</Button></DialogClose>
                    <Button onClick={handleConfirmEditRole} disabled={isProcessingUserAction || !selectedNewRoleForEdit || !EDITABLE_ROLES.includes(selectedNewRoleForEdit)}>
                        {isProcessingUserAction && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Guardar Cambios
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
      )}

      {/* Diálogo Eliminar Usuario Registrado */}
      {userToDelete && (
          <AlertDialog open={isDeleteUserDialogOpen} onOpenChange={setIsDeleteUserDialogOpen}>
            <AlertDialogPrimContent>
              <AlertDialogPrimHeader><AlertDialogPrimTitle className="flex items-center gap-2"><ShieldAlert className="h-6 w-6 text-destructive"/>¿Confirmar Eliminación de Usuario?</AlertDialogPrimTitle>
                <AlertDialogPrimDescription asChild><div className="text-justify space-y-2"><div>Estás a punto de eliminar al usuario <strong className="text-foreground">{userToDelete.email}</strong>. Esta acción <strong className="text-destructive">no se puede deshacer</strong> y eliminará su registro del sistema.</div><div>Para confirmar, escribe <strong className="text-foreground">eliminar</strong> abajo.</div></div></AlertDialogPrimDescription>
              </AlertDialogPrimHeader>
              <div className="py-2"><Label htmlFor="delete-user-confirm-input" className="sr-only">Confirmar eliminación</Label><Input id="delete-user-confirm-input" placeholder='Escribe "eliminar"' value={deleteUserConfirmInput} onChange={(e) => setDeleteUserConfirmInput(e.target.value)} disabled={isProcessingUserAction} className="border-destructive focus:ring-destructive/50"/></div>
              <AlertDialogPrimFooter><AlertDialogCancel onClick={() => setIsDeleteUserDialogOpen(false)} disabled={isProcessingUserAction}>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={handleConfirmDeleteUser} disabled={deleteUserConfirmInput.toLowerCase() !== "eliminar" || isProcessingUserAction} className={buttonVariants({ variant: "destructive" })}>
                  {isProcessingUserAction ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}Eliminar Usuario
                </AlertDialogAction>
              </AlertDialogPrimFooter>
            </AlertDialogPrimContent>
          </AlertDialog>
      )}
    </ProtectedRouteClient>
  );
}
