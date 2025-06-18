
"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Layers, PlusCircle, Building2, Loader2, AlertTriangle, Edit, Trash2, FileUp, FileDown, Download, ShieldAlert, Landmark, Banknote, KeyRound, UserCircle as UserCircleIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { db } from '@/lib/firebase';
import { doc, getDoc, collection, addDoc, getDocs, query, orderBy, Timestamp, setDoc, deleteDoc, writeBatch, updateDoc } from 'firebase/firestore';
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
  DialogHeader as DialogPrimHeader, // Use DialogPrimHeader for Dialog
  DialogTitle as DialogPrimTitle,   // Use DialogPrimTitle for Dialog
  DialogDescription as DialogPrimDescription, // Use DialogPrimDescription for Dialog
  DialogFooter as DialogPrimFooter, // Use DialogPrimFooter for Dialog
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
});
type CreateEtapaFormValues = z.infer<typeof createEtapaSchema>;

const editEtapaSchema = z.object({
  // El nombre de la etapa (ID) no se edita aquí
  ingresarDetallesBancariosEtapa: z.boolean().default(false).optional(),
  cuentaRecaudacionEtapa: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  cciEtapa: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  nombreTitularCuentaEtapa: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  bancoRecaudacionEtapa: z.string().max(50, "Máximo 50 caracteres.").optional().or(z.literal('')).or(z.literal(NONE_BANK_VALUE)),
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
}

// Helper function to create a style object for Excel cells
const excelCellStyle = (
  font?: Partial<XLSX.SSFCellStyle['font']>, 
  fill?: Partial<XLSX.SSFCellStyle['fill']>,
  alignment?: Partial<XLSX.SSFCellStyle['alignment']>,
  border?: Partial<XLSX.SSFCellStyle['border']>
): XLSX.SSFCellStyle => ({
  font: { name: 'Arial', sz: 10, ...font },
  fill: { fgColor: { rgb: "FFFFFFFF" }, ...fill }, // Default white fill
  alignment: { vertical: 'center', horizontal: 'left', wrapText: true, ...alignment },
  border: { // Default thin border for all sides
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
    defaultValues: { identificadorEtapa: "", ingresarDetallesBancariosEtapa: false, cuentaRecaudacionEtapa: "", cciEtapa: "", nombreTitularCuentaEtapa: "", bancoRecaudacionEtapa: "" },
  });
  const watchedIngresarDetallesEtapaCreate = formCreate.watch("ingresarDetallesBancariosEtapa");

  const formEdit = useForm<EditEtapaFormValues>({
    resolver: zodResolver(editEtapaSchema),
    defaultValues: { ingresarDetallesBancariosEtapa: false, cuentaRecaudacionEtapa: "", cciEtapa: "", nombreTitularCuentaEtapa: "", bancoRecaudacionEtapa: "" },
  });
  const watchedIngresarDetallesEtapaEdit = formEdit.watch("ingresarDetallesBancariosEtapa");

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
      const q = query(etapasCollectionRef, orderBy("createdAt", "desc"));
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
      
      const etapaDataToSave: Omit<EtapaData, 'id'> = {
        nombre: fullEtapaName,
        createdAt: Timestamp.fromDate(new Date()),
        ingresarDetallesBancariosEtapa: condominio.nivelCobroBancario === 'etapa' ? data.ingresarDetallesBancariosEtapa : false,
        cuentaRecaudacionEtapa: (condominio.nivelCobroBancario === 'etapa' && data.ingresarDetallesBancariosEtapa) ? (data.cuentaRecaudacionEtapa || "") : "",
        cciEtapa: (condominio.nivelCobroBancario === 'etapa' && data.ingresarDetallesBancariosEtapa) ? (data.cciEtapa || "") : "",
        nombreTitularCuentaEtapa: (condominio.nivelCobroBancario === 'etapa' && data.ingresarDetallesBancariosEtapa) ? (data.nombreTitularCuentaEtapa || "") : "",
        bancoRecaudacionEtapa: (condominio.nivelCobroBancario === 'etapa' && data.ingresarDetallesBancariosEtapa && data.bancoRecaudacionEtapa !== NONE_BANK_VALUE) ? (data.bancoRecaudacionEtapa || "") : "",
      };

      await setDoc(etapaDocRef, etapaDataToSave);
      toast({ title: "Etapa Creada", description: `La etapa "${fullEtapaName}" ha sido creada.` });
      formCreate.reset({ identificadorEtapa: "", ingresarDetallesBancariosEtapa: false, cuentaRecaudacionEtapa: "", cciEtapa: "", nombreTitularCuentaEtapa: "", bancoRecaudacionEtapa: "" });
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
      ingresarDetallesBancariosEtapa: (condominio.nivelCobroBancario === 'etapa' && etapa.ingresarDetallesBancariosEtapa) ? etapa.ingresarDetallesBancariosEtapa : false,
      cuentaRecaudacionEtapa: etapa.cuentaRecaudacionEtapa || "",
      cciEtapa: etapa.cciEtapa || "",
      nombreTitularCuentaEtapa: etapa.nombreTitularCuentaEtapa || "",
      bancoRecaudacionEtapa: etapa.bancoRecaudacionEtapa || "",
    });
    setIsEditEtapaDialogOpen(true);
  };

  async function onSubmitEditEtapa(data: EditEtapaFormValues) {
    if (isSupervisor || !etapaToEdit || !condominioNombre || !condominio) {
      toast({ title: "Error", description: "No se puede editar la etapa.", variant: "destructive" });
      return;
    }
    try {
      const etapaDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaToEdit.id);
      
      const updateData: Partial<EtapaData> = {
        ingresarDetallesBancariosEtapa: condominio.nivelCobroBancario === 'etapa' ? data.ingresarDetallesBancariosEtapa : false,
        cuentaRecaudacionEtapa: (condominio.nivelCobroBancario === 'etapa' && data.ingresarDetallesBancariosEtapa) ? (data.cuentaRecaudacionEtapa || "") : "",
        cciEtapa: (condominio.nivelCobroBancario === 'etapa' && data.ingresarDetallesBancariosEtapa) ? (data.cciEtapa || "") : "",
        nombreTitularCuentaEtapa: (condominio.nivelCobroBancario === 'etapa' && data.ingresarDetallesBancariosEtapa) ? (data.nombreTitularCuentaEtapa || "") : "",
        bancoRecaudacionEtapa: (condominio.nivelCobroBancario === 'etapa' && data.ingresarDetallesBancariosEtapa && data.bancoRecaudacionEtapa !== NONE_BANK_VALUE) ? (data.bancoRecaudacionEtapa || "") : "",
      };

      await updateDoc(etapaDocRef, updateData);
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
      const etapaDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaToDelete.id);
      
      // Antes de eliminar la etapa, necesitas eliminar todas las torres y departamentos dentro de ella (recursivamente).
      // Esta es una operación compleja y debe manejarse con cuidado.
      // Por ahora, solo se eliminará el documento de la etapa. La eliminación de subcolecciones NO está implementada aquí.
      // TODO: Implementar eliminación recursiva de subcolecciones (torres, luego departamentos dentro de cada torre).
      
      await deleteDoc(etapaDocRef);
      toast({ title: "Etapa Eliminada (Documento)", description: `El documento de la etapa "${etapaToDelete.nombre}" ha sido eliminado. Las torres y departamentos dentro de ella NO fueron eliminados.` });
      fetchEtapas();
    } catch (error: any) {
      console.error("Error deleting etapa:", error);
      toast({ title: "Error al Eliminar Etapa", description: error.message || "No se pudo eliminar la etapa.", variant: "destructive" });
    } finally {
      setIsDeleting(false);
      setIsDeleteDialogOpen(false);
      setEtapaToDelete(null);
      setDeleteConfirmInput("");
    }
  };

  const handleDownloadStructureTemplate = () => {
    setIsDownloadingStructure(true);
    const headerStyle = excelCellStyle({ bold: true, color: { rgb: "FFFFFFFF" } }, { fgColor: { rgb: "FF4F4F4F" } }); // Dark Gray fill
    const dataCellStyle = excelCellStyle();

    const ws_data = [
      ["Etapa (Identificador)", "Torre (Identificador)", "N° Departamento", "Propietario (Titular)", "Inquilino (Opcional)", "Correo Electrónico", "Celular", "Tipo Unidad 1", "Número Unidad 1", "m² Unidad 1", "Tipo Unidad 2", "Número Unidad 2", "m² Unidad 2", "Tipo Unidad 3", "Número Unidad 3", "m² Unidad 3"],
      ["1", "A", "101", "Juan Pérez", "Ana López", "juan.perez@email.com", "987654321", "departamento", "101", "75.5", "estacionamiento", "E-01", "12.5", "deposito", "D-01", "4.0"],
      ["1", "A", "102", "Maria Rodriguez", "", "maria.r@email.com", "912345678", "departamento", "102", "80.0", "", "", "", "", "", ""],
      ["1", "B", "101", "Carlos Sánchez", "Luisa Torres", "carlos.s@email.com", "998877665", "departamento", "101", "70.25", "estacionamiento", "E-15", "13.0", "", "", ""],
      ["2", "Alfa", "A1", "Sofia Castro", "", "sofia.c@email.com", "965432109", "departamento", "A1", "90.0", "deposito", "DP-A1", "5.5", "", "", ""],
    ];

    const ws = XLSX.utils.aoa_to_sheet(ws_data);

    // Apply styles to header row
    const headerRange = XLSX.utils.decode_range(ws['!ref'] || 'A1'); // Get sheet range
    for (let C = headerRange.s.c; C <= headerRange.e.c; ++C) {
        const cell_address = XLSX.utils.encode_cell({r: 0, c: C});
        if(!ws[cell_address]) continue;
        ws[cell_address].s = headerStyle;
    }
    // Apply styles to data rows
    for (let R = 1; R < ws_data.length; ++R) {
        for (let C = headerRange.s.c; C <= headerRange.e.c; ++C) {
            const cell_address = XLSX.utils.encode_cell({r: R, c: C});
            if(!ws[cell_address]) continue;
            ws[cell_address].s = dataCellStyle;
        }
    }
    
    // Define column widths
    ws['!cols'] = [
      { wch: 20 }, { wch: 20 }, { wch: 15 }, { wch: 25 }, { wch: 25 }, { wch: 30 }, { wch: 15 },
      { wch: 18 }, { wch: 18 }, { wch: 10 }, // Unidad 1
      { wch: 18 }, { wch: 18 }, { wch: 10 }, // Unidad 2
      { wch: 18 }, { wch: 18 }, { wch: 10 }  // Unidad 3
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
        const expectedHeaders = ["etapa (identificador)", "torre (identificador)", "n° departamento", "propietario (titular)", "inquilino (opcional)", "correo electrónico", "celular", "tipo unidad 1", "número unidad 1", "m² unidad 1", "tipo unidad 2", "número unidad 2", "m² unidad 2", "tipo unidad 3", "número unidad 3", "m² unidad 3"];
        
        // Check for all expected headers
        const missingHeaders = expectedHeaders.filter(eh => !headers.includes(eh));
        if (missingHeaders.length > 0) {
           throw new Error(`Faltan encabezados o no coinciden (distingue mayúsculas/minúsculas): ${missingHeaders.join(", ")}. Revisa la plantilla descargada.`);
        }

        const rows = jsonData.slice(1).filter(row => (row as any[]).some(cell => cell !== null && cell !== undefined && cell !== ""));
        if (rows.length === 0) throw new Error("El archivo no contiene filas de datos después de los encabezados.");

        console.log("Datos del Excel para carga masiva:", rows);

        // TODO: Implementar la lógica de escritura en Firestore usando batch
        // Esta parte es compleja y requiere cuidado para manejar la creación de etapas, torres, y departamentos con sus unidades.
        // Por ahora, solo se muestra un toast indicando que la funcionalidad de escritura no está implementada.
        
        toast({
          title: "Procesamiento Preliminar Completo",
          description: `Se ${rows.length === 1 ? 'extrajo 1 fila' : `extrajeron ${rows.length} filas`} del Excel. IMPORTANTE: La creación de etapas, torres y departamentos en la base de datos desde el Excel aún no está implementada. Use la creación manual.`,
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

  const watchedIdentificadorEtapa = formCreate.watch("identificadorEtapa");
  const previewEtapaText = watchedIdentificadorEtapa ? `Etapa ${watchedIdentificadorEtapa}` : 'Etapa ...';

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
    <ProtectedRouteClient expectedRole={role === 'supervisor' ? "supervisor" : "gerente"}>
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
              {condominio.nivelCobroBancario === 'etapa' && (<span className="block mt-1 text-primary font-medium">Este condominio tiene cobros por etapa. Puedes añadir detalles bancarios aquí.</span>)}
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
                  {condominio.nivelCobroBancario === 'etapa' && (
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
          <CardHeader>
            <CardTitle>Etapas Existentes en {condominio.nombre}</CardTitle>
            <CardDescription>
                Listado de etapas creadas para el condominio. Desde aquí puedes gestionar las torres de cada etapa.
                La lista se actualizará después de una carga masiva exitosa (cuando se implemente la escritura en DB).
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
                      {condominio.nivelCobroBancario === 'etapa' && etapa.ingresarDetallesBancariosEtapa && (
                        <CardDescription className="text-xs text-green-600 flex items-center gap-1 mt-1">
                          <Landmark className="h-3 w-3"/>Detalles bancarios definidos para esta etapa.
                        </CardDescription>
                      )}
                    </CardHeader>
                    <CardFooter className="flex flex-col gap-2 pt-4 mt-auto">
                      <Link href={`/condominio/${encodeURIComponent(condominioNombre)}/etapas/${encodeURIComponent(etapa.id)}/torres`} className="w-full">
                        <Button variant="outline" size="sm" className="w-full text-xs" disabled={isDeleting}>
                            <Building2 className="mr-2 h-4 w-4"/>Gestionar Torres
                        </Button>
                      </Link>
                      <div className="flex gap-2 w-full">
                        <Button variant="secondary" size="sm" className="flex-1 text-xs" onClick={() => handleOpenEditEtapaDialog(etapa)} disabled={isSupervisor || isDeleting}>
                          <Edit className="mr-1.5 h-3.5 w-3.5"/>Editar
                        </Button>
                        <Button variant="destructive" size="sm" className="flex-1 text-xs" onClick={() => openDeleteDialog(etapa)} disabled={isSupervisor || isDeleting}>
                          <Trash2 className="mr-1.5 h-3.5 w-3.5"/>Eliminar
                        </Button>
                      </div>
                    </CardFooter>
                  </Card>
                ))}
              </div>)}
          </CardContent>
        </Card>
      </div>

      {/* Edit Etapa Dialog */}
      {etapaToEdit && (
        <Dialog open={isEditEtapaDialogOpen} onOpenChange={setIsEditEtapaDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogPrimHeader>
              <DialogPrimTitle>Editar Etapa: {etapaToEdit.nombre}</DialogPrimTitle>
              <DialogPrimDescription>Modifica los detalles bancarios de la etapa. El nombre de la etapa no se puede cambiar aquí.</DialogPrimDescription>
            </DialogPrimHeader>
            <Form {...formEdit}>
              <form onSubmit={formEdit.handleSubmit(onSubmitEditEtapa)} className="space-y-4 py-4">
                {condominio.nivelCobroBancario === 'etapa' ? (
                  <>
                    <FormField
                      control={formEdit.control}
                      name="ingresarDetallesBancariosEtapa"
                      render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                          <div className="space-y-0.5">
                            <FormLabel>Ingresar/Editar Detalles Bancarios</FormLabel>
                            <CardDescription className="text-xs">Activa para modificar cuenta, CCI, etc.</CardDescription>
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
                <DialogPrimFooter className="pt-4">
                  <DialogClose asChild><Button type="button" variant="outline">Cancelar</Button></DialogClose>
                  <Button type="submit" disabled={formEdit.formState.isSubmitting || (condominio.nivelCobroBancario !== 'etapa' && watchedIngresarDetallesEtapaEdit) }>
                    {formEdit.formState.isSubmitting ? <Loader2 className="animate-spin mr-2"/> : null} Guardar Cambios
                  </Button>
                </DialogPrimFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogPrimContent>
          <AlertDialogPrimHeader>
            <AlertDialogPrimTitle className="flex items-center gap-2"><ShieldAlert/>Confirmar Eliminación</AlertDialogPrimTitle>
            <AlertDialogPrimDescription>
              Estás a punto de eliminar la etapa <strong className="text-foreground">{etapaToDelete?.nombre}</strong> y todo su contenido (torres, departamentos). Esta acción es irreversible.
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
              {isDeleting ? <Loader2 className="animate-spin mr-2"/> : <Trash2 className="mr-2"/>}Eliminar Etapa
            </AlertDialogAction>
          </AlertDialogPrimFooter>
        </AlertDialogPrimContent>
      </AlertDialog>
    </ProtectedRouteClient>
  );
}
    
