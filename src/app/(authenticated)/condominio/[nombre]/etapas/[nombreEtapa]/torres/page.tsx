
"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, PlusCircle, Loader2, AlertTriangle, Building2, Layers, Hash, ShieldAlert, Trash2 as TrashIcon, Landmark, Banknote, KeyRound, UserCircle as UserCircleIcon, Edit, FileUp, FileDown } from "lucide-react"; // Added Edit, FileUp, FileDown
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { db } from '@/lib/firebase';
import { doc, getDoc, collection, getDocs, query, orderBy, Timestamp, setDoc, deleteDoc, writeBatch, updateDoc } from 'firebase/firestore'; 
import type { CondominioDisplayData } from "@/app/(authenticated)/condominio/page";
import type { EtapaData } from "@/app/(authenticated)/condominio/[nombre]/etapas/page";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import * as XLSX from 'xlsx';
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

const NONE_BANK_VALUE = "__NONE_BANK_SELECTION_TORRE__";

const createTorreSchema = z.object({
  nombreTorre: z.string().min(1, { message: "El identificador de la torre es obligatorio." }).max(44, { message: "El identificador no puede exceder los 44 caracteres (total 50 con 'Torre ')." }),
  ingresarDetallesBancariosTorre: z.boolean().default(false).optional(),
  cuentaRecaudacionTorre: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  cciTorre: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  nombreTitularCuentaTorre: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  bancoRecaudacionTorre: z.string().max(50, "Máximo 50 caracteres.").optional().or(z.literal('')).or(z.literal(NONE_BANK_VALUE)),
});
type CreateTorreFormValues = z.infer<typeof createTorreSchema>;

const editTorreSchema = z.object({
  ingresarDetallesBancariosTorre: z.boolean().default(false).optional(),
  cuentaRecaudacionTorre: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  cciTorre: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  nombreTitularCuentaTorre: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  bancoRecaudacionTorre: z.string().max(50, "Máximo 50 caracteres.").optional().or(z.literal('')).or(z.literal(NONE_BANK_VALUE)),
});
type EditTorreFormValues = z.infer<typeof editTorreSchema>;

export interface TorreData {
  id: string;
  nombre: string;
  createdAt?: Timestamp;
  ingresarDetallesBancariosTorre?: boolean;
  cuentaRecaudacionTorre?: string;
  cciTorre?: string;
  nombreTitularCuentaTorre?: string;
  bancoRecaudacionTorre?: string;
}

export default function GestionarTorresPorEtapaPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const { role } = useAuth();
  const isSupervisor = role === 'supervisor';

  const condominioNombre = React.useMemo(() => decodeURIComponent(params?.nombre as string || ''), [params?.nombre]);
  const etapaNombre = React.useMemo(() => decodeURIComponent(params?.nombreEtapa as string || ''), [params?.nombreEtapa]);

  const [condominio, setCondominio] = React.useState<CondominioDisplayData | null>(null);
  const [etapa, setEtapa] = React.useState<EtapaData | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);

  const [torresList, setTorresList] = React.useState<TorreData[]>([]);
  const [isLoadingTorres, setIsLoadingTorres] = React.useState(true);
  
  const [selectedExcelFile, setSelectedExcelFile] = React.useState<File | null>(null);
  const [isProcessingUpload, setIsProcessingUpload] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);


  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false);
  const [torreToDelete, setTorreToDelete] = React.useState<TorreData | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = React.useState("");
  const [isDeleting, setIsDeleting] = React.useState(false);

  const [isEditTorreDialogOpen, setIsEditTorreDialogOpen] = React.useState(false);
  const [torreToEdit, setTorreToEdit] = React.useState<TorreData | null>(null);

  const formCreate = useForm<CreateTorreFormValues>({
    resolver: zodResolver(createTorreSchema),
    defaultValues: { nombreTorre: "", ingresarDetallesBancariosTorre: false, cuentaRecaudacionTorre: "", cciTorre: "", nombreTitularCuentaTorre: "", bancoRecaudacionTorre: "" },
  });
  const watchedIngresarDetallesTorreCreate = formCreate.watch("ingresarDetallesBancariosTorre");

  const formEdit = useForm<EditTorreFormValues>({
    resolver: zodResolver(editTorreSchema),
    defaultValues: { ingresarDetallesBancariosTorre: false, cuentaRecaudacionTorre: "", cciTorre: "", nombreTitularCuentaTorre: "", bancoRecaudacionTorre: "" },
  });
  const watchedIngresarDetallesTorreEdit = formEdit.watch("ingresarDetallesBancariosTorre");

  const fetchData = React.useCallback(async () => {
    if (!condominioNombre || !etapaNombre) {
      toast({ title: "Error", description: "Falta información del condominio o etapa.", variant: "destructive" });
      router.push("/condominio");
      return;
    }
    setIsLoading(true);
    try {
      const condominioDocRef = doc(db, "condominios", condominioNombre);
      const condominioSnap = await getDoc(condominioDocRef);
      if (!condominioSnap.exists()) {
        setNotFound(true);
        toast({ title: "Condominio no Encontrado", description: `Condominio "${condominioNombre}" no existe.`, variant: "destructive" });
        router.push("/condominio");
        return;
      }
      setCondominio({ id: condominioSnap.id, ...condominioSnap.data() } as CondominioDisplayData);

      const etapaDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre);
      const etapaSnap = await getDoc(etapaDocRef);
      if (!etapaSnap.exists()) {
        setNotFound(true);
        toast({ title: "Etapa no Encontrada", description: `Etapa "${etapaNombre}" no existe en ${condominioNombre}.`, variant: "destructive" });
        router.push(`/condominio/${encodeURIComponent(condominioNombre)}/etapas`);
        return;
      }
      setEtapa({ id: etapaSnap.id, ...etapaSnap.data() } as EtapaData);
      setNotFound(false);

    } catch (error) {
      console.error("Error loading condominio/etapa data:", error);
      setNotFound(true);
      toast({ title: "Error al Cargar Datos", description: "No se pudo cargar la información del condominio o la etapa.", variant: "destructive" });
      router.push("/condominio");
    } finally {
      setIsLoading(false);
    }
  }, [condominioNombre, etapaNombre, router, toast]);
  
  const fetchTorres = React.useCallback(async () => {
    if (!condominioNombre || !etapaNombre) return;
    setIsLoadingTorres(true);
    try {
      const torresCollectionRef = collection(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres");
      const q = query(torresCollectionRef, orderBy("createdAt", "asc"));
      const querySnapshot = await getDocs(q);
      const fetchedTorres: TorreData[] = [];
      querySnapshot.forEach((docSnap) => {
        fetchedTorres.push({ id: docSnap.id, ...docSnap.data() } as TorreData);
      });
      setTorresList(fetchedTorres);
    } catch (error) {
      console.error("Error fetching torres:", error);
      toast({ title: "Error al Cargar Torres", description: "No se pudieron cargar las torres de la etapa.", variant: "destructive" });
    } finally {
      setIsLoadingTorres(false);
    }
  }, [condominioNombre, etapaNombre, toast]);

  React.useEffect(() => { fetchData(); }, [fetchData]);
  React.useEffect(() => { if (condominio && etapa && !notFound) fetchTorres(); }, [condominio, etapa, notFound, fetchTorres]);

  async function onSubmitTorre(data: CreateTorreFormValues) {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", description: "Los supervisores no pueden crear torres.", variant: "destructive"});
      return;
    }
    if (!condominioNombre || !etapaNombre || !condominio) {
        toast({ title: "Error", description: "No se ha cargado la información del condominio o etapa.", variant: "destructive" });
        return;
    }

    let identificador = data.nombreTorre.trim().toUpperCase();
    if (!identificador) {
        formCreate.setError("nombreTorre", { type: "manual", message: "El identificador de la torre no puede estar vacío."});
        return;
    }

    // Normalizar el identificador: si empieza con "TORRE ", quitarlo para evitar "Torre TORRE X"
    if (identificador.startsWith("TORRE ")) {
      identificador = identificador.substring(6).trim();
    }
    if (!identificador) { // Verificar de nuevo después de quitar "TORRE "
        formCreate.setError("nombreTorre", { type: "manual", message: "El identificador de la torre es inválido después de 'Torre '."});
        return;
    }
    
    const fullTorreName = `Torre ${identificador}`;

    try {
      const torreDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", fullTorreName);
      const torreDocSnap = await getDoc(torreDocRef);
      if (torreDocSnap.exists()) {
        toast({ title: "Torre Duplicada", description: `La torre "${fullTorreName}" ya existe en esta etapa.`, variant: "destructive" });
        return;
      }
      
      const torreDataToSave: Omit<TorreData, 'id'> = {
        nombre: fullTorreName,
        createdAt: Timestamp.fromDate(new Date()),
        ingresarDetallesBancariosTorre: condominio.nivelCobroBancario === 'torre' ? data.ingresarDetallesBancariosTorre : false,
        cuentaRecaudacionTorre: (condominio.nivelCobroBancario === 'torre' && data.ingresarDetallesBancariosTorre) ? (data.cuentaRecaudacionTorre || "") : "",
        cciTorre: (condominio.nivelCobroBancario === 'torre' && data.ingresarDetallesBancariosTorre) ? (data.cciTorre || "") : "",
        nombreTitularCuentaTorre: (condominio.nivelCobroBancario === 'torre' && data.ingresarDetallesBancariosTorre) ? (data.nombreTitularCuentaTorre || "") : "",
        bancoRecaudacionTorre: (condominio.nivelCobroBancario === 'torre' && data.ingresarDetallesBancariosTorre && data.bancoRecaudacionTorre !== NONE_BANK_VALUE) ? (data.bancoRecaudacionTorre || "") : "",
      };

      await setDoc(torreDocRef, torreDataToSave);
      toast({ title: "Torre Creada", description: `La torre "${fullTorreName}" ha sido creada.` });
      formCreate.reset({ nombreTorre: "", ingresarDetallesBancariosTorre: false, cuentaRecaudacionTorre: "", cciTorre: "", nombreTitularCuentaTorre: "", bancoRecaudacionTorre: "" });
      fetchTorres();
    } catch (error) {
      console.error("Error creating torre:", error);
      toast({ title: "Error al Crear Torre", description: "No se pudo crear la torre.", variant: "destructive" });
    }
  }

  const handleOpenEditTorreDialog = (torre: TorreData) => {
    if (isSupervisor || !condominio) return;
    setTorreToEdit(torre);
    formEdit.reset({
      ingresarDetallesBancariosTorre: (condominio.nivelCobroBancario === 'torre' && torre.ingresarDetallesBancariosTorre) ? torre.ingresarDetallesBancariosTorre : false,
      cuentaRecaudacionTorre: torre.cuentaRecaudacionTorre || "",
      cciTorre: torre.cciTorre || "",
      nombreTitularCuentaTorre: torre.nombreTitularCuentaTorre || "",
      bancoRecaudacionTorre: torre.bancoRecaudacionTorre || "",
    });
    setIsEditTorreDialogOpen(true);
  };

  async function onSubmitEditTorre(data: EditTorreFormValues) {
    if (isSupervisor || !torreToEdit || !condominioNombre || !etapaNombre || !condominio) {
      toast({ title: "Error", description: "No se puede editar la torre.", variant: "destructive" });
      return;
    }
    try {
      const torreDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreToEdit.id);
      const updateData: Partial<TorreData> = {
        ingresarDetallesBancariosTorre: condominio.nivelCobroBancario === 'torre' ? data.ingresarDetallesBancariosTorre : false,
        cuentaRecaudacionTorre: (condominio.nivelCobroBancario === 'torre' && data.ingresarDetallesBancariosTorre) ? (data.cuentaRecaudacionTorre || "") : "",
        cciTorre: (condominio.nivelCobroBancario === 'torre' && data.ingresarDetallesBancariosTorre) ? (data.cciTorre || "") : "",
        nombreTitularCuentaTorre: (condominio.nivelCobroBancario === 'torre' && data.ingresarDetallesBancariosTorre) ? (data.nombreTitularCuentaTorre || "") : "",
        bancoRecaudacionTorre: (condominio.nivelCobroBancario === 'torre' && data.ingresarDetallesBancariosTorre && data.bancoRecaudacionTorre !== NONE_BANK_VALUE) ? (data.bancoRecaudacionTorre || "") : "",
      };
      await updateDoc(torreDocRef, updateData);
      toast({ title: "Torre Actualizada" });
      setIsEditTorreDialogOpen(false);
      setTorreToEdit(null);
      fetchTorres();
    } catch (error) {
      console.error("Error updating torre:", error);
      toast({ title: "Error al Actualizar Torre", variant: "destructive" });
    }
  }

  const openDeleteDialog = (torre: TorreData) => {
    if (isSupervisor) return;
    setTorreToDelete(torre);
    setDeleteConfirmInput("");
    setIsDeleteDialogOpen(true);
  };

  const confirmDeleteTorre = async () => {
    if (isSupervisor) {
        toast({ title: "Acción no permitida", description: "Los supervisores no pueden eliminar torres.", variant: "destructive"});
        return;
    }
    if (!torreToDelete || !condominioNombre || !etapaNombre || deleteConfirmInput.toLowerCase() !== "eliminar") {
      toast({
        title: "Confirmación Incorrecta",
        description: "Debes escribir 'eliminar' para confirmar.",
        variant: "destructive",
      });
      return;
    }
    setIsDeleting(true);
    try {
      const torreDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreToDelete.id);
      await deleteDoc(torreDocRef);
      toast({ title: "Torre Eliminada", description: `La torre "${torreToDelete.nombre}" ha sido eliminada. (Departamentos asociados NO eliminados).` });
      fetchTorres();
    } catch (error: any) {
      console.error("Error deleting torre:", error);
      toast({ title: "Error al Eliminar Torre", description: error.message || "No se pudo eliminar la torre.", variant: "destructive" });
    } finally {
      setIsDeleting(false);
      setIsDeleteDialogOpen(false);
      setTorreToDelete(null);
      setDeleteConfirmInput("");
    }
  };
  
  const handleDownloadTemplateTorres = () => {
    const worksheetData = [
      ["Identificador Torre", "Detalles Bancarios (si/no)", "Cuenta Recaudacion Torre", "CCI Torre", "Titular Cta Torre", "Banco Recaudacion Torre"],
      ["A", "si", "002-CTA-TORREA", "002123TORREA...", "Torre A SAC", "BCP"],
      ["B", "no", "", "", "", ""],
      ["Principal", "si", "002-CTA-TORREPRIN", "002123TORREPRIN...", "Torre Principal SAC", "Interbank"],
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
    worksheet['!cols'] = [ { wch: 20 }, { wch: 25 }, { wch: 25 }, { wch: 25 }, { wch: 25 }, { wch: 25 }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "PlantillaTorres");
    const fileName = `Plantilla_Torres_${condominio ? condominio.nombre.replace(/\s+/g, '_') : ''}_Etapa_${etapa ? etapa.nombre.replace(/\s+/g, '_') : ''}.xlsx`;
    XLSX.writeFile(workbook, fileName);
    toast({ title: "Plantilla Descargada", description: `Se ha descargado "${fileName}".` });
  };

  const handleFileChangeTorres = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      setSelectedExcelFile(event.target.files[0]);
      toast({ title: "Archivo Seleccionado", description: event.target.files[0].name });
    } else {
      setSelectedExcelFile(null);
    }
  };

  const handleProcessUploadTorres = async () => {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", description: "Los supervisores no pueden realizar cargas masivas.", variant: "destructive"});
      return;
    }
    if (!selectedExcelFile) {
      toast({ title: "Error", description: "No se ha seleccionado ningún archivo.", variant: "destructive" });
      return;
    }
    if (!condominioNombre || !etapaNombre || !condominio) {
      toast({ title: "Error", description: "No se ha cargado la información del condominio o etapa.", variant: "destructive" });
      return;
    }
    if (condominio.nivelCobroBancario !== 'torre') {
        toast({ title: "Advertencia", description: `La carga masiva de torres con detalles bancarios solo es relevante si el condominio está configurado para cobros por torre. (Actual: ${condominio.nivelCobroBancario})`, variant: "default", duration: 7000});
    }

    setIsProcessingUpload(true);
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
        const expectedHeaders = ["identificador torre", "detalles bancarios (si/no)", "cuenta recaudacion torre", "cci torre", "titular cta torre", "banco recaudacion torre"];
        
        const missingHeaders = expectedHeaders.filter(eh => !headers.includes(eh));
        if (missingHeaders.length > 0) {
           throw new Error(`Faltan encabezados o no coinciden (ignora mayúsculas): ${missingHeaders.join(", ")}. Revisa la plantilla.`);
        }

        const rows = jsonData.slice(1).filter(row => (row as any[]).some(cell => cell !== null && cell !== undefined && cell !== ""));
        if (rows.length === 0) throw new Error("El archivo no contiene filas de datos después de los encabezados.");

        console.log("Datos del Excel para torres:", rows);
        
        toast({
          title: "Procesamiento Preliminar Completo",
          description: `Se ${rows.length === 1 ? 'extrajo 1 fila' : `extrajeron ${rows.length} filas`} del Excel. IMPORTANTE: La creación de torres en la base de datos desde el Excel aún no está implementada. Use la creación manual.`,
          variant: "default",
          duration: 15000
        });

        setSelectedExcelFile(null); 
        if (fileInputRef.current) fileInputRef.current.value = "";

      } catch (parseError: any) {
        console.error("Error parsing or processing Excel file for torres:", parseError);
        toast({ title: "Error al Procesar Archivo de Torres", description: `Hubo un problema: ${parseError.message}`, variant: "destructive", duration: 10000 });
      } finally {
        setIsProcessingUpload(false);
      }
    };
    reader.onerror = () => {
      toast({ title: "Error", description: "No se pudo leer el archivo seleccionado para torres.", variant: "destructive" });
      setIsProcessingUpload(false);
    };
    reader.readAsArrayBuffer(selectedExcelFile);
  };

  const watchedNombreTorreIdentifier = formCreate.watch("nombreTorre");
  const previewTorreText = watchedNombreTorreIdentifier ? `Torre ${watchedNombreTorreIdentifier.toUpperCase()}` : 'Torre ...';

  if (isLoading) { return <div className="flex h-full items-center justify-center"><Loader2 className="h-12 w-12 animate-spin" /></div>; }
  if (notFound || !condominio || !etapa) { return <div className="text-center"><AlertTriangle /><h2>No Encontrado</h2></div>; }

  return (
    <ProtectedRouteClient expectedRole={role === 'supervisor' ? "supervisor" : "gerente"}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="bg-secondary p-3 rounded-lg shadow-md flex-grow w-full"><div className="flex items-center gap-2"><Building2 className="h-7 text-primary"/> <h1 className="text-2xl font-bold">Torres en Etapa: {etapa.nombre} ({condominio.nombre})</h1></div></div>
          <Link href={`/condominio/${encodeURIComponent(condominioNombre)}/etapas`} className="w-full sm:w-auto"><Button variant="outline" className="w-full" disabled={isDeleting}><ArrowLeft className="mr-2 h-4 w-4"/> Volver a Etapas</Button></Link>
        </div>
        
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle>Carga Masiva de Torres para Etapa: {etapa.nombre}</CardTitle>
            <CardDescription>Sube un archivo Excel (.xlsx, .xls) con la lista de torres. Los detalles bancarios solo son relevantes si el condominio está configurado para cobros por torre.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <fieldset disabled={isSupervisor}>
              <div className="flex flex-col sm:flex-row gap-4 items-center">
                  <Button variant="outline" className="w-full sm:w-auto" onClick={handleDownloadTemplateTorres} disabled={isSupervisor || isProcessingUpload || isDeleting}>
                      <FileDown className="mr-2"/> Descargar Plantilla (Torres)
                  </Button>
                  <div className="w-full sm:flex-1">
                      <Label htmlFor="excel-file-torres-page" className="sr-only">Seleccionar archivo Excel con torres</Label>
                      <Input 
                        id="excel-file-torres-page" 
                        ref={fileInputRef}
                        type="file" 
                        accept=".xlsx, .xls" 
                        onChange={handleFileChangeTorres}
                        disabled={isSupervisor || isProcessingUpload || isDeleting}
                      />
                  </div>
              </div>
              <Button onClick={handleProcessUploadTorres} disabled={isSupervisor || isProcessingUpload || !selectedExcelFile || isDeleting} className="w-full mt-4">
                  {isProcessingUpload ? <Loader2 className="animate-spin mr-2"/> : <FileUp className="mr-2"/>}
                  {isProcessingUpload ? "Procesando..." : "Subir y Procesar Torres"}
              </Button>
            </fieldset>
            {isSupervisor && (<p className="text-xs text-destructive mt-2 text-center">Supervisores no pueden realizar cargas masivas.</p>)}
             <p className="text-xs text-muted-foreground text-center whitespace-normal">
              IMPORTANTE: La creación de torres en la base de datos desde el Excel aún no está implementada. Use la creación manual.
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle>Añadir Nueva Torre Manualmente a Etapa: {etapa.nombre}</CardTitle>
            <CardDescription>Ingresa identificador para torre en {condominio.nombre}, Etapa {etapa.nombre}. Nombre final: "Torre [identificador]".
              {condominio.nivelCobroBancario === 'torre' && (<span className="block mt-1 text-primary font-medium">Condominio con cobros por torre. Puedes añadir detalles bancarios.</span>)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <fieldset disabled={isSupervisor}>
              <Form {...formCreate}>
                <form onSubmit={formCreate.handleSubmit(onSubmitTorre)} className="space-y-4">
                  <div className="flex flex-col sm:flex-row gap-4 items-end">
                    <FormField control={formCreate.control} name="nombreTorre" render={({ field }) => (
                      <FormItem className="flex-grow w-full">
                        <FormLabel htmlFor="nombreTorreIdentifier" className="sr-only">Identificador Torre</FormLabel>
                        <div className="flex items-stretch gap-0 border rounded-md focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-background focus-within:border-primary"><span className="px-3 py-2 bg-muted border-r border-input text-sm text-muted-foreground whitespace-nowrap flex items-center">Torre&nbsp;</span><FormControl><Input id="nombreTorreIdentifier" placeholder="Ej: A, B" {...field} value={field.value} onChange={(e) => field.onChange(e.target.value.toUpperCase())} className="rounded-none h-full border-0 shadow-none focus-visible:ring-0"/></FormControl><span className="px-3 py-2 bg-muted border-l border-input text-sm text-foreground whitespace-nowrap flex items-center min-w-[120px] justify-center">{previewTorreText}</span></div>
                        <FormMessage />
                      </FormItem>)} />
                    <Button type="submit" disabled={isSupervisor || formCreate.formState.isSubmitting || isDeleting} className="w-full sm:w-auto mt-4 sm:mt-0">{formCreate.formState.isSubmitting ? <Loader2 className="animate-spin mr-2"/> : <PlusCircle className="mr-2"/>}Añadir Torre</Button>
                  </div>
                  {condominio.nivelCobroBancario === 'torre' && (
                    <div className="space-y-4 pt-4 border-t mt-4">
                      <FormField control={formCreate.control} name="ingresarDetallesBancariosTorre" render={({ field }) => (<FormItem className="flex items-center justify-between rounded-lg border p-3 shadow-sm bg-muted/30"><div className="space-y-0.5"><FormLabel>Ingresar Detalles Bancarios Torre</FormLabel><FormDescription className="text-xs">Activa para añadir cuenta, CCI, etc., para esta torre.</FormDescription></div><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} disabled={isSupervisor || isDeleting}/></FormControl></FormItem>)} />
                      {watchedIngresarDetallesTorreCreate && (
                        <>
                          <FormField control={formCreate.control} name="cuentaRecaudacionTorre" render={({ field }) => (<FormItem><FormLabel>Cta. Recaudación Torre</FormLabel><FormControl><div className="relative"><Landmark className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: 002-123-TORRE" {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={formCreate.control} name="cciTorre" render={({ field }) => (<FormItem><FormLabel>CCI Torre</FormLabel><FormControl><div className="relative"><KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: 002123TORRE..." {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={formCreate.control} name="nombreTitularCuentaTorre" render={({ field }) => (<FormItem><FormLabel>Titular Cta. Torre</FormLabel><FormControl><div className="relative"><UserCircleIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: Torre Los Pinos SAC" {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={formCreate.control} name="bancoRecaudacionTorre" render={({ field }) => (<FormItem><FormLabel>Banco Recaudación Torre</FormLabel><div className="relative"><Banknote className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><FormControl><Select onValueChange={field.onChange} value={field.value || ""} defaultValue={field.value || ""} disabled={isSupervisor || isDeleting}><SelectTrigger className="pl-10"><SelectValue placeholder="Banco"/></SelectTrigger><SelectContent><SelectItem value="BCP">BCP</SelectItem><SelectItem value="BBVA">BBVA</SelectItem><SelectItem value="Interbank">Interbank</SelectItem><SelectItem value="MiBanco">MiBanco</SelectItem><SelectItem value="Scotiabank">Scotiabank</SelectItem><SelectItem value="Banco de la Nacion">Banco de la Nación</SelectItem><SelectItem value={NONE_BANK_VALUE}>Ninguno/Otro</SelectItem></SelectContent></Select></FormControl></div><FormMessage /></FormItem>)} />
                        </>
                      )}
                    </div>
                  )}
                </form>
              </Form>
            </fieldset>
            {isSupervisor && (<p className="text-xs text-destructive mt-2">Supervisores no pueden añadir torres.</p>)}
          </CardContent>
        </Card>

        <Card className="shadow-lg mt-6">
          <CardHeader className="flex-grow"><CardTitle>Torres Existentes en Etapa: {etapa.nombre}</CardTitle><CardDescription>Condominio: {condominio.nombre}</CardDescription></CardHeader>
          <CardContent>
            {isLoadingTorres ? (<div className="flex justify-center items-center py-8"><Loader2 className="animate-spin h-8 w-8"/></div>)
            : torresList.length === 0 ? (<p className="text-center text-muted-foreground py-4">No hay torres creadas.</p>)
            : (<div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {torresList.map((torre) => (
                  <Card key={torre.id} className="shadow-md flex flex-col">
                    <CardHeader className="flex-grow">
                      <CardTitle className="flex items-center gap-2"><Building2 className="h-5 text-primary"/>{torre.nombre}</CardTitle>
                      {condominio.nivelCobroBancario === 'torre' && torre.ingresarDetallesBancariosTorre && (<CardDescription className="text-xs text-green-600 flex items-center gap-1 mt-1"><Landmark className="h-3"/>Detalles bancarios definidos</CardDescription>)}
                    </CardHeader>
                    <CardFooter className="flex flex-col gap-2 pt-4 mt-auto">
                      <Link href={`/condominio/${encodeURIComponent(condominioNombre)}/etapas/${encodeURIComponent(etapaNombre)}/torres/${encodeURIComponent(torre.id)}/agregar-departamento`} className="w-full">
                        <Button variant="outline" size="sm" className="w-full text-xs" disabled={isDeleting}>
                            Gestionar Departamentos
                        </Button>
                      </Link>
                      <Button variant="secondary" size="sm" className="w-full text-xs" onClick={() => handleOpenEditTorreDialog(torre)} disabled={isSupervisor || isDeleting}>
                          <Edit className="mr-1.5 h-3.5"/>Editar
                      </Button>
                      <Button variant="destructive" size="sm" className="w-full text-xs" onClick={() => openDeleteDialog(torre)} disabled={isSupervisor || isDeleting}>
                          <TrashIcon className="mr-1.5 h-3.5"/>Eliminar
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>)}
          </CardContent>
        </Card>
      </div>

      {torreToEdit && (
        <Dialog open={isEditTorreDialogOpen} onOpenChange={setIsEditTorreDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogPrimHeader>
              <DialogPrimTitle>Editar Torre: {torreToEdit.nombre}</DialogPrimTitle>
              <DialogPrimDescription>Modifica los detalles bancarios de la torre. El nombre no se puede cambiar aquí.</DialogPrimDescription>
            </DialogPrimHeader>
            <Form {...formEdit}>
              <form onSubmit={formEdit.handleSubmit(onSubmitEditTorre)} className="space-y-4 py-4">
                {condominio.nivelCobroBancario === 'torre' ? (
                  <>
                    <FormField control={formEdit.control} name="ingresarDetallesBancariosTorre" render={({ field }) => (<FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm"><div className="space-y-0.5"><FormLabel>Ingresar/Editar Detalles Bancarios</FormLabel><FormDescription className="text-xs">Activa para modificar cuenta, CCI, etc.</FormDescription></div><FormControl><Switch checked={field.value} onCheckedChange={field.onChange}/></FormControl></FormItem>)} />
                    {watchedIngresarDetallesTorreEdit && (
                      <div className="space-y-3 pl-2 border-l-2 ml-1">
                        <FormField control={formEdit.control} name="cuentaRecaudacionTorre" render={({ field }) => (<FormItem><FormLabel>Cta. Recaudación Torre</FormLabel><FormControl><div className="relative"><Landmark className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: 002-123-TORRE" {...field} className="pl-10"/></div></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={formEdit.control} name="cciTorre" render={({ field }) => (<FormItem><FormLabel>CCI Torre</FormLabel><FormControl><div className="relative"><KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: 002123TORRE..." {...field} className="pl-10"/></div></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={formEdit.control} name="nombreTitularCuentaTorre" render={({ field }) => (<FormItem><FormLabel>Titular Cta. Torre</FormLabel><FormControl><div className="relative"><UserCircleIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: Torre Los Pinos SAC" {...field} className="pl-10"/></div></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={formEdit.control} name="bancoRecaudacionTorre" render={({ field }) => (<FormItem><FormLabel>Banco Recaudación Torre</FormLabel><div className="relative"><Banknote className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><FormControl><Select onValueChange={field.onChange} value={field.value || ""} defaultValue={field.value || ""}><SelectTrigger className="pl-10"><SelectValue placeholder="Banco"/></SelectTrigger><SelectContent><SelectItem value="BCP">BCP</SelectItem><SelectItem value="BBVA">BBVA</SelectItem><SelectItem value="Interbank">Interbank</SelectItem><SelectItem value="MiBanco">MiBanco</SelectItem><SelectItem value="Scotiabank">Scotiabank</SelectItem><SelectItem value="Banco de la Nacion">Banco de la Nación</SelectItem><SelectItem value={NONE_BANK_VALUE}>Ninguno/Otro</SelectItem></SelectContent></Select></FormControl></div><FormMessage /></FormItem>)} />
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">El condominio no está configurado para cobros a nivel de torre. No se pueden editar detalles bancarios aquí.</p>
                )}
                <DialogPrimFooter className="pt-4">
                  <DialogClose asChild><Button type="button" variant="outline">Cancelar</Button></DialogClose>
                  <Button type="submit" disabled={formEdit.formState.isSubmitting || (condominio.nivelCobroBancario !== 'torre' && watchedIngresarDetallesTorreEdit) }>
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
            <AlertDialogPrimTitle className="flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-destructive"/>Confirmar Eliminación de Torre</AlertDialogPrimTitle>
            <AlertDialogPrimDescription>
                Estás a punto de eliminar la torre <strong className="text-foreground">{torreToDelete?.nombre}</strong>. Esta acción es irreversible y <strong className="text-destructive">NO eliminará automáticamente los departamentos</strong> asociados a ella.
                Para confirmar, escribe <strong className="text-foreground">eliminar</strong> en el campo de abajo.
            </AlertDialogPrimDescription>
            </AlertDialogPrimHeader>
            <div className="py-2">
            <Label htmlFor="delete-confirm-input" className="sr-only">Confirmar eliminación escribiendo "eliminar"</Label>
            <Input
                id="delete-confirm-input"
                placeholder='Escribe "eliminar" aquí'
                value={deleteConfirmInput}
                onChange={(e) => setDeleteConfirmInput(e.target.value)}
                disabled={isDeleting}
                className="border-destructive focus:ring-destructive/50"
            />
            </div>
            <AlertDialogPrimFooter>
            <AlertDialogCancel onClick={() => setIsDeleteDialogOpen(false)} disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
                onClick={confirmDeleteTorre}
                disabled={deleteConfirmInput.toLowerCase() !== "eliminar" || isDeleting}
                className={buttonVariants({ variant: "destructive" })}
            >
                {isDeleting ? <Loader2 className="animate-spin mr-2"/> : <TrashIcon className="mr-2"/>}Eliminar Torre
            </AlertDialogAction>
            </AlertDialogPrimFooter>
        </AlertDialogPrimContent>
      </AlertDialog>
    </ProtectedRouteClient>
  );
}
