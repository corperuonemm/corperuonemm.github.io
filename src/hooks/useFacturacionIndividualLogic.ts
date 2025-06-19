"use client";

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery, doc, addDoc, Timestamp, orderBy, deleteDoc, updateDoc, getDoc } from 'firebase/firestore';
import { format, addMonths, isPast, getDate as dfnsGetDate, endOfMonth, setDate as fnsSetDate } from 'date-fns';
import { es } from 'date-fns/locale';

// Import types from page.tsx
import type { 
  ConceptoGastoFormValues, 
  ConceptoHistorialItem as ConceptoHistorialItemFromPage, 
  SuministroAguaDataFirestore, 
  LecturaDetalladaFirestore, 
  EtapaConDetallesInfo, 
  TorreInfo,
  SuministroActivo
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


  const initialFormValues: ConceptoGastoFormValues = {
    conceptoGeneral: "",
    tipoConcepto: "cuota",
    numeroSuministro: "",
    tipoConceptoPersonalizado: "",
    tipoCalculoMonto: "division",
    montoGasto: undefined,
    numeroDepartamentosParaDivision: undefined,
    aplicableA: "condominio",
    etapasMultiplesIds: [], // Changed
    etapaUnicaFiltroTorresId: undefined, // Added
    torresMultiplesIds: [], // Changed
    frecuencia: "eliminar_al_facturar",
    lecturasDetalladasSuministro: [],
  };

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

  const watchedAplicableACreate = methodsCreate.watch("aplicableA");
  const watchedEtapaUnicaFiltroTorresIdCreate = methodsCreate.watch("etapaUnicaFiltroTorresId"); // For new logic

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
        const data = docSnap.data() as EtapaData; // Using EtapaData from condominio/etapas page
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
      const q = firestoreQuery(collection(db, suministrosPath));
      const querySnapshot = await getDocs(q);
      const fetchedSuministros: SuministroActivo[] = querySnapshot.docs
        .map(docSnap => {
          const data = docSnap.data() as SuministroAguaDataFirestore;
          if (data.estadoSuministro === 'Activo' && data.precioAguaM3Calculado !== undefined && data.precioAguaM3Calculado !== null) {
            return {
              numeroSuministro: docSnap.id,
              precioAguaM3Calculado: data.precioAguaM3Calculado,
              lecturasAreasComunes: data.lecturasAreasComunes || [], // Include these
              lecturasGaritas: data.lecturasGaritas || [],       // Include these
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

  useEffect(() => { // Adjusted to use etapaUnicaFiltroTorresIdCreate
    if (watchedAplicableACreate === 'torre' && watchedEtapaUnicaFiltroTorresIdCreate) {
      fetchTorres(watchedEtapaUnicaFiltroTorresIdCreate);
    } else {
      setTorresDisponibles([]);
    }
  }, [watchedAplicableACreate, watchedEtapaUnicaFiltroTorresIdCreate, fetchTorres]);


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
          // New fields
          etapasSeleccionadasIds: data.etapasSeleccionadasIds || null, // For 'etapa' scope
          nombresEtapasAplicables: data.nombresEtapasAplicables || null,
          etapaUnicaFiltroTorresId: data.etapaUnicaFiltroTorresId || null, // For 'torre' scope (parent etapa)
          nombreEtapaUnicaFiltroTorres: data.nombreEtapaUnicaFiltroTorres || null,
          torresSeleccionadasIds: data.torresSeleccionadasIds || null, // For 'torre' scope (selected towers)
          nombresTorresAplicables: data.nombresTorresAplicables || null,
          lecturasDetalladasSuministro: data.lecturasDetalladasSuministro || [],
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

    let montoGastoFinal: number | null = null;
    if ( (data.tipoConcepto === 'suministro_agua' || data.tipoConcepto === 'suministro_energia') &&
         Array.isArray(data.lecturasDetalladasSuministro) && data.lecturasDetalladasSuministro.length > 0 ) {
        montoGastoFinal = data.lecturasDetalladasSuministro.reduce((sum, item) => sum + (Number(item.monto) || 0), 0);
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
      frecuencia: data.frecuencia,
      estado: 'pendiente',
      lecturasDetalladasSuministro: (data.tipoConcepto === 'suministro_agua' || data.tipoConcepto === 'suministro_energia') ? (data.lecturasDetalladasSuministro || []) : [],
      
      // Nuevos campos para múltiples etapas/torres
      etapasSeleccionadasIds: data.aplicableA === 'etapa' ? (data.etapasMultiplesIds || []) : null,
      nombresEtapasAplicables: data.aplicableA === 'etapa' ? (data.etapasMultiplesIds?.map(id => etapasDisponibles.find(e => e.id === id)?.nombre || id) || []) : null,
      
      etapaUnicaFiltroTorresId: data.aplicableA === 'torre' ? (data.etapaUnicaFiltroTorresId || null) : null,
      nombreEtapaUnicaFiltroTorres: data.aplicableA === 'torre' && data.etapaUnicaFiltroTorresId ? (etapasDisponibles.find(e => e.id === data.etapaUnicaFiltroTorresId)?.nombre || data.etapaUnicaFiltroTorresId) : null,
      
      torresSeleccionadasIds: data.aplicableA === 'torre' ? (data.torresMultiplesIds || []) : null,
      nombresTorresAplicables: data.aplicableA === 'torre' && data.etapaUnicaFiltroTorresId ? (data.torresMultiplesIds?.map(id => torresDisponibles.find(t => t.id === id)?.nombre || id) || []) : null,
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
      etapasMultiplesIds: concepto.etapasSeleccionadasIds || [],
      etapaUnicaFiltroTorresId: concepto.etapaUnicaFiltroTorresId || undefined,
      torresMultiplesIds: concepto.torresSeleccionadasIds || [],
      lecturasDetalladasSuministro: concepto.lecturasDetalladasSuministro || [],
    });

    if (concepto.aplicableA === 'etapa' || concepto.aplicableA === 'torre') {
      await fetchEtapas(); // Fetch all for the dropdowns
    }
    if (concepto.aplicableA === 'torre' && concepto.etapaUnicaFiltroTorresId) {
      await fetchTorres(concepto.etapaUnicaFiltroTorresId);
    }
    setIsEditDialogOpen(true);
  };

  const fetchEtapasForDialog = fetchEtapas; // Re-export for dialog
  const fetchTorresForDialog = fetchTorres; // Re-export for dialog

  const onSubmitEditConcepto = async (data: ConceptoGastoFormValues) => {
    if (!selectedCondominio?.id || !conceptoToEdit?.id) {
        toast({ title: "Error", description: "No hay concepto seleccionado para editar.", variant: "destructive"});
        return;
    }
    methodsEdit.formState.isSubmitting;

    const { conceptoGeneral, tipoConcepto, aplicableA, frecuencia, tipoCalculoMonto } = data;

    let montoGastoFinal: number | null = null;
    if ( (data.tipoConcepto === 'suministro_agua' || data.tipoConcepto === 'suministro_energia') &&
         Array.isArray(data.lecturasDetalladasSuministro) && data.lecturasDetalladasSuministro.length > 0 ) {
        montoGastoFinal = data.lecturasDetalladasSuministro.reduce((sum, item) => sum + (Number(item.monto) || 0), 0);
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
            montoPorDepartamentoCalculado = parseFloat((montoGastoFinal / numeroDepartamentosParaDivisionFinal).toFixed(2));
        } else {
             montoPorDepartamentoCalculado = montoGastoFinal;
        }
    } else if (data.tipoCalculoMonto === 'porcentaje') {
        montoPorDepartamentoCalculado = null;
    }

    const conceptoActualizado: Partial<Omit<ConceptoHistorialItem, 'id' | 'fechaCreacion' | 'condominioIdAplicable' | 'nombreCondominioAplicable' | 'estado'>> & { estado?: string } = {
        conceptoGeneral, tipoConcepto, aplicableA, frecuencia, tipoCalculoMonto,
        numeroSuministro: (data.tipoConcepto === 'suministro_energia' || data.tipoConcepto === 'suministro_agua') ? (data.numeroSuministro?.trim() || null) : null,
        tipoConceptoPersonalizado: (data.tipoConcepto === 'otros' && data.tipoConceptoPersonalizado?.trim()) ? data.tipoConceptoPersonalizado.trim() : "",
        montoGasto: montoGastoFinal,
        numeroDepartamentosParaDivision: data.tipoCalculoMonto === 'division' ? numeroDepartamentosParaDivisionFinal : null,
        montoPorDepartamentoCalculado: montoPorDepartamentoCalculado,
        etapasSeleccionadasIds: data.aplicableA === 'etapa' ? (data.etapasMultiplesIds || []) : null,
        nombresEtapasAplicables: data.aplicableA === 'etapa' ? (data.etapasMultiplesIds?.map(id => etapasDisponibles.find(e => e.id === id)?.nombre || id) || []) : null,
        etapaUnicaFiltroTorresId: data.aplicableA === 'torre' ? (data.etapaUnicaFiltroTorresId || null) : null,
        nombreEtapaUnicaFiltroTorres: data.aplicableA === 'torre' && data.etapaUnicaFiltroTorresId ? (etapasDisponibles.find(e => e.id === data.etapaUnicaFiltroTorresId)?.nombre || data.etapaUnicaFiltroTorresId) : null,
        torresSeleccionadasIds: data.aplicableA === 'torre' ? (data.torresMultiplesIds || []) : null,
        nombresTorresAplicables: data.aplicableA === 'torre' && data.etapaUnicaFiltroTorresId ? (data.torresMultiplesIds?.map(id => torresDisponibles.find(t => t.id === id)?.nombre || id) || []) : null,
        lecturasDetalladasSuministro: (data.tipoConcepto === 'suministro_agua' || data.tipoConcepto === 'suministro_energia') ? (data.lecturasDetalladasSuministro || []) : [],
    };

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
      toast({ title: "Confirmación Incorrecta", description: "Debes escribir 'eliminar' para confirmar.", variant: "destructive" });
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
    suministrosAguaDisponibles,
    isLoadingSuministrosAgua,
  };
}
