
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { FileText, AlertTriangle, Building, Loader2, PlusCircle, ShieldAlert, Trash2 as TrashIcon, Edit as EditIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button, buttonVariants } from '@/components/ui/button';
import { FormProvider, useForm } from "react-hook-form";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery, doc, addDoc, Timestamp, orderBy, deleteDoc, updateDoc, getDoc } from 'firebase/firestore';
import { format, addMonths, isPast, getDate as dfnsGetDate } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription as AlertDialogPrimDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import ConceptoNombreTipoFields from '@/components/facturacion-individual/ConceptoNombreTipoFields';
import ConceptoAlcanceFields from '@/components/facturacion-individual/ConceptoAlcanceFields';
import ConceptoMontoFields from '@/components/facturacion-individual/ConceptoMontoFields';
import ConceptoFrecuenciaFields from '@/components/facturacion-individual/ConceptoFrecuenciaFields';
import HistorialConceptosTable from '@/components/facturacion-individual/HistorialConceptosTable';
import EditConceptoDialog from '@/components/facturacion-individual/EditConceptoDialog';

import type { EtapaData } from '@/app/(authenticated)/condominio/[nombre]/etapas/page';
import type { TorreData } from '@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page';

export const conceptoGastoSchema = z.object({
  conceptoGeneral: z.string().min(3, "El concepto debe tener al menos 3 caracteres.").max(100, "Máximo 100 caracteres."),
  tipoConcepto: z.enum(["suministro", "cuota", "otros"], {
    required_error: "Debes seleccionar un tipo de concepto.",
  }),
  tipoConceptoPersonalizado: z.string().max(50, "El tipo personalizado no debe exceder los 50 caracteres.").optional().or(z.literal('')),
  aplicableA: z.enum(["condominio", "etapa", "torre"], {
    required_error: "Debes seleccionar a quién aplica el concepto.",
  }),
  etapaSeleccionadaId: z.string().optional(),
  torreSeleccionadaId: z.string().optional(),
  montoGasto: z.coerce.number().min(0, { message: "El monto debe ser cero o un número positivo." }).optional(),
  numeroDepartamentosParaDivision: z.coerce.number().int().min(0, "El número de departamentos no puede ser negativo.").optional(),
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
});

export type ConceptoGastoFormValues = z.infer<typeof conceptoGastoSchema>;

export interface ConceptoHistorialItem {
  id: string; // Firestore document ID
  fechaCreacion: Timestamp;
  condominioIdAplicable: string;
  nombreCondominioAplicable: string;
  conceptoGeneral: string;
  tipoConcepto: 'suministro' | 'cuota' | 'otros';
  tipoConceptoPersonalizado?: string;
  aplicableA: 'condominio' | 'etapa' | 'torre';
  etapaSeleccionadaId?: string;
  nombreEtapaAplicable?: string;
  torreSeleccionadaId?: string;
  nombreTorreAplicable?: string;
  montoGasto?: number;
  numeroDepartamentosParaDivision?: number;
  montoPorDepartamentoCalculado?: number;
  frecuencia: 'eliminar_al_facturar' | 'renovar_mensual';
  estado: 'pendiente' | 'activo' | 'facturado';
}


export interface EtapaInfo { id: string; nombre: string; }
export interface TorreInfo { id: string; nombre: string; }
interface BillingDayConfig { diaEmision?: number; }

export default function FacturacionIndividualPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();
  
  const [historialConceptos, setHistorialConceptos] = useState<ConceptoHistorialItem[]>([]);
  const [isLoadingConceptos, setIsLoadingConceptos] = useState(false);
  
  const [etapasDisponibles, setEtapasDisponibles] = useState<EtapaInfo[]>([]);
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

  const methodsCreate = useForm<ConceptoGastoFormValues>({
    resolver: zodResolver(conceptoGastoSchema),
    defaultValues: {
      conceptoGeneral: "",
      tipoConcepto: undefined,
      tipoConceptoPersonalizado: "",
      aplicableA: "condominio",
      etapaSeleccionadaId: undefined,
      torreSeleccionadaId: undefined,
      montoGasto: 0,
      numeroDepartamentosParaDivision: undefined,
      frecuencia: undefined,
    },
  });

  const methodsEdit = useForm<ConceptoGastoFormValues>({
    resolver: zodResolver(conceptoGastoSchema),
    defaultValues: { // Default values for edit form can be set when opening dialog
      conceptoGeneral: "",
      tipoConcepto: undefined,
      tipoConceptoPersonalizado: "",
      aplicableA: "condominio",
      etapaSeleccionadaId: undefined,
      torreSeleccionadaId: undefined,
      montoGasto: 0,
      numeroDepartamentosParaDivision: undefined,
      frecuencia: undefined,
    },
  });

  const watchedAplicableACreate = methodsCreate.watch("aplicableA");
  const watchedEtapaIdCreate = methodsCreate.watch("etapaSeleccionadaId");

  useEffect(() => {
    if (selectedCondominio?.id) {
      const fetchBillingDayConfig = async () => {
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
          toast({ title: "Error", description: "No se pudo cargar el día de emisión configurado.", variant: "destructive" });
        } finally {
          setIsLoadingBillingDayConfig(false);
        }
      };
      fetchBillingDayConfig();
    } else {
      setBillingDayConfig(null);
    }
  }, [selectedCondominio?.id, toast]);

  const proximaFechaEmisionEstimada = useMemo(() => {
    if (!billingDayConfig?.diaEmision || isLoadingBillingDayConfig) return null;
  
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth(); // 0-indexed
    const emissionDay = billingDayConfig.diaEmision;
  
    const calculateSafeDateInMonth = (year: number, month: number, day: number): Date => {
      let dt = new Date(year, month, day);
      if (dt.getMonth() !== month) { 
        dt = new Date(year, month + 1, 0); 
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
      const fetchedEtapas: EtapaInfo[] = snapshot.docs.map(docSnap => ({ id: docSnap.id, nombre: (docSnap.data() as EtapaData).nombre }));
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

  useEffect(() => {
    if (selectedCondominio?.id && (watchedAplicableACreate === 'etapa' || watchedAplicableACreate === 'torre')) {
      fetchEtapas();
    } else {
      setEtapasDisponibles([]);
    }
  }, [selectedCondominio?.id, watchedAplicableACreate, fetchEtapas]);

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
          montoGasto: typeof data.montoGasto === 'number' ? data.montoGasto : 0, 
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

    const { conceptoGeneral, tipoConcepto, tipoConceptoPersonalizado, aplicableA, frecuencia, etapaSeleccionadaId, torreSeleccionadaId, montoGasto, numeroDepartamentosParaDivision } = data;

    let montoPorDepartamentoCalculado: number | undefined = undefined;
    if (typeof montoGasto === 'number' && typeof numeroDepartamentosParaDivision === 'number' && numeroDepartamentosParaDivision > 0) {
      montoPorDepartamentoCalculado = parseFloat((montoGasto / numeroDepartamentosParaDivision).toFixed(2));
    } else if (typeof montoGasto === 'number') {
        montoPorDepartamentoCalculado = montoGasto;
    }

    const conceptoFinalParaGuardar: Partial<ConceptoHistorialItem> & { fechaCreacion: Timestamp; condominioIdAplicable: string; nombreCondominioAplicable: string; estado: 'pendiente' | 'activo' | 'facturado' } = {
      conceptoGeneral,
      tipoConcepto,
      aplicableA,
      frecuencia,
      fechaCreacion: Timestamp.now(),
      condominioIdAplicable: selectedCondominio.id,
      nombreCondominioAplicable: selectedCondominio.nombre,
      estado: 'pendiente',
    };
    
    if (typeof montoGasto === 'number') {
      conceptoFinalParaGuardar.montoGasto = montoGasto;
    }
    if (tipoConcepto === 'otros' && tipoConceptoPersonalizado && tipoConceptoPersonalizado.trim() !== "") {
      conceptoFinalParaGuardar.tipoConceptoPersonalizado = tipoConceptoPersonalizado;
    }
    if ((aplicableA === 'etapa' || aplicableA === 'torre') && etapaSeleccionadaId) {
      conceptoFinalParaGuardar.etapaSeleccionadaId = etapaSeleccionadaId;
      conceptoFinalParaGuardar.nombreEtapaAplicable = etapaSel?.nombre;
    }
    if (aplicableA === 'torre' && etapaSeleccionadaId && torreSeleccionadaId) {
      conceptoFinalParaGuardar.torreSeleccionadaId = torreSeleccionadaId;
      conceptoFinalParaGuardar.nombreTorreAplicable = torreSel?.nombre;
    }
    if (typeof numeroDepartamentosParaDivision === 'number') {
        conceptoFinalParaGuardar.numeroDepartamentosParaDivision = numeroDepartamentosParaDivision;
    }
    if (typeof montoPorDepartamentoCalculado === 'number') {
        conceptoFinalParaGuardar.montoPorDepartamentoCalculado = montoPorDepartamentoCalculado;
    }
    
    const today = new Date();
    const year = today.getFullYear();
    const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;

    const conceptosPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}/items`;
    const conceptosCollectionRef = collection(db, conceptosPath);

    try {
      await addDoc(conceptosCollectionRef, conceptoFinalParaGuardar);
      toast({ title: "Concepto Guardado en Firestore", description: `"${data.conceptoGeneral}" añadido y guardado para el mes ${currentYearMonth}.` });
      methodsCreate.reset({
        conceptoGeneral: "",
        tipoConcepto: undefined,
        tipoConceptoPersonalizado: "",
        aplicableA: "condominio",
        etapaSeleccionadaId: undefined,
        torreSeleccionadaId: undefined,
        montoGasto: 0,
        numeroDepartamentosParaDivision: undefined,
        frecuencia: undefined,
      });
      fetchHistorialConceptos(); 
    } catch (error) {
        console.error("Error saving concepto to Firestore:", error);
        toast({ title: "Error al Guardar Concepto", description: "No se pudo guardar el concepto en Firestore.", variant: "destructive"});
    }
  };
  
  const handleEditConcepto = async (concepto: ConceptoHistorialItem) => {
    setConceptoToEdit(concepto);
    methodsEdit.reset({ // Reset form with values from concept to edit
        ...concepto,
        montoGasto: typeof concepto.montoGasto === 'number' ? concepto.montoGasto : (concepto.montoGasto === undefined ? undefined : 0),
        numeroDepartamentosParaDivision: concepto.numeroDepartamentosParaDivision,
        etapaSeleccionadaId: concepto.etapaSeleccionadaId || undefined, // Ensure undefined if not present
        torreSeleccionadaId: concepto.torreSeleccionadaId || undefined,
    });

    // Fetch etapas and torres if needed for the dialog's dropdowns
    if (concepto.aplicableA === 'etapa' || concepto.aplicableA === 'torre') {
        await fetchEtapas(); // Uses selectedCondominio.id implicitly from context or state
    }
    if (concepto.aplicableA === 'torre' && concepto.etapaSeleccionadaId) {
        await fetchTorres(concepto.etapaSeleccionadaId); // Pass the specific etapaId
    }
    setIsEditDialogOpen(true);
  };

  const onSubmitEditConcepto = async (data: ConceptoGastoFormValues) => {
    if (!selectedCondominio?.id || !conceptoToEdit?.id) {
        toast({ title: "Error", description: "No hay concepto seleccionado para editar.", variant: "destructive"});
        return;
    }
    methodsEdit.formState.isSubmitting;

    const etapaSel = etapasDisponibles.find(e => e.id === data.etapaSeleccionadaId);
    const torreSel = torresDisponibles.find(t => t.id === data.torreSeleccionadaId);
    
    const { conceptoGeneral, tipoConcepto, tipoConceptoPersonalizado, aplicableA, frecuencia, etapaSeleccionadaId, torreSeleccionadaId, montoGasto, numeroDepartamentosParaDivision } = data;
    
    let montoPorDepartamentoCalculado: number | undefined = undefined;
    if (typeof montoGasto === 'number' && typeof numeroDepartamentosParaDivision === 'number' && numeroDepartamentosParaDivision > 0) {
      montoPorDepartamentoCalculado = parseFloat((montoGasto / numeroDepartamentosParaDivision).toFixed(2));
    } else if (typeof montoGasto === 'number') {
        montoPorDepartamentoCalculado = montoGasto;
    }

    // Create an object with only the fields to be updated
    const conceptoActualizado: Partial<Omit<ConceptoHistorialItem, 'id' | 'fechaCreacion' | 'condominioIdAplicable' | 'nombreCondominioAplicable' | 'estado'>> & { estado?: string } = {
        conceptoGeneral,
        tipoConcepto,
        aplicableA,
        frecuencia,
    };
    if (typeof montoGasto === 'number') {
      conceptoActualizado.montoGasto = montoGasto;
    } else {
      // If montoGasto becomes undefined (e.g., field cleared), ensure it's set to undefined in Firestore
      conceptoActualizado.montoGasto = undefined; 
    }

    if (tipoConcepto === 'otros' && tipoConceptoPersonalizado && tipoConceptoPersonalizado.trim() !== "") {
      conceptoActualizado.tipoConceptoPersonalizado = tipoConceptoPersonalizado;
    } else {
      conceptoActualizado.tipoConceptoPersonalizado = ""; // Store empty string if not 'otros' or empty
    }

    // Handle aplicableA specific fields
    if ((aplicableA === 'etapa' || aplicableA === 'torre') && etapaSeleccionadaId) {
        conceptoActualizado.etapaSeleccionadaId = etapaSeleccionadaId;
        conceptoActualizado.nombreEtapaAplicable = etapaSel?.nombre;
    } else {
        // If not applicable to etapa/torre, ensure these fields are undefined or explicitly removed if needed
        conceptoActualizado.etapaSeleccionadaId = undefined;
        conceptoActualizado.nombreEtapaAplicable = undefined;
    }

    if (aplicableA === 'torre' && etapaSeleccionadaId && torreSeleccionadaId) {
        conceptoActualizado.torreSeleccionadaId = torreSeleccionadaId;
        conceptoActualizado.nombreTorreAplicable = torreSel?.nombre;
    } else {
        conceptoActualizado.torreSeleccionadaId = undefined;
        conceptoActualizado.nombreTorreAplicable = undefined;
    }
    if (typeof numeroDepartamentosParaDivision === 'number') {
        conceptoActualizado.numeroDepartamentosParaDivision = numeroDepartamentosParaDivision;
    } else {
        conceptoActualizado.numeroDepartamentosParaDivision = undefined;
    }
     if (typeof montoPorDepartamentoCalculado === 'number') {
        conceptoActualizado.montoPorDepartamentoCalculado = montoPorDepartamentoCalculado;
    } else {
        conceptoActualizado.montoPorDepartamentoCalculado = undefined;
    }


    // Determine the path based on the original concept's creation date
    const fechaCreacionConcepto = conceptoToEdit.fechaCreacion.toDate();
    const year = fechaCreacionConcepto.getFullYear();
    const month = (fechaCreacionConcepto.getMonth() + 1).toString().padStart(2, '0');
    const conceptYearMonth = `${year}-${month}`;

    const conceptoDocPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${conceptYearMonth}/items/${conceptoToEdit.id}`;

    try {
        await updateDoc(doc(db, conceptoDocPath), conceptoActualizado);
        toast({ title: "Concepto Actualizado", description: `"${data.conceptoGeneral}" ha sido actualizado.` });
        setIsEditDialogOpen(false);
        fetchHistorialConceptos(); // Refresh the list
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
    // Find the full concept data to get its creation month/year for the path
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


  if (isLoadingCondominio) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando información del condominio...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 items-center">
      <div className="bg-secondary p-4 rounded-2xl shadow-md w-full max-w-5xl">
        <div className="flex items-center gap-3">
          <FileText className="h-7 w-7 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">
            Facturación Individual y Conceptos de Gasto
          </h1>
        </div>
      </div>

      <Card className="shadow-lg w-full max-w-5xl rounded-2xl">
        <CardHeader>
          <CardTitle>Crear Nuevo Concepto de Gasto</CardTitle>
          <CardDescription>
            Define los detalles para un nuevo concepto de gasto aplicable al condominio, etapa o torre.
            Los conceptos creados se guardarán en Firestore para el mes actual.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!selectedCondominio ? (
            <div className="flex flex-col items-center text-center gap-4 py-8">
              <AlertTriangle className="h-12 w-12 text-amber-500" />
              <p className="text-lg font-semibold">No has seleccionado un condominio</p>
              <p className="text-muted-foreground px-4 sm:px-8">
                Para usar esta función, primero selecciona un condominio activo desde el panel de gestión.
                {role === 'manager' && " Puedes crear uno nuevo si aún no existe."}
              </p>
              {role === 'manager' && (
                <Link href="/condominio" passHref>
                  <Button variant="outline" className="rounded-md">
                    <Building className="mr-2 h-4 w-4" /> Ir a Gestión de Condominios
                  </Button>
                </Link>
              )}
            </div>
          ) : (
            <FormProvider {...methodsCreate}>
              <Form {...methodsCreate}>
                <form onSubmit={methodsCreate.handleSubmit(onSubmitConcepto)} className="space-y-6">
                  <div className="space-y-4">
                    <ConceptoNombreTipoFields />
                    <ConceptoAlcanceFields
                      etapasDisponibles={etapasDisponibles}
                      torresDisponibles={torresDisponibles}
                      isLoadingEtapas={isLoadingEtapas}
                      isLoadingTorres={isLoadingTorres}
                      condominioNombre={selectedCondominio.nombre}
                    />
                    <ConceptoMontoFields />
                    <ConceptoFrecuenciaFields 
                        proximaFechaEmisionEstimada={proximaFechaEmisionEstimada} 
                        isLoadingBillingDayConfig={isLoadingBillingDayConfig} 
                    />
                  </div>
                  <Button type="submit" className="w-full sm:w-auto rounded-xl" disabled={methodsCreate.formState.isSubmitting}>
                    {methodsCreate.formState.isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4" />}
                    Crear Concepto
                  </Button>
                </form>
              </Form>
            </FormProvider>
          )}
        </CardContent>
      </Card>

      {selectedCondominio && (
        <HistorialConceptosTable
          conceptos={historialConceptos}
          condominioNombre={selectedCondominio?.nombre}
          isLoadingConceptos={isLoadingConceptos}
          onEdit={handleEditConcepto}
          onDelete={handleOpenDeleteDialog}
        />
      )}

      {conceptoToEdit && selectedCondominio && (
        <EditConceptoDialog
            isOpen={isEditDialogOpen}
            onOpenChange={setIsEditDialogOpen}
            editForm={methodsEdit} 
            onSubmitEdit={onSubmitEditConcepto}
            conceptoToEdit={conceptoToEdit}
            etapasDisponibles={etapasDisponibles}
            torresDisponibles={torresDisponibles}
            isLoadingEtapas={isLoadingEtapas}
            isLoadingTorres={isLoadingTorres}
            condominioNombre={selectedCondominio.nombre}
            fetchEtapasParaDialog={fetchEtapas} 
            fetchTorresParaDialog={fetchTorres}
            proximaFechaEmisionEstimada={proximaFechaEmisionEstimada} 
            isLoadingBillingDayConfig={isLoadingBillingDayConfig}
        />
      )}

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
                <ShieldAlert className="h-6 w-6 text-destructive"/>
                ¿Confirmar Eliminación de Concepto?
            </AlertDialogTitle>
            <AlertDialogPrimDescription asChild>
              <div className="text-justify space-y-2">
                <div>
                  Estás a punto de eliminar el concepto <strong className="text-foreground">{conceptoAEliminar?.nombre}</strong>.
                  Esta acción <strong className="text-destructive">no se puede deshacer</strong>.
                </div>
                <div>
                  Para confirmar esta acción, por favor escribe la palabra <strong className="text-foreground">eliminar</strong> en el campo de abajo.
                </div>
              </div>
            </AlertDialogPrimDescription>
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
              onClick={confirmDeleteConcepto}
              disabled={deleteConfirmInput.toLowerCase() !== "eliminar" || isDeleting}
              className={buttonVariants({ variant: "destructive" })}
            >
              {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <TrashIcon className="mr-2 h-4 w-4" />}
              Eliminar Concepto
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
    
