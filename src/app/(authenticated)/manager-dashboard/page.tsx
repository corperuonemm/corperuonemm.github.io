
"use client";

import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { User, ShieldAlert, UserCheck, UserX, Building, Coins, FileCog, UsersRound, Settings2, AlertTriangle, LayoutGrid, BarChart3, Megaphone, HelpCircle, BookOpenText, ExternalLink, Layers, Scroll, ArrowLeft, ArrowRight, Edit3, Trash2, Briefcase, Eye as EyeIcon, UserCog as AdminIcon, User as AgentIcon, Home, Loader2, KeySquare as KeyIcon, CalendarDays, Droplets, FileText, Receipt, Store, BookCopy, LayoutDashboard, UserMinus, UserCheck2, DatabaseZap } from "lucide-react";
import { useAuth, type UserRoleType } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import React from "react";
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, updateDoc, Timestamp, deleteDoc, getDoc, setDoc, writeBatch } from 'firebase/firestore';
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
import { Checkbox } from "@/components/ui/checkbox";

// --- Type Definitions ---

interface Privilege {
  view: boolean;
  edit: boolean;
}

export type Privileges = Record<string, Privilege>;

interface PrivilegeConfig {
  id: string;
  label: string;
  icon: React.ElementType;
}

const privilegeSections: PrivilegeConfig[] = [
  { id: 'condominio', label: 'Gestión de Condominios', icon: LayoutDashboard },
  { id: 'mi-edificio', label: 'Fechas Facturación', icon: CalendarDays },
  { id: 'facturacion_agua', label: 'Registro Contómetro', icon: Droplets },
  { id: 'facturacion_individual', label: 'Facturación Individual', icon: FileText },
  { id: 'recibo_usuario', label: 'Recibo Usuario', icon: Scroll },
  { id: 'otros-abonos', label: 'Proceso de Facturación', icon: Coins },
  { id: 'mis-recibos', label: 'Pago de Recibos', icon: Receipt },
  { id: 'contable', label: 'Módulo Contable', icon: BookCopy },
  { id: 'alquiler-locales', label: 'Alquiler de Locales', icon: Store },
  { id: 'zona-sum', label: 'Reservas (SUM)', icon: UsersRound },
];

interface PendingAdmin {
  id: string;
  email: string;
  name?: string;
  requestDate?: string;
  requestedRole?: Extract<UserRoleType, "supervisor" | "administrador" | "agente_lecturas">;
}

interface RegisteredUser extends PendingAdmin {
  role: UserRoleType;
  privileges?: Privileges;
  suspendedFromRole?: UserRoleType; // To store the role before suspension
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

// --- Components ---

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
  rejected: UserX,
};

const EDITABLE_ROLES: UserRoleType[] = ["supervisor", "administrador", "agente_lecturas", "propietario"];

// --- Main Page Component ---

export default function ManagerDashboardPage() {
  const { user, role: currentUserRole, privileges, sendPasswordReset } = useAuth();
  const { toast } = useToast();
  const { selectedCondominio, isLoadingCondominio, allCondominios } = useCondominio();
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
  const [userToManage, setUserToManage] = React.useState<RegisteredUser | null>(null);
  const [isEditRoleDialogOpen, setIsEditRoleDialogOpen] = React.useState(false);
  const [selectedNewRoleForEdit, setSelectedNewRoleForEdit] = React.useState<UserRoleType | null>(null);
  const [isDeleteUserDialogOpen, setIsDeleteUserDialogOpen] = React.useState(false);
  const [deleteUserConfirmInput, setDeleteUserConfirmInput] = React.useState("");
  const [isProcessingUserAction, setIsProcessingUserAction] = React.useState(false);

  // State for Privileges Dialog
  const [isPrivilegesDialogOpen, setIsPrivilegesDialogOpen] = React.useState(false);
  const [currentPrivileges, setCurrentPrivileges] = React.useState<Privileges>({});
  const [isSavingPrivileges, setIsSavingPrivileges] = React.useState(false);

  // State for Suspension Dialog
  const [isSuspendUserDialogOpen, setIsSuspendUserDialogOpen] = React.useState(false);
  const [userToSuspend, setUserToSuspend] = React.useState<RegisteredUser | null>(null);
  
  // State for Password Reset Dialog
  const [isPasswordResetDialogOpen, setIsPasswordResetDialogOpen] = React.useState(false);
  const [userForPasswordReset, setUserForPasswordReset] = React.useState<RegisteredUser | null>(null);
  
  // State for Data Migration
  const [isMigrating, setIsMigrating] = React.useState(false);
  const [isMigrationDialogOpen, setIsMigrationDialogOpen] = React.useState(false);
  const [migrationScope, setMigrationScope] = React.useState<'all' | string>('all');

  // NEW: State for revealing manager content
  const [isGerenteContentVisible, setIsGerenteContentVisible] = React.useState(false);
  const [isKeyPromptOpen, setIsKeyPromptOpen] = React.useState(false);
  const [keyPromptValue, setKeyPromptValue] = React.useState("");
  const [keyPromptError, setKeyPromptError] = React.useState<string | null>(null);
  const GERENTE_VIEW_KEY = "9898";


  const isGerente = currentUserRole === 'gerente';

  const fetchPendingAdmins = React.useCallback(async () => {
    if (!isGerente) { setIsLoadingPendingAdmins(false); setPendingAdmins([]); return; }
    setIsLoadingPendingAdmins(true);
    try {
      const q = query(collection(db, "users"), where("role", "==", "pending_approval"));
      const querySnapshot = await getDocs(q);
      setPendingAdmins(querySnapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data() as Omit<PendingAdmin, 'id'>
      })));
    } catch (error) { 
        console.error("Error loading pending approvals:", error);
        if (isGerente) {
            toast({ title: "Error al Cargar Aprobaciones", variant: "destructive" }); 
        }
    } 
    finally { setIsLoadingPendingAdmins(false); }
  }, [toast, isGerente]);

  const fetchAllRegisteredUsers = React.useCallback(async () => {
    if (!isGerente) {
      setIsLoadingRegisteredUsers(false);
      setAllRegisteredUsers([]);
      return;
    }
    setIsLoadingRegisteredUsers(true);
    try {
        const usersQuery = query(collection(db, "users"), where("role", "!=", "pending_approval"));
        const querySnapshot = await getDocs(usersQuery);
        setAllRegisteredUsers(querySnapshot.docs.map(docSnap => ({
            id: docSnap.id,
            ...docSnap.data()
        } as RegisteredUser)));
    } catch (error) { 
        console.error("Error loading registered users:", error);
        if (isGerente) {
            toast({ title: "Error al Cargar Usuarios", variant: "destructive" }); 
        }
    } 
    finally { setIsLoadingRegisteredUsers(false); }
  }, [toast, isGerente]);

  React.useEffect(() => {
    if (currentUserRole) { // Fetch data once role is determined
        if (isGerente) {
            fetchPendingAdmins();
            fetchAllRegisteredUsers();
        } else {
            // For other roles, ensure loading states are false and data is empty
            setIsLoadingPendingAdmins(false);
            setPendingAdmins([]);
            setIsLoadingRegisteredUsers(false);
            setAllRegisteredUsers([]);
        }
    }
  }, [currentUserRole, isGerente, fetchPendingAdmins, fetchAllRegisteredUsers]);

  const handleOpenApprovalDialog = (admin: PendingAdmin) => {
    setAdminToApprove(admin);
    setSelectedFinalRoleForApproval(admin.requestedRole || 'administrador');
    setIsApprovalDialogOpen(true);
  };
  
  const handleConfirmApproval = async () => {
    if (!isGerente || !adminToApprove || !selectedFinalRoleForApproval) { toast({ title: "Error", variant: "destructive" }); return; }
    if (!['supervisor', 'administrador', 'agente_lecturas'].includes(selectedFinalRoleForApproval)) { toast({ title: "Error de Rol", variant: "destructive" }); return; }
    setIsProcessingUserAction(true);
    try {
      await updateDoc(doc(db, "users", adminToApprove.id), { role: selectedFinalRoleForApproval, requestedRole: null });
      setPendingAdmins(prev => prev.filter(admin => admin.id !== adminToApprove.id));
      fetchAllRegisteredUsers();
      toast({ title: "Usuario Aprobado" });
    } catch (error) { toast({ title: "Error al Aprobar", variant: "destructive" }); }
    finally { setIsApprovalDialogOpen(false); setAdminToApprove(null); setSelectedFinalRoleForApproval(null); setIsProcessingUserAction(false); }
  };
  
  const handleRejectAdmin = async (adminId: string) => {
    if (!isGerente) return;
    setIsProcessingUserAction(true);
    try {
      await updateDoc(doc(db, "users", adminId), { role: "rejected", requestedRole: null });
      setPendingAdmins(prev => prev.filter(admin => admin.id !== adminId));
      fetchAllRegisteredUsers(); // Refresh all users to move the user to the suspended list
      toast({ title: "Solicitud Rechazada" });
    } catch (error) { toast({ title: "Error al Rechazar", variant: "destructive" }); }
    finally { setIsProcessingUserAction(false); }
  };

  const handleOpenEditRoleDialog = (userToEdit: RegisteredUser) => {
    if (user?.uid === userToEdit.id) { toast({ title: "Acción no permitida", description: "No puedes editar tu propio rol." }); return; }
    setUserToManage(userToEdit);
    // If reactivating, default to the stored previous role, otherwise default to current role.
    const defaultRole = userToEdit.role === 'rejected' ? (userToEdit.suspendedFromRole || 'propietario') : userToEdit.role;
    setSelectedNewRoleForEdit(defaultRole);
    setIsEditRoleDialogOpen(true);
  };

  const handleConfirmEditRole = async () => {
    if (!isGerente || !userToManage || !selectedNewRoleForEdit) { toast({ title: "Error de Edición", variant: "destructive" }); return; }
    if (![...EDITABLE_ROLES, 'rejected'].includes(selectedNewRoleForEdit)) { toast({ title: "Rol inválido para asignación", variant: "destructive" }); return; }

    setIsProcessingUserAction(true);
    try {
      // When reactivating, clear the suspendedFromRole field.
      const updateData: { role: UserRoleType; suspendedFromRole?: UserRoleType | null } = { role: selectedNewRoleForEdit };
      if (userToManage.role === 'rejected') {
        updateData.suspendedFromRole = null;
      }

      await updateDoc(doc(db, "users", userToManage.id), updateData);
      fetchAllRegisteredUsers();
      toast({ title: "Rol Actualizado" });
    } catch (error) { toast({ title: "Error al Actualizar Rol", variant: "destructive" }); }
    finally { setIsEditRoleDialogOpen(false); setUserToManage(null); setSelectedNewRoleForEdit(null); setIsProcessingUserAction(false); }
  };

  const handleOpenDeleteUserDialog = (userToDelete: RegisteredUser) => {
    if (user?.uid === userToDelete.id) { toast({ title: "Acción no permitida", description: "No puedes eliminar tu propia cuenta." }); return; }
    setUserToManage(userToDelete);
    setIsDeleteUserDialogOpen(true);
    setDeleteUserConfirmInput("");
  };

  const handleConfirmDeleteUser = async () => {
    if (!isGerente || !userToManage || deleteUserConfirmInput.toLowerCase() !== 'eliminar') { toast({ title: "Error de Eliminación", variant: "destructive" }); return; }
    setIsProcessingUserAction(true);
    try {
      await deleteDoc(doc(db, "users", userToManage.id));
      fetchAllRegisteredUsers();
      toast({ title: "Usuario Eliminado" });
    } catch (error) { toast({ title: "Error al Eliminar Usuario", variant: "destructive" }); }
    finally { setIsDeleteUserDialogOpen(false); setUserToManage(null); setDeleteUserConfirmInput(""); setIsProcessingUserAction(false); }
  };
  
  const handleOpenPrivilegesDialog = async (userToManage: RegisteredUser) => {
    setUserToManage(userToManage);
    const userDocRef = doc(db, "users", userToManage.id);
    const docSnap = await getDoc(userDocRef);
    const existingPrivileges = docSnap.exists() ? docSnap.data().privileges || {} : {};

    const initialPrivileges: Privileges = {};
    privilegeSections.forEach(section => {
        initialPrivileges[section.id] = {
            view: existingPrivileges[section.id]?.view ?? true, // Default to true if undefined
            edit: existingPrivileges[section.id]?.edit ?? false, // Default to false if undefined
        };
    });
     // Special default for manager-dashboard
    if (existingPrivileges['manager-dashboard'] === undefined) {
        initialPrivileges['manager-dashboard'] = { view: false, edit: false };
    }


    setCurrentPrivileges(initialPrivileges);
    setIsPrivilegesDialogOpen(true);
  };
  
  const handlePrivilegeChange = (sectionId: string, type: 'view' | 'edit', value: boolean) => {
    const newPrivileges = { ...currentPrivileges };
    if (!newPrivileges[sectionId]) {
      newPrivileges[sectionId] = { view: false, edit: false };
    }
    newPrivileges[sectionId][type] = value;
    if (type === 'edit' && value) {
      newPrivileges[sectionId].view = true;
    }
    if (type === 'view' && !value) {
      newPrivileges[sectionId].edit = false;
    }
    setCurrentPrivileges(newPrivileges);
  };

  const handleSavePrivileges = async () => {
    if (!userToManage) return;
    setIsSavingPrivileges(true);
    try {
        const userDocRef = doc(db, "users", userToManage.id);
        await setDoc(userDocRef, { privileges: currentPrivileges }, { merge: true });
        toast({ title: "Privilegios Guardados", description: `Se actualizaron los permisos para ${userToManage.email}.` });
        fetchAllRegisteredUsers(); // Refresh to get latest privileges data
    } catch (error) {
        toast({ title: "Error al Guardar", description: "No se pudieron guardar los privilegios.", variant: "destructive" });
    } finally {
        setIsSavingPrivileges(false);
        setIsPrivilegesDialogOpen(false);
        setUserToManage(null);
    }
  };

  const handleOpenSuspendDialog = (userToSuspend: RegisteredUser) => {
    if (user?.uid === userToSuspend.id) { toast({ title: "Acción no permitida", description: "No puedes suspender tu propia cuenta." }); return; }
    if (userToSuspend.role === 'gerente') { toast({ title: "Acción no permitida", description: "No puedes suspender a otro gerente." }); return; }
    setUserToSuspend(userToSuspend);
    setIsSuspendUserDialogOpen(true);
  };

  const handleConfirmSuspendUser = async () => {
    if (!isGerente || !userToSuspend) { return; }
    setIsProcessingUserAction(true);
    try {
      // Save the current role before suspending
      const currentRole = userToSuspend.role;
      await updateDoc(doc(db, "users", userToSuspend.id), { 
        role: "rejected",
        suspendedFromRole: currentRole // Store the role they had
      });
      fetchAllRegisteredUsers();
      toast({ title: "Usuario Suspendido", description: `${userToSuspend.email} ha sido suspendido y no podrá iniciar sesión.` });
    } catch (error) {
      toast({ title: "Error al Suspender", variant: "destructive" });
    } finally {
      setIsSuspendUserDialogOpen(false);
      setUserToSuspend(null);
      setIsProcessingUserAction(false);
    }
  };
  
  const handleOpenPasswordResetDialog = (userToReset: RegisteredUser) => {
    setUserForPasswordReset(userToReset);
    setIsPasswordResetDialogOpen(true);
  };
  
  const handleConfirmPasswordReset = async () => {
    if (!userForPasswordReset) return;
    setIsProcessingUserAction(true);
    try {
      await sendPasswordReset(userForPasswordReset.email);
      // Toast is handled by useAuth hook
    } catch (error) {
      // Error is handled by useAuth hook
      console.error(error);
    } finally {
      setIsProcessingUserAction(false);
      setIsPasswordResetDialogOpen(false);
      setUserForPasswordReset(null);
    }
  };

  const handleDataMigration = async (scope: 'all' | string) => {
    if (!isGerente) {
      toast({ title: "Acción no permitida", variant: "destructive" });
      return;
    }
    setIsMigrating(true);
    setIsMigrationDialogOpen(false);
    toast({ title: "Iniciando migración de datos...", description: "Este proceso puede tardar varios minutos.", duration: 8000 });

    let updatedCount = 0;
    try {
      let condominiosToProcess: { id: string, data: any }[] = [];
      if (scope === 'all') {
        const condominiosSnapshot = await getDocs(collection(db, "condominios"));
        condominiosToProcess = condominiosSnapshot.docs.map(doc => ({ id: doc.id, data: doc.data() }));
      } else {
        const condominioDoc = await getDoc(doc(db, "condominios", scope));
        if (condominioDoc.exists()) {
          condominiosToProcess.push({ id: condominioDoc.id, data: condominioDoc.data() });
        }
      }

      for (const condominioDoc of condominiosToProcess) {
        const condominioData = condominioDoc.data;
        const etapasSnapshot = await getDocs(collection(db, "condominios", condominioDoc.id, "etapas"));
        
        for (const etapaDoc of etapasSnapshot.docs) {
          const etapaData = etapaDoc.data();
          const torresSnapshot = await getDocs(collection(db, "condominios", condominioDoc.id, "etapas", etapaDoc.id, "torres"));

          for (const torreDoc of torresSnapshot.docs) {
            const torreData = torreDoc.data();
            let batch = writeBatch(db);
            let operationsInBatch = 0;
            const deptosSnapshot = await getDocs(collection(db, "condominios", condominioDoc.id, "etapas", etapaDoc.id, "torres", torreDoc.id, "departamentos"));

            for (const deptoDoc of deptosSnapshot.docs) {
              const deptoData = deptoDoc.data();
              if (!deptoData.condominioId) {
                batch.update(deptoDoc.ref, {
                  condominioId: condominioDoc.id,
                  etapaId: etapaDoc.id,
                  etapaNombre: etapaData.nombre,
                  torreId: torreDoc.id,
                  torreNombre: torreData.nombre,
                });
                operationsInBatch++;
                updatedCount++;

                if (operationsInBatch >= 499) {
                  await batch.commit();
                  batch = writeBatch(db);
                  operationsInBatch = 0;
                  toast({ title: "Migración en progreso...", description: `${updatedCount} departamentos actualizados...` });
                }
              }
            }
            if (operationsInBatch > 0) {
              await batch.commit();
            }
          }
        }
      }
      
      toast({ title: "Migración Completa", description: `Se actualizaron ${updatedCount} departamentos con éxito.` });

    } catch (error: any) {
      console.error("Error during data migration:", error);
      toast({ title: "Error en la Migración", description: error.message, variant: "destructive" });
    } finally {
      setIsMigrating(false);
    }
  };

  const handleKeyPromptSubmit = () => {
    if (keyPromptValue === GERENTE_VIEW_KEY) {
      setIsGerenteContentVisible(true);
      setIsKeyPromptOpen(false);
      setKeyPromptError(null);
      setKeyPromptValue("");
    } else {
      setKeyPromptError("Clave incorrecta. Inténtalo de nuevo.");
    }
  };


  const canManageCondominios = React.useMemo(() => {
    if (currentUserRole === 'gerente') return true;
    if (currentUserRole === 'supervisor' && privileges?.condominio?.edit) return true;
    return false;
  }, [currentUserRole, privileges]);


  const isAnyFunctionDisabled = !selectedCondominio;
  const handleNextTutorialPage = () => setCurrentTutorialPage(prev => Math.min(prev + 1, tutorialPages.length - 1));
  const handlePrevTutorialPage = () => setCurrentTutorialPage(prev => Math.max(prev - 1, 0));
  
  const userGroups = React.useMemo(() => {
    const activeUsers: RegisteredUser[] = [];
    const suspendedUsers: RegisteredUser[] = [];
    allRegisteredUsers.forEach(user => {
      if (user.role === 'rejected') {
        suspendedUsers.push(user);
      } else {
        activeUsers.push(user);
      }
    });
    return { activeUsers, suspendedUsers };
  }, [allRegisteredUsers]);

  const { activeUsers, suspendedUsers } = userGroups;

  const groupedUsers = React.useMemo(() => {
    return activeUsers.reduce((acc, user) => {
        const roleKey = user.role || 'otros';
        if (!acc[roleKey]) acc[roleKey] = [];
        acc[roleKey].push(user);
        return acc;
    }, {} as Record<UserRoleType | string, RegisteredUser[]>);
  }, [activeUsers]);

  const displayOrder: UserRoleType[] = ["gerente", "supervisor", "administrador", "agente_lecturas", "propietario"];

  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor']}>
      <div className="flex flex-col gap-6">
        {/* Header */}
        <div className="bg-secondary p-4 rounded-2xl shadow-md">
          <div className="flex items-center gap-3"><LayoutGrid className="h-7 w-7 text-primary" /><h1 className="text-2xl font-bold text-foreground">Central de Operaciones</h1></div>
          <p className="text-sm text-muted-foreground mt-1">Bienvenido, {user?.email?.split('@')[0] || 'Usuario'}. Rol: {currentUserRole}. Desde aquí puedes supervisar y gestionar los condominios.</p>
        </div>

        {/* Condominio Activo y Guía Rápida */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {isLoadingCondominio ? (
            <Card className="shadow-lg rounded-2xl p-6 text-center lg:col-span-1"><Loader2 className="mx-auto h-10 w-10 text-muted-foreground animate-pulse" /><p className="text-muted-foreground mt-2">Cargando estado del condominio...</p></Card>
          ) : selectedCondominio ? (
            <Card className="shadow-lg rounded-2xl border-2 border-primary/50 bg-primary/5 lg:col-span-1">
              <CardHeader><CardTitle className="text-xl text-primary flex items-center gap-2"><Building className="h-6 w-6" />Condominio Activo: {selectedCondominio.nombre}</CardTitle><CardDescription className="text-primary/80">{selectedCondominio.direccion}</CardDescription></CardHeader>
              {canManageCondominios && (
                <CardFooter><Link href="/condominio"><Button variant="outline" size="sm" className="rounded-lg border-primary/50 text-primary hover:bg-primary/10">Cambiar / Ver Detalles</Button></Link></CardFooter>
              )}
            </Card>
          ) : (
            <Card className="shadow-lg rounded-2xl p-6 text-center bg-amber-50 border-amber-300 lg:col-span-1">
              <AlertTriangle className="mx-auto h-10 w-10 text-amber-600" /><p className="mt-2 font-semibold text-amber-700">Ningún condominio activo seleccionado</p><p className="text-sm text-amber-600">Selecciona un condominio para activar todas las funciones.</p>
              {canManageCondominios && (
                <Link href="/condominio" className="mt-3 inline-block"><Button variant="outline" className="rounded-lg border-amber-500 text-amber-700 hover:bg-amber-100">Ir a Gestión de Condominios</Button></Link>
              )}
            </Card>
          )}
          <Card className="shadow-lg rounded-2xl lg:col-span-1">
            <CardHeader><CardTitle className="text-xl text-accent-foreground flex items-center gap-2"><BookOpenText className="h-6 w-6 text-accent" />Guía Rápida</CardTitle><CardDescription className="text-accent-foreground/80">Aprende a usar las funciones principales de CorperuOne.</CardDescription></CardHeader>
            <CardContent><p className="text-xs text-muted-foreground text-justify mb-3">Consulta el tutorial paso a paso para configurar tu condominio, registrar consumos, gestionar la facturación y personalizar la aplicación.</p></CardContent>
            <CardFooter><Button onClick={() => { setIsTutorialOpen(true); setCurrentTutorialPage(0); }} variant="outline" size="sm" className="w-full rounded-lg"><HelpCircle className="mr-2 h-4 w-4" /> Abrir Tutorial</Button></CardFooter>
          </Card>
        </div>

        <Dialog open={isTutorialOpen} onOpenChange={setIsTutorialOpen}>
            <DialogContent className="sm:max-w-3xl max-h-[90vh] flex flex-col"><DialogHeader><DialogTitle className="text-2xl">Guía Rápida: {tutorialPages[currentTutorialPage].title}</DialogTitle><DialogDescription>Página {currentTutorialPage + 1} de {tutorialPages.length}</DialogDescription></DialogHeader><div className="flex-1 min-h-0 overflow-y-auto p-4">{tutorialPages[currentTutorialPage].content}</div><DialogFooter className="pt-2 flex-col sm:flex-row sm:justify-between"><div className="flex gap-2"><Button variant="outline" onClick={handlePrevTutorialPage} disabled={currentTutorialPage === 0} className="rounded-lg"><ArrowLeft className="mr-2 h-4 w-4"/> Anterior</Button><Button onClick={handleNextTutorialPage} disabled={currentTutorialPage === tutorialPages.length - 1} className="rounded-lg">Siguiente <ArrowRight className="ml-2 h-4 w-4"/></Button></div><DialogClose asChild><Button variant="outline" className="rounded-lg mt-2 sm:mt-0">Cerrar Tutorial</Button></DialogClose></DialogFooter></DialogContent>
        </Dialog>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-1">
            <DashboardCard title="Reportes y Estadísticas" description="Visualiza informes sobre pagos, morosidad, consumos y más. (Próximamente)" icon={BarChart3} buttonText="Ver Reportes" buttonVariant="outline" disabled={true} />
            <DashboardCard title="Comunicados" description="Envía anuncios y notificaciones a los residentes del condominio. (Próximamente)" icon={Megaphone} buttonText="Gestionar Comunicados" buttonVariant="outline" disabled={true} />
        </div>
        
        {isGerente && (
          <>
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
                      </div><div className="flex gap-2 mt-2 sm:mt-0 flex-shrink-0">
                          <Button onClick={() => handleOpenApprovalDialog(admin)} size="sm" className="rounded-md text-xs py-1 h-auto" disabled={isProcessingUserAction}><UserCheck className="mr-1.5 h-3.5 w-3.5" />Aprobar</Button>
                          <Button onClick={() => handleRejectAdmin(admin.id)} size="sm" variant="outline" className="rounded-md text-xs py-1 h-auto" disabled={isProcessingUserAction}><UserX className="mr-1.5 h-3.5 w-3.5" />Rechazar</Button>
                      </div></div></Card>
                    ))}
                  </div>)}
              </CardContent>
            </Card>

            <Card className="shadow-lg w-full rounded-2xl mt-4">
                <CardHeader className="flex flex-row items-center gap-2 px-4 pt-4 pb-3">
                    <UsersRound className="h-5 w-5 text-primary" />
                    <CardTitle className="text-base font-semibold">Gestión de Usuarios Activos</CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 space-y-4">
                    {isLoadingRegisteredUsers ? ( <p className="text-xs text-muted-foreground text-center py-3">Cargando usuarios...</p>
                    ) : activeUsers.length === 0 ? ( <p className="text-xs text-muted-foreground text-center py-3">No hay usuarios activos.</p>
                    ) : ( displayOrder.map(roleKey => {
                            const usersInRole = groupedUsers[roleKey];
                            if (!usersInRole || usersInRole.length === 0) return null;
                            const RoleIcon = ROLE_ICONS[roleKey] || User;
                            return (
                                <Card key={roleKey} className="rounded-xl overflow-hidden shadow-md">
                                    <CardHeader className="bg-muted/50 p-3"><CardTitle className="text-sm font-semibold flex items-center gap-2"><RoleIcon className="h-4 w-4 text-muted-foreground" />{ROLE_DISPLAY_NAMES[roleKey] || roleKey} ({usersInRole.length})</CardTitle></CardHeader>
                                    <CardContent className="p-0"><div className="max-h-60 overflow-y-auto">
                                            {usersInRole.map(u => (
                                                <div key={u.id} className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 p-3 border-b last:border-b-0">
                                                    <div><p className="text-sm font-medium text-foreground">{u.name}</p><p className="text-xs text-muted-foreground">{u.email}</p></div>
                                                    <div className="flex flex-wrap gap-2 mt-2 sm:mt-0 flex-shrink-0 justify-start">
                                                        <Button onClick={() => handleOpenPasswordResetDialog(u)} variant="secondary" size="sm" className="rounded-md text-xs py-1 h-auto" disabled={isProcessingUserAction}><KeyIcon className="mr-1.5 h-3.5 w-3.5" />Contraseña</Button>
                                                        {isGerente && u.role === 'supervisor' && (
                                                            <Button onClick={() => handleOpenPrivilegesDialog(u)} variant="secondary" size="sm" className="rounded-md text-xs py-1 h-auto" disabled={isProcessingUserAction}><KeyIcon className="mr-1.5 h-3.5 w-3.5" />Privilegios</Button>
                                                        )}
                                                        {isGerente && user && u.id !== user.uid && EDITABLE_ROLES.includes(u.role || "") && u.role !== 'gerente' && ( 
                                                          <Button onClick={() => handleOpenEditRoleDialog(u)} variant="outline" size="sm" className="rounded-md text-xs py-1 h-auto" disabled={isProcessingUserAction}><Edit3 className="mr-1.5 h-3.5 w-3.5" /> Editar Rol</Button>
                                                        )}
                                                        {isGerente && user && u.id !== user.uid && u.role !== 'gerente' && (
                                                            <Button onClick={() => handleOpenSuspendDialog(u)} variant="outline" size="sm" className="rounded-md text-xs py-1 h-auto border-amber-500/50 text-amber-600 hover:bg-amber-100 hover:text-amber-700" disabled={isProcessingUserAction}><UserMinus className="mr-1.5 h-3.5 w-3.5" /> Suspender</Button>
                                                        )}
                                                        {isGerente && user && u.id !== user.uid && u.role !== 'gerente' && ( 
                                                            <Button onClick={() => handleOpenDeleteUserDialog(u)} variant="destructive" size="sm" className="rounded-md text-xs py-1 h-auto" disabled={isProcessingUserAction}><Trash2 className="mr-1.5 h-3.5 w-3.5" /> Eliminar</Button>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                    </div></CardContent>
                                </Card>
                            );
                        })
                    )}
                </CardContent>
            </Card>

            <Card className="shadow-lg w-full rounded-2xl mt-4">
                <CardHeader className="flex flex-row items-center gap-2 px-4 pt-4 pb-3 bg-destructive/10">
                    <UserX className="h-5 w-5 text-destructive" />
                    <CardTitle className="text-base font-semibold text-destructive-foreground">Gestión de Usuarios Suspendidos / Rechazados</CardTitle>
                </CardHeader>
                <CardContent className="px-4 py-4 space-y-2">
                    {isLoadingRegisteredUsers ? ( <p className="text-xs text-muted-foreground text-center py-3">Cargando...</p>
                    ) : suspendedUsers.length === 0 ? ( <p className="text-xs text-muted-foreground text-center py-3">No hay usuarios suspendidos o rechazados.</p>
                    ) : (
                        <div className="max-h-60 overflow-y-auto space-y-2">
                            {suspendedUsers.map(u => (
                                <div key={u.id} className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 p-3 border rounded-lg shadow-sm">
                                    <div>
                                      <p className="text-sm font-medium text-foreground">{u.name}</p>
                                      <p className="text-xs text-muted-foreground">{u.email}</p>
                                      {u.suspendedFromRole && <p className="text-xs text-muted-foreground/80">Rol anterior: <span className="font-medium text-foreground/90">{ROLE_DISPLAY_NAMES[u.suspendedFromRole] || u.suspendedFromRole}</span></p>}
                                    </div>
                                    <div className="flex flex-wrap gap-2 mt-2 sm:mt-0 flex-shrink-0 justify-start">
                                      <Button onClick={() => handleOpenPasswordResetDialog(u)} variant="secondary" size="sm" className="rounded-md text-xs py-1 h-auto" disabled={isProcessingUserAction}><KeyIcon className="mr-1.5 h-3.5 w-3.5" />Contraseña</Button>
                                      <Button onClick={() => handleOpenEditRoleDialog(u)} variant="secondary" size="sm" className="rounded-md text-xs py-1 h-auto" disabled={isProcessingUserAction}><UserCheck2 className="mr-1.5 h-3.5 w-3.5" /> Reactivar / Editar Rol</Button>
                                      <Button onClick={() => handleOpenDeleteUserDialog(u)} variant="destructive" size="sm" className="rounded-md text-xs py-1 h-auto" disabled={isProcessingUserAction}><Trash2 className="mr-1.5 h-3.5 w-3.5" /> Eliminar</Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            <Card className="shadow-lg w-full rounded-2xl mt-4">
              <CardHeader className="flex flex-row items-center gap-2 px-4 pt-4 pb-3">
                <EyeIcon className="h-5 w-5 text-primary" />
                <CardTitle className="text-base font-semibold">Acciones de Gerente</CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                {isGerenteContentVisible ? (
                  <Card className="shadow-inner w-full rounded-xl mt-2 bg-muted/30">
                    <CardHeader className="flex flex-row items-center gap-2 px-4 pt-4 pb-3"><DatabaseZap className="h-5 w-5 text-primary" /><CardTitle className="text-base font-semibold">Mantenimiento de Datos</CardTitle></CardHeader>
                    <CardContent className="px-4 pb-4">
                      <p className="text-sm text-muted-foreground mb-3">
                        Ejecuta acciones de mantenimiento para actualizar la estructura de la base de datos y asegurar un rendimiento óptimo.
                      </p>
                      <Button onClick={() => setIsMigrationDialogOpen(true)} disabled={isMigrating}>
                        {isMigrating ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <DatabaseZap className="mr-2 h-4 w-4" />}
                        {isMigrating ? "Actualizando Estructura..." : "Actualizar Estructura de Deptos."}
                      </Button>
                       <p className="text-xs text-muted-foreground mt-2">
                        Esta acción recorre los departamentos existentes y les añade los campos de ubicación (`condominioId`, `etapaId`, etc.) si no los tienen. Es seguro ejecutarlo varias veces.
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    <p className="text-sm text-muted-foreground mb-3">
                      Desbloquea para acceder a las herramientas de mantenimiento de datos.
                    </p>
                    <Button onClick={() => setIsKeyPromptOpen(true)}>
                      <KeyIcon className="mr-2 h-4 w-4" /> Desbloquear Mantenimiento
                    </Button>
                  </>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
      
      {isGerente && (
        <AlertDialog open={isKeyPromptOpen} onOpenChange={setIsKeyPromptOpen}>
          <AlertDialogPrimContent>
            <AlertDialogPrimHeader>
              <AlertDialogPrimTitle>Acceso de Gerente</AlertDialogPrimTitle>
              <AlertDialogPrimDescription>
                Ingresa la clave para desbloquear las herramientas de mantenimiento.
              </AlertDialogPrimDescription>
            </AlertDialogPrimHeader>
            <div className="py-2 space-y-2">
              <Label htmlFor="gerente-key-input">Clave de Acceso</Label>
              <Input
                id="gerente-key-input"
                type="password"
                placeholder="Ingresa la clave..."
                value={keyPromptValue}
                onChange={(e) => {
                  setKeyPromptValue(e.target.value);
                  setKeyPromptError(null);
                }}
                onKeyDown={(e) => e.key === 'Enter' && handleKeyPromptSubmit()}
              />
              {keyPromptError && <p className="text-xs text-destructive">{keyPromptError}</p>}
            </div>
            <AlertDialogPrimFooter>
              <AlertDialogCancel onClick={() => setIsKeyPromptOpen(false)}>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={handleKeyPromptSubmit}>
                Desbloquear
              </AlertDialogAction>
            </AlertDialogPrimFooter>
          </AlertDialogPrimContent>
        </AlertDialog>
      )}


      {isGerente && (
        <Dialog open={isMigrationDialogOpen} onOpenChange={setIsMigrationDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Actualizar Estructura de Datos</DialogTitle>
              <DialogDescription>
                Selecciona el alcance para la actualización de datos de los departamentos. Esta acción añadirá información de ubicación faltante a los registros existentes.
              </DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-2">
              <Label htmlFor="migration-scope-select">Seleccionar Condominio</Label>
              <Select value={migrationScope} onValueChange={setMigrationScope}>
                <SelectTrigger id="migration-scope-select">
                  <SelectValue placeholder="Seleccionar alcance..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los Condominios</SelectItem>
                  {allCondominios.map(condo => (
                    <SelectItem key={condo.id} value={condo.id!}>{condo.nombre}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isMigrating}>Cancelar</Button>
              </DialogClose>
              <Button onClick={() => handleDataMigration(migrationScope)} disabled={isMigrating || !migrationScope}>
                {isMigrating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <DatabaseZap className="mr-2 h-4 w-4"/>}
                {isMigrating ? "Migrando..." : "Iniciar Migración"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {isGerente && adminToApprove && (
        <Dialog open={isApprovalDialogOpen} onOpenChange={setIsApprovalDialogOpen}>
          <DialogContent><DialogHeader><DialogTitle>Aprobar Usuario: {adminToApprove.email}</DialogTitle><DialogDescription>Confirma el rol final para este usuario. Solicitó: <strong className="text-foreground">{ROLE_DISPLAY_NAMES[adminToApprove.requestedRole || ''] || 'No especificado'}</strong>.</DialogDescription></DialogHeader>
          <div className="py-4 space-y-2"><Label htmlFor="final-role-select-approval">Asignar Rol Final</Label>
            <Select value={selectedFinalRoleForApproval || ""} onValueChange={(value) => setSelectedFinalRoleForApproval(value as UserRoleType)}><SelectTrigger id="final-role-select-approval"><SelectValue placeholder="Rol final" /></SelectTrigger>
              <SelectContent>{['supervisor', 'administrador', 'agente_lecturas'].map(r => (<SelectItem key={r} value={r}>{ROLE_DISPLAY_NAMES[r] || r}</SelectItem>))}</SelectContent>
            </Select></div>
            <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={isProcessingUserAction}>Cancelar</Button></DialogClose><Button onClick={handleConfirmApproval} disabled={isProcessingUserAction || !selectedFinalRoleForApproval || !['supervisor', 'administrador', 'agente_lecturas'].includes(selectedFinalRoleForApproval)}>{isProcessingUserAction && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Confirmar</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {isGerente && userToManage && (
        <Dialog open={isEditRoleDialogOpen} onOpenChange={setIsEditRoleDialogOpen}>
            <DialogContent><DialogHeader><DialogTitle>Editar Rol de: {userToManage.email}</DialogTitle><DialogDescription>Selecciona el nuevo rol. Asignar un rol diferente a 'Rechazado' reactivará la cuenta.</DialogDescription></DialogHeader>
                <div className="py-4 space-y-2"><Label htmlFor="edit-role-select">Nuevo Rol</Label>
                    <Select value={selectedNewRoleForEdit || ""} onValueChange={(value) => setSelectedNewRoleForEdit(value as UserRoleType)}><SelectTrigger id="edit-role-select"><SelectValue /></SelectTrigger>
                        <SelectContent>{[...EDITABLE_ROLES].map(r => (<SelectItem key={r} value={r}>{ROLE_DISPLAY_NAMES[r] || r}</SelectItem>))}</SelectContent>
                    </Select>
                </div>
                <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={isProcessingUserAction}>Cancelar</Button></DialogClose><Button onClick={handleConfirmEditRole} disabled={isProcessingUserAction || !selectedNewRoleForEdit || (!EDITABLE_ROLES.includes(selectedNewRoleForEdit) && selectedNewRoleForEdit !== 'rejected') }>{isProcessingUserAction && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Guardar</Button></DialogFooter>
            </DialogContent>
        </Dialog>
      )}
      
      {isGerente && userToManage && (
        <Dialog open={isPrivilegesDialogOpen} onOpenChange={setIsPrivilegesDialogOpen}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader><DialogTitle>Gestionar Privilegios para Supervisor</DialogTitle><DialogDescription>Controla el acceso de <strong>{userToManage.email}</strong> a las diferentes secciones.</DialogDescription></DialogHeader>
                <div className="py-2 max-h-[60vh] overflow-y-auto space-y-3 pr-2">
                    {privilegeSections.map((section) => {
                        const privilege = currentPrivileges[section.id] || { view: false, edit: false };
                        const Icon = section.icon;
                        return (
                            <div key={section.id} className="p-3 border rounded-lg flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <Icon className="h-5 w-5 text-muted-foreground"/>
                                    <span className="text-sm font-medium">{section.label}</span>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div className="flex items-center gap-1.5"><Checkbox id={`view-${section.id}`} checked={privilege.view} onCheckedChange={(checked) => handlePrivilegeChange(section.id, 'view', !!checked)} disabled={privilege.edit} /><Label htmlFor={`view-${section.id}`} className="text-xs">Ver</Label></div>
                                    <div className="flex items-center gap-1.5"><Checkbox id={`edit-${section.id}`} checked={privilege.edit} onCheckedChange={(checked) => handlePrivilegeChange(section.id, 'edit', !!checked)} /><Label htmlFor={`edit-${section.id}`} className="text-xs">Editar</Label></div>
                                </div>
                            </div>
                        );
                    })}
                </div>
                <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={isSavingPrivileges}>Cancelar</Button></DialogClose><Button onClick={handleSavePrivileges} disabled={isSavingPrivileges}>{isSavingPrivileges ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}Aplicar Cambios</Button></DialogFooter>
            </DialogContent>
        </Dialog>
      )}

      {isGerente && userToManage && (
          <AlertDialog open={isDeleteUserDialogOpen} onOpenChange={setIsDeleteUserDialogOpen}>
            <AlertDialogPrimContent>
              <AlertDialogPrimHeader><AlertDialogPrimTitle className="flex items-center gap-2"><ShieldAlert className="h-6 w-6 text-destructive"/>Confirmar Eliminación</AlertDialogPrimTitle><AlertDialogPrimDescription>Estás a punto de eliminar a <strong className="text-foreground">{userToManage.email}</strong>. Escribe <strong className="text-foreground">eliminar</strong> para confirmar.</AlertDialogPrimDescription></AlertDialogPrimHeader>
              <div className="py-2"><Input placeholder='Escribe "eliminar"' value={deleteUserConfirmInput} onChange={(e) => setDeleteUserConfirmInput(e.target.value)} disabled={isProcessingUserAction} /></div>
              <AlertDialogPrimFooter><AlertDialogCancel disabled={isProcessingUserAction}>Cancelar</AlertDialogCancel><AlertDialogAction onClick={handleConfirmDeleteUser} disabled={deleteUserConfirmInput.toLowerCase() !== "eliminar" || isProcessingUserAction} className={buttonVariants({ variant: "destructive" })}>{isProcessingUserAction ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}Eliminar</AlertDialogAction></AlertDialogPrimFooter>
            </AlertDialogPrimContent>
          </AlertDialog>
      )}

      {isGerente && userToSuspend && (
          <AlertDialog open={isSuspendUserDialogOpen} onOpenChange={setIsSuspendUserDialogOpen}>
            <AlertDialogPrimContent>
              <AlertDialogPrimHeader><AlertDialogPrimTitle className="flex items-center gap-2"><ShieldAlert className="h-6 w-6 text-amber-500"/>Confirmar Suspensión</AlertDialogPrimTitle><AlertDialogPrimDescription>
                Estás a punto de suspender a <strong className="text-foreground">{userToSuspend.email}</strong>. El rol del usuario se cambiará a 'Rechazado' y no podrá iniciar sesión.
                Para reactivar la cuenta, deberás editar su rol manualmente. ¿Estás seguro?
              </AlertDialogPrimDescription></AlertDialogPrimHeader>
              <AlertDialogPrimFooter>
                <AlertDialogCancel disabled={isProcessingUserAction}>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={handleConfirmSuspendUser} disabled={isProcessingUserAction} className={buttonVariants({ variant: "destructive" })}>
                  {isProcessingUserAction ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserMinus className="mr-2 h-4 w-4" />}
                  Sí, Suspender Cuenta
                </AlertDialogAction>
              </AlertDialogPrimFooter>
            </AlertDialogPrimContent>
          </AlertDialog>
      )}

      {isGerente && userForPasswordReset && (
        <AlertDialog open={isPasswordResetDialogOpen} onOpenChange={setIsPasswordResetDialogOpen}>
          <AlertDialogPrimContent>
            <AlertDialogPrimHeader>
              <AlertDialogPrimTitle className="flex items-center gap-2"><KeyIcon className="h-5 w-5 text-primary"/>Confirmar Envío de Correo</AlertDialogPrimTitle>
              <AlertDialogPrimDescription>
                Se enviará un correo para restablecer la contraseña a <strong className="text-foreground">{userForPasswordReset.email}</strong>. El usuario podrá establecer una nueva contraseña a través del enlace en ese correo. ¿Deseas continuar?
              </AlertDialogPrimDescription>
            </AlertDialogPrimHeader>
            <AlertDialogPrimFooter>
              <AlertDialogCancel disabled={isProcessingUserAction}>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={handleConfirmPasswordReset} disabled={isProcessingUserAction}>
                {isProcessingUserAction && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Enviar Correo
              </AlertDialogAction>
            </AlertDialogPrimFooter>
          </AlertDialogPrimContent>
        </AlertDialog>
      )}

    </ProtectedRouteClient>
  );
}
