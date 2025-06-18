
"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, PlusCircle, Loader2, AlertTriangle, Building2, Layers, Hash, ShieldAlert, Trash2 as TrashIcon, Landmark, Banknote, KeyRound, UserCircle as UserCircleIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { db } from '@/lib/firebase';
import { doc, getDoc, collection, getDocs, query, orderBy, Timestamp, setDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import type { CondominioDisplayData } from "@/app/(authenticated)/condominio/page";
import type { EtapaData } from "@/app/(authenticated)/condominio/[nombre]/etapas/page";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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

export interface TorreData {
  id: string; 
  nombre: string;
  createdAt?: Timestamp;
  // Campos bancarios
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

  const condominioNombre = React.useMemo(() => {
    const nombreParam = params?.nombre;
    return typeof nombreParam === 'string' ? decodeURIComponent(nombreParam) : null;
  }, [params?.nombre]);

  const etapaNombre = React.useMemo(() => {
    const nombreEtapaParam = params?.nombreEtapa;
    return typeof nombreEtapaParam === 'string' ? decodeURIComponent(nombreEtapaParam) : null;
  }, [params?.nombreEtapa]);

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

  const form = useForm<CreateTorreFormValues>({
    resolver: zodResolver(createTorreSchema),
    defaultValues: { 
      nombreTorre: "",
      ingresarDetallesBancariosTorre: false,
      cuentaRecaudacionTorre: "",
      cciTorre: "",
      nombreTitularCuentaTorre: "",
      bancoRecaudacionTorre: "",
    },
  });

  const watchedIngresarDetallesTorre = form.watch("ingresarDetallesBancariosTorre");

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

  React.useEffect(() => {
    fetchData();
  }, [fetchData]);

  React.useEffect(() => {
    if (condominio && etapa && !notFound) {
      fetchTorres();
    }
  }, [condominio, etapa, notFound, fetchTorres]);

  async function onSubmitTorre(data: CreateTorreFormValues) {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", description: "Los supervisores no pueden crear torres.", variant: "destructive"});
      return;
    }
    if (!condominioNombre || !etapaNombre || !condominio) return;

    const torreIdentifier = data.nombreTorre.trim().toUpperCase(); 
    if (!torreIdentifier) {
        form.setError("nombreTorre", { type: "manual", message: "El identificador de la torre no puede estar vacío."});
        return;
    }
    const fullTorreNombre = `Torre ${torreIdentifier}`;

    try {
      const torreDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", fullTorreNombre);
      const torreDocSnap = await getDoc(torreDocRef);
      if (torreDocSnap.exists()) {
        toast({ title: "Torre Duplicada", description: `La torre "${fullTorreNombre}" ya existe en esta etapa. Elige un identificador único.`, variant: "destructive" });
        return;
      }
      
      const torreDataToSave: Omit<TorreData, 'id'> = {
        nombre: fullTorreNombre,
        createdAt: Timestamp.fromDate(new Date()),
      };

      if (condominio.nivelCobroBancario === 'torre' && data.ingresarDetallesBancariosTorre) {
        torreDataToSave.ingresarDetallesBancariosTorre = true;
        torreDataToSave.cuentaRecaudacionTorre = data.cuentaRecaudacionTorre || "";
        torreDataToSave.cciTorre = data.cciTorre || "";
        torreDataToSave.nombreTitularCuentaTorre = data.nombreTitularCuentaTorre || "";
        torreDataToSave.bancoRecaudacionTorre = (data.bancoRecaudacionTorre && data.bancoRecaudacionTorre !== NONE_BANK_VALUE) ? data.bancoRecaudacionTorre : "";
      } else {
        torreDataToSave.ingresarDetallesBancariosTorre = false;
        torreDataToSave.cuentaRecaudacionTorre = "";
        torreDataToSave.cciTorre = "";
        torreDataToSave.nombreTitularCuentaTorre = "";
        torreDataToSave.bancoRecaudacionTorre = "";
      }

      await setDoc(torreDocRef, torreDataToSave);
      toast({ title: "Torre Creada", description: `La torre "${fullTorreNombre}" ha sido creada en la etapa ${etapaNombre}.` });
      form.reset({
        nombreTorre: "",
        ingresarDetallesBancariosTorre: false,
        cuentaRecaudacionTorre: "",
        cciTorre: "",
        nombreTitularCuentaTorre: "",
        bancoRecaudacionTorre: "",
      });
      fetchTorres(); 
    } catch (error) {
      console.error("Error creating torre:", error);
      toast({ title: "Error al Crear Torre", description: "No se pudo crear la torre.", variant: "destructive" });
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
    if (!condominioNombre || !etapaNombre || !torreToDelete || deleteConfirmInput.toLowerCase() !== "eliminar") {
      toast({
        title: "Confirmación Incorrecta",
        description: "Debes escribir 'eliminar' para confirmar la eliminación.",
        variant: "destructive",
      });
      return;
    }

    setIsDeleting(true);
    toast({ title: "Eliminando Torre...", description: `La torre "${torreToDelete.nombre}" y todos sus departamentos se están eliminando.` });

    try {
      const batch = writeBatch(db);
      const torreDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreToDelete.id);
      
      const deptosPath = `condominios/${condominioNombre}/etapas/${etapaNombre}/torres/${torreToDelete.id}/departamentos`;
      const deptosQuery = query(collection(db, deptosPath));
      const deptosSnap = await getDocs(deptosQuery);
      deptosSnap.forEach((deptoDoc) => {
        batch.delete(deptoDoc.ref);
      });
      
      batch.delete(torreDocRef);
      
      await batch.commit();

      toast({ title: "Torre Eliminada", description: `La torre "${torreToDelete.nombre}" y sus departamentos han sido eliminados.` });
      fetchTorres(); 
    } catch (error) {
      console.error("Error deleting torre and its departments:", error);
      toast({ title: "Error al Eliminar Torre", description: "No se pudo eliminar la torre y sus departamentos.", variant: "destructive" });
    } finally {
      setIsDeleting(false);
      setIsDeleteDialogOpen(false);
      setTorreToDelete(null);
      setDeleteConfirmInput("");
    }
  };
  
  const watchedNombreTorreIdentifier = form.watch("nombreTorre");
  const previewTorreText = watchedNombreTorreIdentifier ? `Torre ${watchedNombreTorreIdentifier.toUpperCase()}` : 'Torre ...';


  if (isLoading) {
    return (
      <div className="flex h-full flex-grow flex-col items-center justify-center bg-background">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando datos de la etapa...</p>
      </div>
    );
  }

  if (notFound || !condominio || !etapa) {
    return (
      <div className="flex flex-col items-center justify-center h-screen text-center">
        <AlertTriangle className="h-16 w-16 text-destructive mb-4" />
        <h2 className="text-2xl font-semibold mb-2">Información no Encontrada</h2>
        <p className="text-muted-foreground mb-6">
          No se pudo cargar la información del condominio o la etapa especificada.
        </p>
        <Link href="/condominio"><Button variant="outline"><ArrowLeft className="mr-2 h-4 w-4" /> Volver a Gestión de Condominios</Button></Link>
      </div>
    );
  }

  return (
    <ProtectedRouteClient expectedRole={role === 'supervisor' ? "supervisor" : "gerente"}>
      <div className="flex flex-col gap-3 sm:gap-4 md:gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
          <div className="bg-secondary p-1.5 sm:p-2 md:p-3 rounded-lg shadow-md flex-grow min-w-0 w-full">
            <div className="flex items-center gap-1 sm:gap-2">
              <Building2 className="h-5 w-5 sm:h-6 md:h-7 text-primary flex-shrink-0" />
              <h1 className="text-lg sm:text-xl md:text-2xl font-bold text-foreground whitespace-normal" title={`Gestionar Torres: ${etapa.nombre} (Condominio: ${condominio.nombre})`}>
                Torres en Etapa: {etapa.nombre} (Condominio: {condominio.nombre})
              </h1>
            </div>
          </div>
          <Link href={`/condominio/${encodeURIComponent(condominio.nombre)}/etapas`} className="flex-shrink-0 w-full sm:w-auto">
            <Button variant="outline" className="w-full sm:w-auto" disabled={isDeleting}><ArrowLeft className="mr-2 h-4 w-4" /> Volver a Etapas</Button>
          </Link>
        </div>
        
        <Card className="shadow-lg w-full">
          <CardHeader>
            <CardTitle>Añadir Nueva Torre Manualmente a Etapa: {etapa.nombre}</CardTitle>
            <CardDescription className="whitespace-normal">Ingresa el identificador para una nueva torre en {condominio.nombre}, Etapa {etapa.nombre}. El nombre final será "Torre [identificador]".
            {condominio.nivelCobroBancario === 'torre' && (
                <span className="block mt-1 text-primary font-medium">Este condominio tiene los cobros configurados por torre. Puedes añadir detalles bancarios.</span>
            )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <fieldset disabled={isSupervisor}>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmitTorre)} className="space-y-4">
                  <div className="flex flex-col sm:flex-row gap-4 sm:items-end">
                    <FormField
                      control={form.control}
                      name="nombreTorre"
                      render={({ field }) => (
                        <FormItem className="flex-grow w-full">
                          <FormLabel htmlFor="nombreTorreIdentifier" className="sr-only">Identificador de la Torre</FormLabel>
                          <div className="flex items-stretch gap-0 border border-input rounded-md overflow-hidden focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
                            <span className="px-3 py-2 bg-muted text-sm text-muted-foreground whitespace-nowrap flex items-center border-r">
                              Torre&nbsp;
                            </span>
                            <FormControl className="flex-grow">
                              <Input
                                id="nombreTorreIdentifier"
                                placeholder="Ej: A, B, C, D, E"
                                {...field}
                                value={field.value} 
                                onChange={(e) => {
                                  field.onChange(e.target.value.toUpperCase()); 
                                }}
                                className="border-0 shadow-none focus-visible:ring-0 rounded-none h-full py-2"
                                autoComplete="off"
                                disabled={isSupervisor || isDeleting}
                              />
                            </FormControl>
                            <span className="px-3 py-2 bg-muted text-sm text-foreground whitespace-nowrap flex items-center border-l min-w-[120px] justify-center">
                              {previewTorreText}
                            </span>
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button type="submit" disabled={isSupervisor || form.formState.isSubmitting || isDeleting} className="w-full sm:w-auto flex-shrink-0 mt-4 sm:mt-0">
                      {form.formState.isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4" />}
                      Añadir Torre
                    </Button>
                  </div>

                  {condominio.nivelCobroBancario === 'torre' && (
                    <div className="space-y-4 pt-4 border-t mt-4">
                        <FormField
                        control={form.control}
                        name="ingresarDetallesBancariosTorre"
                        render={({ field }) => (
                            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm bg-muted/30">
                                <div className="space-y-0.5">
                                    <FormLabel className="text-sm">Ingresar Detalles Bancarios para esta Torre</FormLabel>
                                </div>
                                <FormControl>
                                    <Switch
                                        checked={field.value}
                                        onCheckedChange={field.onChange}
                                        disabled={isSupervisor || isDeleting}
                                    />
                                </FormControl>
                            </FormItem>
                        )}
                        />
                      {watchedIngresarDetallesTorre && (
                        <>
                          <FormField control={form.control} name="cuentaRecaudacionTorre" render={({ field }) => (<FormItem><FormLabel>Cta. Recaudación Torre</FormLabel><FormControl><div className="relative"><Landmark className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input placeholder="Ej: 002-123-TORRE" {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={form.control} name="cciTorre" render={({ field }) => (<FormItem><FormLabel>CCI Torre</FormLabel><FormControl><div className="relative"><KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input placeholder="Ej: 002123TORRE..." {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={form.control} name="nombreTitularCuentaTorre" render={({ field }) => (<FormItem><FormLabel>Titular Cta. Torre</FormLabel><FormControl><div className="relative"><UserCircleIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input placeholder="Ej: Torre Los Pinos SAC" {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={form.control} name="bancoRecaudacionTorre" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Banco Recaudación Torre</FormLabel>
                                <div className="relative">
                                <Banknote className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                <FormControl>
                                    <Select onValueChange={field.onChange} value={field.value || ""} defaultValue={field.value || ""} disabled={isSupervisor || isDeleting}>
                                    <SelectTrigger className="pl-10"><SelectValue placeholder="Seleccionar banco" /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="BCP">BCP</SelectItem><SelectItem value="BBVA">BBVA</SelectItem><SelectItem value="Interbank">Interbank</SelectItem>
                                        <SelectItem value="MiBanco">MiBanco</SelectItem><SelectItem value="Scotiabank">Scotiabank</SelectItem><SelectItem value="Banco de la Nacion">Banco de la Nación</SelectItem>
                                        <SelectItem value={NONE_BANK_VALUE}>Ninguno/Otro</SelectItem>
                                    </SelectContent>
                                    </Select>
                                </FormControl>
                                </div><FormMessage />
                            </FormItem>
                          )} />
                        </>
                      )}
                    </div>
                  )}
                </form>
              </Form>
            </fieldset>
            {isSupervisor && (
                <p className="text-xs text-destructive mt-2">Los supervisores no pueden añadir torres.</p>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-lg w-full mt-4 sm:mt-6">
          <CardHeader>
            <CardTitle>Torres Existentes en Etapa: {etapa.nombre}</CardTitle>
             <CardDescription className="whitespace-normal">
              Condominio: {condominio.nombre}
              {condominio.numeroEtapas && (
                <span className="ml-2">
                  <Layers className="inline-block h-4 w-4 mr-1 text-muted-foreground" />
                  Total Etapas: {condominio.numeroEtapas}
                </span>
              )}
              {condominio.numeroTorres && (
                <span className="ml-2">
                  <Building2 className="inline-block h-4 w-4 mr-1 text-muted-foreground" />
                  Total Torres (Condominio): {condominio.numeroTorres}
                </span>
              )}
              <span className="ml-2">
                <Hash className="inline-block h-4 w-4 mr-1 text-muted-foreground" />
                Total Unidades (Condominio): {condominio.numeroUnidades}
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoadingTorres ? (
              <div className="flex justify-center items-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="ml-3 text-muted-foreground">Cargando torres...</p>
              </div>
            ) : torresList.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                No hay torres creadas para esta etapa aún.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {torresList.map((torre) => (
                  <Card key={torre.id} className="shadow-md flex flex-col">
                    <CardHeader className="flex-grow">
                      <CardTitle className="flex items-center gap-2">
                        <Building2 className="h-5 w-5 text-primary flex-shrink-0" />
                        <span title={torre.nombre} className="whitespace-normal">{torre.nombre}</span>
                      </CardTitle>
                      {condominio.nivelCobroBancario === 'torre' && torre.ingresarDetallesBancariosTorre && (
                        <CardDescription className="text-xs text-green-600 flex items-center gap-1 mt-1">
                            <Landmark className="h-3 w-3"/> Detalles bancarios definidos
                        </CardDescription>
                      )}
                    </CardHeader>
                    <CardFooter className="flex flex-col gap-2 pt-4 mt-auto">
                       <Link href={`/condominio/${encodeURIComponent(condominioNombre!)}/etapas/${encodeURIComponent(etapaNombre!)}/torres/${encodeURIComponent(torre.id)}/agregar-departamento`} className="w-full">
                        <Button 
                            variant="outline" 
                            size="sm" 
                            className="w-full h-auto py-1.5 text-xs flex items-center justify-center whitespace-normal text-center leading-tight"
                            disabled={isDeleting}
                        >
                          Gestionar Departamentos
                        </Button>
                      </Link>
                      <Button 
                        variant="destructive" 
                        size="sm"
                        onClick={() => openDeleteDialog(torre)} 
                        className="w-full h-auto py-1.5 text-xs flex items-center justify-center whitespace-normal text-center leading-tight"
                        disabled={isSupervisor || form.formState.isSubmitting || isDeleting}
                      >
                        <TrashIcon className="mr-2 h-4 w-4" /> Eliminar Torre
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
                <ShieldAlert className="h-6 w-6 text-destructive"/>
                ¿Confirmar Eliminación de Torre?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="text-justify space-y-2">
                <div>
                  Estás a punto de eliminar la torre <strong className="text-foreground">{torreToDelete?.nombre}</strong>. Esta acción{" "}
                  <strong className="text-destructive">no se puede deshacer</strong> y eliminará permanentemente:
                </div>
                <ul className="list-disc list-inside my-2 text-sm text-muted-foreground bg-destructive/10 p-3 rounded-md">
                  <li>La torre misma y sus datos bancarios (si los tiene).</li>
                  <li>Todos los departamentos y sus datos asociados dentro de esta torre.</li>
                </ul>
                <div>
                  Para confirmar esta acción, por favor escribe la palabra <strong className="text-foreground">eliminar</strong> en el campo de abajo.
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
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
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setIsDeleteDialogOpen(false)} disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteTorre}
              disabled={deleteConfirmInput.toLowerCase() !== "eliminar" || isDeleting}
              className={buttonVariants({ variant: "destructive" })}
            >
              {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <TrashIcon className="mr-2 h-4 w-4" />}
              Eliminar Torre Permanentemente
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </ProtectedRouteClient>
  );
}
