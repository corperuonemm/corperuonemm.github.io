
"use client";

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { collection, getDocs, query, doc, addDoc, Timestamp, orderBy, deleteDoc, updateDoc, getDoc, where } from 'firebase/firestore';
import { format, addMonths, isPast, getDate as dfnsGetDate, endOfMonth, setDate as fnsSetDate, startOfMonth } from 'date-fns';
import { es } from 'date-fns/locale';

// Import types from page.tsx
import type {
  ConceptoGastoFormValues,
  ConceptoHistorialItem as ConceptoHistorialItemFromPage,
  SuministroAguaDataFirestore,
  LecturaDetalladaFirestore,
  EtapaConDetallesInfo,
  TorreInfo,
  SuministroActivo,
  SuministroSeleccionadoParaConcepto
} from '@/app/(authenticated)/facturacion-individual/page';
import { conceptoGastoSchema } from '@/app/(authenticated)/facturacion-individual/page';

// Use ConceptoHistorialItem from page.tsx
export type ConceptoHistorialItem = ConceptoHistorialItemFromPage;


interface BillingDayConfig {
  diaEmision?: number;
  diaVencimiento?: number;
  diaInicioMorosidad?: number;
  montoMoraDiaria?: number;
  plazoCorteServicio?: number;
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

  const [suministrosAguaDisponibles, setSuministrosAguaDisponibles] = useState<SuministroActivo[]>([]);
  const [isLoadingSuministrosAgua, setIsLoadingSuministrosAgua] = useState(false);


  const initialFormValues: ConceptoGastoFormValues = useMemo(() => ({
    conceptoGeneral: "",
    tipoConcepto: undefined,
    numeroSuministro: "",
    suministrosParaConcepto: [],
    tipoConceptoPersonalizado: "",
    tipoCalculoMonto: undefined,
    montoGasto: undefined,
    numeroDepartamentosParaDivision: undefined,
    aplicableA: undefined,
    etapasMultiplesIds: [],
    etapaUnicaFiltroTorresId: undefined,
    torresMultiplesIds: [],
    frecuencia: undefined,
    numeroMesesFraccionamiento: undefined,
  }), []);


  const methodsCreate = useForm<ConceptoGastoFormValues>({
    resolver: zodResolver(conceptoGastoSchema),
    mode: "onChange",
    defaultValues: initialFormValues,
  });

  const methodsEdit = useForm<ConceptoGastoFormValues>({
    resolver: zodResolver(conceptoGastoSchema),
    mode: "onChange",
    defaultValues: { ...initialFormValues },
  });

  const watchedConceptoGeneral = methodsCreate.watch("conceptoGeneral");
  const watchedTipoConcepto = methodsCreate.watch("tipoConcepto");
  const watchedTipoConceptoPersonalizado = methodsCreate.watch("tipoConceptoPersonalizado");
  const watchedNumeroSuministro = methodsCreate.watch("numeroSuministro");
  const watchedSuministrosParaConcepto = methodsCreate.watch("suministrosParaConcepto");
  const watchedAplicableA = methodsCreate.watch("aplicableA");
  const watchedEtapasMultiplesIds = methodsCreate.watch("etapasMultiplesIds");
  const watchedEtapaUnicaFiltroTorresId = methodsCreate.watch("etapaUnicaFiltroTorresId");
  const watchedTorresMultiplesIds = methodsCreate.watch("torresMultiplesIds");
  const watchedTipoCalculo = methodsCreate.watch("tipoCalculoMonto");
  const watchedMontoGasto = methodsCreate.watch("montoGasto");
  const watchedNumeroDepartamentos = methodsCreate.watch("numeroDepartamentosParaDivision");
  const watchedFrecuencia = methodsCreate.watch("frecuencia");
  const watchedNumeroMesesFraccionamiento = methodsCreate.watch("numeroMesesFraccionamiento");


  const isNombreTipoSectionValid =
    !!watchedConceptoGeneral?.trim() &&
    watchedTipoConcepto !== undefined &&
    (watchedTipoConcepto === 'otros' ? !!watchedTipoConceptoPersonalizado?.trim() : true) &&
    (watchedTipoConcepto === 'suministro_energia' ? !!watchedNumeroSuministro?.trim() : true) &&
    (watchedTipoConcepto === 'suministro_agua'
        ? (Array.isArray(watchedSuministrosParaConcepto) &&
           watchedSuministrosParaConcepto.length > 0 &&
           watchedSuministrosParaConcepto.every(s => !!s.numeroSuministro)
          )
        : true
    );

  const isAlcanceSelectionValid =
    watchedAplicableA !== undefined &&
    (watchedAplicableA === 'condominio' ||
     (watchedAplicableA === 'etapa' && Array.isArray(watchedEtapasMultiplesIds) && watchedEtapasMultiplesIds.length > 0) ||
     (watchedAplicableA === 'torre' && !!watchedEtapaUnicaFiltroTorresId && Array.isArray(watchedTorresMultiplesIds) && watchedTorresMultiplesIds.length > 0)
    );

  const montoGastoFromSuministrosAgua = useMemo(() => {
    if (watchedTipoConcepto === 'suministro_agua' && Array.isArray(watchedSuministrosParaConcepto)) {
      return watchedSuministrosParaConcepto.reduce((total, suministro) => {
        const suministroTotal = (suministro.lecturasDetalladasParaEsteConcepto || []).reduce((subTotal, lectura) => subTotal + (Number(lectura.monto) || 0), 0);
        return total + suministroTotal;
      }, 0);
    }
    return null;
  }, [watchedTipoConcepto, watchedSuministrosParaConcepto]);

 const isMontoGastoValid = useMemo(() => {
    return (watchedTipoConcepto === 'suministro_agua' && typeof montoGastoFromSuministrosAgua === 'number' && montoGastoFromSuministrosAgua >= 0) ||
           ((watchedTipoConcepto === 'suministro_energia' || watchedTipoConcepto === 'cuota' || watchedTipoConcepto === 'otros') && typeof watchedMontoGasto === 'number' && watchedMontoGasto >= 0);
  }, [watchedTipoConcepto, montoGastoFromSuministrosAgua, watchedMontoGasto]);

  const isNumeroDeptosValid = useMemo(() => {
    return typeof watchedNumeroDepartamentos === 'number' &&
           Number.isInteger(watchedNumeroDepartamentos) &&
           watchedNumeroDepartamentos >= 0;
  }, [watchedNumeroDepartamentos]);

  const isMontoSectionValid =
    watchedTipoCalculo !== undefined &&
    isMontoGastoValid &&
    ( watchedTipoCalculo === 'division'
        ? isNumeroDeptosValid
        : true
    );

  const isFrecuenciaValid =
    watchedFrecuencia !== undefined &&
    (watchedFrecuencia === 'fraccionado' ? typeof watchedNumeroMesesFraccionamiento === 'number' && watchedNumeroMesesFraccionamiento > 0 : true);


  const isSubmitEnabled =
    isNombreTipoSectionValid &&
    isAlcanceSelectionValid &&
    isMontoSectionValid &&
    isFrecuenciaValid;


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
      const q = query(etapasRef, orderBy("nombre", "asc"));
      const snapshot = await getDocs(q);
      const fetchedEtapas: EtapaConDetallesInfo[] = snapshot.docs.map(docSnap => {
        const data = docSnap.data() as any;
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
      const q = query(torresRef, orderBy("nombre", "asc"));
      const snapshot = await getDocs(q);
      const fetchedTorres: TorreInfo[] = snapshot.docs.map(docSnap => ({ id: docSnap.id, nombre: (docSnap.data() as any).nombre }));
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
    const suministrosPath = `condominios/${selectedCondominio.id}/Agua`;

    try {
      const q = query(collection(db, suministrosPath));
      const querySnapshot = await getDocs(q);
      const fetchedSuministros: SuministroActivo[] = querySnapshot.docs
        .map(docSnap => {
          const data = docSnap.data() as SuministroAguaDataFirestore;
          if (data.estadoSuministro === 'Activo' && data.precioAguaM3Calculado !== undefined && data.precioAguaM3Calculado !== null) {
            return {
              numeroSuministro: docSnap.id,
              precioAguaM3CalculadoDelSuministro: data.precioAguaM3Calculado,
              lecturasAreasComunes: data.lecturasAreasComunes || [],
              lecturasGaritas: data.lecturasGaritas || [],
            };
          }
          return null;
        })
        .filter(s => s !== null) as SuministroActivo[];

      fetchedSuministros.sort((a,b) => a.numeroSuministro.localeCompare(b.numeroSuministro));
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
      fetchSuministrosAguaActivos();
    } else {
      setEtapasDisponibles([]);
      setSuministrosAguaDisponibles([]);
    }
  }, [selectedCondominio?.id, fetchEtapas, fetchSuministrosAguaActivos]);

  useEffect(() => {
    if (watchedAplicableA === 'torre' && watchedEtapaUnicaFiltroTorresId) {
      fetchTorres(watchedEtapaUnicaFiltroTorresId);
    } else {
      setTorresDisponibles([]);
    }
  }, [watchedAplicableA, watchedEtapaUnicaFiltroTorresId, fetchTorres]);


  const fetchHistorialConceptos = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setHistorialConceptos([]);
      return;
    }
    setIsLoadingConceptos(true);
    const conceptosPath = `condominios/${selectedCondominio.id}/conceptos_gasto`;
    
    try {
      const conceptosCollectionRef = collection(db, conceptosPath);
      const today = new Date();
      const startOfCurrentMonth = startOfMonth(today);
      const endOfCurrentMonth = endOfMonth(today);

      const q = query(conceptosCollectionRef, 
        where("fechaCreacion", ">=", startOfCurrentMonth),
        where("fechaCreacion", "<=", endOfCurrentMonth),
        orderBy("fechaCreacion", "desc")
      );
      const querySnapshot = await getDocs(q);
      const fetchedConceptos: ConceptoHistorialItem[] = [];
      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        fetchedConceptos.push({
          id: docSnap.id,
          ...data,
          tipoCalculoMonto: data.tipoCalculoMonto || undefined,
          tipoConceptoPersonalizado: data.tipoConceptoPersonalizado || "",
          montoGasto: (typeof data.montoGasto === 'number' && !isNaN(data.montoGasto)) ? data.montoGasto : null,
          montoPorDepartamentoFraccionado: data.montoPorDepartamentoFraccionado,
          numeroDepartamentosParaDivision: (typeof data.numeroDepartamentosParaDivision === 'number' && !isNaN(data.numeroDepartamentosParaDivision)) ? data.numeroDepartamentosParaDivision : null,
          montoPorDepartamentoCalculado: (typeof data.montoPorDepartamentoCalculado === 'number' && !isNaN(data.montoPorDepartamentoCalculado)) ? data.montoPorDepartamentoCalculado : null,
          etapasSeleccionadasIds: data.etapasSeleccionadasIds || null,
          nombresEtapasAplicables: data.nombresEtapasAplicables || null,
          etapaUnicaFiltroTorresId: data.etapaUnicaFiltroTorresId || null,
          nombreEtapaUnicaFiltroTorres: data.nombreEtapaUnicaFiltroTorres || null,
          torresSeleccionadasIds: data.torresSeleccionadasIds || null,
          nombresTorresAplicables: data.nombresTorresAplicables || null,
          numeroSuministro: data.numeroSuministro || null,
          suministrosParaConcepto: data.suministrosParaConcepto || [],
          numeroMesesFraccionamiento: data.numeroMesesFraccionamiento,
          mesesRestantesFraccionamiento: data.mesesRestantesFraccionamiento,
        } as ConceptoHistorialItem);
      });
      setHistorialConceptos(fetchedConceptos);
    } catch (error) {
      console.error("Error fetching conceptos:", error);
      toast({ title: "Error al cargar conceptos", description: "No se pudieron obtener los conceptos del mes.", variant: "destructive" });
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

    let montoGastoFinal: number | null = null;
    if (data.tipoConcepto === 'suministro_agua' && Array.isArray(data.suministrosParaConcepto) && data.suministrosParaConcepto.length > 0 ) {
        montoGastoFinal = data.suministrosParaConcepto.reduce((totalSum, suministro) => {
            const sumOfLecturas = (suministro.lecturasDetalladasParaEsteConcepto || []).reduce((subSum, lectura) => subSum + (Number(lectura.monto) || 0), 0);
            return totalSum + sumOfLecturas;
        },0);
    } else if (data.montoGasto !== undefined && typeof data.montoGasto === 'number' && !isNaN(data.montoGasto)) {
        montoGastoFinal = data.montoGasto;
    }

    let numeroDepartamentosParaDivisionFinal: number | null = null;
    if (data.tipoCalculoMonto === 'division' && data.numeroDepartamentosParaDivision !== undefined && typeof data.numeroDepartamentosParaDivision === 'number' && !isNaN(data.numeroDepartamentosParaDivision) && data.numeroDepartamentosParaDivision >= 0) {
        numeroDepartamentosParaDivisionFinal = data.numeroDepartamentosParaDivision;
    }

    let montoPorDepartamentoCalculado: number | null = null;
    if (data.tipoCalculoMonto === 'division' && montoGastoFinal !== null) {
        if (numeroDepartamentosParaDivisionFinal !== null && numeroDepartamentosParaDivisionFinal > 0) {
            montoPorDepartamentoCalculado = parseFloat((Math.round((montoGastoFinal / numeroDepartamentosParaDivisionFinal) * 100) / 100).toFixed(2));
        } else {
            montoPorDepartamentoCalculado = montoGastoFinal;
        }
    } else if (data.tipoCalculoMonto === 'porcentaje') {
        montoPorDepartamentoCalculado = null;
    }

    let montoPorDepartamentoFraccionado: number | null = null;
    if (data.frecuencia === 'fraccionado' && montoPorDepartamentoCalculado !== null && data.numeroMesesFraccionamiento && data.numeroMesesFraccionamiento > 0) {
        montoPorDepartamentoFraccionado = parseFloat((montoPorDepartamentoCalculado / data.numeroMesesFraccionamiento).toFixed(2));
    }


    const conceptoFinalParaGuardar: Partial<Omit<ConceptoHistorialItem, 'id'>> = {
      fechaCreacion: Timestamp.now(),
      condominioIdAplicable: selectedCondominio.id,
      nombreCondominioAplicable: selectedCondominio.nombre,
      conceptoGeneral: data.conceptoGeneral,
      tipoConcepto: data.tipoConcepto!,
      tipoConceptoPersonalizado: (data.tipoConcepto === 'otros' && data.tipoConceptoPersonalizado?.trim())
        ? data.tipoConceptoPersonalizado.trim()
        : "",
      numeroSuministro: (data.tipoConcepto === 'suministro_energia' && data.numeroSuministro?.trim())
        ? data.numeroSuministro.trim()
        : null,
      suministrosParaConcepto: (data.tipoConcepto === 'suministro_agua') ? (data.suministrosParaConcepto || []) : [],
      tipoCalculoMonto: data.tipoCalculoMonto!,
      montoGasto: montoGastoFinal,
      numeroDepartamentosParaDivision: data.tipoCalculoMonto === 'division' ? numeroDepartamentosParaDivisionFinal : null,
      montoPorDepartamentoCalculado: montoPorDepartamentoCalculado,
      montoPorDepartamentoFraccionado: montoPorDepartamentoFraccionado,
      aplicableA: data.aplicableA!,
      frecuencia: data.frecuencia!,
      estado: 'pendiente',
      etapasSeleccionadasIds: data.aplicableA === 'etapa' ? (data.etapasMultiplesIds || []) : null,
      nombresEtapasAplicables: data.aplicableA === 'etapa' ? (data.etapasMultiplesIds?.map(id => etapasDisponibles.find(e => e.id === id)?.nombre || id) || []) : null,
      etapaUnicaFiltroTorresId: data.aplicableA === 'torre' ? (data.etapaUnicaFiltroTorresId || null) : null,
      nombreEtapaUnicaFiltroTorres: data.aplicableA === 'torre' && data.etapaUnicaFiltroTorresId ? (etapasDisponibles.find(e => e.id === data.etapaUnicaFiltroTorresId)?.nombre || data.etapaUnicaFiltroTorresId) : null,
      torresSeleccionadasIds: data.aplicableA === 'torre' ? (data.torresMultiplesIds || []) : null,
      nombresTorresAplicables: data.aplicableA === 'torre' && data.etapaUnicaFiltroTorresId ? (data.torresMultiplesIds?.map(id => torresDisponibles.find(t => t.id === id)?.nombre || id) || []) : null,
      numeroMesesFraccionamiento: data.frecuencia === 'fraccionado' ? data.numeroMesesFraccionamiento : null,
      mesesRestantesFraccionamiento: data.frecuencia === 'fraccionado' ? data.numeroMesesFraccionamiento : null,
    };
    
    const conceptosCollectionRef = collection(db, `condominios/${selectedCondominio.id}/conceptos_gasto`);

    try {
      await addDoc(conceptosCollectionRef, conceptoFinalParaGuardar);
      toast({ title: "Concepto Guardado", description: `"${data.conceptoGeneral}" ha sido añadido.` });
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
      tipoConcepto: concepto.tipoConcepto,
      tipoCalculoMonto: concepto.tipoCalculoMonto || undefined,
      tipoConceptoPersonalizado: concepto.tipoConceptoPersonalizado || "",
      montoGasto: (typeof concepto.montoGasto === 'number' && !isNaN(concepto.montoGasto)) ? concepto.montoGasto : undefined,
      numeroDepartamentosParaDivision: (concepto.tipoCalculoMonto === 'division' && typeof concepto.numeroDepartamentosParaDivision === 'number' && !isNaN(concepto.numeroDepartamentosParaDivision)) ? concepto.numeroDepartamentosParaDivision : undefined,
      aplicableA: concepto.aplicableA,
      etapasMultiplesIds: concepto.etapasSeleccionadasIds || [],
      etapaUnicaFiltroTorresId: concepto.etapaUnicaFiltroTorresId || undefined,
      torresMultiplesIds: concepto.torresSeleccionadasIds || [],
      frecuencia: concepto.frecuencia,
      numeroMesesFraccionamiento: concepto.numeroMesesFraccionamiento || undefined,
      numeroSuministro: concepto.numeroSuministro || "",
      suministrosParaConcepto: concepto.suministrosParaConcepto || [],
    });

    if (concepto.aplicableA === 'etapa' || concepto.aplicableA === 'torre') {
      await fetchEtapas();
    }
    if (concepto.aplicableA === 'torre' && concepto.etapaUnicaFiltroTorresId) {
      await fetchTorres(concepto.etapaUnicaFiltroTorresId);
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

    const { conceptoGeneral, tipoConcepto, aplicableA, frecuencia, tipoCalculoMonto } = data;

    let montoGastoFinal: number | null = null;
    if (data.tipoConcepto === 'suministro_agua' && Array.isArray(data.suministrosParaConcepto) && data.suministrosParaConcepto.length > 0 ) {
        montoGastoFinal = data.suministrosParaConcepto.reduce((totalSum, suministro) => {
            const sumOfLecturas = (suministro.lecturasDetalladasParaEsteConcepto || []).reduce((subSum, lectura) => subSum + (Number(lectura.monto) || 0), 0);
            return totalSum + sumOfLecturas;
        },0);
    } else if (data.montoGasto !== undefined && typeof data.montoGasto === 'number' && !isNaN(data.montoGasto)) {
        montoGastoFinal = data.montoGasto;
    }


    let numeroDepartamentosParaDivisionFinal: number | null = null;
    if (data.tipoCalculoMonto === 'division' && data.numeroDepartamentosParaDivision !== undefined && typeof data.numeroDepartamentosParaDivision === 'number' && !isNaN(data.numeroDepartamentosParaDivision) && data.numeroDepartamentosParaDivision >=0) {
        numeroDepartamentosParaDivisionFinal = data.numeroDepartamentosParaDivision;
    }

    let montoPorDepartamentoCalculado: number | null = null;
    if (data.tipoCalculoMonto === 'division' && montoGastoFinal !== null) {
        if (numeroDepartamentosParaDivisionFinal !== null && numeroDepartamentosParaDivisionFinal > 0) {
            montoPorDepartamentoCalculado = parseFloat((Math.round((montoGastoFinal / numeroDepartamentosParaDivisionFinal) * 100) / 100).toFixed(2));
        } else {
             montoPorDepartamentoCalculado = montoGastoFinal;
        }
    } else if (data.tipoCalculoMonto === 'porcentaje') {
        montoPorDepartamentoCalculado = null;
    }

    let montoPorDepartamentoFraccionado: number | null = null;
    if (data.frecuencia === 'fraccionado' && montoPorDepartamentoCalculado !== null && data.numeroMesesFraccionamiento && data.numeroMesesFraccionamiento > 0) {
        montoPorDepartamentoFraccionado = parseFloat((montoPorDepartamentoCalculado / data.numeroMesesFraccionamiento).toFixed(2));
    }


    const conceptoActualizado: Partial<Omit<ConceptoHistorialItem, 'id' | 'fechaCreacion' | 'condominioIdAplicable' | 'nombreCondominioAplicable' | 'estado'>> & { estado?: string } = {
        conceptoGeneral, tipoConcepto: tipoConcepto!, aplicableA: aplicableA!, frecuencia: frecuencia!, tipoCalculoMonto: tipoCalculoMonto!,
        tipoConceptoPersonalizado: (data.tipoConcepto === 'otros' && data.tipoConceptoPersonalizado?.trim()) ? data.tipoConceptoPersonalizado.trim() : "",
        numeroSuministro: (data.tipoConcepto === 'suministro_energia' && data.numeroSuministro?.trim()) ? data.numeroSuministro.trim() : null,
        suministrosParaConcepto: (data.tipoConcepto === 'suministro_agua') ? (data.suministrosParaConcepto || []) : [],
        montoGasto: montoGastoFinal,
        numeroDepartamentosParaDivision: data.tipoCalculoMonto === 'division' ? numeroDepartamentosParaDivisionFinal : null,
        montoPorDepartamentoCalculado: montoPorDepartamentoCalculado,
        montoPorDepartamentoFraccionado: montoPorDepartamentoFraccionado,
        etapasSeleccionadasIds: data.aplicableA === 'etapa' ? (data.etapasMultiplesIds || []) : null,
        nombresEtapasAplicables: data.aplicableA === 'etapa' ? (data.etapasMultiplesIds?.map(id => etapasDisponibles.find(e => e.id === id)?.nombre || id) || []) : null,
        etapaUnicaFiltroTorresId: data.aplicableA === 'torre' ? (data.etapaUnicaFiltroTorresId || null) : null,
        nombreEtapaUnicaFiltroTorres: data.aplicableA === 'torre' && data.etapaUnicaFiltroTorresId ? (etapasDisponibles.find(e => e.id === data.etapaUnicaFiltroTorresId)?.nombre || data.etapaUnicaFiltroTorresId) : null,
        torresSeleccionadasIds: data.aplicableA === 'torre' ? (data.torresMultiplesIds || []) : null,
        nombresTorresAplicables: data.aplicableA === 'torre' && data.etapaUnicaFiltroTorresId ? (data.torresMultiplesIds?.map(id => torresDisponibles.find(t => t.id === id)?.nombre || id) || []) : null,
        numeroMesesFraccionamiento: data.frecuencia === 'fraccionado' ? data.numeroMesesFraccionamiento : null,
        mesesRestantesFraccionamiento: data.frecuencia === 'fraccionado' ? data.numeroMesesFraccionamiento : null,
    };
    
    const conceptoDocPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${conceptoToEdit.id}`;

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
      toast({ title: "Confirmación Incorrecta", description: "Debes escribir 'eliminar' para confirmar.", variant: "destructive" });
      return;
    }

    setIsDeleting(true);
    const conceptoDocPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${conceptoAEliminar.id}`;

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
    suministrosAguaDisponibles,
    isLoadingSuministrosAgua,
    // Return validity flags
    isNombreTipoSectionValid,
    isAlcanceSelectionValid,
    isMontoSectionValid,
    isMontoGastoValid,
    isNumeroDeptosValid,
    isSubmitEnabled,
  };
}
