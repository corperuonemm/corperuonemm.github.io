
"use client";

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { collection, getDocs, query, doc, addDoc, Timestamp, orderBy, deleteDoc, updateDoc, getDoc, where, collectionGroup } from 'firebase/firestore';
import { format, addMonths, isPast, getDate as dfnsGetDate, endOfMonth, setDate as fnsSetDate, startOfMonth } from 'date-fns';
import { es } from 'date-fns/locale';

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
  
  const [isCalculatingSumaCreate, setIsCalculatingSumaCreate] = useState(false);
  const [isCalculatingSumaEdit, setIsCalculatingSumaEdit] = useState(false);


  const initialFormValues: ConceptoGastoFormValues = useMemo(() => ({
    conceptoGeneral: "",
    tipoConcepto: undefined,
    numeroSuministro: "",
    suministrosParaConcepto: [],
    suministroAguaTieneMontoFijo: undefined,
    suministroAguaMontoFijo: undefined,
    tipoCalculoMonto: undefined,
    nivelParticipacion: undefined,
    sumaParticipacionesScope: null,
    montoGasto: undefined,
    numeroDepartamentosParaDivision: undefined,
    aplicableA: undefined,
    etapasMultiplesIds: [],
    etapaUnicaFiltroTorresId: undefined,
    torresMultiplesIds: [],
    frecuencia: undefined,
    numeroMesesFraccionamiento: undefined,
    tipoConceptoPersonalizado: "",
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

  const useValidityFlags = (formMethods: typeof methodsCreate | typeof methodsEdit) => {
    const watchedValues = formMethods.watch();

    const isNombreTipoSectionValid = useMemo(() => {
      const isBaseValid = !!watchedValues.conceptoGeneral?.trim() && watchedValues.tipoConcepto !== undefined;
      if (!isBaseValid) return false;
  
      switch (watchedValues.tipoConcepto) {
        case 'otros':
          return !!watchedValues.tipoConceptoPersonalizado?.trim();
        case 'suministro_energia':
          return !!watchedValues.numeroSuministro?.trim();
        case 'suministro_agua':
          return watchedValues.suministroAguaTieneMontoFijo !== undefined;
        default:
          return true;
      }
    }, [
      watchedValues.conceptoGeneral,
      watchedValues.tipoConcepto,
      watchedValues.tipoConceptoPersonalizado,
      watchedValues.numeroSuministro,
      watchedValues.suministroAguaTieneMontoFijo,
    ]);

    const isAlcanceSelectionValid = useMemo(() => {
        return (
            watchedValues.aplicableA !== undefined &&
            (watchedValues.aplicableA === 'condominio' ||
             (watchedValues.aplicableA === 'etapa' && Array.isArray(watchedValues.etapasMultiplesIds) && watchedValues.etapasMultiplesIds.length > 0) ||
             (watchedValues.aplicableA === 'torre' && !!watchedValues.etapaUnicaFiltroTorresId && Array.isArray(watchedValues.torresMultiplesIds) && watchedValues.torresMultiplesIds.length > 0)
            )
        );
    }, [watchedValues.aplicableA, watchedValues.etapasMultiplesIds, watchedValues.etapaUnicaFiltroTorresId, watchedValues.torresMultiplesIds]);

    const isMontoSectionValid = useMemo(() => {
        if (watchedValues.tipoCalculoMonto === undefined) return false;
        
        const montoGastoValido = typeof watchedValues.montoGasto === 'number' && !isNaN(watchedValues.montoGasto) && watchedValues.montoGasto >= 0;

        if (!montoGastoValido && watchedValues.tipoConcepto !== 'suministro_agua') return false;

        if (watchedValues.tipoCalculoMonto === 'division') {
            const numDeptos = watchedValues.numeroDepartamentosParaDivision;
            return typeof numDeptos === 'number' && Number.isInteger(numDeptos) && numDeptos >= 0;
        }
        
        if (watchedValues.tipoCalculoMonto === 'porcentaje' || watchedValues.tipoCalculoMonto === 'porcentaje_proporcional') {
            return !!watchedValues.nivelParticipacion;
        }

        return true;
    }, [watchedValues.tipoCalculoMonto, watchedValues.tipoConcepto, watchedValues.montoGasto, watchedValues.numeroDepartamentosParaDivision, watchedValues.nivelParticipacion]);

    const isFrecuenciaValid = useMemo(() => {
        return (
            watchedValues.frecuencia !== undefined &&
            (watchedValues.frecuencia === 'fraccionado' ? typeof watchedValues.numeroMesesFraccionamiento === 'number' && watchedValues.numeroMesesFraccionamiento > 0 : true)
        );
    }, [watchedValues.frecuencia, watchedValues.numeroMesesFraccionamiento]);

    return {
        isNombreTipoSectionValid,
        isAlcanceSelectionValid,
        isMontoSectionValid,
        isFrecuenciaValid,
        isSubmitEnabled: isNombreTipoSectionValid && isAlcanceSelectionValid && isMontoSectionValid && isFrecuenciaValid,
    };
  };

  const validityFlagsCreate = useValidityFlags(methodsCreate);
  const validityFlagsEdit = useValidityFlags(methodsEdit);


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
      }
    } catch (error) {
      console.error("Error fetching billing day config:", error);
      setBillingDayConfig(null);
    } finally {
      setIsLoadingBillingDayConfig(false);
    }
  }, [selectedCondominio?.id]);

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
      setEtapasDisponibles([]);
    } finally {
      setIsLoadingEtapas(false);
    }
  }, [selectedCondominio?.id]);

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
      setTorresDisponibles([]);
    } finally {
      setIsLoadingTorres(false);
    }
  }, [selectedCondominio?.id]);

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
      setSuministrosAguaDisponibles([]);
    } finally {
      setIsLoadingSuministrosAgua(false);
    }
  }, [selectedCondominio?.id]);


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
    const etapaId = methodsCreate.watch("etapaUnicaFiltroTorresId");
    if (methodsCreate.watch("aplicableA") === 'torre' && etapaId) {
      fetchTorres(etapaId);
    } else {
      setTorresDisponibles([]);
    }
  }, [methodsCreate.watch("aplicableA"), methodsCreate.watch("etapaUnicaFiltroTorresId"), fetchTorres]);


  const fetchHistorialConceptos = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setHistorialConceptos([]);
      return;
    }
    setIsLoadingConceptos(true);
    const conceptosPath = `condominios/${selectedCondominio.id}/conceptos_gasto`;
    
    try {
      const conceptosCollectionRef = collection(db, conceptosPath);
      const q = query(conceptosCollectionRef, orderBy("fechaCreacion", "desc"));
      const querySnapshot = await getDocs(q);
      const fetchedConceptos: ConceptoHistorialItem[] = [];
      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        fetchedConceptos.push({
          id: docSnap.id,
          ...data,
          tipoCalculoMonto: data.tipoCalculoMonto || undefined,
          nivelParticipacion: data.nivelParticipacion || undefined,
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
          suministroAguaTieneMontoFijo: data.suministroAguaTieneMontoFijo,
          suministroAguaMontoFijo: data.suministroAguaMontoFijo,
          numeroMesesFraccionamiento: data.numeroMesesFraccionamiento,
          mesesRestantesFraccionamiento: data.mesesRestantesFraccionamiento,
          sumaParticipacionesScope: data.sumaParticipacionesScope || null,
        } as ConceptoHistorialItem);
      });
      setHistorialConceptos(fetchedConceptos);
    } catch (error) {
      console.error("Error fetching conceptos:", error);
      toast({ title: "Error al cargar conceptos", variant: "destructive" });
    } finally {
      setIsLoadingConceptos(false);
    }
  }, [selectedCondominio, toast]);


  useEffect(() => {
    fetchHistorialConceptos();
  }, [fetchHistorialConceptos]);

  const handleCalculateSumaParticipaciones = async (formType: 'create' | 'edit') => {
    const formMethods = formType === 'create' ? methodsCreate : methodsEdit;
    const setCalculating = formType === 'create' ? setIsCalculatingSumaCreate : setIsCalculatingSumaEdit;
    
    const { aplicableA, nivelParticipacion, etapasMultiplesIds, etapaUnicaFiltroTorresId, torresMultiplesIds } = formMethods.getValues();
    
    if (!selectedCondominio?.id || !aplicableA || !nivelParticipacion) {
        toast({ title: "Datos Incompletos", description: "Selecciona el alcance y el nivel de participación primero.", variant: "default" });
        return;
    }

    setCalculating(true);
    try {
        const q = query(collectionGroup(db, 'departamentos'), where('condominioId', '==', selectedCondominio.id));
        const snapshot = await getDocs(q);
        
        let sum = 0;
        snapshot.forEach(docSnap => {
            const data = docSnap.data() as FirestoreDepartamentoData;
            let include = false;

            if (aplicableA === 'condominio') include = true;
            else if (aplicableA === 'etapa' && etapasMultiplesIds?.includes(data.etapaId || '')) include = true;
            else if (aplicableA === 'torre' && data.etapaId === etapaUnicaFiltroTorresId && torresMultiplesIds?.includes(data.torreId || '')) include = true;

            if (include) {
                if (nivelParticipacion === 'condominio') sum += data.participacionCondominio || 0;
                else if (nivelParticipacion === 'etapa') sum += data.participacionEtapa || 0;
                else if (nivelParticipacion === 'torre') sum += data.participacionTorre || 0;
            }
        });

        formMethods.setValue('sumaParticipacionesScope', parseFloat(sum.toFixed(4)), { shouldValidate: true, shouldDirty: true });
        toast({ title: "Cálculo Realizado", description: `La suma de participaciones para el alcance seleccionado es: ${sum.toFixed(4)}%` });
    } catch (error) {
        console.error("Error calculating sum of participation:", error);
        toast({ title: "Error en Cálculo", description: "No se pudo calcular la suma de participaciones.", variant: "destructive" });
    } finally {
        setCalculating(false);
    }
  };

  // Trigger sum calculation automatically when relevant fields change
  const triggerAutoCalc = useCallback((formType: 'create' | 'edit') => {
    const formMethods = formType === 'create' ? methodsCreate : methodsEdit;
    const watched = formMethods.watch();
    if (watched.tipoCalculoMonto === 'porcentaje_proporcional') {
        handleCalculateSumaParticipaciones(formType);
    }
  }, [methodsCreate, methodsEdit]);

  useEffect(() => {
    const subscription = methodsCreate.watch((value, { name }) => {
      if (['aplicableA', 'nivelParticipacion', 'etapasMultiplesIds', 'etapaUnicaFiltroTorresId', 'torresMultiplesIds', 'tipoCalculoMonto'].includes(name || '')) {
        if (value.tipoCalculoMonto === 'porcentaje_proporcional') {
            handleCalculateSumaParticipaciones('create');
        } else {
            methodsCreate.setValue('sumaParticipacionesScope', null);
        }
      }
    });
    return () => subscription.unsubscribe();
  }, [methodsCreate]);

  useEffect(() => {
    const subscription = methodsEdit.watch((value, { name }) => {
      if (['aplicableA', 'nivelParticipacion', 'etapasMultiplesIds', 'etapaUnicaFiltroTorresId', 'torresMultiplesIds', 'tipoCalculoMonto'].includes(name || '')) {
        if (value.tipoCalculoMonto === 'porcentaje_proporcional') {
            handleCalculateSumaParticipaciones('edit');
        } else {
            methodsEdit.setValue('sumaParticipacionesScope', null);
        }
      }
    });
    return () => subscription.unsubscribe();
  }, [methodsEdit]);


  const onSubmitConcepto = async (data: ConceptoGastoFormValues) => {
    if (!selectedCondominio?.id) {
        toast({ title: "Error", description: "No hay condominio seleccionado.", variant: "destructive"});
        return;
    }

    let montoGastoFinal: number | null = null;
    if (data.tipoConcepto === 'suministro_agua' && Array.isArray(data.suministrosParaConcepto) && data.suministrosParaConcepto.length > 0 ) {
      const montoDetallado = data.suministrosParaConcepto.reduce((totalSum, suministro) => {
            const sumOfLecturas = (suministro.lecturasDetalladasParaEsteConcepto || []).reduce((subSum, lectura) => subSum + (Number(lectura.monto) || 0), 0);
            return totalSum + sumOfLecturas;
        },0);
      const montoFijo = data.suministroAguaTieneMontoFijo === 'si' ? (Number(data.suministroAguaMontoFijo) || 0) : 0;
      montoGastoFinal = montoDetallado + montoFijo;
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
    } else if (data.tipoCalculoMonto === 'porcentaje' || data.tipoCalculoMonto === 'porcentaje_proporcional') {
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
      suministroAguaTieneMontoFijo: data.suministroAguaTieneMontoFijo ?? null,
      suministroAguaMontoFijo: data.suministroAguaMontoFijo ?? null,
      tipoCalculoMonto: data.tipoCalculoMonto!,
      nivelParticipacion: (data.tipoCalculoMonto === 'porcentaje' || data.tipoCalculoMonto === 'porcentaje_proporcional') ? data.nivelParticipacion : null,
      sumaParticipacionesScope: data.tipoCalculoMonto === 'porcentaje_proporcional' ? data.sumaParticipacionesScope : null,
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
        toast({ title: "Error al Guardar Concepto", variant: "destructive"});
    }
  };

  const handleEditConcepto = async (concepto: ConceptoHistorialItem) => {
    setConceptoToEdit(concepto);
    methodsEdit.reset({
      ...concepto,
      tipoConcepto: concepto.tipoConcepto,
      tipoCalculoMonto: concepto.tipoCalculoMonto || undefined,
      nivelParticipacion: concepto.nivelParticipacion || undefined,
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
      suministroAguaTieneMontoFijo: concepto.suministroAguaTieneMontoFijo ?? undefined,
      suministroAguaMontoFijo: concepto.suministroAguaMontoFijo ?? undefined,
      sumaParticipacionesScope: concepto.sumaParticipacionesScope ?? null,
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
        toast({ title: "Error", description: "No hay concepto seleccionado.", variant: "destructive"});
        return;
    }

    const { conceptoGeneral, tipoConcepto, aplicableA, frecuencia, tipoCalculoMonto, nivelParticipacion } = data;

    let montoGastoFinal: number | null = null;
    if (data.tipoConcepto === 'suministro_agua' && Array.isArray(data.suministrosParaConcepto) && data.suministrosParaConcepto.length > 0 ) {
      const montoDetallado = data.suministrosParaConcepto.reduce((totalSum, suministro) => {
            const sumOfLecturas = (suministro.lecturasDetalladasParaEsteConcepto || []).reduce((subSum, lectura) => subSum + (Number(lectura.monto) || 0), 0);
            return totalSum + sumOfLecturas;
        },0);
      const montoFijo = data.suministroAguaTieneMontoFijo === 'si' ? (Number(data.suministroAguaMontoFijo) || 0) : 0;
      montoGastoFinal = montoDetallado + montoFijo;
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
    } else if (data.tipoCalculoMonto === 'porcentaje' || data.tipoCalculoMonto === 'porcentaje_proporcional') {
        montoPorDepartamentoCalculado = null;
    }

    let montoPorDepartamentoFraccionado: number | null = null;
    if (data.frecuencia === 'fraccionado' && montoPorDepartamentoCalculado !== null && data.numeroMesesFraccionamiento && data.numeroMesesFraccionamiento > 0) {
        montoPorDepartamentoFraccionado = parseFloat((montoPorDepartamentoCalculado / data.numeroMesesFraccionamiento).toFixed(2));
    }


    const conceptoActualizado: Partial<Omit<ConceptoHistorialItem, 'id' | 'fechaCreacion' | 'condominioIdAplicable' | 'nombreCondominioAplicable' | 'estado'>> & { estado?: string } = {
        conceptoGeneral, tipoConcepto: tipoConcepto!, aplicableA: aplicableA!, frecuencia: frecuencia!, tipoCalculoMonto: tipoCalculoMonto!,
        nivelParticipacion: (tipoCalculoMonto === 'porcentaje' || tipoCalculoMonto === 'porcentaje_proporcional') ? nivelParticipacion : null,
        sumaParticipacionesScope: tipoCalculoMonto === 'porcentaje_proporcional' ? data.sumaParticipacionesScope : null,
        tipoConceptoPersonalizado: (data.tipoConcepto === 'otros' && data.tipoConceptoPersonalizado?.trim()) ? data.tipoConceptoPersonalizado.trim() : "",
        numeroSuministro: (data.tipoConcepto === 'suministro_energia' && data.numeroSuministro?.trim()) ? data.numeroSuministro.trim() : null,
        suministrosParaConcepto: (data.tipoConcepto === 'suministro_agua') ? (data.suministrosParaConcepto || []) : [],
        suministroAguaTieneMontoFijo: data.suministroAguaTieneMontoFijo ?? null,
        suministroAguaMontoFijo: data.suministroAguaMontoFijo ?? null,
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
    fetchEtapasForDialog: fetchEtapas,
    fetchTorresForDialog: fetchTorres,
    suministrosAguaDisponibles,
    isLoadingSuministrosAgua,
    validityFlagsCreate,
    validityFlagsEdit,
    fetchHistorialConceptos,
    isCalculatingSumaCreate,
    isCalculatingSumaEdit,
    handleCalculateSumaParticipaciones,
  };
}
