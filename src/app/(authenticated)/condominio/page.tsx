
"use client";

import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { useToast } from "@/hooks/use-toast";
import { useCondominio } from '@/contexts/CondominioContext';
import { db } from '@/lib/firebase';
import { collection, getDocs, doc, deleteDoc, setDoc, getDoc, query, where, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";

// Import new components
import CondominioHeader from '@/components/condominio/CondominioHeader';
import CondominioWelcomeCard from '@/components/condominio/CondominioWelcomeCard';
import CondominioList from '@/components/condominio/CondominioList';
import EditCondominioDialog from '@/components/condominio/EditCondominioDialog';
import DeleteCondominioDialog from '@/components/condominio/DeleteCondominioDialog';
import { useAuth } from "@/hooks/useAuth"; 

export interface CondominioDisplayData {
  id?: string;
  nombre: string;
  direccion: string;
  cuentaRecaudacion?: string | null; // Allow null
  cci?: string | null; // Allow null
  nombreTitularCuenta?: string | null; // Allow null
  bancoRecaudacion?: string | null; // Allow null
  numeroEtapas?: number | null;
  numeroTorres?: number | null;
  numeroUnidades?: number | null; // Allow null
  adminEmail?: string | null; // Allow null
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  porcentaje?: boolean;
  mancomunado?: boolean;
  metrajeCondominio?: number | null;
  logoReciboUrl?: string | null; 
  cobros?: 'condominio' | 'etapa' | 'torre';
}

export const NONE_BANK_VALUE = "__NONE_BANK_SELECTION_EDIT__";

export const editCondominioDialogSchema = z.object({
  nombre: z.string().min(3, { message: "El nombre debe tener al menos 3 caracteres." }).max(100, { message: "El nombre no puede exceder los 100 caracteres." }),
  direccion: z.string().min(5, { message: "La dirección debe tener al menos 5 caracteres." }).max(200, { message: "La dirección no puede exceder los 200 caracteres." }),
  
  cobros: z.enum(["condominio", "etapa", "torre"], { required_error: "Debes seleccionar el nivel de cobro bancario."}).default("condominio"),
  ingresarDetallesBancariosCondominio: z.boolean().default(false).optional(),
  
  cuentaRecaudacion: z.string().max(100, "Máximo 100 caracteres para la cuenta.").optional().or(z.literal('')),
  cci: z.string().max(100, "Máximo 100 caracteres para el CCI.").optional().or(z.literal('')),
  nombreTitularCuenta: z.string().max(100, "Máximo 100 caracteres para el titular.").optional().or(z.literal('')),
  bancoRecaudacion: z.string().max(50, "Máximo 50 caracteres para el banco.").optional().or(z.literal('')).or(z.literal(NONE_BANK_VALUE)),
  
  adminEmail: z.string().email({ message: "Email de administrador inválido." }).optional().or(z.literal('')),
  porcentaje: z.boolean().default(false).optional(),
  mancomunado: z.boolean().default(false).optional(),
  metrajeCondominio: z.string().optional().or(z.literal('')),
})
.refine(data => {
  if (data.porcentaje) {
    if (!data.metrajeCondominio || data.metrajeCondominio.trim() === "") {
      return false;
    }
    const num = parseFloat(data.metrajeCondominio);
    if (isNaN(num) || num <= 0) {
      return false;
    }
  }
  return true;
}, {
  message: "Si 'Cálculo por Porcentaje' está activo, el metraje del condominio es obligatorio y debe ser un número positivo mayor que cero.",
  path: ["metrajeCondominio"],
});


export type EditCondominioDialogFormValues = z.infer<typeof editCondominioDialogSchema>;

export interface AvailableAdmin {
  uid: string;
  email: string;
  name?: string;
}

const MANAGER_KEY = "9898"; 

export default function CondominioPage() {
  const { role } = useAuth(); 
  const isSupervisor = role === 'supervisor';

  const [condominiosList, setCondominiosList] = React.useState<CondominioDisplayData[]>([]);
  const [isLoadingCondominios, setIsLoadingCondominios] = React.useState(true);
  const { toast } = useToast();
  const { selectedCondominio, setSelectedCondominio, clearSelectedCondominio, allCondominios: contextAllCondominios, isLoadingCondominio: isContextLoading } = useCondominio();

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false);
  const [condominioToDeleteName, setCondominioToDeleteName] = React.useState<string | null>(null);
  const [deletePasswordInput, setDeletePasswordInput] = React.useState("");
  const [isDeleting, setIsDeleting] = React.useState(false);

  const [isEditDialogOpen, setIsEditDialogOpen] = React.useState(false);
  const [condominioToEdit, setCondominioToEdit] = React.useState<CondominioDisplayData | null>(null);
  const [availableAdmins, setAvailableAdmins] = React.useState<AvailableAdmin[]>([]);
  const [isLoadingAdmins, setIsLoadingAdmins] = React.useState(true);


  const editForm = useForm<EditCondominioDialogFormValues>({
    resolver: zodResolver(editCondominioDialogSchema),
    defaultValues: {
      nombre: "",
      direccion: "",
      cobros: "condominio",
      ingresarDetallesBancariosCondominio: false,
      cuentaRecaudacion: "",
      cci: "",
      nombreTitularCuenta: "",
      bancoRecaudacion: "",
      adminEmail: "",
      porcentaje: false,
      mancomunado: false,
      metrajeCondominio: "",
    },
  });

  const fetchCondominiosData = React.useCallback(async () => {
    setIsLoadingCondominios(true);
    // This now directly uses the data from the context, which is the source of truth.
    // The context handles fetching from Firestore.
    if (!isContextLoading) {
      setCondominiosList(contextAllCondominios);
      setIsLoadingCondominios(false);
    }
  }, [isContextLoading, contextAllCondominios]);

  React.useEffect(() => {
    fetchCondominiosData();
  }, [fetchCondominiosData]);


  const fetchAdminsForDialog = React.useCallback(async () => {
    setIsLoadingAdmins(true);
    try {
      const q = query(collection(db, "users"), where("role", "==", "administrador")); 
      const querySnapshot = await getDocs(q);
      const fetchedAdmins: AvailableAdmin[] = [];
      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        fetchedAdmins.push({
          uid: docSnap.id,
          email: data.email,
          name: data.name || data.email.split('@')[0],
        });
      });
      setAvailableAdmins(fetchedAdmins);
    } catch (error) {
      console.error("Error fetching admins for dialog:", error);
      toast({
        title: "Error al Cargar Administradores",
        description: "No se pudieron cargar los administradores disponibles.",
        variant: "destructive",
      });
    } finally {
      setIsLoadingAdmins(false);
    }
  }, [toast]);

  const handleOpenEditDialog = (condominio: CondominioDisplayData) => {
    if (isSupervisor) return; 
    setCondominioToEdit(condominio);
    const tieneDetallesBancarios = !!(condominio.cuentaRecaudacion || condominio.cci || condominio.nombreTitularCuenta || condominio.bancoRecaudacion);
    editForm.reset({
      nombre: condominio.nombre,
      direccion: condominio.direccion,
      cobros: condominio.cobros || "condominio", 
      ingresarDetallesBancariosCondominio: (condominio.cobros === "condominio" || !condominio.cobros) && tieneDetallesBancarios,
      cuentaRecaudacion: condominio.cuentaRecaudacion || "",
      cci: condominio.cci || "",
      nombreTitularCuenta: condominio.nombreTitularCuenta || "",
      bancoRecaudacion: condominio.bancoRecaudacion || "",
      adminEmail: condominio.adminEmail || "",
      porcentaje: condominio.porcentaje || false,
      mancomunado: condominio.mancomunado || false,
      metrajeCondominio: condominio.metrajeCondominio ? String(condominio.metrajeCondominio) : "",
    });
    fetchAdminsForDialog();
    setIsEditDialogOpen(true);
  };

  const onSubmitEditDialog = async (data: EditCondominioDialogFormValues) => {
    if (isSupervisor) {
        toast({ title: "Acción no permitida", description: "Los supervisores no pueden editar condominios.", variant: "destructive"});
        return;
    }
    if (!condominioToEdit || !condominioToEdit.id) {
      toast({ title: "Error", description: "No se ha especificado qué condominio editar.", variant: "destructive" });
      return;
    }

    const originalCondominioId = condominioToEdit.id;

    try {
      if (data.adminEmail) {
        const adminEmailQuery = query(collection(db, "condominios"), where("adminEmail", "==", data.adminEmail));
        const querySnapshot = await getDocs(adminEmailQuery);
        let emailTakenByOther = false;
        querySnapshot.forEach((docSnap) => {
          if (docSnap.id !== originalCondominioId) {
            emailTakenByOther = true;
          }
        });
        if (emailTakenByOther) {
          toast({
            title: "Administrador ya Asignado",
            description: `El email "${data.adminEmail}" ya está asignado a otro condominio.`,
            variant: "destructive",
          });
          return;
        }
      }

      const metrajeParaGuardar = data.porcentaje && data.metrajeCondominio && data.metrajeCondominio.trim() !== ""
        ? parseFloat(data.metrajeCondominio)
        : null;

      const currentLogoUrl = condominioToEdit.logoReciboUrl || null; 

      const fieldsToUpdate: Partial<CondominioDisplayData> = {
        nombre: data.nombre,
        direccion: data.direccion,
        cobros: data.cobros, 
        cuentaRecaudacion: (data.cobros === "condominio" && data.ingresarDetallesBancariosCondominio) ? (data.cuentaRecaudacion || null) : null,
        cci: (data.cobros === "condominio" && data.ingresarDetallesBancariosCondominio) ? (data.cci || null) : null,
        nombreTitularCuenta: (data.cobros === "condominio" && data.ingresarDetallesBancariosCondominio) ? (data.nombreTitularCuenta || null) : null,
        bancoRecaudacion: (data.cobros === "condominio" && data.ingresarDetallesBancariosCondominio && data.bancoRecaudacion !== NONE_BANK_VALUE) ? (data.bancoRecaudacion || null) : null,
        adminEmail: data.adminEmail || null,
        porcentaje: data.porcentaje || false,
        mancomunado: data.mancomunado || false,
        metrajeCondominio: metrajeParaGuardar,
        updatedAt: Timestamp.fromDate(new Date()),
        logoReciboUrl: currentLogoUrl,
      };
      
      Object.keys(fieldsToUpdate).forEach(keyStr => {
        const key = keyStr as keyof CondominioDisplayData;
        if (fieldsToUpdate[key] === undefined) {
          (fieldsToUpdate as any)[key] = null; 
        }
      });


      if (data.nombre !== originalCondominioId) {
        const newNameDocRef = doc(db, "condominios", data.nombre);
        const newNameDocSnap = await getDoc(newNameDocRef);
        if (newNameDocSnap.exists()) {
          toast({
            title: "Error al Renombrar",
            description: `El nuevo nombre de condominio "${data.nombre}" ya existe. Elige un nombre único.`,
            variant: "destructive",
          });
          return;
        }

        const newDocumentData: CondominioDisplayData = {
          id: data.nombre, 
          createdAt: condominioToEdit.createdAt || Timestamp.fromDate(new Date()),
          numeroEtapas: condominioToEdit.numeroEtapas ?? null,
          numeroTorres: condominioToEdit.numeroTorres ?? null,
          numeroUnidades: condominioToEdit.numeroUnidades ?? 0,
          
          nombre: fieldsToUpdate.nombre!,
          direccion: fieldsToUpdate.direccion!,
          cobros: fieldsToUpdate.cobros!,
          cuentaRecaudacion: fieldsToUpdate.cuentaRecaudacion,
          cci: fieldsToUpdate.cci,
          nombreTitularCuenta: fieldsToUpdate.nombreTitularCuenta,
          bancoRecaudacion: fieldsToUpdate.bancoRecaudacion,
          adminEmail: fieldsToUpdate.adminEmail,
          porcentaje: fieldsToUpdate.porcentaje,
          mancomunado: fieldsToUpdate.mancomunado,
          metrajeCondominio: fieldsToUpdate.metrajeCondominio,
          logoReciboUrl: fieldsToUpdate.logoReciboUrl,
          updatedAt: fieldsToUpdate.updatedAt!,
        };
        
        Object.keys(newDocumentData).forEach(keyStr => {
            const key = keyStr as keyof CondominioDisplayData;
            if ((newDocumentData as any)[key] === undefined) {
                (newDocumentData as any)[key] = null;
            }
        });
        
        await setDoc(newNameDocRef, newDocumentData);
        await deleteDoc(doc(db, "condominios", originalCondominioId));

        toast({
          title: "Condominio Actualizado y Renombrado",
          description: `El condominio ha sido renombrado a "${data.nombre}" y actualizado.`,
        });

        const updatedList = contextAllCondominios.map(c =>
          c.id === originalCondominioId ? { ...newDocumentData } : c
        );
        setCondominiosList(updatedList);
        if (selectedCondominio && selectedCondominio.id === originalCondominioId) {
          setSelectedCondominio({ ...newDocumentData });
        }

      } else { 
        const condominioDocRef = doc(db, "condominios", originalCondominioId);
        await updateDoc(condominioDocRef, fieldsToUpdate as Record<string, any>);

        toast({
          title: "Condominio Actualizado",
          description: `El condominio "${data.nombre}" ha sido actualizado exitosamente.`,
        });

         const updatedList = contextAllCondominios.map(c =>
          c.id === originalCondominioId ? { ...condominioToEdit, ...fieldsToUpdate, id: originalCondominioId } : c
        );
        setCondominiosList(updatedList);
        if (selectedCondominio && selectedCondominio.id === originalCondominioId) {
           setSelectedCondominio({ ...condominioToEdit, ...fieldsToUpdate, id: originalCondominioId } as CondominioDisplayData);
        }
      }
      setIsEditDialogOpen(false);
    } catch (error: any) {
      console.error("Error updating condominio in Firestore:", error);
      let description = "No se pudo actualizar el condominio en la base de datos.";
      if (error.message) {
        description = `Error de Firebase: ${error.message}`;
      }
      if (error.code) {
         console.error("Firebase error code:", error.code);
         description += ` (Código: ${error.code})`;
      }
      toast({
        title: "Error al Guardar en Firestore",
        description: description,
        variant: "destructive",
      });
    }
  };

  const openDeleteDialog = (nombre: string) => {
    if (isSupervisor) return; 
    setCondominioToDeleteName(nombre);
    setDeletePasswordInput("");
    setIsDeleteDialogOpen(true);
  };
  
  const handleConfirmDelete = async () => {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", description: "Los supervisores no pueden eliminar condominios.", variant: "destructive" });
      return;
    }
    if (deletePasswordInput !== MANAGER_KEY) {
      toast({ title: "Error de Autenticación", description: "Clave de gerente incorrecta.", variant: "destructive" });
      return;
    }
    if (!condominioToDeleteName) return;
  
    setIsDeleting(true);
    toast({ title: "Eliminación en Proceso...", description: `Borrando ${condominioToDeleteName} y todos sus datos. Esto puede tardar...`, variant: "default", duration: 15000 });
  
    try {
      const condominioRef = doc(db, 'condominios', condominioToDeleteName);
  
      // 1. Delete all nested documents within 'etapas'
      const etapasRef = collection(db, condominioRef.path, 'etapas');
      const etapasSnap = await getDocs(etapasRef);
  
      for (const etapaDoc of etapasSnap.docs) {
        const etapaRef = etapaDoc.ref;
        
        // Delete documents in /etapas/{etapaId}/torres/{torreId}/departamentos
        const torresRef = collection(db, etapaRef.path, 'torres');
        const torresSnap = await getDocs(torresRef);
        for (const torreDoc of torresSnap.docs) {
          const torreRef = torreDoc.ref;
          const deptosRef = collection(db, torreRef.path, 'departamentos');
          const deptosSnap = await getDocs(deptosRef);
          if (!deptosSnap.empty) {
            const deptoBatch = writeBatch(db);
            deptosSnap.forEach(deptoDoc => deptoBatch.delete(deptoDoc.ref));
            await deptoBatch.commit();
          }
          // After deleting subcollections, delete the torre document
          await deleteDoc(torreRef);
        }
  
        // Delete documents in /etapas/{etapaId}/garitas
        const garitasRef = collection(db, etapaRef.path, 'garitas');
        const garitasSnap = await getDocs(garitasRef);
        if (!garitasSnap.empty) {
            const garitaBatch = writeBatch(db);
            garitasSnap.forEach(docSnap => garitaBatch.delete(docSnap.ref));
            await garitaBatch.commit();
        }
  
        // Delete documents in /etapas/{etapaId}/areas_comunes
        const areasComunesRef = collection(db, etapaRef.path, 'areas_comunes');
        const areasComunesSnap = await getDocs(areasComunesRef);
        if (!areasComunesSnap.empty) {
            const areasComunesBatch = writeBatch(db);
            areasComunesSnap.forEach(docSnap => areasComunesBatch.delete(docSnap.ref));
            await areasComunesBatch.commit();
        }
        
        // After deleting all subcollections of etapa, delete the etapa document
        await deleteDoc(etapaRef);
      }
  
      // 2. Delete documents from other top-level subcollections
      const topLevelSubcollections = [
        'conceptos_gasto', 
        'Agua_Suministros', 
        'configuracion', 
        'alquileres_sum'
      ];
  
      for (const subcollectionName of topLevelSubcollections) {
        const subcollectionRef = collection(db, condominioRef.path, subcollectionName);
        const snapshot = await getDocs(subcollectionRef);
        if (!snapshot.empty) {
            const batch = writeBatch(db);
            snapshot.forEach(docSnap => batch.delete(docSnap.ref));
            await batch.commit();
        }
      }
  
      // 3. Finally, delete the main condominium document
      await deleteDoc(condominioRef);
  
      // 4. Update UI
      // The context will refetch, but we can update the local state for immediate feedback
      const updatedList = condominiosList.filter(c => c.id !== condominioToDeleteName);
      setCondominiosList(updatedList);
      if (selectedCondominio && selectedCondominio.id === condominioToDeleteName) {
        clearSelectedCondominio();
      }
  
      toast({
        title: "Condominio Eliminado Completamente",
        description: `El condominio "${condominioToDeleteName}" y todos sus datos asociados han sido eliminados.`,
      });
  
    } catch (error: any) {
      console.error("Error durante el borrado recursivo:", error);
      toast({ title: "Error al Eliminar Condominio", description: `Ocurrió un error: ${error.message}. Es posible que algunos datos no se hayan eliminado. Refresca y vuelve a intentarlo.`, variant: "destructive", duration: 10000 });
    } finally {
      setIsDeleting(false);
      setIsDeleteDialogOpen(false);
      setCondominioToDeleteName(null);
      setDeletePasswordInput("");
    }
  };
  
  
  const handleSelectCondominio = (condominio: CondominioDisplayData) => {
    setSelectedCondominio(condominio);
  };

  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor']}>
      <div className="flex flex-col gap-6">
        <CondominioHeader title="Gestión de Condominios (Firestore)" />
        <CondominioWelcomeCard selectedCondominio={selectedCondominio} />
        <CondominioList
          condominiosList={condominiosList}
          isLoadingCondominios={isLoadingCondominios}
          selectedCondominio={selectedCondominio}
          handleOpenEditDialog={handleOpenEditDialog}
          openDeleteDialog={openDeleteDialog}
          handleSelectCondominio={handleSelectCondominio}
          isSupervisor={isSupervisor} 
        />
      </div>

      {condominioToEdit && (
        <EditCondominioDialog
          isOpen={isEditDialogOpen}
          onOpenChange={setIsEditDialogOpen}
          condominioToEditName={condominioToEdit?.nombre}
          editForm={editForm}
          onSubmitEdit={onSubmitEditDialog}
          availableAdmins={availableAdmins}
          isLoadingAdmins={isLoadingAdmins}
          NONE_BANK_VALUE={NONE_BANK_VALUE}
        />
      )}

      <DeleteCondominioDialog
        isOpen={isDeleteDialogOpen}
        onOpenChange={setIsDeleteDialogOpen}
        condominioToDeleteName={condominioToDeleteName}
        deletePasswordInput={deletePasswordInput}
        setDeletePasswordInput={setDeletePasswordInput}
        handleConfirmDelete={handleConfirmDelete}
        isDeleting={isDeleting}
      />
    </ProtectedRouteClient>
  );
}



