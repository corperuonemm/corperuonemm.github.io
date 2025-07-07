
"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Layers, PlusCircle, Building2, Loader2, AlertTriangle, Edit, Trash2, FileUp, FileDown, Download, ShieldAlert, Landmark, Banknote, KeyRound, UserCircle as UserCircleIcon, CheckSquare, Square, Eye } from "lucide-react"; // Added CheckSquare, Square, Eye
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { db } from '@/lib/firebase';
import { doc, getDoc, collection, getDocs, query, orderBy, Timestamp, setDoc, deleteDoc, writeBatch, updateDoc } from 'firebase/firestore';
import type { CondominioDisplayData } from "@/app/(authenticated)/condominio/page";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import * as XLSX from 'xlsx';
import type { DepartamentoData as FirestoreDepartamentoData, UnidadInmobiliariaAdicional } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import type { TorreData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page";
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
import {
  Dialog,
  DialogContent,
  DialogHeader as DialogPrimHeader, 
  DialogTitle as DialogPrimTitle,   
  DialogDescription as DialogPrimDescription, 
  DialogFooter as DialogPrimFooter, 
  DialogClose,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const NONE_BANK_VALUE = "__NONE_BANK_SELECTION_ETAPA__";

const createEtapaSchema = z.object({
  identificadorEtapa: z.string().min(1, { message: "El identificador de la etapa es obligatorio." }).max(42, { message: "El identificador no puede exceder los 42 caracteres (total 50 con 'Etapa ')." }),
  ingresarDetallesBancariosEtapa: z.boolean().default(false).optional(),
  cuentaRecaudacionEtapa: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  cciEtapa: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  nombreTitularCuentaEtapa: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  bancoRecaudacionEtapa: z.string().max(50, "Máximo 50 caracteres.").optional().or(z.literal('')).or(z.literal(NONE_BANK_VALUE)),
  crearGarita: z.boolean().default(false).optional(), 
  crearAreaComun: z.boolean().default(false).optional(), 
});
type CreateEtapaFormValues = z.infer<typeof createEtapaSchema>;

const editEtapaSchema = z.object({
  ingresarDetallesBancariosEtapa: z.boolean().default(false).optional(),
  cuentaRecaudacionEtapa: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  cciEtapa: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  nombreTitularCuentaEtapa: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  bancoRecaudacionEtapa: z.string().max(50, "Máximo 50 caracteres.").optional().or(z.literal('')).or(z.literal(NONE_BANK_VALUE)),
  crearGarita: z.boolean().default(false).optional(),      
  crearAreaComun: z.boolean().default(false).optional(),   
});
type EditEtapaFormValues = z.infer<typeof editEtapaSchema>;

export interface EtapaData {
  id: string;
  nombre: string;
  createdAt?: Timestamp;
  ingresarDetallesBancariosEtapa?: boolean;
  cuentaRecaudacionEtapa?: string;
  cciEtapa?: string;
  nombreTitularCuentaEtapa?: string;
  bancoRecaudacionEtapa?: string;
  nombreGarita?: string | null; 
  nombreAreaComun?: string | null; 
}

const excelCellStyle = (
  font?: Partial<XLSX.SSFCellStyle['font']>, 
  fill?: Partial<XLSX.SSFCellStyle['fill']>,
  alignment?: Partial<XLSX.SSFCellStyle['alignment']>,
  border?: Partial<XLSX.SSFCellStyle['border']>
): XLSX.SSFCellStyle => ({
  font: { name: 'Arial', sz: 10, ...font },
  fill: { fgColor: { rgb: "FFFFFFFF" }, ...fill }, 
  alignment: { vertical: 'center', horizontal: 'left', wrapText: true, ...alignment },
  border: { 
    top: { style: 'thin', color: { auto: 1 } },
    bottom: { style: 'thin', color: { auto: 1 } },
    left: { style: 'thin', color: { auto: 1 } },
    right: { style: 'thin', color: { auto: 1 } },
    ...border
  }
});


export default function GestionarEtapasPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const { role } = useAuth();
  const isSupervisor = role === 'supervisor';

  const condominioNombre = React.useMemo(() => decodeURIComponent(params?.nombre as string || ''), [params?.nombre]);

  const [condominio, setCondominio] = React.useState<CondominioDisplayData | null>(null);
  const [isLoadingCondominio, setIsLoadingCondominio] = React.useState(true);
  const [condominioNotFound, setCondominioNotFound] = React.useState(false);
  const [etapasList, setEtapasList] = React.useState<EtapaData[]>([]);
  const [isLoadingEtapas, setIsLoadingEtapas] = React.useState(true);

  const [selectedStructureFile, setSelectedStructureFile] = React.useState<File | null>(null);
  const [isProcessingStructureUpload, setIsProcessingStructureUpload] = React.useState(false);
  const structureFileInputRef = React.useRef<HTMLInputElement>(null);
  const [isDownloadingStructure, setIsDownloadingStructure] = React.useState(false);

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false);
  const [etapaToDelete, setEtapaToDelete] = React.useState<EtapaData | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = React.useState("");
  const [isDeleting, setIsDeleting] = React.useState(false);

  const [isEditEtapaDialogOpen, setIsEditEtapaDialogOpen] = React.useState(false);
  const [etapaToEdit, setEtapaToEdit] = React.useState<EtapaData | null>(null);

  const formCreate = useForm<CreateEtapaFormValues>({
    resolver: zodResolver(createEtapaSchema),
    defaultValues: { 
        identificadorEtapa: "", 
        ingresarDetallesBancariosEtapa: false, 
        cuentaRecaudacionEtapa: "", 
        cciEtapa: "", 
        nombreTitularCuentaEtapa: "", 
        bancoRecaudacionEtapa: "",
        crearGarita: false,
        crearAreaComun: false,
    },
  });
  const watchedIngresarDetallesEtapaCreate = formCreate.watch("ingresarDetallesBancariosEtapa");
  const watchedCrearGaritaCreate = formCreate.watch("crearGarita");
  const watchedCrearAreaComunCreate = formCreate.watch("crearAreaComun");
  const watchedIdentificadorEtapaCreate = formCreate.watch("identificadorEtapa");


  const formEdit = useForm<EditEtapaFormValues>({
    resolver: zodResolver(editEtapaSchema),
    defaultValues: { 
      ingresarDetallesBancariosEtapa: false, cuentaRecaudacionEtapa: "", cciEtapa: "", nombreTitularCuentaEtapa: "", bancoRecaudacionEtapa: "",
      crearGarita: false, crearAreaComun: false,
    },
  });
  const watchedIngresarDetallesEtapaEdit = formEdit.watch("ingresarDetallesBancariosEtapa");
  const watchedCrearGaritaEdit = formEdit.watch("crearGarita");
  const watchedCrearAreaComunEdit = formEdit.watch("crearAreaComun");
  const identificadorEtapaEdit = React.useMemo(() => {
    if (!etapaToEdit) return "";
    return etapaToEdit.nombre.replace(/^Etapa\s+/i, '').trim();
  }, [etapaToEdit]);


  const fetchCondominioData = React.useCallback(async () => {
    if (!condominioNombre) {
      toast({ title: "Error", description: "Nombre del condominio no especificado en la URL.", variant: "destructive" });
      router.push("/condominio");
      setCondominioNotFound(true);
      setIsLoadingCondominio(false);
      return;
    }
    setIsLoadingCondominio(true);
    try {
      const condominioDocRef = doc(db, "condominios", condominioNombre);
      const condominioSnap = await getDoc(condominioDocRef);

      if (!condominioSnap.exists()) {
        toast({ title: "Condominio no Encontrado", description: `Condominio "${condominioNombre}" no existe.`, variant: "destructive" });
        router.push("/condominio");
        setCondominioNotFound(true);
        return;
      }
      const fetchedCondominio = { id: condominioSnap.id, ...condominioSnap.data() } as CondominioDisplayData;
      setCondominio(fetchedCondominio);
      setCondominioNotFound(false);
    } catch (error) {
      console.error("Error loading condominio data:", error);
      setCondominioNotFound(true);
      toast({ title: "Error al Cargar Datos", description: "No se pudo cargar la información del condominio.", variant: "destructive" });
      router.push("/condominio");
    } finally {
      setIsLoadingCondominio(false);
    }
  }, [condominioNombre, router, toast]);

  const fetchEtapas = React.useCallback(async () => {
    if (!condominioNombre) return;
    setIsLoadingEtapas(true);
    try {
      const etapasCollectionRef = collection(db, "condominios", condominioNombre, "etapas");
      const q = query(etapasCollectionRef, orderBy("createdAt", "asc")); 
      const querySnapshot = await getDocs(q);
      const fetchedEtapas: EtapaData[] = [];
      querySnapshot.forEach((docSnap) => {
        fetchedEtapas.push({ id: docSnap.id, ...docSnap.data() } as EtapaData);
      });
      setEtapasList(fetchedEtapas);
    } catch (error) {
      console.error("Error fetching etapas:", error);
      toast({ title: "Error al Cargar Etapas", description: "No se pudieron cargar las etapas del condominio.", variant: "destructive" });
    } finally {
      setIsLoadingEtapas(false);
    }
  }, [condominioNombre, toast]);

  React.useEffect(() => {
    fetchCondominioData();
  }, [fetchCondominioData]);

  React.useEffect(() => {
    if (condominio && !condominioNotFound) {
      fetchEtapas();
    }
  }, [condominio, condominioNotFound, fetchEtapas]);

  async function onSubmitEtapa(data: CreateEtapaFormValues) {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", description: "Los supervisores no pueden crear etapas.", variant: "destructive"});
      return;
    }
    if (!condominioNombre || !condominio) {
      toast({ title: "Error", description: "No se ha cargado la información del condominio.", variant: "destructive" });
      return;
    }

    const identificador = data.identificadorEtapa.trim();
    if (!identificador) {
        formCreate.setError("identificadorEtapa", { type: "manual", message: "El identificador de la etapa no puede estar vacío."});
        return;
    }
    const fullEtapaName = `Etapa ${identificador}`;

    try {
      const etapaDocRef = doc(db, "condominios", condominioNombre, "etapas", fullEtapaName);
      const etapaDocSnap = await getDoc(etapaDocRef);
      if (etapaDocSnap.exists()) {
        toast({ title: "Etapa Duplicada", description: `La etapa "${fullEtapaName}" ya existe en este condominio.`, variant: "destructive" });
        return;
      }

      const batch = writeBatch(db);
      
      const nombreGaritaAGuardar = (data.crearGarita && identificador) ? `Garita ${identificador}` : null;
      const nombreAreaComunAGuardar = (data.crearAreaComun && identificador) ? `Area comun ${identificador}` : null;
      
      const etapaDataToSave: Omit<EtapaData, 'id'> = {
        nombre: fullEtapaName,
        createdAt: Timestamp.fromDate(new Date()),
        ingresarDetallesBancariosEtapa: condominio.cobros === 'etapa' ? data.ingresarDetallesBancariosEtapa : false,
        cuentaRecaudacionEtapa: (condominio.cobros === 'etapa' && data.ingresarDetallesBancariosEtapa) ? (data.cuentaRecaudacionEtapa || "") : "",
        cciEtapa: (condominio.cobros === 'etapa' && data.ingresarDetallesBancariosEtapa) ? (data.cciEtapa || "") : "",
        nombreTitularCuentaEtapa: (condominio.cobros === 'etapa' && data.ingresarDetallesBancariosEtapa) ? (data.nombreTitularCuentaEtapa || "") : "",
        bancoRecaudacionEtapa: (condominio.cobros === 'etapa' && data.ingresarDetallesBancariosEtapa && data.bancoRecaudacionEtapa !== NONE_BANK_VALUE) ? (data.bancoRecaudacionEtapa || "") : "",
        nombreGarita: nombreGaritaAGuardar,
        nombreAreaComun: nombreAreaComunAGuardar,
      };
      batch.set(etapaDocRef, etapaDataToSave);

      if (nombreGaritaAGuardar) {
        const garitaDocRef = doc(db, "condominios", condominioNombre, "etapas", fullEtapaName, "garitas", nombreGaritaAGuardar);
        batch.set(garitaDocRef, { nombre: nombreGaritaAGuardar, createdAt: Timestamp.now() });
      }
      if (nombreAreaComunAGuardar) {
        const areaComunDocRef = doc(db, "condominios", condominioNombre, "etapas", fullEtapaName, "areas_comunes", nombreAreaComunAGuardar);
        batch.set(areaComunDocRef, { nombre: nombreAreaComunAGuardar, createdAt: Timestamp.now() });
      }

      await batch.commit();

      toast({ title: "Etapa Creada", description: `La etapa "${fullEtapaName}" ha sido creada.` });
      formCreate.reset({ 
        identificadorEtapa: "", 
        ingresarDetallesBancariosEtapa: false, 
        cuentaRecaudacionEtapa: "", 
        cciEtapa: "", 
        nombreTitularCuentaEtapa: "", 
        bancoRecaudacionEtapa: "",
        crearGarita: false,
        crearAreaComun: false,
      });
      fetchEtapas();
    } catch (error) {
      console.error("Error creating etapa:", error);
      toast({ title: "Error al Crear Etapa", description: "No se pudo crear la etapa.", variant: "destructive" });
    }
  }
  
  const handleOpenEditEtapaDialog = (etapa: EtapaData) => {
    if (isSupervisor || !condominio) return;
    setEtapaToEdit(etapa);
    formEdit.reset({
      ingresarDetallesBancariosEtapa: (condominio.cobros === 'etapa' && etapa.ingresarDetallesBancariosEtapa) ? etapa.ingresarDetallesBancariosEtapa : false,
      cuentaRecaudacionEtapa: etapa.cuentaRecaudacionEtapa || "",
      cciEtapa: etapa.cciEtapa || "",
      nombreTitularCuentaEtapa: etapa.nombreTitularCuentaEtapa || "",
      bancoRecaudacionEtapa: etapa.bancoRecaudacionEtapa || "",
      crearGarita: !!etapa.nombreGarita,      
      crearAreaComun: !!etapa.nombreAreaComun,
    });
    setIsEditEtapaDialogOpen(true);
  };

  async function onSubmitEditEtapa(data: EditEtapaFormValues) {
    if (isSupervisor || !etapaToEdit || !condominioNombre || !condominio) {
      toast({ title: "Error", description: "No se puede editar la etapa.", variant: "destructive" });
      return;
    }
    try {
      const batch = writeBatch(db);
      const etapaDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaToEdit.id);
      const identificadorEtapa = etapaToEdit.nombre.replace(/^Etapa\s+/i, '').trim();
      
      const newNombreGarita = (data.crearGarita && identificadorEtapa) ? `Garita ${identificadorEtapa}` : null;
      const newNombreAreaComun = (data.crearAreaComun && identificadorEtapa) ? `Area comun ${identificadorEtapa}` : null;
      
      const updateData: Partial<EtapaData> = {
        ingresarDetallesBancariosEtapa: condominio.cobros === 'etapa' ? data.ingresarDetallesBancariosEtapa : false,
        cuentaRecaudacionEtapa: (condominio.cobros === 'etapa' && data.ingresarDetallesBancariosEtapa) ? (data.cuentaRecaudacionEtapa || "") : "",
        cciEtapa: (condominio.cobros === 'etapa' && data.ingresarDetallesBancariosEtapa) ? (data.cciEtapa || "") : "",
        nombreTitularCuentaEtapa: (condominio.cobros === 'etapa' && data.ingresarDetallesBancariosEtapa) ? (data.nombreTitularCuentaEtapa || "") : "",
        bancoRecaudacionEtapa: (condominio.cobros === 'etapa' && data.ingresarDetallesBancariosEtapa && data.bancoRecaudacionEtapa !== NONE_BANK_VALUE) ? (data.bancoRecaudacionEtapa || "") : "",
        nombreGarita: newNombreGarita,
        nombreAreaComun: newNombreAreaComun,
      };
      batch.update(etapaDocRef, updateData);

      // Crear garita si se activó y no existía o el nombre cambió
      if (data.crearGarita && newNombreGarita && newNombreGarita !== etapaToEdit.nombreGarita) {
        const garitaDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaToEdit.id, "garitas", newNombreGarita);
        // Verificar si ya existe para evitar sobreescribir si el nombre es el mismo pero antes estaba null
        const garitaSnap = await getDoc(garitaDocRef);
        if (!garitaSnap.exists()){
            batch.set(garitaDocRef, { nombre: newNombreGarita, createdAt: Timestamp.now() });
        }
      } 
      // Si se desactiva, el `updateData` con `nombreGarita: null` ya quita la referencia. 
      // La eliminación del documento de la subcolección no se implementa aquí.

      // Crear área común si se activó y no existía o el nombre cambió
      if (data.crearAreaComun && newNombreAreaComun && newNombreAreaComun !== etapaToEdit.nombreAreaComun) {
        const areaComunDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaToEdit.id, "areas_comunes", newNombreAreaComun);
        const areaComunSnap = await getDoc(areaComunDocRef);
        if(!areaComunSnap.exists()){
            batch.set(areaComunDocRef, { nombre: newNombreAreaComun, createdAt: Timestamp.now() });
        }
      }
      // Similar a garita, la desactivación solo actualiza el campo en EtapaData.

      await batch.commit();

      toast({ title: "Etapa Actualizada", description: `Los detalles de la etapa "${etapaToEdit.nombre}" han sido actualizados.` });
      setIsEditEtapaDialogOpen(false);
      setEtapaToEdit(null);
      fetchEtapas();
    } catch (error) {
      console.error("Error updating etapa:", error);
      toast({ title: "Error al Actualizar Etapa", variant: "destructive" });
    }
  }


  const openDeleteDialog = (etapa: EtapaData) => {
    if (isSupervisor) return;
    setEtapaToDelete(etapa);
    setDeleteConfirmInput("");
    setIsDeleteDialogOpen(true);
  };

  const confirmDeleteEtapa = async () => {
    if (isSupervisor) {
        toast({ title: "Acción no permitida", description: "Los supervisores no pueden eliminar etapas.", variant: "destructive"});
        return;
    }
    if (!etapaToDelete || !condominioNombre || deleteConfirmInput.toLowerCase() !== "eliminar") {
      toast({
        title: "Confirmación Incorrecta",
        description: "Debes escribir 'eliminar' para confirmar.",
        variant: "destructive",
      });
      return;
    }
    setIsDeleting(true);
    try {
      // Eliminar el documento de la etapa. 
      // No se eliminan las subcolecciones (torres, garitas, areas_comunes, departamentos) recursivamente aquí.
      // Firebase Functions sería una mejor solución para borrado recursivo.
      const etapaDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaToDelete.id);
      await deleteDoc(etapaDocRef);
      toast({ title: "Documento de Etapa Eliminado", description: `El documento de la etapa "${etapaToDelete.nombre}" ha sido eliminado. Sus subcolecciones (torres, etc.) NO fueron eliminadas automáticamente.` });
      fetchEtapas();
    } catch (error: any) {
      console.error("Error deleting etapa:", error);
      toast({ title: "Error al Eliminar Etapa", description: error.message || "No se pudo eliminar el documento de la etapa.", variant: "destructive" });
    } finally {
      setIsDeleting(false);
      setIsDeleteDialogOpen(false);
      setEtapaToDelete(null);
      setDeleteConfirmInput("");
    }
  };

  const handleDownloadStructureTemplate = () => {
    setIsDownloadingStructure(true);
    const headerStyle = excelCellStyle({ bold: true, color: { rgb: "FFFFFFFF" } }, { fgColor: { rgb: "FF4F4F4F" } }); 
    const dataCellStyle = excelCellStyle();

    const ws_data = [
      ["Etapa (Identificador)", "Torre (Identificador)", "N° Departamento", "Propietario (Titular)", "Inquilino (Opcional)", "Correo Electrónico", "Celular", "Tipo Unidad 1", "Número Unidad 1", "m² Unidad 1", "Tipo Unidad 2", "Número Unidad 2", "m² Unidad 2", "Tipo Unidad 3", "Número Unidad 3", "m² Unidad 3", "Tiene Deuda Anterior (SI/NO)", "Monto Deuda (S/.)", "Periodo Deuda (YYYY-MM)", "Vencimiento Deuda (YYYY-MM-DD)", "Inicio Mora Deuda (YYYY-MM-DD)"],
      ["1", "A", "101", "Juan Pérez", "Ana López", "juan.perez@email.com", "987654321", "departamento", "101", "75.5", "estacionamiento", "E-01", "12.5", "deposito", "D-01", "4.0", "SI", 150.50, "2024-05", "2024-06-15", "2024-06-16"],
      ["1", "A", "102", "Maria Rodriguez", "", "maria.r@email.com", "912345678", "departamento", "102", "80.0", "", "", "", "", "", "", "NO", "", "", "", ""],
      ["1", "B", "101", "Carlos Sánchez", "Luisa Torres", "carlos.s@email.com", "998877665", "departamento", "101", "70.25", "estacionamiento", "E-15", "13.0", "", "", "", "", "", "", "", ""],
      ["2", "Alfa", "A1", "Sofia Castro", "", "sofia.c@email.com", "965432109", "departamento", "A1", "90.0", "deposito", "DP-A1", "5.5", "", "", "", "", "", "", "", ""],
    ];

    const ws = XLSX.utils.aoa_to_sheet(ws_data);

    const headerRange = XLSX.utils.decode_range(ws['!ref'] || 'A1'); 
    for (let C = headerRange.s.c; C <= headerRange.e.c; ++C) {
        const cell_address = XLSX.utils.encode_cell({r: 0, c: C});
        if(!ws[cell_address]) continue;
        ws[cell_address].s = headerStyle;
    }
    for (let R = 1; R < ws_data.length; ++R) {
        for (let C = headerRange.s.c; C <= headerRange.e.c; ++C) {
            const cell_address = XLSX.utils.encode_cell({r: R, c: C});
            if(!ws[cell_address]) continue;
            ws[cell_address].s = dataCellStyle;
        }
    }
    
    ws['!cols'] = [
      { wch: 20 }, { wch: 20 }, { wch: 15 }, { wch: 25 }, { wch: 25 }, { wch: 30 }, { wch: 15 },
      { wch: 18 }, { wch: 18 }, { wch: 10 }, 
      { wch: 18 }, { wch: 18 }, { wch: 10 }, 
      { wch: 18 }, { wch: 18 }, { wch: 10 },
      { wch: 28 }, // Tiene Deuda
      { wch: 18 }, // Monto Deuda
      { wch: 22 }, // Periodo Deuda
      { wch: 30 }, // Vencimiento Deuda
      { wch: 30 }  // Inicio Mora Deuda
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "EstructuraCondominio");
    const fileName = `Plantilla_Estructura_${condominio ? condominio.nombre.replace(/\s+/g, '_') : 'Condominio'}.xlsx`;
    XLSX.writeFile(wb, fileName);
    toast({ title: "Plantilla Descargada", description: `Se ha descargado "${fileName}".` });
    setIsDownloadingStructure(false);
  };

  const handleStructureFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      setSelectedStructureFile(event.target.files[0]);
      toast({ title: "Archivo Seleccionado", description: event.target.files[0].name });
    } else {
      setSelectedStructureFile(null);
    }
  };

  const handleProcessStructureUpload = async () => {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", description: "Los supervisores no pueden realizar cargas masivas.", variant: "destructive"});
      return;
    }
    if (!selectedStructureFile) {
      toast({ title: "Error", description: "No se ha seleccionado ningún archivo.", variant: "destructive" });
      return;
    }
    if (!condominioNombre) {
      toast({ title: "Error", description: "No se ha cargado la información del condominio.", variant: "destructive" });
      return;
    }

    setIsProcessingStructureUpload(true);
    toast({ title: "Procesando Archivo...", description: "Por favor espera." });

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const data = event.target?.result;
        if (!data) throw new Error("No se pudo leer el archivo.");
        
        const workbook = XLSX.read(data, { type: "array" });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" });

        if (jsonData.length < 1) throw new Error("El archivo no contiene encabezados.");
        
        const headers = (jsonData[0] as string[]).map(h => h.trim().toLowerCase());
        const expectedHeaders = ["etapa (identificador)", "torre (identificador)", "n° departamento", "propietario (titular)", "inquilino (opcional)", "correo electrónico", "celular", "tipo unidad 1", "número unidad 1", "m² unidad 1", "tipo unidad 2", "número unidad 2", "m² unidad 2", "tipo unidad 3", "número unidad 3", "m² unidad 3", "tiene deuda anterior (si/no)", "monto deuda (s/.)", "periodo deuda (yyyy-mm)", "vencimiento deuda (yyyy-mm-dd)", "inicio mora deuda (yyyy-mm-dd)"];
        
        const missingHeaders = expectedHeaders.filter(eh => !headers.includes(eh));
        if (missingHeaders.length > 0) {
           throw new Error(`Faltan encabezados o no coinciden (ignora mayúsculas/minúsculas): ${missingHeaders.join(", ")}. Revisa la plantilla descargada.`);
        }

        const rows = jsonData.slice(1).filter(row => (row as any[]).some(cell => cell !== null && cell !== undefined && cell !== ""));
        if (rows.length === 0) throw new Error("El archivo no contiene filas de datos después de los encabezados.");

        console.log("Datos del Excel para carga masiva:", rows);
        
        toast({
          title: "Procesamiento Preliminar Completo",
          description: `Se ${rows.length === 1 ? 'extrajo 1 fila' : `extrajeron ${rows.length} filas`} del Excel. IMPORTANTE: La creación de estructura en la base de datos desde el Excel aún no está implementada. Use la creación manual.`,
          variant: "default",
          duration: 15000
        });

        setSelectedStructureFile(null); 
        if (structureFileInputRef.current) structureFileInputRef.current.value = "";

      } catch (parseError: any) {
        console.error("Error parsing or processing Excel file:", parseError);
        toast({ title: "Error al Procesar Archivo", description: `Hubo un problema: ${parseError.message}`, variant: "destructive", duration: 10000 });
      } finally {
        setIsProcessingStructureUpload(false);
      }
    };
    reader.onerror = () => {
      toast({ title: "Error", description: "No se pudo leer el archivo seleccionado.", variant: "destructive" });
      setIsProcessingStructureUpload(false);
    };
    reader.readAsArrayBuffer(selectedStructureFile);
  };

  
  const previewEtapaText = watchedIdentificadorEtapaCreate ? `Etapa ${watchedIdentificadorEtapaCreate}` : 'Etapa ...';
  const showPreviewsCreate = !!watchedIdentificadorEtapaCreate.trim();

  const showPreviewsEdit = !!identificadorEtapaEdit.trim();


  if (isLoadingCondominio) {
    return (
      <div className="flex h-full flex-grow flex-col items-center justify-center bg-background">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando datos del condominio...</p>
      </div>
    );
  }

  if (condominioNotFound || !condominio) {
    return (
      <div className="flex h-full flex-grow flex-col items-center justify-center bg-background text-center">
        <AlertTriangle className="h-16 w-16 text-destructive mb-4" />
        <h2 className="text-2xl font-semibold mb-2">Condominio no Encontrado</h2>
        <p className="text-muted-foreground mb-6">
          No se pudo cargar la información del condominio especificado.
        </p>
        <Link href="/condominio" passHref>
          <Button variant="outline"><ArrowLeft className="mr-2 h-4 w-4" /> Volver a Condominios</Button>
        </Link>
      </div>
    );
  }

  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor']}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="bg-secondary p-3 rounded-lg shadow-md flex-grow w-full">
            <div className="flex items-center gap-2"><Layers className="h-7 text-primary" /> <h1 className="text-2xl font-bold">Gestionar Etapas: {condominio.nombre}</h1></div>
          </div>
          <Link href="/condominio" className="w-full sm:w-auto"><Button variant="outline" className="w-full" disabled={isDeleting}><ArrowLeft className="mr-2 h-4 w-4" /> Volver</Button></Link>
        </div>

        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle>Añadir Nueva Etapa Manualmente</CardTitle>
            <CardDescription>Ingresa el identificador para una nueva etapa en {condominio.nombre}. El nombre final será "Etapa [identificador]".
              {condominio.cobros === 'etapa' && (<span className="block mt-1 text-primary font-medium">Este condominio tiene cobros por etapa. Puedes añadir detalles bancarios aquí.</span>)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <fieldset disabled={isSupervisor}>
              <Form {...formCreate}>
                <form onSubmit={formCreate.handleSubmit(onSubmitEtapa)} className="space-y-4">
                  <div className="flex flex-col sm:flex-row gap-4 items-end">
                    <FormField control={formCreate.control} name="identificadorEtapa" render={({ field }) => (
                      <FormItem className="flex-grow w-full">
                        <FormLabel htmlFor="identificadorEtapa" className="sr-only">Identificador Etapa</FormLabel>
                        <div className="flex items-stretch gap-0 border rounded-md focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-background focus-within:border-primary">
                            <span className="px-3 py-2 bg-muted border-r border-input text-sm text-muted-foreground whitespace-nowrap flex items-center">Etapa&nbsp;</span>
                            <FormControl><Input id="identificadorEtapa" placeholder="Ej: 1, Alpha, Principal" {...field} className="rounded-none h-full border-0 shadow-none focus-visible:ring-0"/></FormControl>
                            <span className="px-3 py-2 bg-muted border-l border-input text-sm text-foreground whitespace-nowrap flex items-center min-w-[120px] justify-center">{previewEtapaText}</span>
                        </div>
                        <FormMessage />
                      </FormItem>)} />
                    <Button type="submit" disabled={isSupervisor || formCreate.formState.isSubmitting || isDeleting} className="w-full sm:w-auto mt-4 sm:mt-0">{formCreate.formState.isSubmitting ? <Loader2 className="animate-spin mr-2"/> : <PlusCircle className="mr-2"/>}Añadir Etapa</Button>
                  </div>
                  {/* Detalles Bancarios */}
                  {condominio.cobros === 'etapa' && (
                    <div className="space-y-4 pt-4 border-t mt-4">
                      <FormField control={formCreate.control} name="ingresarDetallesBancariosEtapa" render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm bg-muted/30">
                          <div className="space-y-0.5"><FormLabel>Ingresar Detalles Bancarios para esta Etapa</FormLabel><FormDescription className="text-xs">Activa para añadir cuenta, CCI, etc., específicos para esta etapa.</FormDescription></div>
                          <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} disabled={isSupervisor || isDeleting}/></FormControl>
                        </FormItem>)} />
                      {watchedIngresarDetallesEtapaCreate && (
                        <>
                          <FormField control={formCreate.control} name="cuentaRecaudacionEtapa" render={({ field }) => (<FormItem><FormLabel>Cta. Recaudación Etapa</FormLabel><FormControl><div className="relative"><Landmark className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: 002-123-ETAPA" {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={formCreate.control} name="cciEtapa" render={({ field }) => (<FormItem><FormLabel>CCI Etapa</FormLabel><FormControl><div className="relative"><KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: 002123ETAPA..." {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={formCreate.control} name="nombreTitularCuentaEtapa" render={({ field }) => (<FormItem><FormLabel>Titular Cta. Etapa</FormLabel><FormControl><div className="relative"><UserCircleIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: Etapa Las Flores SAC" {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={formCreate.control} name="bancoRecaudacionEtapa" render={({ field }) => (<FormItem><FormLabel>Banco Recaudación Etapa</FormLabel><div className="relative"><Banknote className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><FormControl><Select onValueChange={field.onChange} value={field.value || ""} defaultValue={field.value || ""} disabled={isSupervisor || isDeleting}><SelectTrigger className="pl-10"><SelectValue placeholder="Seleccionar banco"/></SelectTrigger><SelectContent><SelectItem value="BCP">BCP</SelectItem><SelectItem value="BBVA">BBVA</SelectItem><SelectItem value="Interbank">Interbank</SelectItem><SelectItem value="MiBanco">MiBanco</SelectItem><SelectItem value="Scotiabank">Scotiabank</SelectItem><SelectItem value="Banco de la Nacion">Banco de la Nación</SelectItem><SelectItem value={NONE_BANK_VALUE}>Ninguno/Otro</SelectItem></SelectContent></Select></FormControl></div><FormMessage /></FormItem>)} />
                        </>
                      )}
                    </div>
                  )}
                  {/* Garita y Área Común */}
                  <div className="pt-4 border-t mt-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField control={formCreate.control} name="crearGarita" render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm bg-muted/30">
                          <div className="space-y-0.5"><FormLabel>Crear Garita por Defecto</FormLabel><FormDescription className="text-xs">Crea una garita estándar para esta etapa.</FormDescription></div>
                          <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} disabled={isSupervisor || isDeleting}/></FormControl>
                        </FormItem>)} />
                      <FormField control={formCreate.control} name="crearAreaComun" render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm bg-muted/30">
                          <div className="space-y-0.5"><FormLabel>Crear Área Común por Defecto</FormLabel><FormDescription className="text-xs">Crea un área común estándar para esta etapa.</FormDescription></div>
                          <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} disabled={isSupervisor || isDeleting}/></FormControl>
                        </FormItem>)} />
                    </div>
                  </div>
                  
                  {/* Previsualizaciones */}
                  {showPreviewsCreate && (
                    <div className="mt-6 p-4 border rounded-lg bg-background shadow">
                      <h4 className="text-md font-semibold mb-3 text-center text-primary flex items-center justify-center gap-2"><Eye className="h-5 w-5"/> Previsualización de Creación</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {watchedIngresarDetallesEtapaCreate && condominio.cobros === 'etapa' && (
                          <div className="p-3 border rounded-md bg-blue-50 dark:bg-blue-900/30 border-blue-300 dark:border-blue-700 text-center">
                            <p className="text-sm font-medium text-blue-700 dark:text-blue-300">Detalles Bancarios para</p>
                            <p className="text-lg font-bold text-blue-800 dark:text-blue-200">Etapa {watchedIdentificadorEtapaCreate}</p>
                          </div>
                        )}
                        {watchedCrearGaritaCreate && (
                           <div className="p-3 border rounded-md bg-green-50 dark:bg-green-900/30 border-green-300 dark:border-green-700 text-center">
                            <p className="text-sm font-medium text-green-700 dark:text-green-300">Se creará doc. para:</p>
                            <p className="text-lg font-bold text-green-800 dark:text-green-200">Garita {watchedIdentificadorEtapaCreate}</p>
                          </div>
                        )}
                        {watchedCrearAreaComunCreate && (
                           <div className="p-3 border rounded-md bg-purple-50 dark:bg-purple-900/30 border-purple-300 dark:border-purple-700 text-center">
                            <p className="text-sm font-medium text-purple-700 dark:text-purple-300">Se creará doc. para:</p>
                            <p className="text-lg font-bold text-purple-800 dark:text-purple-200">Area comun {watchedIdentificadorEtapaCreate}</p>
                          </div>
                        )}
                      </div>
                      {!(watchedIngresarDetallesEtapaCreate && condominio.cobros === 'etapa') && !watchedCrearGaritaCreate && !watchedCrearAreaComunCreate && (
                          <p className="text-xs text-muted-foreground text-center mt-2">Activa las opciones para ver previsualizaciones.</p>
                      )}
                    </div>
                  )}
                </form>
              </Form>
            </fieldset>
            {isSupervisor && (<p className="text-xs text-destructive mt-2">Los supervisores no pueden añadir etapas.</p>)}
          </CardContent>
        </Card>

        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FileUp/>Carga Masiva de Estructura (Etapas, Torres, Deptos)</CardTitle>
            <CardDescription>
              Sube un archivo Excel (.xlsx, .xls) con la estructura completa del condominio {condominio.nombre}. 
              Esto incluye etapas, torres y departamentos con sus unidades. La plantilla incluye ejemplos.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <fieldset disabled={isSupervisor}>
              <div className="flex flex-col sm:flex-row gap-4 items-center">
                  <Button variant="outline" className="w-full sm:w-auto" onClick={handleDownloadStructureTemplate} disabled={isSupervisor || isDownloadingStructure || isProcessingStructureUpload || isDeleting}>
                      {isDownloadingStructure ? <Loader2 className="animate-spin mr-2"/> : <FileDown className="mr-2"/>} Descargar Plantilla (Estructura Completa)
                  </Button>
                  <div className="w-full sm:flex-1">
                      <Label htmlFor="excel-file-structure" className="sr-only">Seleccionar archivo Excel con estructura</Label>
                      <Input 
                        id="excel-file-structure" 
                        ref={structureFileInputRef}
                        type="file" 
                        accept=".xlsx, .xls" 
                        onChange={handleStructureFileChange}
                        disabled={isSupervisor || isProcessingStructureUpload || isDeleting}
                      />
                  </div>
              </div>
              <Button onClick={handleProcessStructureUpload} disabled={isSupervisor || isProcessingStructureUpload || !selectedStructureFile || isDeleting} className="w-full mt-4">
                  {isProcessingStructureUpload ? <Loader2 className="animate-spin mr-2"/> : <FileUp className="mr-2"/>}
                  {isProcessingStructureUpload ? "Procesando Archivo..." : "Subir y Procesar Estructura"}
              </Button>
            </fieldset>
            {isSupervisor && (<p className="text-xs text-destructive mt-2 text-center">Los supervisores no pueden realizar cargas masivas.</p>)}
            <p className="text-xs text-muted-foreground text-center whitespace-normal">
              IMPORTANTE: La creación de estructura en la base de datos desde el Excel aún no está implementada. Use la creación manual.
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-lg mt-6">
          <CardHeader className="flex-grow">
            <CardTitle>Etapas Existentes en {condominio.nombre}</CardTitle>
            <CardDescription>
                Listado de etapas creadas para el condominio. Desde aquí puedes gestionar las torres de cada etapa.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoadingEtapas ? (<div className="flex justify-center items-center py-8"><Loader2 className="animate-spin h-8 w-8"/></div>)
            : etapasList.length === 0 ? (<p className="text-center text-muted-foreground py-4">No hay etapas creadas. Usa el formulario de arriba para añadir una manualmente o espera la implementación de la carga masiva.</p>)
            : (<div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {etapasList.map((etapa) => (
                  <Card key={etapa.id} className="shadow-md flex flex-col">
                    <CardHeader className="flex-grow">
                      <CardTitle className="flex items-center gap-2"><Layers className="h-5 text-primary"/>{etapa.nombre}</CardTitle>
                      {condominio.cobros === 'etapa' && etapa.ingresarDetallesBancariosEtapa && (
                        <CardDescription className="text-xs text-green-600 flex items-center gap-1 mt-1">
                          <Landmark className="h-3 w-3"/>Detalles bancarios definidos.
                        </CardDescription>
                      )}
                      {etapa.nombreGarita && (
                        <CardDescription className="text-xs text-blue-600 flex items-center gap-1 mt-1">
                          <CheckSquare className="h-3 w-3"/>{etapa.nombreGarita}
                        </CardDescription>
                      )}
                       {etapa.nombreAreaComun && (
                        <CardDescription className="text-xs text-purple-600 flex items-center gap-1 mt-1">
                          <CheckSquare className="h-3 w-3"/>{etapa.nombreAreaComun} 
                        </CardDescription>
                      )}
                    </CardHeader>
                    <CardFooter className="flex flex-col gap-2 pt-4 mt-auto">
                      <Link href={`/condominio/${encodeURIComponent(condominioNombre)}/etapas/${encodeURIComponent(etapa.id)}/torres`} className="w-full">
                        <Button variant="outline" size="sm" className="w-full text-xs" disabled={isDeleting}>
                            <Building2 className="mr-2 h-4 w-4"/>Gestionar Torres
                        </Button>
                      </Link>
                      <Button variant="secondary" size="sm" className="w-full text-xs" onClick={() => handleOpenEditEtapaDialog(etapa)} disabled={isSupervisor || isDeleting}>
                        <Edit className="mr-1.5 h-3.5 w-3.5"/>Editar
                      </Button>
                      <Button variant="destructive" size="sm" className="w-full text-xs" onClick={() => openDeleteDialog(etapa)} disabled={isSupervisor || isDeleting}>
                        <Trash2 className="mr-1.5 h-3.5 w-3.5"/>Eliminar
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>)}
          </CardContent>
        </Card>
      </div>

      {etapaToEdit && (
        <Dialog open={isEditEtapaDialogOpen} onOpenChange={setIsEditEtapaDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogPrimHeader>
              <DialogPrimTitle>Editar Etapa: {etapaToEdit.nombre}</DialogPrimTitle>
              <DialogPrimDescription>Modifica los detalles de la etapa. El nombre/identificador no se puede cambiar aquí.</DialogPrimDescription>
            </DialogPrimHeader>
            <Form {...formEdit}>
              <form onSubmit={formEdit.handleSubmit(onSubmitEditEtapa)} className="space-y-4 py-4">
                {condominio.cobros === 'etapa' ? (
                  <>
                    <FormField
                      control={formEdit.control}
                      name="ingresarDetallesBancariosEtapa"
                      render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                          <div className="space-y-0.5">
                            <FormLabel>Ingresar/Editar Detalles Bancarios</FormLabel>
                            <FormDescription className="text-xs">Activa para modificar cuenta, CCI, etc.</FormDescription>
                          </div>
                          <FormControl><Switch checked={field.value} onCheckedChange={field.onChange}/></FormControl>
                        </FormItem>
                      )}
                    />
                    {watchedIngresarDetallesEtapaEdit && (
                      <div className="space-y-3 pl-2 border-l-2 ml-1">
                        <FormField control={formEdit.control} name="cuentaRecaudacionEtapa" render={({ field }) => (<FormItem><FormLabel>Cta. Recaudación Etapa</FormLabel><FormControl><div className="relative"><Landmark className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: 002-123-ETAPA" {...field} className="pl-10"/></div></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={formEdit.control} name="cciEtapa" render={({ field }) => (<FormItem><FormLabel>CCI Etapa</FormLabel><FormControl><div className="relative"><KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: 002123ETAPA..." {...field} className="pl-10"/></div></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={formEdit.control} name="nombreTitularCuentaEtapa" render={({ field }) => (<FormItem><FormLabel>Titular Cta. Etapa</FormLabel><FormControl><div className="relative"><UserCircleIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: Etapa Las Flores SAC" {...field} className="pl-10"/></div></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={formEdit.control} name="bancoRecaudacionEtapa" render={({ field }) => (<FormItem><FormLabel>Banco Recaudación Etapa</FormLabel><div className="relative"><Banknote className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><FormControl><Select onValueChange={field.onChange} value={field.value || ""} defaultValue={field.value || ""}><SelectTrigger className="pl-10"><SelectValue placeholder="Seleccionar banco"/></SelectTrigger><SelectContent><SelectItem value="BCP">BCP</SelectItem><SelectItem value="BBVA">BBVA</SelectItem><SelectItem value="Interbank">Interbank</SelectItem><SelectItem value="MiBanco">MiBanco</SelectItem><SelectItem value="Scotiabank">Scotiabank</SelectItem><SelectItem value="Banco de la Nacion">Banco de la Nación</SelectItem><SelectItem value={NONE_BANK_VALUE}>Ninguno/Otro</SelectItem></SelectContent></Select></FormControl></div><FormMessage /></FormItem>)} />
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">El condominio no está configurado para cobros a nivel de etapa. No se pueden editar detalles bancarios para esta etapa aquí.</p>
                )}
                <div className="pt-4 border-t mt-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField control={formEdit.control} name="crearGarita" render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm bg-muted/30">
                          <div className="space-y-0.5"><FormLabel>Gestionar Garita por Defecto</FormLabel><FormDescription className="text-xs">Activar para crear/mantener. Desactivar para quitar referencia (no borra doc.).</FormDescription></div>
                          <FormControl><Switch checked={field.value} onCheckedChange={field.onChange}/></FormControl>
                        </FormItem>)} />
                      <FormField control={formEdit.control} name="crearAreaComun" render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm bg-muted/30">
                          <div className="space-y-0.5"><FormLabel>Gestionar Área Común por Defecto</FormLabel><FormDescription className="text-xs">Activar para crear/mantener. Desactivar para quitar referencia (no borra doc.).</FormDescription></div>
                          <FormControl><Switch checked={field.value} onCheckedChange={field.onChange}/></FormControl>
                        </FormItem>)} />
                    </div>
                  </div>
                  {showPreviewsEdit && (
                    <div className="mt-6 p-4 border rounded-lg bg-background shadow">
                      <h4 className="text-md font-semibold mb-3 text-center text-primary flex items-center justify-center gap-2"><Eye className="h-5 w-5"/> Previsualización de Cambios</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {watchedIngresarDetallesEtapaEdit && condominio.cobros === 'etapa' && (
                          <div className="p-3 border rounded-md bg-blue-50 dark:bg-blue-900/30 border-blue-300 dark:border-blue-700 text-center">
                            <p className="text-sm font-medium text-blue-700 dark:text-blue-300">Detalles Bancarios para</p>
                            <p className="text-lg font-bold text-blue-800 dark:text-blue-200">Etapa {identificadorEtapaEdit}</p>
                          </div>
                        )}
                        {watchedCrearGaritaEdit && (
                           <div className="p-3 border rounded-md bg-green-50 dark:bg-green-900/30 border-green-300 dark:border-green-700 text-center">
                            <p className="text-sm font-medium text-green-700 dark:text-green-300">Se creará/mantendrá doc. para:</p>
                            <p className="text-lg font-bold text-green-800 dark:text-green-200">Garita {identificadorEtapaEdit}</p>
                          </div>
                        )}
                        {watchedCrearAreaComunEdit && (
                           <div className="p-3 border rounded-md bg-purple-50 dark:bg-purple-900/30 border-purple-300 dark:border-purple-700 text-center">
                            <p className="text-sm font-medium text-purple-700 dark:text-purple-300">Se creará/mantendrá doc. para:</p>
                            <p className="text-lg font-bold text-purple-800 dark:text-purple-200">Area comun {identificadorEtapaEdit}</p>
                          </div>
                        )}
                      </div>
                       {!watchedCrearGaritaEdit && !watchedCrearAreaComunEdit && !(watchedIngresarDetallesEtapaEdit && condominio.cobros === 'etapa') && (
                          <p className="text-xs text-muted-foreground text-center mt-2">Activa las opciones para ver previsualizaciones.</p>
                      )}
                    </div>
                  )}
                <DialogPrimFooter className="pt-4">
                  <DialogClose asChild><Button type="button" variant="outline">Cancelar</Button></DialogClose>
                  <Button type="submit" disabled={formEdit.formState.isSubmitting || (condominio.cobros !== 'etapa' && watchedIngresarDetallesEtapaEdit) }>
                    {formEdit.formState.isSubmitting ? <Loader2 className="animate-spin mr-2"/> : null} Guardar Cambios
                  </Button>
                </DialogPrimFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      )}

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogPrimContent>
          <AlertDialogPrimHeader>
            <AlertDialogPrimTitle className="flex items-center gap-2"><ShieldAlert/>Confirmar Eliminación</AlertDialogPrimTitle>
            <AlertDialogPrimDescription>
              Estás a punto de eliminar el documento principal de la etapa <strong className="text-foreground">{etapaToDelete?.nombre}</strong>. Esta acción es irreversible y <strong className="text-destructive">NO eliminará automáticamente sus subcolecciones</strong> (torres, departamentos, garitas, áreas comunes).
              Escribe <strong className="text-foreground">eliminar</strong> para confirmar.
            </AlertDialogPrimDescription>
          </AlertDialogPrimHeader>
          <div className="py-2">
            <Label htmlFor="delete-confirm-input" className="sr-only">Confirmar</Label>
            <Input
              id="delete-confirm-input"
              placeholder="Escribe 'eliminar' aquí"
              value={deleteConfirmInput}
              onChange={(e) => setDeleteConfirmInput(e.target.value)}
              disabled={isDeleting}
              className="border-destructive focus:ring-destructive/50"
            />
          </div>
          <AlertDialogPrimFooter>
            <AlertDialogCancel onClick={() => setIsDeleteDialogOpen(false)} disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteEtapa}
              disabled={deleteConfirmInput.toLowerCase() !== "eliminar" || isDeleting}
              className={buttonVariants({ variant: "destructive" })}
            >
              {isDeleting ? <Loader2 className="mr-2"/> : <Trash2 className="mr-2"/>}Eliminar Documento de Etapa
            </AlertDialogAction>
          </AlertDialogPrimFooter>
        </AlertDialogPrimContent>
      </AlertDialog>
    </ProtectedRouteClient>
  );
}
