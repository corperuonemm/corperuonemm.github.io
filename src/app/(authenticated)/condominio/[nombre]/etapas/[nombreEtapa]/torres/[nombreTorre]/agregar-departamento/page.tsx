
"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Loader2, PlusCircle, Users, AlertTriangle, ChevronDown, ChevronUp, Edit, Trash2, ShieldAlert, Percent, History, CalendarIcon, FileUp, FileDown } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth"; // Import useAuth
import { db } from '@/lib/firebase';
import { doc, getDoc, collection, getDocs, query, orderBy, Timestamp, setDoc, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import type { CondominioDisplayData } from "@/app/(authenticated)/condominio/page";
import type { EtapaData } from "@/app/(authenticated)/condominio/[nombre]/etapas/page";
import type { TorreData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page"; 
import { useForm, useFieldArray, type UseFormReturn, type UseFieldArrayReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { format as formatDateFns, parse as parseDateFns, startOfMonth } from 'date-fns';
import { es as esLocale } from 'date-fns/locale';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
// Table components are now in DepartamentosListTable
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
import * as XLSX from 'xlsx';


// Import new components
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
  participacion?: number | null;
}

const unidadAdicionalSchema = z.object({
  id: z.string().optional(), 
  tipo: z.enum(["departamento", "estacionamiento", "deposito", ""], { 
    errorMap: () => ({ message: "Selecciona un tipo válido." }),
  }).refine(val => val !== "", { message: "Selecciona un tipo válido." }),
  numero: z.string().min(1, "El número es obligatorio.").max(20, "Máximo 20 caracteres."),
  metrosCuadrados: z.coerce.number().positive("Los m² deben ser un número positivo.").min(0.1, "Mínimo 0.1 m²."),
});

const baseDepartamentoFieldsSchema = {
  propietarioNombre: z.string().min(3, "Nombre del propietario es obligatorio.").max(100, "Máximo 100 caracteres."),
  inquilinoNombre: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  correo: z.string().email("Correo electrónico inválido.").min(1, "El correo es obligatorio."),
  celular: z.string().min(7, "Número de celular inválido.").max(20, "Máximo 20 caracteres."),
  unidadesAdicionales: z.array(unidadAdicionalSchema).optional(),
};

export type DepartamentoFormValues = z.infer<ReturnType<typeof createDepartamentoSchema>>;

const createDepartamentoSchema = (condominioPorcentaje?: boolean, condominioMancomunado?: boolean) => z.object({
  numero: z.string().min(1, "El número del departamento es obligatorio.").max(20, "Máximo 20 caracteres."),
  ...baseDepartamentoFieldsSchema,
  participacion: condominioPorcentaje 
    ? z.coerce.number({ required_error: "El porcentaje es obligatorio.", invalid_type_error: "Debe ser un número." }).positive("Debe ser mayor a 0").max(100, "No puede exceder 100")
    : z.coerce.number().optional(),
  
  mostrarUnidades: z.boolean().optional(),

  tieneDeudaAnterior: z.boolean().optional(),
  montoDeudaAnterior: z.coerce.number().optional(),
  fechaDeudaAnterior: z.date().optional(),
  fechaVencimientoDeudaAnterior: z.date().optional(),
  fechaInicioMorosidadDeudaAnterior: z.date().optional(),
}).superRefine((data, ctx) => {
    if (data.tieneDeudaAnterior) {
        if (!data.montoDeudaAnterior || data.montoDeudaAnterior <= 0) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Si hay deuda anterior, el monto es obligatorio y debe ser mayor a cero.", path: ["montoDeudaAnterior"] });
        }
        if (!data.fechaDeudaAnterior) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Si hay deuda anterior, la fecha del periodo de deuda es obligatoria.", path: ["fechaDeudaAnterior"] });
        }
        if (!data.fechaVencimientoDeudaAnterior) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: "La fecha de vencimiento es obligatoria para la deuda anterior.", path: ["fechaVencimientoDeudaAnterior"] });
        }
        if (!data.fechaInicioMorosidadDeudaAnterior) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: "La fecha de inicio de mora es obligatoria para la deuda anterior.", path: ["fechaInicioMorosidadDeudaAnterior"] });
        }
    }
    
    if (condominioMancomunado) {
        if (data.mostrarUnidades && (!data.unidadesAdicionales || data.unidadesAdicionales.length === 0)) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: "Activaste el registro de unidades. Debes añadir al menos una.",
                path: ["unidadesAdicionales"], 
            });
        }
    } else if (!condominioPorcentaje) {
        if (!data.unidadesAdicionales || data.unidadesAdicionales.length === 0) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: "Este condominio calcula por m². Debes registrar al menos una unidad (el departamento principal).",
                path: ["unidadesAdicionales"], 
            });
        }
    }
});


const editDepartamentoSchema = (condominioPorcentaje?: boolean, condominioMancomunado?: boolean) => z.object({
  ...baseDepartamentoFieldsSchema,
  participacion: condominioPorcentaje 
    ? z.coerce.number({ required_error: "El porcentaje es obligatorio.", invalid_type_error: "Debe ser un número." }).positive("Debe ser mayor a 0").max(100, "No puede exceder 100")
    : z.coerce.number().optional(),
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

  // New state for mass upload
  const [selectedExcelFile, setSelectedExcelFile] = React.useState<File | null>(null);
  const [isProcessingUpload, setIsProcessingUpload] = React.useState(false);
  const excelFileInputRef = React.useRef<HTMLInputElement>(null);


  const departamentoSchemaInstance = React.useMemo(() => createDepartamentoSchema(condominio?.porcentaje, condominio?.mancomunado), [condominio?.porcentaje, condominio?.mancomunado]);
  const editDepartamentoSchemaInstance = React.useMemo(() => editDepartamentoSchema(condominio?.porcentaje, condominio?.mancomunado), [condominio?.porcentaje, condominio?.mancomunado]);


  const form = useForm<DepartamentoFormValues>({
    resolver: zodResolver(departamentoSchemaInstance),
    mode: 'onChange', // Validate on change
    defaultValues: {
      numero: "",
      propietarioNombre: "",
      inquilinoNombre: "",
      correo: "",
      celular: "",
      unidadesAdicionales: [],
      participacion: undefined,
      mostrarUnidades: false,
      tieneDeudaAnterior: false,
      montoDeudaAnterior: undefined,
      fechaDeudaAnterior: undefined,
      fechaVencimientoDeudaAnterior: undefined,
      fechaInicioMorosidadDeudaAnterior: undefined,
    },
  });

  const unidadesFieldArray = useFieldArray({
    control: form.control,
    name: "unidadesAdicionales",
  });

  const editForm = useForm<EditDepartamentoFormValues>({
    resolver: zodResolver(editDepartamentoSchemaInstance),
    mode: 'onChange', // Validate on change for edit form too
    defaultValues: {
      propietarioNombre: "",
      inquilinoNombre: "",
      correo: "",
      celular: "",
      unidadesAdicionales: [],
      participacion: undefined,
    },
  });

  const { fields: editUnidadesFields, append: editAppendUnidad, remove: editRemoveUnidad } = useFieldArray({
    control: editForm.control,
    name: "unidadesAdicionales",
  });

  React.useEffect(() => {
    if (condominio && !condominio.porcentaje && !condominio.mancomunado) {
        if (unidadesFieldArray.fields.length === 0) {
            unidadesFieldArray.append({ tipo: 'departamento', numero: '', metrosCuadrados: 0 });
        }
    }
  }, [condominio, form.getValues, unidadesFieldArray]);


  React.useEffect(() => {
     if (currentEditingDepartamento && !condominio?.porcentaje && !condominio?.mancomunado && editForm.getValues('unidadesAdicionales').length === 0 && editUnidadesFields.length === 0) {
        editAppendUnidad({ id: `client-temp-${Date.now()}`, tipo: 'departamento', numero: '', metrosCuadrados: 0 });
     }
  }, [currentEditingDepartamento, condominio?.porcentaje, condominio?.mancomunado, editForm, editUnidadesFields, editAppendUnidad]);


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
      toast({ title: "Error al Cargar Departamentos", description: "No se pudieron cargar los departamentos.", variant: "destructive" });
    } finally {
      setIsLoadingDepartamentos(false);
    }
  }, [condominioNombre, etapaNombre, torreNombre, toast]);


  React.useEffect(() => {
    if (!condominioNombre || !etapaNombre || !torreNombre || !torre) { 
      return;
    }
    fetchDepartamentos();
  }, [condominioNombre, etapaNombre, torreNombre, torre, fetchDepartamentos]);


  React.useEffect(() => {
    if (!condominioNombre || !etapaNombre || !torreNombre) {
      toast({ title: "Error", description: "Falta información del condominio, etapa o torre.", variant: "destructive" });
      router.push("/condominio");
      return;
    }

    const fetchData = async () => {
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
        const fetchedCondominio = { id: condominioSnap.id, ...condominioSnap.data() } as CondominioDisplayData;
        setCondominio(fetchedCondominio);

        const etapaDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre);
        const etapaSnap = await getDoc(etapaDocRef);
        if(!etapaSnap.exists()){
            setNotFound(true);
            toast({ title: "Etapa no Encontrada", description: `Etapa "${etapaNombre}" no existe en ${condominioNombre}.`, variant: "destructive" });
            router.push(`/condominio/${encodeURIComponent(condominioNombre)}/etapas`);
            return;
        }
        const fetchedEtapa = { id: etapaSnap.id, ...etapaSnap.data() } as EtapaData;
        setEtapa(fetchedEtapa);

        const torreDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreNombre);
        const torreSnap = await getDoc(torreDocRef);

        if (!torreSnap.exists()) {
          setNotFound(true);
          toast({ title: "Torre no Encontrada", description: `Torre "${torreNombre}" no existe en Etapa ${etapaNombre} de ${condominioNombre}.`, variant: "destructive" });
          router.push(`/condominio/${encodeURIComponent(condominioNombre)}/etapas/${encodeURIComponent(etapaNombre)}/torres`);
          return;
        }
        const fetchedTorre = { id: torreSnap.id, ...torreSnap.data() } as TorreData;
        setTorre(fetchedTorre); 
        setNotFound(false);

      } catch (error) {
        console.error("Error loading data:", error);
        setNotFound(true);
        toast({ title: "Error al Cargar Datos", description: "No se pudo cargar la información del condominio, etapa, torre o departamentos.", variant: "destructive" });
        router.push("/condominio");
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [condominioNombre, etapaNombre, torreNombre, router, toast]);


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
      toast({ title: "Acción no permitida", description: "Los supervisores no pueden registrar departamentos.", variant: "destructive"});
      return;
    }
    if (!condominioNombre || !etapaNombre || !torreNombre || !torre) {
      toast({ title: "Error de Contexto", description: "Falta información del condominio, etapa o torre para guardar.", variant: "destructive" });
      return;
    }
    
    const userEnteredNumero = data.numero.trim();
    if (!userEnteredNumero) {
        form.setError("numero", {type: "manual", message: "El número de departamento no puede estar vacío."});
        return;
    }

    const identificadorDeTorre = torreNombreParaVistaPrevia; 
    if (!identificadorDeTorre) {
        toast({ title: "Error de Configuración de Torre", description: `El nombre de la torre "${torre.nombre}" no tiene un identificador claro para formar el ID del departamento. Debe ser, por ejemplo, "Torre A" o "A".`, variant: "destructive"});
        return;
    }

    const firestoreDocumentId = `${identificadorDeTorre}-${userEnteredNumero}`;
    const departamentoDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreNombre, "departamentos", firestoreDocumentId);
    
    try {
      const departamentoDocSnap = await getDoc(departamentoDocRef);
      if (departamentoDocSnap.exists()) {
        toast({
          title: "Departamento Duplicado",
          description: `El departamento N° "${firestoreDocumentId}" ya existe en esta torre. Elige un número único para el departamento.`,
          variant: "destructive",
        });
        return;
      }
      
      const batch = writeBatch(db);

      const { 
        unidadesAdicionales, 
        numero, 
        tieneDeudaAnterior, 
        montoDeudaAnterior, 
        fechaDeudaAnterior, 
        fechaVencimientoDeudaAnterior,
        fechaInicioMorosidadDeudaAnterior,
        mostrarUnidades,
        ...mainDeptoData 
      } = data;
      
      const deptoDataToSave: Partial<Omit<DepartamentoData, 'id'>> = {
        numero: userEnteredNumero, 
        propietarioNombre: mainDeptoData.propietarioNombre,
        inquilinoNombre: mainDeptoData.inquilinoNombre || "",
        correo: mainDeptoData.correo,
        celular: mainDeptoData.celular,
        createdAt: Timestamp.fromDate(new Date()),
        unidadesAdicionales: [],
        participacion: null, // Default a null
      };
      
      if (mainDeptoData.participacion !== undefined && condominio?.porcentaje) {
        deptoDataToSave.participacion = Number(mainDeptoData.participacion);
      }

      if (unidadesAdicionales && unidadesAdicionales.length > 0) {
        deptoDataToSave.unidadesAdicionales = unidadesAdicionales.map(unidad => ({
          tipo: unidad.tipo,
          numero: unidad.numero.toUpperCase(),
          metrosCuadrados: Number(unidad.metrosCuadrados),
        }));
      }
      
      batch.set(departamentoDocRef, deptoDataToSave as Record<string, any>);
      
      let deudaMigrada = false;
      if (tieneDeudaAnterior && montoDeudaAnterior && fechaDeudaAnterior && fechaVencimientoDeudaAnterior && fechaInicioMorosidadDeudaAnterior) {
        const periodoId = formatDateFns(fechaDeudaAnterior, 'yyyy-MM');
        const reciboHistoricoRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreNombre, "departamentos", firestoreDocumentId, "recibos_historicos", periodoId);
        
        const deudaData = {
            montoTotal: montoDeudaAnterior,
            fechaVencimiento: Timestamp.fromDate(fechaVencimientoDeudaAnterior),
            fechaInicioMorosidad: Timestamp.fromDate(fechaInicioMorosidadDeudaAnterior),
            fechaGeneracion: Timestamp.now(),
            estado: 'Vencido',
            periodo: `Migración ${formatDateFns(fechaDeudaAnterior, 'MMMM yyyy', { locale: esLocale })}`,
            condominioIdAplicable: condominioNombre,
            deptoInfoSnapshot: {
                id: firestoreDocumentId,
                nombreCliente: data.propietarioNombre,
                numeroDepto: userEnteredNumero,
                etapaId: etapaNombre,
                etapaNombre: etapa?.nombre,
                torreId: torreNombre,
                torreNombre: torre?.nombre
            }
        };
        batch.set(reciboHistoricoRef, deudaData);
        deudaMigrada = true;
      }

      await batch.commit();

      toast({ title: "Departamento Guardado", description: `El departamento N° ${firestoreDocumentId} ha sido registrado.` + (deudaMigrada ? " La deuda anterior también fue registrada." : "") });
      
      form.reset({
        numero: "",
        propietarioNombre: "",
        inquilinoNombre: "",
        correo: "",
        celular: "",
        unidadesAdicionales: [],
        participacion: undefined,
        mostrarUnidades: false,
        tieneDeudaAnterior: false,
        montoDeudaAnterior: undefined,
        fechaDeudaAnterior: undefined,
        fechaVencimientoDeudaAnterior: undefined,
        fechaInicioMorosidadDeudaAnterior: undefined,
      });

      if (condominio && !condominio.porcentaje && !condominio.mancomunado) {
         unidadesFieldArray.append({ tipo: 'departamento', numero: '', metrosCuadrados: 0 });
      }
      fetchDepartamentos(); 

    } catch (error: any) {
      console.error("Error saving departamento:", error);
      toast({ title: "Error al Guardar Departamento", description: error.message || "No se pudo guardar el departamento en Firestore.", variant: "destructive" });
    }
  }

  const handleOpenEditDialog = (depto: DepartamentoData) => {
    if (isSupervisor) return;
    setCurrentEditingDepartamento(depto);
    let unidadesParaForm = Array.isArray(depto.unidadesAdicionales) 
      ? depto.unidadesAdicionales.map(ua => ({...ua, id: `client-${Date.now()}-${Math.random()}`})) 
      : [];

    if (!condominio?.porcentaje && !condominio?.mancomunado && unidadesParaForm.length === 0) {
        unidadesParaForm = [{ id: `client-temp-${Date.now()}`, tipo: 'departamento', numero: '', metrosCuadrados: 0 }];
    }
    
    const deptoForForm = {
        ...depto,
        unidadesAdicionales: unidadesParaForm,
        participacion: depto.participacion || undefined,
    };
    editForm.reset(deptoForForm);
    setIsEditDialogOpen(true);
  };

  async function onSubmitEdit(data: EditDepartamentoFormValues) {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", description: "Los supervisores no pueden editar departamentos.", variant: "destructive"});
      return;
    }
    if (!condominioNombre || !etapaNombre || !torreNombre || !currentEditingDepartamento) {
      toast({ title: "Error de Contexto", description: "Falta información para actualizar.", variant: "destructive" });
      return;
    }

    const departamentoDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreNombre, "departamentos", currentEditingDepartamento.id);
    
    try {
      const { unidadesAdicionales, ...mainDeptoData } = data;
      const deptoDataToUpdate: Partial<DepartamentoData> = {
        propietarioNombre: mainDeptoData.propietarioNombre,
        inquilinoNombre: mainDeptoData.inquilinoNombre || "",
        correo: mainDeptoData.correo,
        celular: mainDeptoData.celular,
        updatedAt: Timestamp.fromDate(new Date()),
        unidadesAdicionales: [],
        participacion: null, // Default a null
      };
      
      if (mainDeptoData.participacion !== undefined && condominio?.porcentaje) {
        deptoDataToUpdate.participacion = Number(mainDeptoData.participacion);
      }

      if (unidadesAdicionales && unidadesAdicionales.length > 0) {
        deptoDataToUpdate.unidadesAdicionales = unidadesAdicionales.map(unidad => ({
          tipo: unidad.tipo,
          numero: unidad.numero.toUpperCase(), 
          metrosCuadrados: Number(unidad.metrosCuadrados),
        }));
      }

      await updateDoc(departamentoDocRef, deptoDataToUpdate as Record<string, any>);

      toast({ title: "Departamento Actualizado", description: `El departamento N° ${currentEditingDepartamento.id} ha sido actualizado.` });
      fetchDepartamentos();
      setIsEditDialogOpen(false);
      setCurrentEditingDepartamento(null);
    } catch (error: any) {
      console.error("Error updating departamento:", error);
      toast({ title: "Error al Actualizar", description: error.message || "No se pudo actualizar el departamento.", variant: "destructive" });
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
      toast({ title: "Acción no permitida", description: "Los supervisores no pueden eliminar departamentos.", variant: "destructive"});
      return;
    }
    if (!condominioNombre || !etapaNombre || !torreNombre || !currentDeletingDepartamento || deleteConfirmInput.toLowerCase() !== "eliminar") {
      toast({
        title: "Confirmación Incorrecta",
        description: "Debes escribir 'eliminar' para confirmar la eliminación.",
        variant: "destructive",
      });
      return;
    }
    setIsDeleting(true);
    try {
      const departamentoDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreNombre, "departamentos", currentDeletingDepartamento.id);
      await deleteDoc(departamentoDocRef);
      toast({ title: "Departamento Eliminado", description: `El departamento N° ${currentDeletingDepartamento.id} ha sido eliminado.` });
      fetchDepartamentos();
    } catch (error: any) {
      console.error("Error deleting departamento:", error);
      toast({ title: "Error al Eliminar", description: error.message || "No se pudo eliminar el departamento.", variant: "destructive" });
    } finally {
      setIsDeleting(false);
      setIsDeleteDialogOpen(false);
      setCurrentDeletingDepartamento(null);
      setDeleteConfirmInput("");
    }
  };


  const watchedNumeroDepto = form.watch("numero");
  
  const previewText = watchedNumeroDepto
    ? (torreNombreParaVistaPrevia ? `${torreNombreParaVistaPrevia}-${watchedNumeroDepto}` : watchedNumeroDepto)
    : (torreNombreParaVistaPrevia ? `${torreNombreParaVistaPrevia}-...` : (torre?.nombre ? `${torreNombreParaVistaPrevia}-...` : '...'));

  if (isLoading) {
    return (
      <div className="flex h-full flex-grow flex-col items-center justify-center bg-background">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando datos...</p>
      </div>
    );
  }

  if (notFound || !condominio || !etapa || !torre) {
    return (
      <div className="flex h-full flex-grow flex-col items-center justify-center bg-background text-center">
        <AlertTriangle className="h-16 w-16 text-destructive mb-4" />
        <h2 className="text-2xl font-semibold mb-2">Información no Encontrada</h2>
        <p className="text-muted-foreground mb-6">
          No se pudo cargar la información del condominio, etapa o torre especificada.
        </p>
        <Link href={`/condominio/${encodeURIComponent(condominioNombre || '')}/etapas/${encodeURIComponent(etapaNombre || '')}/torres`} passHref>
          <Button variant="outline"><ArrowLeft className="mr-2 h-4 w-4" /> Volver a Torres</Button>
        </Link>
      </div>
    );
  }

  // Mass Upload Handlers
  const handleDownloadTemplate = () => {
    const ws_data = [
      ["N° Departamento", "Propietario (Titular)", "Inquilino (Opcional)", "Correo Electrónico", "Celular", "% Participación", "Tipo Unidad 1", "Número Unidad 1", "m² Unidad 1", "Tipo Unidad 2", "Número Unidad 2", "m² Unidad 2", "Tipo Unidad 3", "Número Unidad 3", "m² Unidad 3", "Tiene Deuda Anterior (SI/NO)", "Monto Deuda (S/.)", "Periodo Deuda (YYYY-MM)", "Vencimiento Deuda (YYYY-MM-DD)", "Inicio Mora Deuda (YYYY-MM-DD)"],
      ["101", "Juan Pérez", "Ana López", "juan.perez@email.com", "987654321", "1.25", "departamento", "101", 75.5, "estacionamiento", "E-01", 12.5, "deposito", "D-01", 4.0, "SI", 150.50, "2024-05", "2024-06-15", "2024-06-16"],
      ["102", "Maria Rodriguez", "", "maria.r@email.com", "912345678", "", "departamento", "102", 80.0, "", "", "", "", "", "", "NO", "", "", "", ""],
    ];

    const ws = XLSX.utils.aoa_to_sheet(ws_data);
    ws['!cols'] = [
      { wch: 20 }, { wch: 30 }, { wch: 30 }, { wch: 30 }, { wch: 20 }, { wch: 15 }, // Basic Info
      { wch: 18 }, { wch: 18 }, { wch: 10 }, // Unit 1
      { wch: 18 }, { wch: 18 }, { wch: 10 }, // Unit 2
      { wch: 18 }, { wch: 18 }, { wch: 10 }, // Unit 3
      { wch: 28 }, // Tiene Deuda
      { wch: 18 }, // Monto Deuda
      { wch: 22 }, // Periodo Deuda
      { wch: 30 }, // Vencimiento Deuda
      { wch: 30 }  // Inicio Mora Deuda
    ];
    
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Departamentos");
    XLSX.writeFile(wb, `Plantilla_Deptos_${torre.nombre.replace(/\s+/g, '_')}.xlsx`);
    toast({ title: "Plantilla Descargada", description: "El archivo de plantilla ha sido descargado." });
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      setSelectedExcelFile(event.target.files[0]);
      toast({ title: "Archivo Seleccionado", description: event.target.files[0].name });
    } else {
      setSelectedExcelFile(null);
    }
  };

  const handleProcessUpload = async () => {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", description: "Los supervisores no pueden realizar cargas masivas.", variant: "destructive"});
      return;
    }
    if (!selectedExcelFile || !condominioNombre || !etapaNombre || !torreNombre) {
      toast({ title: "Error", description: "Selecciona un archivo y asegúrate de que el contexto del condominio esté cargado.", variant: "destructive" });
      return;
    }
    setIsProcessingUpload(true);
    toast({ title: "Procesando Archivo...", description: "Creando o actualizando departamentos. Por favor, espera." });

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const data = event.target?.result;
        if (!data) throw new Error("No se pudo leer el archivo.");
        
        const workbook = XLSX.read(data, { type: "array" });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: null });

        if (jsonData.length === 0) throw new Error("El archivo no contiene filas de datos.");

        const batch = writeBatch(db);
        let createdCount = 0;
        let updatedCount = 0;
        let skippedCount = 0;
        
        const identificadorDeTorre = torreNombreParaVistaPrevia;
        if (!identificadorDeTorre) {
          throw new Error(`El nombre de la torre "${torre.nombre}" no tiene un identificador claro.`);
        }

        for (const row of jsonData as any[]) {
          const numeroDepto = row["N° Departamento"]?.toString().trim();
          const propietario = row["Propietario (Titular)"]?.toString().trim();

          if (!numeroDepto || !propietario) {
            skippedCount++;
            continue;
          }

          const firestoreDocumentId = `${identificadorDeTorre}-${numeroDepto}`;
          const departamentoDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreNombre, "departamentos", firestoreDocumentId);
          
          const deptoData: Partial<Omit<DepartamentoData, 'id' | 'createdAt'>> & {createdAt?: Timestamp} = {
            numero: numeroDepto,
            propietarioNombre: propietario,
            inquilinoNombre: row["Inquilino (Opcional)"]?.toString().trim() || "",
            correo: row["Correo Electrónico"]?.toString().trim() || "",
            celular: row["Celular"]?.toString().trim() || "",
            unidadesAdicionales: [],
            participacion: condominio?.porcentaje && row["% Participación"] ? Number(row["% Participación"]) : null,
            updatedAt: Timestamp.now(),
          };
          
          const unidades: Omit<UnidadInmobiliariaAdicional, 'id'>[] = [];
          for (let i = 1; i <= 3; i++) {
              const tipo = row[`Tipo Unidad ${i}`]?.toString().trim().toLowerCase();
              const numero = row[`Número Unidad ${i}`]?.toString().trim();
              const m2 = row[`m² Unidad ${i}`] !== null ? parseFloat(row[`m² Unidad ${i}`]) : NaN;

              if (tipo && numero && !isNaN(m2) && m2 > 0) {
                  if (['departamento', 'estacionamiento', 'deposito'].includes(tipo)) {
                      unidades.push({ tipo: tipo as any, numero: numero.toUpperCase(), metrosCuadrados: m2 });
                  }
              }
          }
          deptoData.unidadesAdicionales = unidades;
          
          const deptoSnap = await getDoc(departamentoDocRef);
          if (deptoSnap.exists()) {
             batch.update(departamentoDocRef, deptoData as Record<string, any>);
             updatedCount++;
          } else {
             deptoData.createdAt = Timestamp.now();
             batch.set(departamentoDocRef, deptoData as Record<string, any>);
             createdCount++;
          }

          if (row["Tiene Deuda Anterior (SI/NO)"]?.toString().toUpperCase() === 'SI') {
            const montoDeuda = row["Monto Deuda (S/.)"] !== null ? parseFloat(row["Monto Deuda (S/.)"]) : NaN;
            const periodoDeudaStr = row["Periodo Deuda (YYYY-MM)"];
            const vencimientoDeudaStr = row["Vencimiento Deuda (YYYY-MM-DD)"];
            const inicioMoraStr = row["Inicio Mora Deuda (YYYY-MM-DD)"];

            if (montoDeuda > 0 && periodoDeudaStr && vencimientoDeudaStr && inicioMoraStr) {
                const periodoDeudaDate = parseDateFns(periodoDeudaStr, 'yyyy-MM', new Date());
                const vencimientoDeudaDate = parseDateFns(vencimientoDeudaStr, 'yyyy-MM-dd', new Date());
                const inicioMoraDate = parseDateFns(inicioMoraStr, 'yyyy-MM-dd', new Date());
                
                if (!isNaN(periodoDeudaDate.getTime()) && !isNaN(vencimientoDeudaDate.getTime()) && !isNaN(inicioMoraDate.getTime())) {
                    const periodoId = formatDateFns(periodoDeudaDate, 'yyyy-MM');
                    const reciboHistoricoRef = doc(db, departamentoDocRef.path, "recibos_historicos", periodoId);
                    const deudaData = {
                        montoTotal: montoDeuda,
                        fechaVencimiento: Timestamp.fromDate(vencimientoDeudaDate),
                        fechaInicioMorosidad: Timestamp.fromDate(inicioMoraDate),
                        fechaGeneracion: Timestamp.now(),
                        estado: 'Vencido',
                        periodo: `Migración ${formatDateFns(periodoDeudaDate, 'MMMM yyyy', { locale: esLocale })}`,
                        condominioIdAplicable: condominioNombre,
                        deptoInfoSnapshot: { id: firestoreDocumentId, nombreCliente: propietario, numeroDepto: numeroDepto, etapaId: etapaNombre, etapaNombre: etapa?.nombre, torreId: torreNombre, torreNombre: torre?.nombre }
                    };
                    batch.set(reciboHistoricoRef, deudaData, { merge: true }); // Use merge to update debt if exists
                }
            }
          }
        }
        
        await batch.commit();

        toast({
          title: "Carga Masiva Completa",
          description: `${createdCount} creados, ${updatedCount} actualizados, ${skippedCount} omitidos.`,
          variant: "default",
          duration: 10000
        });

        fetchDepartamentos();

      } catch (uploadError: any) {
        console.error("Error processing Excel file:", uploadError);
        toast({ title: "Error al Procesar Archivo", description: `Hubo un problema: ${uploadError.message}`, variant: "destructive", duration: 10000 });
      } finally {
        setIsProcessingUpload(false);
        setSelectedExcelFile(null); 
        if (excelFileInputRef.current) excelFileInputRef.current.value = "";
      }
    };
    reader.onerror = () => {
      toast({ title: "Error", description: "No se pudo leer el archivo seleccionado.", variant: "destructive" });
      setIsProcessingUpload(false);
    };
    reader.readAsArrayBuffer(selectedExcelFile);
  };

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
              <CardDescription className="whitespace-normal">
                Añade nuevos departamentos para la Torre {torre.nombre} en la Etapa {etapa.nombre}.
                Condominio: {condominio.nombre} (Total Unidades: {condominio.numeroUnidades || 0}).
                {condominio.porcentaje && <span className="block text-primary font-semibold mt-1">Este condominio calcula gastos por porcentaje. El % de participación es obligatorio.</span>}
                {!condominio.porcentaje && !condominio.mancomunado && <span className="block text-primary font-semibold mt-1">Este condominio calcula gastos por m². Es obligatorio registrar el área de cada unidad.</span>}
                {condominio.mancomunado && <span className="block text-amber-600 font-semibold mt-1">Condominio mancomunado: El registro de áreas es opcional.</span>}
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

        {!isSupervisor && (
            <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><FileUp/>Carga Masiva de Departamentos</CardTitle>
                    <CardDescription>
                    Sube un archivo Excel (.xlsx) para crear o actualizar departamentos en la Torre {torre.nombre}. Descarga la plantilla para ver el formato requerido.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex flex-col sm:flex-row gap-4 items-center">
                        <Button variant="outline" className="w-full sm:w-auto" onClick={handleDownloadTemplate} disabled={isProcessingUpload}>
                            <FileDown className="mr-2 h-4 w-4"/> Descargar Plantilla
                        </Button>
                        <div className="w-full sm:flex-1">
                            <Label htmlFor="excel-file-depto" className="sr-only">Seleccionar archivo Excel</Label>
                            <Input 
                                id="excel-file-depto" 
                                ref={excelFileInputRef}
                                type="file" 
                                accept=".xlsx, .xls" 
                                onChange={handleFileChange}
                                disabled={isProcessingUpload}
                            />
                        </div>
                    </div>
                    <Button onClick={handleProcessUpload} disabled={isProcessingUpload || !selectedExcelFile} className="w-full mt-4">
                        {isProcessingUpload ? <Loader2 className="animate-spin mr-2"/> : <FileUp className="mr-2"/>}
                        {isProcessingUpload ? "Procesando Archivo..." : "Subir y Procesar Departamentos"}
                    </Button>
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
              <DialogDescription>
                Modifica los detalles del departamento. El número de departamento (ID) no es editable aquí.
                {condominio?.porcentaje && <span className="block text-primary font-semibold mt-1">Este condominio calcula por porcentaje. El % de participación es obligatorio.</span>}
                {!condominio?.porcentaje && !condominio?.mancomunado && <span className="block text-primary font-semibold mt-1">Este condominio calcula por m². El registro de áreas es obligatorio.</span>}
                {condominio?.mancomunado && <span className="block text-amber-600 font-semibold mt-1">Condominio mancomunado: El registro de áreas es opcional.</span>}
              </DialogDescription>
            </DialogHeader>
            <Form {...editForm}>
                <form onSubmit={editForm.handleSubmit(onSubmitEdit)} className="space-y-4 max-h-[70vh] overflow-y-auto p-1">
                  <FormField
                    control={editForm.control}
                    name="propietarioNombre"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nombre del Propietario (Titular)</FormLabel>
                        <FormControl>
                          <Input placeholder="Ej: Juan Pérez González" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={editForm.control}
                    name="inquilinoNombre"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nombre del Inquilino (Opcional)</FormLabel>
                        <FormControl>
                          <Input placeholder="Ej: María Luna Vargas" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={editForm.control}
                    name="correo"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Correo Electrónico</FormLabel>
                        <FormControl>
                          <Input type="email" placeholder="Ej: correo@ejemplo.com" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={editForm.control}
                    name="celular"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Celular</FormLabel>
                        <FormControl>
                          <Input type="tel" placeholder="Ej: 987654321" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {condominio?.porcentaje && (
                    <FormField
                      control={editForm.control}
                      name="participacion"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="flex items-center gap-2">
                            <Percent className="h-4 w-4 text-primary" />
                            Porcentaje de Participación (%)
                          </FormLabel>
                          <FormControl>
                            <Input 
                              type="number" 
                              placeholder="Ej: 1.25"
                              {...field}
                              onChange={e => field.onChange(parseFloat(e.target.value) || undefined)} 
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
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
                    {editUnidadesFields.map((item, index) => (
                      <Card key={item.id} className="p-4 shadow-sm bg-muted/50">
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 items-start">
                          <FormField
                            control={editForm.control}
                            name={`unidadesAdicionales.${index}.tipo`}
                            render={({ field: tipoField }) => (
                              <FormItem>
                                <FormLabel>Tipo Unidad {index + 1}</FormLabel>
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
                              <FormItem>
                                <FormLabel>Número Unidad {index + 1}</FormLabel>
                                <FormControl>
                                  <Input 
                                    placeholder="Ej: E-10" 
                                    {...numeroField} 
                                    onChange={(e) => numeroField.onChange(e.target.value.toUpperCase())}
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={editForm.control}
                            name={`unidadesAdicionales.${index}.metrosCuadrados`}
                            render={({ field: m2Field }) => (
                              <FormItem>
                                <FormLabel>m² Unidad {index + 1}</FormLabel>
                                <FormControl>
                                  <Input 
                                    type="number" 
                                    placeholder="Ej: 12.5" 
                                    {...m2Field}
                                    onChange={e => m2Field.onChange(parseFloat(e.target.value) || 0)} 
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                        <Button 
                          type="button" 
                          variant="destructive" 
                          size="sm" 
                          onClick={() => editRemoveUnidad(index)} 
                          className="mt-3"
                        >
                          <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                          Quitar Unidad {index + 1}
                        </Button>
                      </Card>
                    ))}
                    {editUnidadesFields.length === 0 && (
                      <p className="text-sm text-muted-foreground text-center py-2">
                        No hay unidades inmobiliarias adicionales.
                      </p>
                    )}
                  </div>


                  <DialogFooter className="pt-4">
                    <DialogClose asChild>
                      <Button type="button" variant="outline">Cancelar</Button>
                    </DialogClose>
                    <Button type="submit" disabled={!editForm.formState.isValid || editForm.formState.isSubmitting}>
                      {editForm.formState.isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                      Guardar Cambios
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
            <AlertDialogPrimHeader>
              <AlertDialogPrimTitle className="flex items-center gap-2">
                <ShieldAlert className="h-6 w-6 text-destructive"/>
                ¿Confirmar Eliminación de Departamento?
              </AlertDialogPrimTitle>
              <AlertDialogPrimDescription asChild>
                  <div className="text-justify space-y-2">
                      <div>
                          Estás a punto de eliminar el departamento N° <strong className="text-foreground">{currentDeletingDepartamento?.id}</strong>.
                          Esta acción <strong className="text-destructive">no se puede deshacer</strong>.
                      </div>
                      <div>
                          Para confirmar esta acción, por favor escribe la palabra <strong className="text-foreground">eliminar</strong> en el campo de abajo.
                      </div>
                  </div>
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
                onClick={confirmDeleteDepartamento}
                disabled={deleteConfirmInput.toLowerCase() !== "eliminar" || isDeleting}
                className={buttonVariants({ variant: "destructive" })}
              >
                {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                Eliminar Departamento
              </AlertDialogAction>
            </AlertDialogPrimFooter>
          </AlertDialogPrimContent>
        </AlertDialog>
      )}

    </ProtectedRouteClient>
  );
}
