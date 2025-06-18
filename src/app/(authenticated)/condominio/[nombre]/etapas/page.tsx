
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

const excelCellStyle = { /* ... (estilos de celda Excel sin cambios) ... */ };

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

  const fetchCondominioData = React.useCallback(async () => { /* ... (sin cambios) ... */ }, [condominioNombre, router, toast]);
  const fetchEtapas = React.useCallback(async () => { /* ... (sin cambios) ... */ }, [condominioNombre, toast]);

  React.useEffect(() => { fetchCondominioData(); }, [fetchCondominioData]);
  React.useEffect(() => { if (condominio && !condominioNotFound) fetchEtapas(); }, [condominio, condominioNotFound, fetchEtapas]);

  async function onSubmitEtapa(data: CreateEtapaFormValues) {
    if (isSupervisor) { toast({ title: "Acción no permitida", variant: "destructive"}); return; }
    if (!condominioNombre || !condominio) return;
    const identificador = data.identificadorEtapa.trim();
    if (!identificador) { formCreate.setError("identificadorEtapa", { type: "manual", message: "El identificador no puede estar vacío."}); return; }
    const fullEtapaName = `Etapa ${identificador}`;
    try {
      const etapaDocRef = doc(db, "condominios", condominioNombre, "etapas", fullEtapaName);
      const etapaDocSnap = await getDoc(etapaDocRef);
      if (etapaDocSnap.exists()) { toast({ title: "Etapa Duplicada", variant: "destructive" }); return; }
      const etapaDataToSave: Omit<EtapaData, 'id'> = {
        nombre: fullEtapaName, createdAt: Timestamp.fromDate(new Date()),
        ingresarDetallesBancariosEtapa: condominio.nivelCobroBancario === 'etapa' ? data.ingresarDetallesBancariosEtapa : false,
        cuentaRecaudacionEtapa: (condominio.nivelCobroBancario === 'etapa' && data.ingresarDetallesBancariosEtapa) ? (data.cuentaRecaudacionEtapa || "") : "",
        cciEtapa: (condominio.nivelCobroBancario === 'etapa' && data.ingresarDetallesBancariosEtapa) ? (data.cciEtapa || "") : "",
        nombreTitularCuentaEtapa: (condominio.nivelCobroBancario === 'etapa' && data.ingresarDetallesBancariosEtapa) ? (data.nombreTitularCuentaEtapa || "") : "",
        bancoRecaudacionEtapa: (condominio.nivelCobroBancario === 'etapa' && data.ingresarDetallesBancariosEtapa && data.bancoRecaudacionEtapa !== NONE_BANK_VALUE) ? (data.bancoRecaudacionEtapa || "") : "",
      };
      await setDoc(etapaDocRef, etapaDataToSave);
      toast({ title: "Etapa Creada" });
      formCreate.reset({ identificadorEtapa: "", ingresarDetallesBancariosEtapa: false, cuentaRecaudacionEtapa: "", cciEtapa: "", nombreTitularCuentaEtapa: "", bancoRecaudacionEtapa: "" });
      fetchEtapas();
    } catch (error) { console.error("Error creating etapa:", error); toast({ title: "Error al Crear Etapa", variant: "destructive" }); }
  }

  const handleOpenEditEtapaDialog = (etapa: EtapaData) => {
    if (isSupervisor) return;
    setEtapaToEdit(etapa);
    formEdit.reset({
      ingresarDetallesBancariosEtapa: etapa.ingresarDetallesBancariosEtapa ?? false,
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
      toast({ title: "Etapa Actualizada" });
      setIsEditEtapaDialogOpen(false);
      setEtapaToEdit(null);
      fetchEtapas();
    } catch (error) {
      console.error("Error updating etapa:", error);
      toast({ title: "Error al Actualizar Etapa", variant: "destructive" });
    }
  }

  const openDeleteDialog = (etapa: EtapaData) => { /* ... (sin cambios) ... */ };
  const confirmDeleteEtapa = async () => { /* ... (sin cambios) ... */ };
  const handleDownloadStructureTemplate = () => { /* ... (sin cambios) ... */ };
  const handleStructureFileChange = (event: React.ChangeEvent<HTMLInputElement>) => { /* ... (sin cambios) ... */ };
  const handleProcessStructureUpload = async () => { /* ... (sin cambios) ... */ };

  const watchedIdentificadorEtapa = formCreate.watch("identificadorEtapa");
  const previewEtapaText = watchedIdentificadorEtapa ? `Etapa ${watchedIdentificadorEtapa}` : 'Etapa ...';

  if (isLoadingCondominio) { return <div className="flex h-full items-center justify-center"><Loader2 className="h-12 w-12 animate-spin" /></div>; }
  if (condominioNotFound || !condominio) { return <div className="text-center"><AlertTriangle /><h2>No Encontrado</h2></div>; }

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
              {condominio.nivelCobroBancario === 'etapa' && (<span className="block mt-1 text-primary font-medium">Este condominio tiene cobros por etapa. Puedes añadir detalles bancarios.</span>)}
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
                        <div className="flex items-stretch gap-0 border rounded-md focus-within:ring-2"><span className="px-3 py-2 bg-muted">Etapa&nbsp;</span><FormControl><Input id="identificadorEtapa" placeholder="Ej: 1, Alpha" {...field} className="rounded-none h-full" /></FormControl><span className="px-3 py-2 bg-muted min-w-[120px]">{previewEtapaText}</span></div>
                        <FormMessage />
                      </FormItem>)} />
                    <Button type="submit" disabled={isSupervisor || formCreate.formState.isSubmitting || isDeleting} className="w-full sm:w-auto mt-4 sm:mt-0">{formCreate.formState.isSubmitting ? <Loader2 className="animate-spin mr-2"/> : <PlusCircle className="mr-2"/>}Añadir Etapa</Button>
                  </div>
                  {condominio.nivelCobroBancario === 'etapa' && (
                    <div className="space-y-4 pt-4 border-t mt-4">
                      <FormField control={formCreate.control} name="ingresarDetallesBancariosEtapa" render={({ field }) => (<FormItem className="flex items-center justify-between rounded-lg border p-3 shadow-sm bg-muted/30"><FormLabel>Ingresar Detalles Bancarios Etapa</FormLabel><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} disabled={isSupervisor || isDeleting}/></FormControl></FormItem>)} />
                      {watchedIngresarDetallesEtapaCreate && (
                        <>
                          <FormField control={formCreate.control} name="cuentaRecaudacionEtapa" render={({ field }) => (<FormItem><FormLabel>Cta. Recaudación Etapa</FormLabel><FormControl><div className="relative"><Landmark className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"/><Input placeholder="Ej: 002-123-ETAPA" {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={formCreate.control} name="cciEtapa" render={({ field }) => (<FormItem><FormLabel>CCI Etapa</FormLabel><FormControl><div className="relative"><KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"/><Input placeholder="Ej: 002123ETAPA..." {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={formCreate.control} name="nombreTitularCuentaEtapa" render={({ field }) => (<FormItem><FormLabel>Titular Cta. Etapa</FormLabel><FormControl><div className="relative"><UserCircleIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"/><Input placeholder="Ej: Etapa Las Flores SAC" {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={formCreate.control} name="bancoRecaudacionEtapa" render={({ field }) => (<FormItem><FormLabel>Banco Recaudación Etapa</FormLabel><div className="relative"><Banknote className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2"/><FormControl><Select onValueChange={field.onChange} value={field.value || ""} defaultValue={field.value || ""} disabled={isSupervisor || isDeleting}><SelectTrigger className="pl-10"><SelectValue placeholder="Banco"/></SelectTrigger><SelectContent><SelectItem value="BCP">BCP</SelectItem><SelectItem value="BBVA">BBVA</SelectItem><SelectItem value="Interbank">Interbank</SelectItem><SelectItem value={NONE_BANK_VALUE}>Ninguno/Otro</SelectItem></SelectContent></Select></FormControl></div><FormMessage /></FormItem>)} />
                        </>
                      )}
                    </div>
                  )}
                </form>
              </Form>
            </fieldset>
            {isSupervisor && (<p className="text-xs text-destructive mt-2">Supervisores no pueden añadir etapas.</p>)}
          </CardContent>
        </Card>

        <Card className="shadow-lg"> {/* Carga Masiva Card - sin cambios funcionales aquí */}
          <CardHeader><CardTitle className="flex items-center gap-2"><FileUp/>Carga Masiva</CardTitle><CardDescription>Sube Excel con etapas, torres, deptos. para {condominio.nombre}.</CardDescription></CardHeader>
          <CardContent className="space-y-4"><fieldset disabled={isSupervisor}><div className="flex flex-col sm:flex-row gap-4 items-center"><Button variant="outline" className="w-full sm:w-auto" onClick={handleDownloadStructureTemplate} disabled={isSupervisor || isProcessingStructureUpload || isDeleting}><FileDown className="mr-2"/>Descargar Plantilla</Button><div className="w-full sm:flex-1"><Label htmlFor="excel-file-structure" className="sr-only">Archivo Excel</Label><Input id="excel-file-structure" ref={structureFileInputRef} type="file" accept=".xlsx, .xls" onChange={handleStructureFileChange} disabled={isSupervisor || isProcessingStructureUpload || isDeleting}/></div></div><Button onClick={handleProcessStructureUpload} disabled={isSupervisor || isProcessingStructureUpload || !selectedStructureFile || isDeleting} className="w-full mt-4">{isProcessingStructureUpload ? <Loader2 className="animate-spin mr-2"/> : <FileUp className="mr-2"/>}Procesar Archivo</Button></fieldset>{isSupervisor && (<p className="text-xs text-destructive mt-2 text-center">Supervisores no pueden cargas masivas.</p>)}</CardContent>
        </Card>

        <Card className="shadow-lg mt-6">
          <CardHeader><CardTitle>Etapas Existentes en {condominio.nombre}</CardTitle><CardDescription>Listado de etapas creadas. Gestiona torres desde aquí.</CardDescription></CardHeader>
          <CardContent>
            {isLoadingEtapas ? (<div className="flex justify-center items-center py-8"><Loader2 className="animate-spin h-8 w-8"/></div>)
            : etapasList.length === 0 ? (<p className="text-center text-muted-foreground py-4">No hay etapas creadas.</p>)
            : (<div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {etapasList.map((etapa) => (
                  <Card key={etapa.id} className="shadow-md flex flex-col">
                    <CardHeader className="flex-grow">
                      <CardTitle className="flex items-center gap-2"><Layers className="h-5 text-primary"/>{etapa.nombre}</CardTitle>
                      {condominio.nivelCobroBancario === 'etapa' && etapa.ingresarDetallesBancariosEtapa && (<CardDescription className="text-xs text-green-600 flex items-center gap-1 mt-1"><Landmark className="h-3"/>Detalles bancarios definidos</CardDescription>)}
                    </CardHeader>
                    <CardFooter className="flex flex-col gap-2 pt-4 mt-auto">
                      <Link href={`/condominio/${encodeURIComponent(condominioNombre)}/etapas/${encodeURIComponent(etapa.id)}/torres`} className="w-full"><Button variant="outline" size="sm" className="w-full h-auto py-1.5 text-xs" disabled={isDeleting}><Building2 className="mr-2"/>Gestionar Torres</Button></Link>
                      <div className="flex gap-2 w-full">
                        <Button variant="secondary" size="sm" className="flex-1 h-auto py-1.5 text-xs" onClick={() => handleOpenEditEtapaDialog(etapa)} disabled={isSupervisor || isDeleting}><Edit className="mr-1.5 h-3.5"/>Editar</Button>
                        <Button variant="destructive" size="sm" className="flex-1 h-auto py-1.5 text-xs" onClick={() => openDeleteDialog(etapa)} disabled={isSupervisor || isDeleting}><Trash2 className="mr-1.5 h-3.5"/>Eliminar</Button>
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
              <DialogPrimDescription>Modifica los detalles bancarios de la etapa. El nombre no se puede cambiar aquí.</DialogPrimDescription>
            </DialogPrimHeader>
            <Form {...formEdit}>
              <form onSubmit={formEdit.handleSubmit(onSubmitEditEtapa)} className="space-y-4 py-4">
                {condominio.nivelCobroBancario === 'etapa' ? (
                  <>
                    <FormField control={formEdit.control} name="ingresarDetallesBancariosEtapa" render={({ field }) => (<FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm"><FormLabel>Ingresar Detalles Bancarios</FormLabel><FormControl><Switch checked={field.value} onCheckedChange={field.onChange}/></FormControl></FormItem>)} />
                    {watchedIngresarDetallesEtapaEdit && (
                      <div className="space-y-3 pl-2 border-l-2 ml-1">
                        <FormField control={formEdit.control} name="cuentaRecaudacionEtapa" render={({ field }) => (<FormItem><FormLabel>Cta. Recaudación Etapa</FormLabel><FormControl><div className="relative"><Landmark className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"/><Input placeholder="Ej: 002-123-ETAPA" {...field} className="pl-10"/></div></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={formEdit.control} name="cciEtapa" render={({ field }) => (<FormItem><FormLabel>CCI Etapa</FormLabel><FormControl><div className="relative"><KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"/><Input placeholder="Ej: 002123ETAPA..." {...field} className="pl-10"/></div></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={formEdit.control} name="nombreTitularCuentaEtapa" render={({ field }) => (<FormItem><FormLabel>Titular Cta. Etapa</FormLabel><FormControl><div className="relative"><UserCircleIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"/><Input placeholder="Ej: Etapa Las Flores SAC" {...field} className="pl-10"/></div></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={formEdit.control} name="bancoRecaudacionEtapa" render={({ field }) => (<FormItem><FormLabel>Banco Recaudación Etapa</FormLabel><div className="relative"><Banknote className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2"/><FormControl><Select onValueChange={field.onChange} value={field.value || ""} defaultValue={field.value || ""}><SelectTrigger className="pl-10"><SelectValue placeholder="Banco"/></SelectTrigger><SelectContent><SelectItem value="BCP">BCP</SelectItem><SelectItem value="BBVA">BBVA</SelectItem><SelectItem value="Interbank">Interbank</SelectItem><SelectItem value={NONE_BANK_VALUE}>Ninguno/Otro</SelectItem></SelectContent></Select></FormControl></div><FormMessage /></FormItem>)} />
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">El condominio no está configurado para cobros a nivel de etapa. No se pueden editar detalles bancarios aquí.</p>
                )}
                <DialogPrimFooter className="pt-4">
                  <DialogClose asChild><Button type="button" variant="outline">Cancelar</Button></DialogClose>
                  <Button type="submit" disabled={formEdit.formState.isSubmitting || condominio.nivelCobroBancario !== 'etapa'}>
                    {formEdit.formState.isSubmitting ? <Loader2 className="animate-spin mr-2"/> : null} Guardar Cambios
                  </Button>
                </DialogPrimFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Confirmation Dialog - sin cambios */}
      <AlertDialogPrimContent open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogPrimHeader><AlertDialogPrimTitle className="flex items-center gap-2"><ShieldAlert/>Confirmar Eliminación</AlertDialogPrimTitle><AlertDialogPrimDescription>Eliminar la etapa <strong className="text-foreground">{etapaToDelete?.nombre}</strong> y todo su contenido (torres, departamentos) es irreversible. Escribe 'eliminar' para confirmar.</AlertDialogPrimDescription></AlertDialogPrimHeader>
        <div className="py-2"><Label htmlFor="delete-confirm-input" className="sr-only">Confirmar</Label><Input id="delete-confirm-input" placeholder="Escribe 'eliminar'" value={deleteConfirmInput} onChange={(e) => setDeleteConfirmInput(e.target.value)} disabled={isDeleting} className="border-destructive"/></div>
        <AlertDialogPrimFooter><AlertDialogCancel onClick={() => setIsDeleteDialogOpen(false)} disabled={isDeleting}>Cancelar</AlertDialogCancel><AlertDialogAction onClick={confirmDeleteEtapa} disabled={deleteConfirmInput.toLowerCase() !== "eliminar" || isDeleting} className={buttonVariants({ variant: "destructive" })}>{isDeleting ? <Loader2 className="animate-spin mr-2"/> : <Trash2 className="mr-2"/>}Eliminar Etapa</AlertDialogAction></AlertDialogPrimFooter>
      </AlertDialogPrimContent>
    </ProtectedRouteClient>
  );
}

    