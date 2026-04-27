
"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Loader2, PlusCircle, Users, AlertTriangle, ChevronDown, ChevronUp, Edit, Trash2, ShieldAlert, Percent, History, CalendarIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth"; 
import { db } from '@/lib/firebase';
import { doc, getDoc, collection, getDocs, query, orderBy, Timestamp, setDoc, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import type { CondominioDisplayData } from "@/app/(authenticated)/condominio/page";
import type { EtapaData } from "@/app/(authenticated)/condominio/[nombre]/etapas/page";
import type { TorreData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page"; 
import { useForm, useFieldArray, type UseFormReturn, type UseFieldArrayReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { format as formatDateFns, parse as parseDateFns, startOfMonth, endOfMonth, addDays } from 'date-fns';
import { es as esLocale } from 'date-fns/locale';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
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
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";

import DepartamentoPageHeader from "@/components/condominio/departamento/DepartamentoPageHeader";
import ToggleRegistrationFormButton from "@/components/condominio/departamento/ToggleRegistrationFormButton";
import DepartamentoRegistrationForm from "@/components/condominio/departamento/DepartamentoRegistrationForm";
import DepartamentosListTable from "@/components/condominio/departamento/DepartamentosListTable";


export interface UnidadInmobiliariaAdicional {
  id?: string; 
  tipo: 'departamento' | 'estacionamiento' | 'deposito' | '';
  numero: string;
  metrosCuadrados: number;
}

export interface DepartamentoData {
  id: string; 
  numero: string; 
  propietarioNombre: string;
  inquilinoNombre?: string;
  correo: string;
  celular: string;
  unidadesAdicionales?: Omit<UnidadInmobiliariaAdicional, 'id'>[]; 
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  lectura_actual_contometro?: number;
  fecha_lectura_actual?: Timestamp;
  lectura_anterior_contometro?: number;
  fecha_lectura_anterior?: Timestamp;
  url_foto_lectura_actual?: string; 
  url_foto_lectura_anterior?: string;
  fecha_foto_lectura_actual?: Timestamp;
  fecha_foto_lectura_anterior?: Timestamp;
  participacion?: number | null; // Deprecated but kept for compatibility
  participacionCondominio?: number | null;
  participacionEtapa?: number | null;
  participacionTorre?: number | null;
  condominioId?: string;
  etapaId?: string;
  etapaNombre?: string;
  torreId?: string;
  torreNombre?: string;
}

const unidadAdicionalSchema = z.object({
  id: z.string().optional(), 
  tipo: z.enum(["departamento", "estacionamiento", "deposito", ""], { 
    errorMap: () => ({ message: "Selecciona un tipo válido." }),
  }).refine(val => val !== "", { message: "Selecciona un tipo válido." }),
  numero: z.string().min(1, "El número es obligatorio.").max(20, "Máximo 20 caracteres."),
  metrosCuadrados: z.coerce.number().min(0, "Los m² no pueden ser negativos.").default(0),
});

const baseDepartamentoFieldsSchema = {
  propietarioNombre: z.string().min(3, "Nombre del propietario es obligatorio.").max(100, "Máximo 100 caracteres."),
  inquilinoNombre: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')).nullable(),
  correo: z.union([z.string().email("Correo electrónico inválido."), z.literal("")]).optional().nullable(),
  celular: z.string().max(20, "Máximo 20 caracteres.").optional().or(z.literal('')).nullable(),
  unidadesAdicionales: z.array(unidadAdicionalSchema).optional(),
};

const createDepartamentoSchema = (condominioPorcentaje?: boolean, condominioMancomunado?: boolean) => z.object({
  numero: z.string().min(1, "El número del departamento es obligatorio.").max(20, "Máximo 20 caracteres."),
  ...baseDepartamentoFieldsSchema,
  participacionCondominio: condominioPorcentaje 
    ? z.coerce.number({ invalid_type_error: "Debe ser un número." }).min(0).max(100).optional().nullable()
    : z.coerce.number().optional().nullable(),
  participacionEtapa: condominioPorcentaje 
    ? z.coerce.number({ invalid_type_error: "Debe ser un número." }).min(0).max(100).optional().nullable()
    : z.coerce.number().optional().nullable(),
  participacionTorre: condominioPorcentaje 
    ? z.coerce.number({ invalid_type_error: "Debe ser un número." }).min(0).max(100).optional().nullable()
    : z.coerce.number().optional().nullable(),
  
  mostrarUnidades: z.boolean().optional(),
  tieneDeudaAnterior: z.boolean().optional(),
  montoDeudaAnterior: z.coerce.number().optional(),
  fechaDeudaAnterior: z.date().optional(),
  fechaVencimientoDeudaAnterior: z.date().optional(),
  fechaInicioMorosidadDeudaAnterior: z.date().optional(),
}).superRefine((data, ctx) => {
    if (data.tieneDeudaAnterior) {
        if (data.montoDeudaAnterior === undefined || data.montoDeudaAnterior <= 0) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Si hay deuda anterior, el monto es obligatorio.", path: ["montoDeudaAnterior"] });
        }
        if (!data.fechaDeudaAnterior) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Si hay deuda anterior, el periodo es obligatorio.", path: ["fechaDeudaAnterior"] });
        }
    }
    
    if (!condominioPorcentaje && !condominioMancomunado) {
        if (!data.unidadesAdicionales || data.unidadesAdicionales.length === 0) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: "Este condominio calcula por m². Debes registrar al menos una unidad.",
                path: ["unidadesAdicionales"], 
            });
        }
    }
});

const editDepartamentoSchema = (condominioPorcentaje?: boolean, condominioMancomunado?: boolean) => z.object({
  ...baseDepartamentoFieldsSchema,
  participacionCondominio: z.coerce.number().min(0).max(100).optional().nullable(),
  participacionEtapa: z.coerce.number().min(0).max(100).optional().nullable(),
  participacionTorre: z.coerce.number().min(0).max(100).optional().nullable(),
}).superRefine((data, ctx) => {
    if (!condominioPorcentaje && !condominioMancomunado) {
        if (!data.unidadesAdicionales || data.unidadesAdicionales.length === 0) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: "Este condominio calcula por m². Debes registrar al menos una unidad.",
                path: ["unidadesAdicionales"], 
            });
        }
    }
});

export type DepartamentoFormValues = z.infer<ReturnType<typeof createDepartamentoSchema>>;
export type EditDepartamentoFormValues = z.infer<ReturnType<typeof editDepartamentoSchema>>;

export default function AgregarDepartamentoPage() {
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
  
  const torreNombre = React.useMemo(() => {
    const nombreTorreParam = params?.nombreTorre;
    return typeof nombreTorreParam === 'string' ? decodeURIComponent(nombreTorreParam) : null;
  }, [params?.nombreTorre]);

  const [condominio, setCondominio] = React.useState<CondominioDisplayData | null>(null);
  const [etapa, setEtapa] = React.useState<EtapaData | null>(null);
  const [torre, setTorre] = React.useState<TorreData | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);
  const [isFormVisible, setIsFormVisible] = React.useState(false); 

  const [departamentosList, setDepartamentosList] = React.useState<DepartamentoData[]>([]);
  const [isLoadingDepartamentos, setIsLoadingDepartamentos] = React.useState(true);

  const [isEditDialogOpen, setIsEditDialogOpen] = React.useState(false);
  const [currentEditingDepartamento, setCurrentEditingDepartamento] = React.useState<DepartamentoData | null>(null);

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false);
  const [currentDeletingDepartamento, setCurrentDeletingDepartamento] = React.useState<DepartamentoData | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = React.useState("");
  const [isDeleting, setIsDeleting] = React.useState(false);

  const createDepartamentoSchemaInstance = React.useMemo(() => createDepartamentoSchema(condominio?.porcentaje, condominio?.mancomunado), [condominio?.porcentaje, condominio?.mancomunado]);
  const editDepartamentoSchemaInstance = React.useMemo(() => editDepartamentoSchema(condominio?.porcentaje, condominio?.mancomunado), [condominio?.porcentaje, condominio?.mancomunado]);

  const form = useForm<DepartamentoFormValues>({
    resolver: zodResolver(createDepartamentoSchemaInstance),
    mode: 'onChange',
    defaultValues: {
      numero: "",
      propietarioNombre: "",
      inquilinoNombre: "",
      correo: "",
      celular: "",
      unidadesAdicionales: [],
      participacionCondominio: null,
      participacionEtapa: null,
      participacionTorre: null,
      mostrarUnidades: false,
      tieneDeudaAnterior: false,
    },
  });

  const unidadesFieldArray = useFieldArray({
    control: form.control,
    name: "unidadesAdicionales",
  });

  const editForm = useForm<EditDepartamentoFormValues>({
    resolver: zodResolver(editDepartamentoSchemaInstance),
    mode: 'onChange',
  });

  const { fields: editUnidadesFields, append: editAppendUnidad, remove: editRemoveUnidad } = useFieldArray({
    control: editForm.control,
    name: "unidadesAdicionales",
  });

  const fetchDepartamentos = React.useCallback(async () => {
    if (!condominioNombre || !etapaNombre || !torreNombre) return;
    setIsLoadingDepartamentos(true);
    try {
      const deparamentosCollectionRef = collection(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreNombre, "departamentos");
      const qDepartamentos = query(deparamentosCollectionRef, orderBy("numero", "asc")); 
      const querySnapshotDepartamentos = await getDocs(qDepartamentos);
      const fetchedDepartamentos: DepartamentoData[] = [];
      querySnapshotDepartamentos.forEach((docSnap) => {
        fetchedDepartamentos.push({ id: docSnap.id, ...docSnap.data() } as DepartamentoData);
      });
      setDepartamentosList(fetchedDepartamentos);
    } catch (error) {
      console.error("Error fetching departamentos:", error);
      toast({ title: "Error al Cargar Departamentos", variant: "destructive" });
    } finally {
      setIsLoadingDepartamentos(false);
    }
  }, [condominioNombre, etapaNombre, torreNombre, toast]);

  React.useEffect(() => {
    if (!condominioNombre || !etapaNombre || !torreNombre) {
      return;
    }

    const fetchData = async () => {
      setIsLoading(true);
      try {
        const condominioDocRef = doc(db, "condominios", condominioNombre);
        const condominioSnap = await getDoc(condominioDocRef);

        if (!condominioSnap.exists()) {
          setNotFound(true);
          toast({ title: "Condominio no Encontrado", variant: "destructive" });
          router.push("/condominio");
          return;
        }
        const fetchedCondominio = { id: condominioSnap.id, ...condominioSnap.data() } as CondominioDisplayData;
        setCondominio(fetchedCondominio);

        const etapaDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre);
        const etapaSnap = await getDoc(etapaDocRef);
        if(!etapaSnap.exists()){
            setNotFound(true);
            toast({ title: "Etapa no Encontrada", variant: "destructive" });
            router.push(`/condominio/${encodeURIComponent(condominioNombre)}/etapas`);
            return;
        }
        const fetchedEtapa = { id: etapaSnap.id, ...etapaSnap.data() } as EtapaData;
        setEtapa(fetchedEtapa);

        const torreDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreNombre);
        const torreSnap = await getDoc(torreDocRef);

        if (!torreSnap.exists()) {
          setNotFound(true);
          toast({ title: "Torre no Encontrada", variant: "destructive" });
          router.push(`/condominio/${encodeURIComponent(condominioNombre)}/etapas/${encodeURIComponent(etapaNombre)}/torres`);
          return;
        }
        const fetchedTorre = { id: torreSnap.id, ...torreSnap.data() } as TorreData;
        setTorre(fetchedTorre); 
        setNotFound(false);

      } catch (error) {
        console.error("Error loading data:", error);
        setNotFound(true);
        toast({ title: "Error al Cargar Datos", variant: "destructive" });
        router.push("/condominio");
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [condominioNombre, etapaNombre, torreNombre, router, toast]);

  React.useEffect(() => {
    if (!condominioNombre || !etapaNombre || !torreNombre || !torre) { 
      return;
    }
    fetchDepartamentos();
  }, [condominioNombre, etapaNombre, torreNombre, torre, fetchDepartamentos]);

  const torreNombreParaVistaPrevia = React.useMemo(() => {
    if (!torre) return "";
    const nombreOriginalLower = torre.nombre.toLowerCase();
    if (nombreOriginalLower.startsWith("torre ")) {
      return torre.nombre.substring(6).trim();
    } else if (nombreOriginalLower.startsWith("torre") && torre.nombre.length > 5 && !torre.nombre.charAt(5).match(/\s/i)) {
      return torre.nombre.substring(5).trim();
    } else if (nombreOriginalLower === "torre") {
      return "";
    }
    return torre.nombre; 
  }, [torre]);

  async function onSubmitDepartamento(data: DepartamentoFormValues) {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", variant: "destructive"});
      return;
    }
    if (!condominioNombre || !etapaNombre || !torreNombre || !torre || !etapa || !condominio) {
      toast({ title: "Error de Contexto", variant: "destructive" });
      return;
    }
    
    const userEnteredNumero = data.numero.trim();
    const identificadorDeTorre = torreNombreParaVistaPrevia; 

    const firestoreDocumentId = `${identificadorDeTorre}-${userEnteredNumero}`;
    const departamentoDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreNombre, "departamentos", firestoreDocumentId);
    
    try {
      const departamentoDocSnap = await getDoc(departamentoDocRef);
      if (departamentoDocSnap.exists()) {
        toast({ title: "Departamento Duplicado", variant: "destructive" });
        return;
      }
      
      const batch = writeBatch(db);
      const { unidadesAdicionales, numero, tieneDeudaAnterior, montoDeudaAnterior, fechaDeudaAnterior, fechaVencimientoDeudaAnterior, fechaInicioMorosidadDeudaAnterior, mostrarUnidades, ...mainDeptoData } = data;
      
      const deptoDataToSave: Partial<DepartamentoData> = {
        numero: userEnteredNumero, 
        propietarioNombre: mainDeptoData.propietarioNombre,
        inquilinoNombre: mainDeptoData.inquilinoNombre || "",
        correo: mainDeptoData.correo || "",
        celular: mainDeptoData.celular || "",
        createdAt: Timestamp.fromDate(new Date()),
        unidadesAdicionales: [],
        condominioId: condominio.id,
        etapaId: etapa.id,
        etapaNombre: etapa.nombre,
        torreId: torre.id,
        torreNombre: torre.nombre,
        participacionCondominio: data.participacionCondominio ?? null,
        participacionEtapa: data.participacionEtapa ?? null,
        participacionTorre: data.participacionTorre ?? null,
      };
      
      if (unidadesAdicionales && unidadesAdicionales.length > 0) {
        deptoDataToSave.unidadesAdicionales = unidadesAdicionales.map(unidad => ({
          tipo: unidad.tipo,
          numero: unidad.numero.toUpperCase(),
          metrosCuadrados: Number(unidad.metrosCuadrados),
        }));
      }
      
      batch.set(departamentoDocRef, deptoDataToSave as Record<string, any>);
      
      if (tieneDeudaAnterior && montoDeudaAnterior && fechaDeudaAnterior) {
        const periodoId = formatDateFns(fechaDeudaAnterior, 'yyyy-MM');
        const reciboHistoricoRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreNombre, "departamentos", firestoreDocumentId, "recibos_historicos", periodoId);
        const deudaData = {
            montoTotal: montoDeudaAnterior,
            fechaVencimiento: fechaVencimientoDeudaAnterior ? Timestamp.fromDate(fechaVencimientoDeudaAnterior) : Timestamp.fromDate(endOfMonth(new Date())),
            fechaInicioMorosidad: fechaInicioMorosidadDeudaAnterior ? Timestamp.fromDate(fechaInicioMorosidadDeudaAnterior) : Timestamp.fromDate(addDays(endOfMonth(new Date()), 1)),
            fechaGeneracion: Timestamp.now(),
            estado: 'Vencido',
            periodo: `Migración ${formatDateFns(fechaDeudaAnterior, 'MMMM yyyy', { locale: esLocale })}`,
            condominioIdAplicable: condominioNombre,
            deptoInfoSnapshot: { id: firestoreDocumentId, nombreCliente: data.propietarioNombre, numeroDepto: userEnteredNumero, etapaId: etapaNombre, etapaNombre: etapa?.nombre, torreId: torreNombre, torreNombre: torre?.nombre }
        };
        batch.set(reciboHistoricoRef, deudaData);
      }

      await batch.commit();
      toast({ title: "Departamento Guardado" });
      form.reset();
      fetchDepartamentos(); 
    } catch (error: any) {
      console.error("Error saving departamento:", error);
      toast({ title: "Error al Guardar", description: error.message, variant: "destructive" });
    }
  }

  const handleOpenEditDialog = (depto: DepartamentoData) => {
    if (isSupervisor) return;
    setCurrentEditingDepartamento(depto);
    
    let unidadesParaForm = (depto.unidadesAdicionales || []).map(ua => ({
      tipo: ua.tipo || "",
      numero: ua.numero || "",
      metrosCuadrados: Number(ua.metrosCuadrados) || 0,
      id: `client-${Date.now()}-${Math.random()}`
    }));

    const dataToReset: EditDepartamentoFormValues = {
        propietarioNombre: depto.propietarioNombre || "",
        inquilinoNombre: depto.inquilinoNombre || "",
        correo: depto.correo || "",
        celular: depto.celular || "",
        participacionCondominio: depto.participacionCondominio ?? null,
        participacionEtapa: depto.participacionEtapa ?? null,
        participacionTorre: depto.participacionTorre ?? null,
        unidadesAdicionales: unidadesParaForm,
    };

    editForm.reset(dataToReset);
    setIsEditDialogOpen(true);
    setTimeout(() => editForm.trigger(), 100);
  };

  async function onSubmitEdit(data: EditDepartamentoFormValues) {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", variant: "destructive"});
      return;
    }
    if (!condominioNombre || !etapaNombre || !torreNombre || !currentEditingDepartamento || !condominio || !etapa || !torre) {
      toast({ title: "Error de Contexto", variant: "destructive" });
      return;
    }

    const departamentoDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreNombre, "departamentos", currentEditingDepartamento.id);
    
    try {
      const { unidadesAdicionales, ...mainDeptoData } = data;
      const deptoDataToUpdate: Partial<DepartamentoData> = {
        propietarioNombre: mainDeptoData.propietarioNombre,
        inquilinoNombre: mainDeptoData.inquilinoNombre || "",
        correo: mainDeptoData.correo || "",
        celular: mainDeptoData.celular || "",
        updatedAt: Timestamp.fromDate(new Date()),
        unidadesAdicionales: [],
        participacionCondominio: data.participacionCondominio ?? null,
        participacionEtapa: data.participacionEtapa ?? null,
        participacionTorre: data.participacionTorre ?? null,
      };

      if (unidadesAdicionales && unidadesAdicionales.length > 0) {
        deptoDataToUpdate.unidadesAdicionales = unidadesAdicionales.map(unidad => ({
          tipo: unidad.tipo,
          numero: unidad.numero.toUpperCase(), 
          metrosCuadrados: Number(unidad.metrosCuadrados),
        }));
      }

      await updateDoc(departamentoDocRef, deptoDataToUpdate as Record<string, any>);

      toast({ title: "Departamento Actualizado" });
      fetchDepartamentos();
      setIsEditDialogOpen(false);
      setCurrentEditingDepartamento(null);
    } catch (error: any) {
      console.error("Error updating departamento:", error);
      toast({ title: "Error al Actualizar", description: error.message, variant: "destructive" });
    }
  }

  const handleOpenDeleteDialog = (depto: DepartamentoData) => {
    if (isSupervisor) return;
    setCurrentDeletingDepartamento(depto);
    setDeleteConfirmInput("");
    setIsDeleteDialogOpen(true);
  };

  const confirmDeleteDepartamento = async () => {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", variant: "destructive"});
      return;
    }
    if (!condominioNombre || !etapaNombre || !torreNombre || !currentDeletingDepartamento || deleteConfirmInput.toLowerCase() !== "eliminar") {
      toast({ title: "Confirmación Incorrecta", variant: "destructive" });
      return;
    }
    setIsDeleting(true);
    try {
      const departamentoDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreNombre, "departamentos", currentDeletingDepartamento.id);
      await deleteDoc(departamentoDocRef);
      toast({ title: "Departamento Eliminado" });
      fetchDepartamentos();
    } catch (error: any) {
      console.error("Error deleting departamento:", error);
      toast({ title: "Error al Eliminar", description: error.message, variant: "destructive" });
    } finally {
      setIsDeleting(false);
      setIsDeleteDialogOpen(false);
      setCurrentDeletingDepartamento(null);
      setDeleteConfirmInput("");
    }
  };

  const watchedNumeroDepto = form.watch("numero");
  const previewText = watchedNumeroDepto ? (torreNombreParaVistaPrevia ? `${torreNombreParaVistaPrevia}-${watchedNumeroDepto}` : watchedNumeroDepto) : (torreNombreParaVistaPrevia ? `${torreNombreParaVistaPrevia}-...` : '...');

  if (isLoading) {
    return <div className="flex h-full flex-grow items-center justify-center"><Loader2 className="h-12 w-12 animate-spin text-primary" /><p className="ml-3 text-muted-foreground">Cargando...</p></div>;
  }

  if (notFound || !condominio || !etapa || !torre) {
    return (
      <div className="flex h-full flex-grow flex-col items-center justify-center text-center">
        <AlertTriangle className="h-16 w-16 text-destructive mb-4" />
        <h2 className="text-2xl font-semibold">Información no Encontrada</h2>
        <Link href={`/condominio/${encodeURIComponent(condominioNombre || '')}/etapas/${encodeURIComponent(etapaNombre || '')}/torres`} passHref className="mt-6">
          <Button variant="outline"><ArrowLeft className="mr-2 h-4 w-4" /> Volver a Torres</Button>
        </Link>
      </div>
    );
  }

  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor']}>
      <div className="flex flex-col gap-2 sm:gap-3 md:gap-4 lg:gap-5">
        
        <DepartamentoPageHeader
          condominioNombre={condominio.nombre}
          etapaNombre={etapa.nombre}
          torreNombreOriginal={torre.nombre}
          backLinkHref={`/condominio/${encodeURIComponent(condominio.nombre)}/etapas/${encodeURIComponent(etapa.nombre)}/torres`}
        />
        
        {!isSupervisor && (
          <Card className="shadow-lg w-full">
            <CardHeader>
              <CardTitle>Registrar Departamentos y Propietarios</CardTitle>
              <CardDescription>
                Añade nuevos departamentos para la Torre {torre.nombre} en la Etapa {etapa.nombre}.
                {condominio.porcentaje && <span className="block text-primary font-semibold mt-1">Este condominio requiere % de participación.</span>}
                {!condominio.porcentaje && !condominio.mancomunado && <span className="block text-primary font-semibold mt-1">Este condominio requiere registrar el área de cada unidad.</span>}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ToggleRegistrationFormButton
                isFormVisible={isFormVisible}
                onClick={() => setIsFormVisible(!isFormVisible)}
              />

              {isFormVisible && (
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmitDepartamento)}>
                    <DepartamentoRegistrationForm
                      form={form}
                      unidadesFieldArray={unidadesFieldArray}
                      torreNombreParaVistaPrevia={torreNombreParaVistaPrevia}
                      previewText={previewText}
                      torreNombreOriginal={torre.nombre}
                      etapaNombreOriginal={etapa.nombre}
                      condominioPorcentaje={condominio.porcentaje || false}
                      condominioMancomunado={condominio.mancomunado || false}
                    />
                     <Button type="submit" disabled={!form.formState.isValid || form.formState.isSubmitting} className="w-full mt-6">
                      {form.formState.isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4" />}
                      Guardar Departamento
                    </Button>
                  </form>
                </Form>
              )}
            </CardContent>
          </Card>
        )}

        <DepartamentosListTable
          torreNombre={torre.nombre}
          etapaNombre={etapa.nombre}
          departamentosList={departamentosList}
          isLoadingDepartamentos={isLoadingDepartamentos}
          handleOpenEditDialog={handleOpenEditDialog}
          handleOpenDeleteDialog={handleOpenDeleteDialog}
          isSupervisor={isSupervisor}
          condominioPorcentaje={!!condominio.porcentaje}
        />

      </div>

      {!isSupervisor && currentEditingDepartamento && (
        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Editar Departamento: {currentEditingDepartamento?.id}</DialogTitle>
              <DialogDescription>Modifica los detalles del departamento.</DialogDescription>
            </DialogHeader>
            <Form {...editForm}>
                <form onSubmit={editForm.handleSubmit(onSubmitEdit)} className="space-y-4 max-h-[70vh] overflow-y-auto p-1">
                  <FormField
                    control={editForm.control}
                    name="propietarioNombre"
                    render={({ field }) => (
                      <FormItem><FormLabel>Nombre del Propietario (Titular)</FormLabel><FormControl><Input placeholder="Juan Pérez" {...field} /></FormControl><FormMessage /></FormItem>
                    )}
                  />
                  <FormField
                    control={editForm.control}
                    name="inquilinoNombre"
                    render={({ field }) => (
                      <FormItem><FormLabel>Nombre del Inquilino (Opcional)</FormLabel><FormControl><Input placeholder="María Luna" {...field} value={field.value || ""} /></FormControl><FormMessage /></FormItem>
                    )}
                  />
                  <FormField
                    control={editForm.control}
                    name="correo"
                    render={({ field }) => (
                      <FormItem><FormLabel>Correo Electrónico (Opcional)</FormLabel><FormControl><Input type="email" placeholder="correo@ejemplo.com" {...field} value={field.value || ""} /></FormControl><FormMessage /></FormItem>
                    )}
                  />
                  <FormField
                    control={editForm.control}
                    name="celular"
                    render={({ field }) => (
                      <FormItem><FormLabel>Celular (Opcional)</FormLabel><FormControl><Input type="tel" placeholder="987654321" {...field} value={field.value || ""} /></FormControl><FormMessage /></FormItem>
                    )}
                  />

                  {condominio?.porcentaje && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border p-3 rounded-lg bg-muted/20">
                      <FormField
                        control={editForm.control}
                        name="participacionCondominio"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="flex items-center gap-1 text-xs"><Percent className="h-3 w-3" />% Condominio</FormLabel>
                            <FormControl><Input type="number" step="0.0001" {...field} value={field.value ?? ""} onChange={e => field.onChange(e.target.value === '' ? null : parseFloat(e.target.value))} className="h-8 text-xs" /></FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={editForm.control}
                        name="participacionEtapa"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="flex items-center gap-1 text-xs"><Percent className="h-3 w-3" />% Etapa</FormLabel>
                            <FormControl><Input type="number" step="0.0001" {...field} value={field.value ?? ""} onChange={e => field.onChange(e.target.value === '' ? null : parseFloat(e.target.value))} className="h-8 text-xs" /></FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={editForm.control}
                        name="participacionTorre"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="flex items-center gap-1 text-xs"><Percent className="h-3 w-3" />% Torre</FormLabel>
                            <FormControl><Input type="number" step="0.0001" {...field} value={field.value ?? ""} onChange={e => field.onChange(e.target.value === '' ? null : parseFloat(e.target.value))} className="h-8 text-xs" /></FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  )}
                  
                  <div className="mt-6 space-y-4 border-t pt-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-medium">Unidades Inmobiliarias</h3>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => editAppendUnidad({ id: `edit-temp-${Date.now()}-${Math.random()}`, tipo: '' as any, numero: '', metrosCuadrados: 0 })}
                      >
                        <PlusCircle className="mr-2 h-4 w-4" />
                        Agregar Unidad
                      </Button>
                    </div>

                    {editUnidadesFields.length === 0 && !condominio?.porcentaje && !condominio?.mancomunado && (
                      <p className="text-sm text-destructive font-medium bg-destructive/10 p-2 rounded-md">
                        Es obligatorio registrar al menos una unidad con su área (m²) para guardar cambios.
                      </p>
                    )}

                    {editUnidadesFields.map((item, index) => (
                      <Card key={item.id} className="p-4 shadow-sm bg-muted/50">
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 items-start">
                          <FormField
                            control={editForm.control}
                            name={`unidadesAdicionales.${index}.tipo`}
                            render={({ field: tipoField }) => (
                              <FormItem>
                                <FormLabel>Tipo Unidad</FormLabel>
                                <Select onValueChange={tipoField.onChange} defaultValue={tipoField.value}>
                                  <FormControl><SelectTrigger><SelectValue placeholder="Seleccionar tipo" /></SelectTrigger></FormControl>
                                  <SelectContent>
                                    <SelectItem value="departamento">Departamento</SelectItem>
                                    <SelectItem value="estacionamiento">Estacionamiento</SelectItem>
                                    <SelectItem value="deposito">Depósito</SelectItem>
                                  </SelectContent>
                                </Select>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={editForm.control}
                            name={`unidadesAdicionales.${index}.numero`}
                            render={({ field: numeroField }) => (
                              <FormItem><FormLabel>Número</FormLabel><FormControl><Input placeholder="E-10" {...numeroField} onChange={(e) => numeroField.onChange(e.target.value.toUpperCase())} /></FormControl><FormMessage /></FormItem>
                            )}
                          />
                          <FormField
                            control={editForm.control}
                            name={`unidadesAdicionales.${index}.metrosCuadrados`}
                            render={({ field: m2Field }) => (
                              <FormItem><FormLabel>m²</FormLabel><FormControl><Input type="number" placeholder="12.5" {...m2Field} onChange={e => m2Field.onChange(parseFloat(e.target.value) || 0)} /></FormControl><FormMessage /></FormItem>
                            )}
                          />
                        </div>
                        <Button type="button" variant="destructive" size="sm" onClick={() => editRemoveUnidad(index)} className="mt-3"><Trash2 className="mr-1.5 h-3.5 w-3.5" /> Quitar Unidad</Button>
                      </Card>
                    ))}
                  </div>

                  <DialogFooter className="pt-4">
                    <DialogClose asChild><Button type="button" variant="outline">Cancelar</Button></DialogClose>
                    <Button type="submit" disabled={!editForm.formState.isValid || editForm.formState.isSubmitting}>
                      {editForm.formState.isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null} Guardar Cambios
                    </Button>
                  </DialogFooter>
                </form>
            </Form>
          </DialogContent>
        </Dialog>
      )}

      {!isSupervisor && currentDeletingDepartamento && (
        <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
          <AlertDialogPrimContent>
            <AlertDialogPrimHeader><AlertDialogPrimTitle>¿Confirmar Eliminación?</AlertDialogPrimTitle><AlertDialogPrimDescription>Estás a punto de eliminar el departamento N° <strong className="text-foreground">{currentDeletingDepartamento?.id}</strong>. Esta acción no se puede deshacer.</AlertDialogPrimDescription></AlertDialogPrimHeader>
            <div className="py-2"><Label htmlFor="delete-confirm-input" className="sr-only">Escribe "eliminar"</Label><Input id="delete-confirm-input" placeholder='Escribe "eliminar"' value={deleteConfirmInput} onChange={(e) => setDeleteConfirmInput(e.target.value)} disabled={isDeleting} className="border-destructive focus:ring-destructive/50" /></div>
            <AlertDialogPrimFooter><AlertDialogCancel onClick={() => setIsDeleteDialogOpen(false)} disabled={isDeleting}>Cancelar</AlertDialogCancel><AlertDialogAction onClick={confirmDeleteDepartamento} disabled={deleteConfirmInput.toLowerCase() !== "eliminar" || isDeleting} className={buttonVariants({ variant: "destructive" })}>{isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />} Eliminar Departamento</AlertDialogAction></AlertDialogPrimFooter>
          </AlertDialogPrimContent>
        </AlertDialog>
      )}

    </ProtectedRouteClient>
  );
}
