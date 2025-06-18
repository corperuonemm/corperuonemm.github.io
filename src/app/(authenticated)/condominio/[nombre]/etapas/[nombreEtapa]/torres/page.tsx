
"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, PlusCircle, Loader2, AlertTriangle, Building2, Layers, Hash, ShieldAlert, Trash2 as TrashIcon, Landmark, Banknote, KeyRound, UserCircle as UserCircleIcon, Edit } from "lucide-react"; // Added Edit
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { db } from '@/lib/firebase';
import { doc, getDoc, collection, getDocs, query, orderBy, Timestamp, setDoc, deleteDoc, writeBatch, updateDoc } from 'firebase/firestore'; // Added updateDoc
import type { CondominioDisplayData } from "@/app/(authenticated)/condominio/page";
import type { EtapaData } from "@/app/(authenticated)/condominio/[nombre]/etapas/page";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent as AlertDialogPrimContent, // Renamed for clarity
  AlertDialogDescription as AlertDialogPrimDescription, // Renamed for clarity
  AlertDialogFooter as AlertDialogPrimFooter, // Renamed for clarity
  AlertDialogHeader as AlertDialogPrimHeader, // Renamed for clarity
  AlertDialogTitle as AlertDialogPrimTitle,   // Renamed for clarity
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
  // El nombre de la torre (ID) no se edita aquí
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

  const fetchData = React.useCallback(async () => { /* ... (sin cambios) ... */ }, [condominioNombre, etapaNombre, router, toast]);
  const fetchTorres = React.useCallback(async () => { /* ... (sin cambios) ... */ }, [condominioNombre, etapaNombre, toast]);

  React.useEffect(() => { fetchData(); }, [fetchData]);
  React.useEffect(() => { if (condominio && etapa && !notFound) fetchTorres(); }, [condominio, etapa, notFound, fetchTorres]);

  async function onSubmitTorre(data: CreateTorreFormValues) { /* ... (sin cambios) ... */ }

  const handleOpenEditTorreDialog = (torre: TorreData) => {
    if (isSupervisor) return;
    setTorreToEdit(torre);
    formEdit.reset({
      ingresarDetallesBancariosTorre: torre.ingresarDetallesBancariosTorre ?? false,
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

  const openDeleteDialog = (torre: TorreData) => { /* ... (sin cambios) ... */ };
  const confirmDeleteTorre = async () => { /* ... (sin cambios) ... */ };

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
                        <div className="flex items-stretch gap-0 border rounded-md focus-within:ring-2"><span className="px-3 py-2 bg-muted">Torre&nbsp;</span><FormControl><Input id="nombreTorreIdentifier" placeholder="Ej: A, B" {...field} value={field.value} onChange={(e) => field.onChange(e.target.value.toUpperCase())} className="rounded-none h-full"/></FormControl><span className="px-3 py-2 bg-muted min-w-[120px]">{previewTorreText}</span></div>
                        <FormMessage />
                      </FormItem>)} />
                    <Button type="submit" disabled={isSupervisor || formCreate.formState.isSubmitting || isDeleting} className="w-full sm:w-auto mt-4 sm:mt-0">{formCreate.formState.isSubmitting ? <Loader2 className="animate-spin mr-2"/> : <PlusCircle className="mr-2"/>}Añadir Torre</Button>
                  </div>
                  {condominio.nivelCobroBancario === 'torre' && (
                    <div className="space-y-4 pt-4 border-t mt-4">
                      <FormField control={formCreate.control} name="ingresarDetallesBancariosTorre" render={({ field }) => (<FormItem className="flex items-center justify-between rounded-lg border p-3 shadow-sm bg-muted/30"><FormLabel>Ingresar Detalles Bancarios Torre</FormLabel><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} disabled={isSupervisor || isDeleting}/></FormControl></FormItem>)} />
                      {watchedIngresarDetallesTorreCreate && (
                        <>
                          <FormField control={formCreate.control} name="cuentaRecaudacionTorre" render={({ field }) => (<FormItem><FormLabel>Cta. Recaudación Torre</FormLabel><FormControl><div className="relative"><Landmark className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"/><Input placeholder="Ej: 002-123-TORRE" {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={formCreate.control} name="cciTorre" render={({ field }) => (<FormItem><FormLabel>CCI Torre</FormLabel><FormControl><div className="relative"><KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"/><Input placeholder="Ej: 002123TORRE..." {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={formCreate.control} name="nombreTitularCuentaTorre" render={({ field }) => (<FormItem><FormLabel>Titular Cta. Torre</FormLabel><FormControl><div className="relative"><UserCircleIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"/><Input placeholder="Ej: Torre Los Pinos SAC" {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={formCreate.control} name="bancoRecaudacionTorre" render={({ field }) => (<FormItem><FormLabel>Banco Recaudación Torre</FormLabel><div className="relative"><Banknote className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2"/><FormControl><Select onValueChange={field.onChange} value={field.value || ""} defaultValue={field.value || ""} disabled={isSupervisor || isDeleting}><SelectTrigger className="pl-10"><SelectValue placeholder="Banco"/></SelectTrigger><SelectContent><SelectItem value="BCP">BCP</SelectItem><SelectItem value="BBVA">BBVA</SelectItem><SelectItem value="Interbank">Interbank</SelectItem><SelectItem value={NONE_BANK_VALUE}>Ninguno/Otro</SelectItem></SelectContent></Select></FormControl></div><FormMessage /></FormItem>)} />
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
          <CardHeader><CardTitle>Torres Existentes en Etapa: {etapa.nombre}</CardTitle><CardDescription>Condominio: {condominio.nombre}</CardDescription></CardHeader>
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
                      <Link href={`/condominio/${encodeURIComponent(condominioNombre)}/etapas/${encodeURIComponent(etapaNombre)}/torres/${encodeURIComponent(torre.id)}/agregar-departamento`} className="w-full"><Button variant="outline" size="sm" className="w-full h-auto py-1.5 text-xs" disabled={isDeleting}>Gestionar Departamentos</Button></Link>
                      <div className="flex gap-2 w-full">
                        <Button variant="secondary" size="sm" className="flex-1 h-auto py-1.5 text-xs" onClick={() => handleOpenEditTorreDialog(torre)} disabled={isSupervisor || isDeleting}><Edit className="mr-1.5 h-3.5"/>Editar</Button>
                        <Button variant="destructive" size="sm" className="flex-1 h-auto py-1.5 text-xs" onClick={() => openDeleteDialog(torre)} disabled={isSupervisor || isDeleting}><TrashIcon className="mr-1.5 h-3.5"/>Eliminar</Button>
                      </div>
                    </CardFooter>
                  </Card>
                ))}
              </div>)}
          </CardContent>
        </Card>
      </div>

      {/* Edit Torre Dialog */}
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
                    <FormField control={formEdit.control} name="ingresarDetallesBancariosTorre" render={({ field }) => (<FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm"><FormLabel>Ingresar Detalles Bancarios</FormLabel><FormControl><Switch checked={field.value} onCheckedChange={field.onChange}/></FormControl></FormItem>)} />
                    {watchedIngresarDetallesTorreEdit && (
                      <div className="space-y-3 pl-2 border-l-2 ml-1">
                        <FormField control={formEdit.control} name="cuentaRecaudacionTorre" render={({ field }) => (<FormItem><FormLabel>Cta. Recaudación Torre</FormLabel><FormControl><div className="relative"><Landmark className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"/><Input placeholder="Ej: 002-123-TORRE" {...field} className="pl-10"/></div></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={formEdit.control} name="cciTorre" render={({ field }) => (<FormItem><FormLabel>CCI Torre</FormLabel><FormControl><div className="relative"><KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"/><Input placeholder="Ej: 002123TORRE..." {...field} className="pl-10"/></div></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={formEdit.control} name="nombreTitularCuentaTorre" render={({ field }) => (<FormItem><FormLabel>Titular Cta. Torre</FormLabel><FormControl><div className="relative"><UserCircleIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"/><Input placeholder="Ej: Torre Los Pinos SAC" {...field} className="pl-10"/></div></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={formEdit.control} name="bancoRecaudacionTorre" render={({ field }) => (<FormItem><FormLabel>Banco Recaudación Torre</FormLabel><div className="relative"><Banknote className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2"/><FormControl><Select onValueChange={field.onChange} value={field.value || ""} defaultValue={field.value || ""}><SelectTrigger className="pl-10"><SelectValue placeholder="Banco"/></SelectTrigger><SelectContent><SelectItem value="BCP">BCP</SelectItem><SelectItem value="BBVA">BBVA</SelectItem><SelectItem value="Interbank">Interbank</SelectItem><SelectItem value={NONE_BANK_VALUE}>Ninguno/Otro</SelectItem></SelectContent></Select></FormControl></div><FormMessage /></FormItem>)} />
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">El condominio no está configurado para cobros a nivel de torre. No se pueden editar detalles bancarios aquí.</p>
                )}
                <DialogPrimFooter className="pt-4">
                  <DialogClose asChild><Button type="button" variant="outline">Cancelar</Button></DialogClose>
                  <Button type="submit" disabled={formEdit.formState.isSubmitting || condominio.nivelCobroBancario !== 'torre'}>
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
        <AlertDialogPrimHeader><AlertDialogPrimTitle className="flex items-center gap-2"><ShieldAlert/>Confirmar Eliminación</AlertDialogPrimTitle><AlertDialogPrimDescription>Eliminar la torre <strong className="text-foreground">{torreToDelete?.nombre}</strong> y sus departamentos es irreversible. Escribe 'eliminar' para confirmar.</AlertDialogPrimDescription></AlertDialogPrimHeader>
        <div className="py-2"><Label htmlFor="delete-confirm-input" className="sr-only">Confirmar</Label><Input id="delete-confirm-input" placeholder="Escribe 'eliminar'" value={deleteConfirmInput} onChange={(e) => setDeleteConfirmInput(e.target.value)} disabled={isDeleting} className="border-destructive"/></div>
        <AlertDialogPrimFooter><AlertDialogCancel onClick={() => setIsDeleteDialogOpen(false)} disabled={isDeleting}>Cancelar</AlertDialogCancel><AlertDialogAction onClick={confirmDeleteTorre} disabled={deleteConfirmInput.toLowerCase() !== "eliminar" || isDeleting} className={buttonVariants({ variant: "destructive" })}>{isDeleting ? <Loader2 className="animate-spin mr-2"/> : <TrashIcon className="mr-2"/>}Eliminar Torre</AlertDialogAction></AlertDialogPrimFooter>
      </AlertDialogPrimContent>
    </ProtectedRouteClient>
  );
}

    