
"use client";

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery, doc, addDoc, Timestamp, orderBy, deleteDoc, updateDoc, getDoc } from 'firebase/firestore';
import { format, addMonths, isPast, getDate as dfnsGetDate, endOfMonth, setDate as fnsSetDate } from 'date-fns';
import { es } from 'date-fns/locale';

import type { EtapaData } from '@/app/(authenticated)/condominio/[nombre]/etapas/page';
import type { TorreData } from '@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page';

export const conceptoGastoSchema = z.object({
  conceptoGeneral: z.string().min(3, "El concepto debe tener al menos 3 caracteres.").max(100, "Máximo 100 caracteres."),
  tipoConcepto: z.enum(["suministro_energia", "suministro_agua", "cuota", "otros"], {
    required_error: "Debes seleccionar un tipo de concepto.",
  }),
  numeroSuministro: z.string().max(50, "El número de suministro no debe exceder los 50 caracteres.").optional().or(z.literal('')),
  tipoConceptoPersonalizado: z.string().max(50, "El tipo personalizado no debe exceder los 50 caracteres.").optional().or(z.literal('')),
  
  tipoCalculoMonto: z.enum(["division", "porcentaje"], {
    required_error: "Debes seleccionar el tipo de cálculo para el monto.",
  }).default("division"),
  montoGasto: z.coerce.number().min(0, { message: "El monto del gasto debe ser cero o un número positivo." }).optional(),
  numeroDepartamentosParaDivision: z.coerce.number().int().min(0, "El número de departamentos no puede ser negativo.").optional(),

  aplicableA: z.enum(["condominio", "etapa", "torre"], {
    required_error: "Debes seleccionar a quién aplica el concepto.",
  }),
  etapaSeleccionadaId: z.string().optional(),
  torreSeleccionadaId: z.string().optional(),
  frecuencia: z.enum(["eliminar_al_facturar", "renovar_mensual"], {
    required_error: "Debes seleccionar la frecuencia.",
  }),
}).refine(data => {
  if (data.aplicableA === 'etapa' && !data.etapaSeleccionadaId) return false;
  return true;
}, { message: "Debes seleccionar una etapa si aplicas a 'Etapa Específica'.", path: ["etapaSeleccionadaId"] })
.refine(data => {
  if (data.aplicableA === 'torre' && (!data.etapaSeleccionadaId || !data.torreSeleccionadaId)) return false;
  return true;
}, { message: "Debes seleccionar una etapa y una torre si aplicas a 'Torre Específica'.", path: ["torreSeleccionadaId"] })
.refine(data => {
    if (data.tipoConcepto === 'otros' && (!data.tipoConceptoPersonalizado || data.tipoConceptoPersonalizado.trim() === "")) {
        return false;
    }
    return true;
}, {
    message: "Si seleccionas 'Otros', debes especificar el tipo de concepto personalizado.",
    path: ["tipoConceptoPersonalizado"],
})
.refine(data => {
    if ((data.tipoConcepto === 'suministro_energia' || data.tipoConcepto === 'suministro_agua') && (!data.numeroSuministro || data.numeroSuministro.trim() === "")) {
        return false;
    }
    return true;
}, {
    message: "Si seleccionas un tipo de 'Suministro', debes ingresar o seleccionar el número de suministro.",
    path: ["numeroSuministro"],
})
.superRefine((data, ctx) => {
  if (data.montoGasto === undefined || data.montoGasto === null || data.montoGasto < 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "El monto total del gasto debe ser cero o un número positivo.",
      path: ["montoGasto"],
    });
  }

  if (data.tipoCalculoMonto === 'division') {
    if (data.numeroDepartamentosParaDivision !== undefined && data.numeroDepartamentosParaDivision !== null && 
        (typeof data.numeroDepartamentosParaDivision !== 'number' || !Number.isInteger(data.numeroDepartamentosParaDivision) || data.numeroDepartamentosParaDivision < 0)) {
       ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "El número de departamentos debe ser un entero no negativo (0 o más).",
        path: ["numeroDepartamentosParaDivision"],
      });
    }
  }
});


export type ConceptoGastoFormValues = z.infer<typeof conceptoGastoSchema>;

export interface ConceptoHistorialItem {
  id: string;
  fechaCreacion: Timestamp;
  condominioIdAplicable: string;
  nombreCondominioAplicable: string;
  conceptoGeneral: string;
  tipoConcepto: 'suministro_energia' | 'suministro_agua' | 'cuota' | 'otros';
  numeroSuministro?: string | null;
  tipoConceptoPersonalizado: string;
  
  tipoCalculoMonto: 'division' | 'porcentaje'; 
  montoGasto: number | null; 
  numeroDepartamentosParaDivision: number | null; 
  montoPorDepartamentoCalculado: number | null; 

  aplicableA: 'condominio' | 'etapa' | 'torre';
  etapaSeleccionadaId?: string | null;
  nombreEtapaAplicable?: string | null;
  torreSeleccionadaId?: string | null;
  nombreTorreAplicable?: string | null;
  frecuencia: 'eliminar_al_facturar' | 'renovar_mensual';
  estado: 'pendiente' | 'activo' | 'facturado';
}

export interface EtapaConDetallesInfo { 
  id: string;
  nombre: string;
  nombreGarita?: string | null;
  nombreAreaComun?: string | null;
}
export interface TorreInfo { id: string; nombre: string; }
interface BillingDayConfig { diaEmision?: number; }

export interface LecturaDetalladaFirestore {
  etapaId?: string | null;
  etapaNombre?: string | null;
  tipoUnidad: 'etapa_medidor_general' | 'area_comun_medidor' | 'garita_medidor';
  nombreUnidad: string | null; 
  tieneLecturaPropia?: boolean | null;
  lecturaAnterior?: number | null;
  lecturaActual?: number | null;
  consumoCalculado?: number | null;
  distribucionCosto?: 'numero_unidades' | 'porcentaje' | null;
  numeroUnidadesParaDistribucion?: number | null;
}
export interface DocumentoMesDatosReciboAgua {
  numeroSuministroPrincipal?: string | null;
  fechaReciboAgua?: any; 
  lecturaMedidorGeneralAnterior?: number | null;
  lecturaMedidorGeneralActual?: number | null;
  consumoMedidorGeneral?: number | null;
  montoTotalReciboAgua?: number | null;
  precioAguaM3Calculado?: number | null;
  datosReciboAguaUpdatedAt?: any; 
  incluirEtapasEnDistribucion?: boolean;
  lecturasEtapas?: LecturaDetalladaFirestore[];
  incluirAreasComunesEnDistribucion?: boolean;
  lecturasAreasComunes?: LecturaDetalladaFirestore[];
  incluirGaritasEnDistribucion?: boolean;
  lecturasGaritas?: LecturaDetalladaFirestore[];
}

// Nueva interfaz para Suministro Activo (solo el número)
export interface SuministroActivo {
  numeroSuministro: string;
}


export function useFacturacionIndividualLogic(setFormKey: React.Dispatch<React.SetStateAction<number>>) {
  const { selectedCondominio } = useCondominio();
  const { toast } = useToast();

  const [historialConceptos, setHistorialConceptos] = useState<ConceptoHistorialItem[]>([]);
  const [isLoadingConceptos, setIsLoadingConceptos] = useState(false);

  const [etapasDisponibles, setEtapasDisponibles] = useState<EtapaConDetallesInfo[]>([]);
  const [torresDisponibles, setTorresDisponibles] = useState<TorreInfo[]>([]);
  const [isLoadingEtapas, setIsLoadingEtapas] = useState(false);
  const [isLoadingTorres, setIsLoadingTorres] = useState(false);

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [conceptoAEliminar, setConceptoAEliminar] = useState<{id: string; nombre: string} | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [conceptoToEdit, setConceptoToEdit] = useState<ConceptoHistorialItem | null>(null);

  const [billingDayConfig, setBillingDayConfig] = useState<BillingDayConfig | null>(null);
  const [isLoadingBillingDayConfig, setIsLoadingBillingDayConfig] = useState(false);

  // Estados para los suministros disponibles
  const [suministrosAguaDisponibles, setSuministrosAguaDisponibles] = useState<SuministroActivo[]>([]);
  const [isLoadingSuministrosAgua, setIsLoadingSuministrosAgua] = useState(false);


  const initialFormValues: ConceptoGastoFormValues = {
    conceptoGeneral: "",
    tipoConcepto: "cuota", 
    numeroSuministro: "",
    tipoConceptoPersonalizado: "",
    tipoCalculoMonto: "division", 
    montoGasto: undefined,
    numeroDepartamentosParaDivision: undefined,
    aplicableA: "condominio", 
    etapaSeleccionadaId: undefined,
    torreSeleccionadaId: undefined,
    frecuencia: "eliminar_al_facturar", 
  };

  const methodsCreate = useForm<ConceptoGastoFormValues>({
    resolver: zodResolver(conceptoGastoSchema),
    mode: "onChange",
    defaultValues: initialFormValues,
  });

  const methodsEdit = useForm<ConceptoGastoFormValues>({
    resolver: zodResolver(conceptoGastoSchema),
    mode: "onChange",
    defaultValues: {
      ...initialFormValues, 
    },
  });

  const watchedAplicableACreate = methodsCreate.watch("aplicableA");
  const watchedEtapaIdCreate = methodsCreate.watch("etapaSeleccionadaId");

  const fetchBillingDayConfig = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setBillingDayConfig(null);
      setIsLoadingBillingDayConfig(false);
      return;
    }
    setIsLoadingBillingDayConfig(true);
    try {
      const configDocRef = doc(db, `condominios/${selectedCondominio.id}/configuracion/facturacion`);
      const docSnap = await getDoc(configDocRef);
      if (docSnap.exists()) {
        setBillingDayConfig(docSnap.data() as BillingDayConfig);
      } else {
        setBillingDayConfig(null);
        toast({ title: "Configuración Faltante", description: "El día de emisión no está configurado. Algunas fechas podrían no mostrarse.", variant: "default" });
      }
    } catch (error) {
      console.error("Error fetching billing day config:", error);
      setBillingDayConfig(null);
      toast({ title: "Error", description: "No se pudo cargar el día de emisión configurado.", variant: "destructive" });
    } finally {
      setIsLoadingBillingDayConfig(false);
    }
  }, [selectedCondominio?.id, toast]);

  useEffect(() => {
    fetchBillingDayConfig();
  }, [fetchBillingDayConfig]);

  const proximaFechaEmisionEstimada = useMemo(() => {
    if (!billingDayConfig?.diaEmision || isLoadingBillingDayConfig) return null;

    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth();
    const emissionDay = billingDayConfig.diaEmision;

    const calculateSafeDateInMonth = (year: number, month: number, day: number): Date => {
      let dt = new Date(year, month, day);
      if (dt.getMonth() !== month) {
        dt = endOfMonth(fnsSetDate(new Date(year, month, 1), 1));
      }
      return dt;
    };

    let estimatedEmissionDate = calculateSafeDateInMonth(currentYear, currentMonth, emissionDay);

    if (isPast(estimatedEmissionDate) && dfnsGetDate(today) >= emissionDay) {
      const nextMonthDate = addMonths(new Date(currentYear, currentMonth, 1), 1);
      estimatedEmissionDate = calculateSafeDateInMonth(nextMonthDate.getFullYear(), nextMonthDate.getMonth(), emissionDay);
    }
    return format(estimatedEmissionDate, "PPP", { locale: es });
  }, [billingDayConfig, isLoadingBillingDayConfig]);


  const fetchEtapas = useCallback(async () => {
    if (!selectedCondominio?.id) return;
    setIsLoadingEtapas(true);
    try {
      const etapasRef = collection(db, "condominios", selectedCondominio.id, "etapas");
      const q = firestoreQuery(etapasRef, orderBy("nombre", "asc"));
      const snapshot = await getDocs(q);
      const fetchedEtapas: EtapaConDetallesInfo[] = snapshot.docs.map(docSnap => {
        const data = docSnap.data() as EtapaData; 
        return {
          id: docSnap.id,
          nombre: data.nombre,
          nombreGarita: data.nombreGarita,
          nombreAreaComun: data.nombreAreaComun,
        };
      });
      setEtapasDisponibles(fetchedEtapas);
    } catch (error) {
      toast({ title: "Error al cargar etapas", variant: "destructive" });
      setEtapasDisponibles([]);
    } finally {
      setIsLoadingEtapas(false);
    }
  }, [selectedCondominio?.id, toast]);

  const fetchTorres = useCallback(async (etapaId: string) => {
    if (!selectedCondominio?.id || !etapaId) return;
    setIsLoadingTorres(true);
    try {
      const torresRef = collection(db, "condominios", selectedCondominio.id, "etapas", etapaId, "torres");
      const q = firestoreQuery(torresRef, orderBy("nombre", "asc"));
      const snapshot = await getDocs(q);
      const fetchedTorres: TorreInfo[] = snapshot.docs.map(docSnap => ({ id: docSnap.id, nombre: (docSnap.data() as TorreData).nombre }));
      setTorresDisponibles(fetchedTorres);
    } catch (error) {
      toast({ title: "Error al cargar torres", variant: "destructive" });
      setTorresDisponibles([]);
    } finally {
      setIsLoadingTorres(false);
    }
  }, [selectedCondominio?.id, toast]);

  const fetchSuministrosAguaActivos = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setSuministrosAguaDisponibles([]);
      return;
    }
    setIsLoadingSuministrosAgua(true);
    const today = new Date();
    const year = today.getFullYear();
    const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    const suministrosPath = `condominios/${selectedCondominio.id}/Agua/${currentYearMonth}/Suministros`;

    try {
      const q = firestoreQuery(collection(db, suministrosPath)); // Podrías filtrar por estado 'Activo' si existiera ese campo
      const querySnapshot = await getDocs(q);
      const fetchedSuministros: SuministroActivo[] = querySnapshot.docs
        .map(docSnap => ({
          numeroSuministro: docSnap.id,
        }))
        .sort((a,b) => a.numeroSuministro.localeCompare(b.numeroSuministro)); 
      setSuministrosAguaDisponibles(fetchedSuministros);
    } catch (error) {
      console.error("Error fetching suministros de agua:", error);
      toast({ title: "Error", description: "No se pudo cargar los suministros de agua activos.", variant: "destructive" });
      setSuministrosAguaDisponibles([]);
    } finally {
      setIsLoadingSuministrosAgua(false);
    }
  }, [selectedCondominio?.id, toast]);

  useEffect(() => {
    if (selectedCondominio?.id) { 
      fetchEtapas();
      fetchSuministrosAguaActivos(); // Cargar suministros
    } else {
      setEtapasDisponibles([]);
      setSuministrosAguaDisponibles([]); // Limpiar suministros si no hay condominio
    }
  }, [selectedCondominio?.id, fetchEtapas, fetchSuministrosAguaActivos]);
  
  useEffect(() => {
    if (watchedAplicableACreate === 'torre' && watchedEtapaIdCreate) {
      fetchTorres(watchedEtapaIdCreate);
    } else {
      setTorresDisponibles([]);
    }
  }, [watchedAplicableACreate, watchedEtapaIdCreate, fetchTorres]);


  const fetchHistorialConceptos = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setHistorialConceptos([]);
      return;
    }
    setIsLoadingConceptos(true);
    const today = new Date();
    const year = today.getFullYear();
    const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;

    const conceptosPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}/items`;
    const conceptosCollectionRef = collection(db, conceptosPath);
    const q = firestoreQuery(conceptosCollectionRef, orderBy("fechaCreacion", "desc"));

    try {
      const querySnapshot = await getDocs(q);
      const fetchedConceptos: ConceptoHistorialItem[] = [];
      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        fetchedConceptos.push({
          id: docSnap.id,
          ...data,
          tipoCalculoMonto: data.tipoCalculoMonto || 'division', 
          numeroSuministro: data.numeroSuministro || null,
          tipoConceptoPersonalizado: data.tipoConceptoPersonalizado || "",
          montoGasto: (typeof data.montoGasto === 'number' && !isNaN(data.montoGasto)) ? data.montoGasto : null,
          numeroDepartamentosParaDivision: (typeof data.numeroDepartamentosParaDivision === 'number' && !isNaN(data.numeroDepartamentosParaDivision)) ? data.numeroDepartamentosParaDivision : null,
          montoPorDepartamentoCalculado: (typeof data.montoPorDepartamentoCalculado === 'number' && !isNaN(data.montoPorDepartamentoCalculado)) ? data.montoPorDepartamentoCalculado : null,
          etapaSeleccionadaId: data.etapaSeleccionadaId || null,
          nombreEtapaAplicable: data.nombreEtapaAplicable || null,
          torreSeleccionadaId: data.torreSeleccionadaId || null,
          nombreTorreAplicable: data.nombreTorreAplicable || null,
        } as ConceptoHistorialItem);
      });
      setHistorialConceptos(fetchedConceptos);
    } catch (error) {
      console.error("Error fetching conceptos:", error);
      toast({ title: "Error al cargar conceptos", description: "No se pudieron obtener los conceptos del mes actual.", variant: "destructive" });
    } finally {
      setIsLoadingConceptos(false);
    }
  }, [selectedCondominio, toast]);

  useEffect(() => {
    fetchHistorialConceptos();
  }, [fetchHistorialConceptos]);

  const onSubmitConcepto = async (data: ConceptoGastoFormValues) => {
    if (!selectedCondominio?.id) {
        toast({ title: "Error", description: "No hay condominio seleccionado.", variant: "destructive"});
        return;
    }
    methodsCreate.formState.isSubmitting;

    const etapaSel = etapasDisponibles.find(e => e.id === data.etapaSeleccionadaId);
    const torreSel = torresDisponibles.find(t => t.id === data.torreSeleccionadaId);

    let montoGastoFinal: number | null = null;
    if (data.montoGasto !== undefined && typeof data.montoGasto === 'number' && !isNaN(data.montoGasto)) {
        montoGastoFinal = data.montoGasto;
    }

    let numeroDepartamentosParaDivisionFinal: number | null = null;
    if (data.tipoCalculoMonto === 'division' && data.numeroDepartamentosParaDivision !== undefined && typeof data.numeroDepartamentosParaDivision === 'number' && !isNaN(data.numeroDepartamentosParaDivision) && data.numeroDepartamentosParaDivision >= 0) {
        numeroDepartamentosParaDivisionFinal = data.numeroDepartamentosParaDivision;
    }

    let montoPorDepartamentoCalculado: number | null = null;
    if (data.tipoCalculoMonto === 'division' && montoGastoFinal !== null) {
        if (numeroDepartamentosParaDivisionFinal !== null && numeroDepartamentosParaDivisionFinal > 0) {
            montoPorDepartamentoCalculado = parseFloat((montoGastoFinal / numeroDepartamentosParaDivisionFinal).toFixed(2));
        } else {
            montoPorDepartamentoCalculado = montoGastoFinal; 
        }
    } else if (data.tipoCalculoMonto === 'porcentaje') {
        montoPorDepartamentoCalculado = null; 
    }


    const conceptoFinalParaGuardar: Omit<ConceptoHistorialItem, 'id'> = {
      fechaCreacion: Timestamp.now(),
      condominioIdAplicable: selectedCondominio.id,
      nombreCondominioAplicable: selectedCondominio.nombre,
      conceptoGeneral: data.conceptoGeneral,
      tipoConcepto: data.tipoConcepto,
      numeroSuministro: (data.tipoConcepto === 'suministro_energia' || data.tipoConcepto === 'suministro_agua') ? (data.numeroSuministro?.trim() || null) : null,
      tipoConceptoPersonalizado: (data.tipoConcepto === 'otros' && data.tipoConceptoPersonalizado?.trim())
        ? data.tipoConceptoPersonalizado.trim()
        : "",
      tipoCalculoMonto: data.tipoCalculoMonto,
      montoGasto: montoGastoFinal,
      numeroDepartamentosParaDivision: data.tipoCalculoMonto === 'division' ? numeroDepartamentosParaDivisionFinal : null,
      montoPorDepartamentoCalculado: montoPorDepartamentoCalculado,
      aplicableA: data.aplicableA,
      etapaSeleccionadaId: (data.aplicableA === 'etapa' || data.aplicableA === 'torre') && data.etapaSeleccionadaId && etapaSel ? data.etapaSeleccionadaId : null,
      nombreEtapaAplicable: (data.aplicableA === 'etapa' || data.aplicableA === 'torre') && data.etapaSeleccionadaId && etapaSel ? etapaSel.nombre : null,
      torreSeleccionadaId: data.aplicableA === 'torre' && data.etapaSeleccionadaId && data.torreSeleccionadaId && torreSel ? data.torreSeleccionadaId : null,
      nombreTorreAplicable: data.aplicableA === 'torre' && data.etapaSeleccionadaId && data.torreSeleccionadaId && torreSel ? torreSel.nombre : null,
      frecuencia: data.frecuencia,
      estado: 'pendiente',
    };

    const today = new Date();
    const year = today.getFullYear();
    const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;

    const conceptosPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}/items`;
    const conceptosCollectionRef = collection(db, conceptosPath);

    try {
      await addDoc(conceptosCollectionRef, conceptoFinalParaGuardar);
      toast({ title: "Concepto Guardado", description: `"${data.conceptoGeneral}" añadido para el mes ${currentYearMonth}.` });
      methodsCreate.reset(initialFormValues);
      setFormKey(Date.now());
      fetchHistorialConceptos();
    } catch (error) {
        console.error("Error saving concepto to Firestore:", error);
        toast({ title: "Error al Guardar Concepto", description: "No se pudo guardar el concepto en Firestore.", variant: "destructive"});
    }
  };

  const handleEditConcepto = async (concepto: ConceptoHistorialItem) => {
    setConceptoToEdit(concepto);
    methodsEdit.reset({
        ...concepto,
        tipoCalculoMonto: concepto.tipoCalculoMonto || 'division', 
        numeroSuministro: concepto.numeroSuministro || "",
        tipoConceptoPersonalizado: concepto.tipoConceptoPersonalizado || "",
        montoGasto: (typeof concepto.montoGasto === 'number' && !isNaN(concepto.montoGasto)) ? concepto.montoGasto : undefined,
        numeroDepartamentosParaDivision: (concepto.tipoCalculoMonto === 'division' && typeof concepto.numeroDepartamentosParaDivision === 'number' && !isNaN(concepto.numeroDepartamentosParaDivision)) ? concepto.numeroDepartamentosParaDivision : undefined,
        etapaSeleccionadaId: concepto.etapaSeleccionadaId || undefined,
        torreSeleccionadaId: concepto.torreSeleccionadaId || undefined,
    });

    if (concepto.aplicableA === 'etapa' || concepto.aplicableA === 'torre') {
        await fetchEtapas(); 
    }
    if (concepto.aplicableA === 'torre' && concepto.etapaSeleccionadaId) {
        await fetchTorres(concepto.etapaSeleccionadaId);
    }
    setIsEditDialogOpen(true);
  };

  const fetchEtapasForDialog = fetchEtapas;
  const fetchTorresForDialog = fetchTorres;

  const onSubmitEditConcepto = async (data: ConceptoGastoFormValues) => {
    if (!selectedCondominio?.id || !conceptoToEdit?.id) {
        toast({ title: "Error", description: "No hay concepto seleccionado para editar.", variant: "destructive"});
        return;
    }
    methodsEdit.formState.isSubmitting;

    const etapaSel = etapasDisponibles.find(e => e.id === data.etapaSeleccionadaId);
    const torreSel = torresDisponibles.find(t => t.id === data.torreSeleccionadaId);

    const { conceptoGeneral, tipoConcepto, aplicableA, frecuencia, tipoCalculoMonto } = data;

    let montoGastoFinal: number | null = null;
    if (data.montoGasto !== undefined && typeof data.montoGasto === 'number' && !isNaN(data.montoGasto)) {
        montoGastoFinal = data.montoGasto;
    }

    let numeroDepartamentosParaDivisionFinal: number | null = null;
    if (data.tipoCalculoMonto === 'division' && data.numeroDepartamentosParaDivision !== undefined && typeof data.numeroDepartamentosParaDivision === 'number' && !isNaN(data.numeroDepartamentosParaDivision) && data.numeroDepartamentosParaDivision >=0) {
        numeroDepartamentosParaDivisionFinal = data.numeroDepartamentosParaDivision;
    }

    let montoPorDepartamentoCalculado: number | null = null;
    if (data.tipoCalculoMonto === 'division' && montoGastoFinal !== null) {
        if (numeroDepartamentosParaDivisionFinal !== null && numeroDepartamentosParaDivisionFinal > 0) {
            montoPorDepartamentoCalculado = parseFloat((montoGastoFinal / numeroDepartamentosParaDivisionFinal).toFixed(2));
        } else {
             montoPorDepartamentoCalculado = montoGastoFinal;
        }
    } else if (data.tipoCalculoMonto === 'porcentaje') {
        montoPorDepartamentoCalculado = null; 
    }

    const conceptoActualizado: Partial<Omit<ConceptoHistorialItem, 'id' | 'fechaCreacion' | 'condominioIdAplicable' | 'nombreCondominioAplicable' | 'estado'>> & { estado?: string } = {
        conceptoGeneral,
        tipoConcepto,
        numeroSuministro: (data.tipoConcepto === 'suministro_energia' || data.tipoConcepto === 'suministro_agua') ? (data.numeroSuministro?.trim() || null) : null,
        aplicableA,
        frecuencia,
        tipoCalculoMonto,
        tipoConceptoPersonalizado: (data.tipoConcepto === 'otros' && data.tipoConceptoPersonalizado?.trim()) ? data.tipoConceptoPersonalizado.trim() : "",
        montoGasto: montoGastoFinal,
        numeroDepartamentosParaDivision: data.tipoCalculoMonto === 'division' ? numeroDepartamentosParaDivisionFinal : null,
        montoPorDepartamentoCalculado: montoPorDepartamentoCalculado,
        etapaSeleccionadaId: null,
        nombreEtapaAplicable: null,
        torreSeleccionadaId: null,
        nombreTorreAplicable: null,
    };

    if ((data.aplicableA === 'etapa' || data.aplicableA === 'torre') && data.etapaSeleccionadaId && etapaSel) {
        conceptoActualizado.etapaSeleccionadaId = data.etapaSeleccionadaId;
        conceptoActualizado.nombreEtapaAplicable = etapaSel.nombre;
    }

    if (data.aplicableA === 'torre' && data.etapaSeleccionadaId && data.torreSeleccionadaId && torreSel) {
        conceptoActualizado.torreSeleccionadaId = data.torreSeleccionadaId;
        conceptoActualizado.nombreTorreAplicable = torreSel.nombre;
    }

    const fechaCreacionConcepto = conceptoToEdit.fechaCreacion.toDate();
    const year = fechaCreacionConcepto.getFullYear();
    const month = (fechaCreacionConcepto.getMonth() + 1).toString().padStart(2, '0');
    const conceptYearMonth = `${year}-${month}`;

    const conceptoDocPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${conceptYearMonth}/items/${conceptoToEdit.id}`;

    try {
        await updateDoc(doc(db, conceptoDocPath), conceptoActualizado);
        toast({ title: "Concepto Actualizado", description: `"${data.conceptoGeneral}" ha sido actualizado.` });
        setIsEditDialogOpen(false);
        fetchHistorialConceptos();
    } catch (error) {
        console.error("Error updating concepto:", error);
        toast({ title: "Error al Actualizar", description: "No se pudo actualizar el concepto.", variant: "destructive"});
    }
  };

  const handleOpenDeleteDialog = (conceptoId: string, conceptoNombre: string) => {
    setConceptoAEliminar({ id: conceptoId, nombre: conceptoNombre });
    setDeleteConfirmInput("");
    setIsDeleteDialogOpen(true);
  };

  const confirmDeleteConcepto = async () => {
    if (!selectedCondominio?.id || !conceptoAEliminar || deleteConfirmInput.toLowerCase() !== "eliminar") {
      toast({
        title: "Confirmación Incorrecta",
        description: "Debes escribir 'eliminar' para confirmar la eliminación.",
        variant: "destructive",
      });
      return;
    }

    setIsDeleting(true);
    const fullConceptoToDelete = historialConceptos.find(c => c.id === conceptoAEliminar.id);
    if (!fullConceptoToDelete) {
        toast({ title: "Error", description: "No se encontró el concepto para eliminar.", variant: "destructive"});
        setIsDeleting(false);
        return;
    }

    const fechaCreacionConcepto = fullConceptoToDelete.fechaCreacion.toDate();
    const year = fechaCreacionConcepto.getFullYear();
    const month = (fechaCreacionConcepto.getMonth() + 1).toString().padStart(2, '0');
    const conceptYearMonth = `${year}-${month}`;
    const conceptoDocPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${conceptYearMonth}/items/${conceptoAEliminar.id}`;

    try {
      await deleteDoc(doc(db, conceptoDocPath));
      toast({ title: "Concepto Eliminado", description: `El concepto '${conceptoAEliminar.nombre}' ha sido eliminado.` });
      fetchHistorialConceptos();
    } catch (error: any) {
      console.error("Error deleting concepto:", error);
      toast({ title: "Error al Eliminar", description: error.message || "No se pudo eliminar el concepto.", variant: "destructive" });
    } finally {
      setIsDeleting(false);
      setIsDeleteDialogOpen(false);
      setConceptoAEliminar(null);
      setDeleteConfirmInput("");
    }
  };

  return {
    methodsCreate,
    methodsEdit,
    historialConceptos,
    isLoadingConceptos,
    etapasDisponibles,
    torresDisponibles,
    isLoadingEtapas,
    isLoadingTorres,
    isDeleteDialogOpen,
    setIsDeleteDialogOpen,
    conceptoAEliminar,
    deleteConfirmInput,
    setDeleteConfirmInput,
    isDeleting,
    isEditDialogOpen,
    setIsEditDialogOpen,
    conceptoToEdit,
    billingDayConfig,
    isLoadingBillingDayConfig,
    proximaFechaEmisionEstimada,
    onSubmitConcepto,
    onSubmitEditConcepto,
    handleEditConcepto,
    handleOpenDeleteDialog,
    confirmDeleteConcepto,
    fetchEtapasForDialog,
    fetchTorresForDialog,
    suministrosAguaDisponibles, // Exportar nuevo estado
    isLoadingSuministrosAgua, // Exportar nuevo estado de carga
  };
}

    