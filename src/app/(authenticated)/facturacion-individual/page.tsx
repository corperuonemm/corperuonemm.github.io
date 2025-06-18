
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { FileText, AlertTriangle, Building, Loader2, PlusCircle, Edit, Trash2 as TrashIcon, ShieldAlert, Droplets, Settings2, Calculator, TrendingUp, Hash, Save, Shield, Users, Layers, Trash } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormProvider, useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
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
import { cn } from '@/lib/utils';
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import ConceptoNombreTipoFields from '@/components/facturacion-individual/ConceptoNombreTipoFields';
import ConceptoAlcanceFields from '@/components/facturacion-individual/ConceptoAlcanceFields';
import ConceptoMontoFields from '@/components/facturacion-individual/ConceptoMontoFields';
import ConceptoFrecuenciaFields from '@/components/facturacion-individual/ConceptoFrecuenciaFields';
import HistorialConceptosTable from '@/components/facturacion-individual/HistorialConceptosTable';
import EditConceptoDialog from '@/components/facturacion-individual/EditConceptoDialog';

import { useFacturacionIndividualLogic, type ConceptoHistorialItem, type ConceptoGastoFormValues, conceptoGastoSchema } from '@/hooks/useFacturacionIndividualLogic';
import { Timestamp, doc, setDoc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import type { EtapaConDetallesInfo, TorreInfo } from '@/hooks/useFacturacionIndividualLogic';


// Schema for SuministroAguaFormValues
const lecturaDetalladaSchema = z.object({
  id: z.string().optional(),
  etapaId: z.string().optional().nullable(),
  nombreUnidad: z.string().min(1, "El nombre de la unidad es requerido.").max(50, "Máx 50 chars."),
  lecturaAnterior: z.coerce.number().min(0, "Lectura debe ser >= 0.").optional().nullable(),
  lecturaActual: z.coerce.number().min(0, "Lectura debe ser >= 0.").optional().nullable(),
}).refine(data => {
  if (data.lecturaActual !== undefined && data.lecturaActual !== null &&
      data.lecturaAnterior !== undefined && data.lecturaAnterior !== null) {
    return data.lecturaActual >= data.lecturaAnterior;
  }
  return true;
}, {
  message: "Lectura actual no puede ser menor que la anterior.",
  path: ["lecturaActual"],
});


const suministroAguaSchema = z.object({
  numeroSuministro: z.string().min(1, "El número de suministro es obligatorio.").max(50, "Máximo 50 caracteres."),
  lecturaAnterior: z.coerce.number().min(0, "La lectura anterior debe ser no negativa.").optional(),
  lecturaActual: z.coerce.number().min(0, "La lectura actual debe ser no negativa.").optional(),
  montoTotalRecibo: z.coerce.number().min(0.01, "El monto debe ser mayor a cero.").positive("El monto debe ser positivo."),

  incluirEtapasEnDistribucion: z.boolean().optional().default(false),
  lecturasEtapas: z.array(lecturaDetalladaSchema).optional(),
  incluirAreasComunesEnDistribucion: z.boolean().optional().default(false),
  lecturasAreasComunes: z.array(lecturaDetalladaSchema).optional(),
  incluirGaritasEnDistribucion: z.boolean().optional().default(false),
  lecturasGaritas: z.array(lecturaDetalladaSchema).optional(),
}).refine(data => {
  if (data.lecturaActual !== undefined && data.lecturaAnterior !== undefined && data.lecturaActual !== null && data.lecturaAnterior !== null) {
    return data.lecturaActual >= data.lecturaAnterior;
  }
  return true;
}, {
  message: "La lectura actual no puede ser menor que la anterior.",
  path: ["lecturaActual"],
});

type SuministroAguaFormValues = z.infer<typeof suministroAguaSchema>;

// Interfaces for Firestore data structures
interface LecturaDetalladaFirestore {
  etapaId?: string | null;
  etapaNombre?: string | null;
  tipoUnidad: 'etapa_medidor_general' | 'area_comun_medidor' | 'garita_medidor';
  nombreUnidad: string;
  lecturaAnterior?: number | null;
  lecturaActual?: number | null;
  consumoCalculado?: number | null;
}
interface DocumentoMesDatosReciboAgua {
  numeroSuministroPrincipal?: string | null;
  fechaReciboAgua?: Timestamp | null;
  lecturaMedidorGeneralAnterior?: number | null;
  lecturaMedidorGeneralActual?: number | null;
  consumoMedidorGeneral?: number | null;
  montoTotalReciboAgua?: number | null;
  precioAguaM3Calculado?: number | null;
  datosReciboAguaUpdatedAt?: Timestamp;
  incluirEtapasEnDistribucion?: boolean;
  lecturasEtapas?: LecturaDetalladaFirestore[];
  incluirAreasComunesEnDistribucion?: boolean;
  lecturasAreasComunes?: LecturaDetalladaFirestore[];
  incluirGaritasEnDistribucion?: boolean;
  lecturasGaritas?: LecturaDetalladaFirestore[];
}


export default function FacturacionIndividualPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();
  const [formKey, setFormKey] = useState(Date.now());
  const [modoFacturacion, setModoFacturacion] = useState<'general' | 'agua'>('general');
  const [isSubmittingSuministro, setIsSubmittingSuministro] = useState(false);

  const {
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
  } = useFacturacionIndividualLogic(setFormKey);

  const suministroAguaDefaultValues: SuministroAguaFormValues = {
      numeroSuministro: "",
      lecturaAnterior: undefined,
      lecturaActual: undefined,
      montoTotalRecibo: 0, // Changed from undefined as any
      incluirEtapasEnDistribucion: false,
      lecturasEtapas: [],
      incluirAreasComunesEnDistribucion: false,
      lecturasAreasComunes: [],
      incluirGaritasEnDistribucion: false,
      lecturasGaritas: [],
  };

  const suministroAguaForm = useForm<SuministroAguaFormValues>({
    resolver: zodResolver(suministroAguaSchema),
    defaultValues: suministroAguaDefaultValues,
    mode: "onChange",
  });

  const { fields: etapasLecturasFields, append: appendEtapaLectura, remove: removeEtapaLectura } = useFieldArray({
    control: suministroAguaForm.control, name: "lecturasEtapas"
  });
  const { fields: areasComunesFields, append: appendAreaComun, remove: removeAreaComun } = useFieldArray({
    control: suministroAguaForm.control, name: "lecturasAreasComunes"
  });
  const { fields: garitasFields, append: appendGarita, remove: removeGarita } = useFieldArray({
    control: suministroAguaForm.control, name: "lecturasGaritas"
  });

  const watchedLecturaAnterior = suministroAguaForm.watch("lecturaAnterior");
  const watchedLecturaActual = suministroAguaForm.watch("lecturaActual");
  const watchedMontoTotalRecibo = suministroAguaForm.watch("montoTotalRecibo");

  const watchedIncluirEtapas = suministroAguaForm.watch("incluirEtapasEnDistribucion");
  const watchedIncluirAreasComunes = suministroAguaForm.watch("incluirAreasComunesEnDistribucion");
  const watchedIncluirGaritas = suministroAguaForm.watch("incluirGaritasEnDistribucion");

  const consumoCalculado = useMemo(() => {
    const la = Number(watchedLecturaAnterior);
    const lc = Number(watchedLecturaActual);
    if (!isNaN(la) && !isNaN(lc) && lc >= la) {
      return parseFloat((lc - la).toFixed(3));
    }
    return 0;
  }, [watchedLecturaAnterior, watchedLecturaActual]);

  const precioM3Calculado = useMemo(() => {
    const monto = Number(watchedMontoTotalRecibo);
    if (!isNaN(monto) && monto > 0 && consumoCalculado > 0) {
      return parseFloat((monto / consumoCalculado).toFixed(3));
    }
    return 0;
  }, [watchedMontoTotalRecibo, consumoCalculado]);

  const memoizedDropdownOptionsEtapas = useMemo(() => {
    return etapasDisponibles.map(etapa => ({
      value: etapa.id,
      label: `${etapa.nombre} (Medidor General Etapa)`,
    }));
  }, [etapasDisponibles]);

  const memoizedDropdownOptionsAreasComunes = useMemo(() => {
    return etapasDisponibles.flatMap(etapa =>
      etapa.nombreAreaComun ? [{
        value: `areaComun:${etapa.id}:${etapa.nombreAreaComun}`,
        label: `${etapa.nombreAreaComun} (Etapa: ${etapa.nombre.replace(/^Etapa\s+/i, '')})`,
      }] : []
    );
  }, [etapasDisponibles]);

  const memoizedDropdownOptionsGaritas = useMemo(() => {
    return etapasDisponibles.flatMap(etapa =>
      etapa.nombreGarita ? [{
        value: `garita:${etapa.id}:${etapa.nombreGarita}`,
        label: `${etapa.nombreGarita} (Etapa: ${etapa.nombre.replace(/^Etapa\s+/i, '')})`,
      }] : []
    );
  }, [etapasDisponibles]);


  const onSubmitSuministroAgua = async (data: SuministroAguaFormValues) => {
    if (!selectedCondominio?.id) {
      toast({ title: "Error", description: "Selecciona un condominio.", variant: "destructive" });
      return;
    }
    if (consumoCalculado <= 0 && (data.montoTotalRecibo && data.montoTotalRecibo > 0) ) {
        suministroAguaForm.setError("lecturaActual", { type: "manual", message: "El consumo (Lect. Actual - Lect. Anterior) debe ser mayor a cero si hay un monto de recibo."});
        toast({ title: "Error de Cálculo", description: "El consumo debe ser mayor a cero para calcular el precio.", variant: "destructive" });
        return;
    }
    setIsSubmittingSuministro(true);

    const today = new Date();
    const year = today.getFullYear();
    const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    const docPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}`;

    const mapLecturasToFirestore = (
      lecturas: SuministroAguaFormValues['lecturasEtapas'] | SuministroAguaFormValues['lecturasAreasComunes'] | SuministroAguaFormValues['lecturasGaritas'],
      defaultTipoUnidad: LecturaDetalladaFirestore['tipoUnidad']
    ): LecturaDetalladaFirestore[] => {
      return (lecturas || []).map(lectura => {
        const consumoUnidad = (lectura.lecturaActual !== undefined && lectura.lecturaActual !== null && lectura.lecturaAnterior !== undefined && lectura.lecturaAnterior !== null)
          ? Math.max(0, (Number(lectura.lecturaActual) || 0) - (Number(lectura.lecturaAnterior) || 0))
          : null;
        const etapaOriginal = lectura.etapaId ? etapasDisponibles.find(e => e.id === lectura.etapaId) : undefined;

        return {
          etapaId: lectura.etapaId || null,
          etapaNombre: etapaOriginal?.nombre || null,
          tipoUnidad: defaultTipoUnidad,
          nombreUnidad: lectura.nombreUnidad || "N/A",
          lecturaAnterior: lectura.lecturaAnterior !== undefined && lectura.lecturaAnterior !== null ? Number(lectura.lecturaAnterior) : null,
          lecturaActual: lectura.lecturaActual !== undefined && lectura.lecturaActual !== null ? Number(lectura.lecturaActual) : null,
          consumoCalculado: consumoUnidad,
        };
      });
    };

    try {
      const dataToSave: DocumentoMesDatosReciboAgua = {
        numeroSuministroPrincipal: data.numeroSuministro,
        fechaReciboAgua: Timestamp.fromDate(today),
        lecturaMedidorGeneralAnterior: Number(data.lecturaAnterior) || 0,
        lecturaMedidorGeneralActual: Number(data.lecturaActual) || 0,
        consumoMedidorGeneral: consumoCalculado,
        montoTotalReciboAgua: data.montoTotalRecibo,
        precioAguaM3Calculado: precioM3Calculado,
        datosReciboAguaUpdatedAt: Timestamp.now(),
        incluirEtapasEnDistribucion: data.incluirEtapasEnDistribucion || false,
        lecturasEtapas: data.incluirEtapasEnDistribucion ? mapLecturasToFirestore(data.lecturasEtapas, 'etapa_medidor_general') : [],
        incluirAreasComunesEnDistribucion: data.incluirAreasComunesEnDistribucion || false,
        lecturasAreasComunes: data.incluirAreasComunesEnDistribucion ? mapLecturasToFirestore(data.lecturasAreasComunes, 'area_comun_medidor') : [],
        incluirGaritasEnDistribucion: data.incluirGaritasEnDistribucion || false,
        lecturasGaritas: data.incluirGaritasEnDistribucion ? mapLecturasToFirestore(data.lecturasGaritas, 'garita_medidor') : [],
      };
      await setDoc(doc(db, docPath), dataToSave, { merge: true });
      toast({ title: "Datos del Recibo de Agua Guardados", description: `Precio calculado: S/. ${precioM3Calculado.toFixed(3)} por m³ para el mes actual.` });
    } catch (error: any) {
      console.error("Error guardando datos del recibo de agua:", error);
      toast({ title: "Error al Guardar Datos", description: error.message, variant: "destructive" });
    } finally {
      setIsSubmittingSuministro(false);
    }
  };


  const watchedConceptoGeneral = methodsCreate.watch("conceptoGeneral");
  const watchedTipoConcepto = methodsCreate.watch("tipoConcepto");
  const watchedTipoPersonalizado = methodsCreate.watch("tipoConceptoPersonalizado");
  const watchedNumeroSuministroCreate = methodsCreate.watch("numeroSuministro");
  const watchedAplicableA = methodsCreate.watch("aplicableA");
  const watchedEtapaId = methodsCreate.watch("etapaSeleccionadaId");
  const watchedTorreId = methodsCreate.watch("torreSeleccionadaId");
  const watchedMontoGasto = methodsCreate.watch("montoGasto");
  const watchedFrecuencia = methodsCreate.watch("frecuencia");

  const isNombreTipoSectionValid =
    !!(watchedConceptoGeneral && watchedConceptoGeneral.trim().length >= 3 && watchedTipoConcepto) &&
    (watchedTipoConcepto !== 'otros' || (!!watchedTipoPersonalizado && watchedTipoPersonalizado.trim().length > 0)) &&
    (watchedTipoConcepto !== 'suministro' || (!!watchedNumeroSuministroCreate && watchedNumeroSuministroCreate.trim().length > 0));

  const enableAlcanceSection = isNombreTipoSectionValid;

  const isAlcanceSelectionValid =
    (watchedAplicableA === 'condominio') ||
    (watchedAplicableA === 'etapa' && !!watchedEtapaId) ||
    (watchedAplicableA === 'torre' && !!watchedEtapaId && !!watchedTorreId);

  const enableMontoSection = enableAlcanceSection && isAlcanceSelectionValid;

  const isMontoGastoValid = typeof watchedMontoGasto === 'number' && !isNaN(watchedMontoGasto) && watchedMontoGasto >= 0;

  const enableFrecuenciaSection = enableMontoSection && isMontoGastoValid;

  const isSubmitEnabled = enableFrecuenciaSection && !!watchedFrecuencia && methodsCreate.formState.isValid;


  if (isLoadingCondominio) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando información del condominio...</p>
      </div>
    );
  }

  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor', 'administrador']}>
      <div className="flex flex-col gap-5 items-center">
        <div className="bg-secondary p-3 rounded-2xl shadow-md w-full max-w-5xl">
          <div className="flex items-center gap-2">
            <FileText className="h-6 w-6 text-primary" />
            <h1 className="text-xl font-bold text-foreground">
              Facturación Individual y Conceptos de Gasto
            </h1>
          </div>
        </div>

        <Card className="shadow-lg w-full max-w-5xl rounded-2xl">
            <CardHeader className="p-4">
                <CardTitle className="text-lg">Seleccionar Tipo de Registro</CardTitle>
                <CardDescription className="text-sm">
                Elige si deseas registrar un concepto de gasto general o los datos del suministro de agua del condominio.
                </CardDescription>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div
                        className={cn(
                            "flex items-center space-x-3 p-3 border rounded-2xl cursor-pointer transition-colors",
                            modoFacturacion === 'general' ? "border-primary ring-2 ring-primary" : "border-border hover:bg-muted/30"
                        )}
                        onClick={() => setModoFacturacion('general')}
                        tabIndex={0}
                        role="radio"
                        aria-checked={modoFacturacion === 'general'}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setModoFacturacion('general'); }}
                    >
                        <Switch
                            id="modo-general-switch"
                            checked={modoFacturacion === 'general'}
                            onCheckedChange={() => setModoFacturacion('general')}
                            aria-labelledby="label-modo-general"
                        />
                        <Label htmlFor="modo-general-switch" id="label-modo-general" className="flex items-center gap-2 cursor-pointer text-sm font-medium flex-1">
                            <FileText className="h-5 w-5 text-primary"/> Concepto General de Gasto
                        </Label>
                    </div>

                    <div
                        className={cn(
                            "flex items-center space-x-3 p-3 border rounded-2xl cursor-pointer transition-colors",
                            modoFacturacion === 'agua' ? "border-primary ring-2 ring-primary" : "border-border hover:bg-muted/30"
                        )}
                        onClick={() => setModoFacturacion('agua')}
                        tabIndex={0}
                        role="radio"
                        aria-checked={modoFacturacion === 'agua'}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setModoFacturacion('agua'); }}
                    >
                        <Switch
                            id="modo-agua-switch"
                            checked={modoFacturacion === 'agua'}
                            onCheckedChange={() => setModoFacturacion('agua')}
                            aria-labelledby="label-modo-agua"
                        />
                        <Label htmlFor="modo-agua-switch" id="label-modo-agua" className="flex items-center gap-2 cursor-pointer text-sm font-medium flex-1">
                            <Droplets className="h-5 w-5 text-blue-500"/> Datos Recibo de Agua (Condominio)
                        </Label>
                    </div>
                </div>
            </CardContent>
        </Card>


        {modoFacturacion === 'general' && (
            <Card className="shadow-lg w-full max-w-5xl rounded-2xl">
            <CardHeader className="p-4">
                <CardTitle className="text-lg">Crear Nuevo Concepto de Gasto General</CardTitle>
                <CardDescription className="text-sm">
                Define los detalles para un nuevo concepto de gasto aplicable al condominio, etapa o torre.
                Los conceptos creados se guardarán en Firestore para el mes actual.
                </CardDescription>
            </CardHeader>
            <CardContent className="p-4">
                {!selectedCondominio ? (
                <div className="flex flex-col items-center text-center gap-3 py-6">
                    <AlertTriangle className="h-10 w-10 text-amber-500" />
                    <p className="text-md font-semibold">No has seleccionado un condominio</p>
                    <p className="text-sm text-muted-foreground px-4">
                    Para usar esta función, primero selecciona un condominio activo desde el panel de gestión.
                    {role === 'gerente' && " Puedes crear uno nuevo si aún no existe."}
                    </p>
                    {role === 'gerente' && (
                    <Link href="/condominio" passHref>
                        <Button variant="outline" className="rounded-md text-sm px-3 py-1.5 h-auto">
                        <Building className="mr-1.5 h-3.5 w-3.5" /> Ir a Gestión de Condominios
                        </Button>
                    </Link>
                    )}
                </div>
                ) : (
                <FormProvider {...methodsCreate}>
                    <Form {...methodsCreate} key={formKey}>
                    <form key="create-concepto-form" onSubmit={methodsCreate.handleSubmit(onSubmitConcepto)} className="space-y-4">

                        <fieldset key="fieldset-nombre-tipo" className={cn("space-y-3 transition-opacity duration-300", { "opacity-100 pointer-events-auto": true, "opacity-50 pointer-events-none": false })}>
                        <ConceptoNombreTipoFields />
                        </fieldset>

                        <fieldset key="fieldset-alcance" className={cn("space-y-3 transition-opacity duration-300", { "opacity-100 pointer-events-auto": enableAlcanceSection, "opacity-50 pointer-events-none": !enableAlcanceSection })} disabled={!enableAlcanceSection}>
                        <ConceptoAlcanceFields
                            etapasDisponibles={etapasDisponibles}
                            torresDisponibles={torresDisponibles}
                            isLoadingEtapas={isLoadingEtapas}
                            isLoadingTorres={isLoadingTorres}
                            condominioNombre={selectedCondominio.nombre}
                        />
                        </fieldset>

                        <fieldset key="fieldset-monto" className={cn("space-y-3 transition-opacity duration-300", { "opacity-100 pointer-events-auto": enableMontoSection, "opacity-50 pointer-events-none": !enableMontoSection })} disabled={!enableMontoSection}>
                        <ConceptoMontoFields />
                        </fieldset>

                        <fieldset key="fieldset-frecuencia" className={cn("space-y-3 transition-opacity duration-300", { "opacity-100 pointer-events-auto": enableFrecuenciaSection, "opacity-50 pointer-events-none": !enableFrecuenciaSection })} disabled={!enableFrecuenciaSection}>
                        <ConceptoFrecuenciaFields
                            proximaFechaEmisionEstimada={proximaFechaEmisionEstimada}
                            isLoadingBillingDayConfig={isLoadingBillingDayConfig}
                        />
                        </fieldset>

                        <Button type="submit" className="w-full sm:w-auto rounded-xl text-sm px-3 py-1.5 h-auto" disabled={!isSubmitEnabled || methodsCreate.formState.isSubmitting}>
                        {methodsCreate.formState.isSubmitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <PlusCircle className="mr-1.5 h-3.5 w-3.5" />}
                        Crear Concepto
                        </Button>
                    </form>
                    </Form>
                </FormProvider>
                )}
            </CardContent>
            </Card>
        )}

        {modoFacturacion === 'agua' && (
          <FormProvider {...suministroAguaForm}>
            <form onSubmit={suministroAguaForm.handleSubmit(onSubmitSuministroAgua)} className="w-full max-w-5xl space-y-4">
              <Card className="shadow-lg rounded-2xl">
                <CardHeader className="p-4">
                  <CardTitle className="text-lg">Registrar Datos del Recibo de Agua del Condominio (Mes Actual)</CardTitle>
                  <CardDescription className="text-sm">
                    Ingresa los detalles del último recibo de agua del condominio ({selectedCondominio?.nombre || "N/A"}) para calcular el costo por m³.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-4">
                  {!selectedCondominio ? (
                    <div className="flex flex-col items-center text-center gap-3 py-6">
                      <AlertTriangle className="h-10 w-10 text-amber-500" />
                      <p className="text-md font-semibold">No has seleccionado un condominio</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                       <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                        <FormField
                          control={suministroAguaForm.control}
                          name="numeroSuministro"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="flex items-center gap-1.5 text-sm"><Hash className="h-4 w-4 text-primary"/>Número de Suministro Principal</FormLabel>
                              <FormControl>
                                <Input
                                  placeholder="Ej: Suministro 7654321"
                                  {...field}
                                  value={field.value === undefined || field.value === null ? '' : String(field.value)}
                                  className="h-9 text-sm"/>
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={suministroAguaForm.control}
                          name="lecturaAnterior"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-sm">Lectura Anterior (m³)</FormLabel>
                              <FormControl>
                                <Input
                                  type="number"
                                  step="0.001"
                                  placeholder="0.000"
                                  {...field}
                                  value={field.value === undefined || field.value === null ? '' : String(field.value)}
                                  onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                                  className="h-9 text-sm"/>
                                </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={suministroAguaForm.control}
                          name="lecturaActual"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-sm">Lectura Actual (m³)</FormLabel>
                              <FormControl>
                                <Input
                                  type="number"
                                  step="0.001"
                                  placeholder="0.000"
                                  {...field}
                                  value={field.value === undefined || field.value === null ? '' : String(field.value)}
                                  onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                                  className="h-9 text-sm"/>
                                </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                       <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                        <div>
                          <FormLabel className="flex items-center gap-1.5 text-sm"><Calculator className="h-4 w-4 text-primary"/>Consumo del Mes (m³)</FormLabel>
                          <Input type="text" value={`${consumoCalculado} m³`} readOnly className="bg-muted font-medium mt-1 h-9 text-sm"/>
                        </div>
                        <FormField
                          control={suministroAguaForm.control}
                          name="montoTotalRecibo"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="flex items-center gap-1.5 text-sm"><Settings2 className="h-4 w-4 text-primary"/>Monto Total del Recibo (S/.)</FormLabel>
                              <FormControl>
                                <Input
                                  type="number"
                                  step="0.01"
                                  placeholder="0.00"
                                  {...field}
                                  value={field.value === undefined || field.value === null ? '' : String(field.value)}
                                  onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                                  className="h-9 text-sm"/>
                                </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <div>
                          <FormLabel className="flex items-center gap-1.5 text-sm"><TrendingUp className="h-4 w-4 text-primary"/>Precio Calculado por m³ (S/.)</FormLabel>
                          <Input type="text" value={`S/. ${precioM3Calculado} / m³`} readOnly className="bg-muted font-bold text-lg text-primary mt-1 h-9 text-sm"/>
                          {parseFloat(consumoCalculado) <= 0 && (Number(watchedMontoTotalRecibo) || 0) > 0 && <p className="text-xs text-destructive mt-1">El consumo debe ser mayor a cero para calcular el precio.</p>}
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {selectedCondominio && (
                <Card className="shadow-lg rounded-2xl">
                  <CardHeader className="p-4">
                    <CardTitle className="text-md">Aplicabilidad y Lecturas de Unidades Adicionales</CardTitle>
                    <CardDescription className="text-sm">
                      Define si el costo general del agua del condominio se distribuirá también a ciertos tipos de unidades y registra sus consumos si aplica.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-4 space-y-6">
                    <FormField
                      control={suministroAguaForm.control}
                      name="incluirEtapasEnDistribucion"
                      render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                          <div className="space-y-0.5">
                            <FormLabel className="text-sm font-medium flex items-center gap-2"><Layers className="h-4 w-4 text-primary" />Distribuir y Registrar Lecturas de Etapas</FormLabel>
                            <FormDescription className="text-xs">Activa para añadir lecturas de medidores generales por etapa.</FormDescription>
                          </div>
                          <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} disabled={isSubmittingSuministro} /></FormControl>
                        </FormItem>
                      )}
                    />
                    {watchedIncluirEtapas && (
                      <Card className="p-3 border-primary/30">
                         <CardHeader className="p-2 mb-2"><CardTitle className="text-sm font-medium">Lecturas de Etapas</CardTitle></CardHeader>
                        <CardContent className="space-y-3 p-0">
                          {etapasLecturasFields.map((item, index) => {
                              const lectAntEtapa = suministroAguaForm.watch(`lecturasEtapas.${index}.lecturaAnterior`);
                              const lectActEtapa = suministroAguaForm.watch(`lecturasEtapas.${index}.lecturaActual`);
                              let consumoEtapaMes = 0;
                              if (typeof lectActEtapa === 'number' && typeof lectAntEtapa === 'number' && lectActEtapa >= lectAntEtapa) {
                                consumoEtapaMes = parseFloat((lectActEtapa - lectAntEtapa).toFixed(3));
                              }
                              const costoEstimadoEtapa = parseFloat((consumoEtapaMes * precioM3Calculado).toFixed(2));
                              return (
                                <Card key={item.id} className="p-3 bg-muted/30 shadow-sm">
                                  <div className="grid grid-cols-1 sm:grid-cols-1 gap-3 items-end mb-3">
                                    <FormField control={suministroAguaForm.control} name={`lecturasEtapas.${index}.etapaId`}
                                      render={({ field: etapaField }) => (
                                        <FormItem>
                                          <FormLabel className="text-xs">Etapa</FormLabel>
                                          <Select
                                            onValueChange={(value) => {
                                              const selectedEtapaData = etapasDisponibles.find(e => e.id === value);
                                              etapaField.onChange(value);
                                              suministroAguaForm.setValue(`lecturasEtapas.${index}.nombreUnidad`, selectedEtapaData?.nombre || "Etapa N/A");
                                            }}
                                            value={etapaField.value || undefined}
                                            disabled={isLoadingEtapas || memoizedDropdownOptionsEtapas.length === 0}
                                          >
                                            <FormControl><SelectTrigger className="h-9 text-xs"><SelectValue placeholder={isLoadingEtapas ? "Cargando..." : (memoizedDropdownOptionsEtapas.length === 0 ? "No hay etapas" : "Seleccionar Etapa")}/></SelectTrigger></FormControl>
                                            <SelectContent>{memoizedDropdownOptionsEtapas.map(opt => <SelectItem key={opt.value} value={opt.value} className="text-xs">{opt.label}</SelectItem>)}</SelectContent>
                                          </Select>
                                          <FormMessage className="text-xs"/>
                                      </FormItem>
                                      )}
                                    />
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end mb-3">
                                    <FormField control={suministroAguaForm.control} name={`lecturasEtapas.${index}.lecturaAnterior`}
                                      render={({ field }) => (<FormItem><FormLabel className="text-xs">Lect. Anterior Etapa (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...field} value={field.value === undefined || field.value === null ? '' : String(field.value)} onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-9 text-xs"/></FormControl><FormMessage className="text-xs"/></FormItem>)}
                                    />
                                     <FormField control={suministroAguaForm.control} name={`lecturasEtapas.${index}.lecturaActual`}
                                      render={({ field }) => (<FormItem><FormLabel className="text-xs">Lect. Actual Etapa (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...field} value={field.value === undefined || field.value === null ? '' : String(field.value)} onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-9 text-xs"/></FormControl><FormMessage className="text-xs"/></FormItem>)}
                                    />
                                    <FormField control={suministroAguaForm.control} name={`lecturasEtapas.${index}.nombreUnidad`} render={({ field }) => (<FormItem className="hidden"><FormControl><Input {...field} value={String(field.value || '')} readOnly/></FormControl></FormItem>)}/>
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end mb-3">
                                    <div className="p-2 border rounded-md bg-background/50">
                                      <FormLabel className="text-xs text-muted-foreground">Consumo Etapa (m³)</FormLabel>
                                      <p className="text-sm font-medium text-foreground">
                                        {`${consumoEtapaMes.toFixed(3)} m³`}
                                      </p>
                                    </div>
                                    <div className="p-2 border rounded-md bg-background/50">
                                      <FormLabel className="text-xs text-muted-foreground">Costo Estimado Etapa (S/.)</FormLabel>
                                      <p className="text-sm font-medium text-foreground">
                                        {`S/. ${costoEstimadoEtapa.toFixed(2)}`}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="mt-3 flex justify-end">
                                    <Button type="button" variant="destructive" size="sm" onClick={() => removeEtapaLectura(index)} className="h-9 text-xs">
                                      <Trash className="mr-1.5 h-3.5 w-3.5"/>Quitar Lectura de Etapa
                                    </Button>
                                  </div>
                                </Card>
                              );
                            })}
                          <Button type="button" variant="outline" size="sm" onClick={() => appendEtapaLectura({ id: `et-${Date.now()}`, etapaId: undefined, nombreUnidad: "", lecturaAnterior: undefined, lecturaActual: undefined })} className="mt-2 w-full sm:w-auto h-9 text-xs">
                            <PlusCircle className="mr-2 h-4 w-4" /> Añadir Lectura de Etapa
                          </Button>
                        </CardContent>
                      </Card>
                    )}

                    <FormField
                      control={suministroAguaForm.control}
                      name="incluirAreasComunesEnDistribucion"
                      render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                          <div className="space-y-0.5">
                            <FormLabel className="text-sm font-medium flex items-center gap-2"><Users className="h-4 w-4 text-primary" />Distribuir y Registrar Lecturas de Áreas Comunes</FormLabel>
                            <FormDescription className="text-xs">Activa para añadir lecturas de contometros de áreas comunes.</FormDescription>
                          </div>
                          <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} disabled={isSubmittingSuministro} /></FormControl>
                        </FormItem>
                      )}
                    />
                    {watchedIncluirAreasComunes && (
                      <Card className="p-3 border-primary/30">
                         <CardHeader className="p-2 mb-2"><CardTitle className="text-sm font-medium">Lecturas de Áreas Comunes</CardTitle></CardHeader>
                        <CardContent className="space-y-3 p-0">
                          {areasComunesFields.map((item, index) => {
                            const lectAntAC = suministroAguaForm.watch(`lecturasAreasComunes.${index}.lecturaAnterior`);
                            const lectActAC = suministroAguaForm.watch(`lecturasAreasComunes.${index}.lecturaActual`);
                            let consumoACMes = 0;
                            if (typeof lectActAC === 'number' && typeof lectAntAC === 'number' && lectActAC >= lectAntAC) {
                                consumoACMes = parseFloat((lectActAC - lectAntAC).toFixed(3));
                            }
                            const costoEstimadoAC = parseFloat((consumoACMes * precioM3Calculado).toFixed(2));
                            return (
                              <Card key={item.id} className="p-3 bg-muted/30 shadow-sm">
                                <div className="grid grid-cols-1 sm:grid-cols-1 gap-3 items-end mb-3">
                                  <FormField control={suministroAguaForm.control} name={`lecturasAreasComunes.${index}.etapaId`}
                                    render={({ field: areaComunEtapaField }) => (
                                      <FormItem>
                                        <FormLabel className="text-xs">Área Común</FormLabel>
                                        <Select
                                          onValueChange={(valueString) => {
                                            if (valueString) {
                                              const [type, etapaIdFromValue, nombreUnidadFromValue] = valueString.split(':');
                                              areaComunEtapaField.onChange(etapaIdFromValue);
                                              suministroAguaForm.setValue(`lecturasAreasComunes.${index}.nombreUnidad`, nombreUnidadFromValue);
                                            } else {
                                              areaComunEtapaField.onChange(undefined);
                                              suministroAguaForm.setValue(`lecturasAreasComunes.${index}.nombreUnidad`, "");
                                            }
                                          }}
                                          value={ (areaComunEtapaField.value && suministroAguaForm.getValues(`lecturasAreasComunes.${index}.nombreUnidad`)) ? `areaComun:${areaComunEtapaField.value}:${suministroAguaForm.getValues(`lecturasAreasComunes.${index}.nombreUnidad`)}` : undefined}
                                          disabled={isLoadingEtapas || memoizedDropdownOptionsAreasComunes.length === 0}
                                        >
                                          <FormControl><SelectTrigger className="h-9 text-xs"><SelectValue placeholder={isLoadingEtapas ? "Cargando..." : (memoizedDropdownOptionsAreasComunes.length === 0 ? "No hay áreas comunes definidas" : "Seleccionar Área Común")}/></SelectTrigger></FormControl>
                                          <SelectContent>{memoizedDropdownOptionsAreasComunes.map(opt => <SelectItem key={opt.value} value={opt.value} className="text-xs">{opt.label}</SelectItem>)}</SelectContent>
                                        </Select>
                                        <FormMessage className="text-xs"/>
                                    </FormItem>
                                    )}
                                  />
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end mb-3">
                                  <FormField control={suministroAguaForm.control} name={`lecturasAreasComunes.${index}.lecturaAnterior`}
                                    render={({ field }) => (<FormItem><FormLabel className="text-xs">Lect. Anterior (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...field} value={field.value === undefined || field.value === null ? '' : String(field.value)} onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-9 text-xs"/></FormControl><FormMessage className="text-xs"/></FormItem>)}
                                  />
                                   <FormField control={suministroAguaForm.control} name={`lecturasAreasComunes.${index}.lecturaActual`}
                                    render={({ field }) => (<FormItem><FormLabel className="text-xs">Lect. Actual (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...field} value={field.value === undefined || field.value === null ? '' : String(field.value)} onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-9 text-xs"/></FormControl><FormMessage className="text-xs"/></FormItem>)}
                                  />
                                  <FormField control={suministroAguaForm.control} name={`lecturasAreasComunes.${index}.nombreUnidad`} render={({ field }) => (<FormItem className="hidden"><FormControl><Input {...field} value={String(field.value || '')} readOnly/></FormControl></FormItem>)}/>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end mb-3">
                                  <div className="p-2 border rounded-md bg-background/50">
                                      <FormLabel className="text-xs text-muted-foreground">Consumo Área Común (m³)</FormLabel>
                                      <p className="text-sm font-medium text-foreground">
                                        {`${consumoACMes.toFixed(3)} m³`}
                                      </p>
                                  </div>
                                  <div className="p-2 border rounded-md bg-background/50">
                                      <FormLabel className="text-xs text-muted-foreground">Costo Estimado Área Común (S/.)</FormLabel>
                                      <p className="text-sm font-medium text-foreground">
                                        {`S/. ${costoEstimadoAC.toFixed(2)}`}
                                      </p>
                                  </div>
                                </div>
                                <div className="mt-3 flex justify-end">
                                  <Button type="button" variant="destructive" size="sm" onClick={() => removeAreaComun(index)} className="h-9 text-xs">
                                    <Trash className="mr-1.5 h-3.5 w-3.5"/>Quitar Lectura Área Común
                                  </Button>
                                </div>
                              </Card>
                          ))}
                          <Button type="button" variant="outline" size="sm" onClick={() => appendAreaComun({ id: `ac-${Date.now()}`, etapaId: undefined, nombreUnidad: "", lecturaAnterior: undefined, lecturaActual: undefined })} className="mt-2 w-full sm:w-auto h-9 text-xs">
                            <PlusCircle className="mr-2 h-4 w-4" /> Añadir Lectura Área Común
                          </Button>
                        </CardContent>
                      </Card>
                    )}

                    <FormField
                      control={suministroAguaForm.control}
                      name="incluirGaritasEnDistribucion"
                      render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                          <div className="space-y-0.5">
                            <FormLabel className="text-sm font-medium flex items-center gap-2"><Shield className="h-4 w-4 text-primary" />Distribuir y Registrar Lecturas de Garitas</FormLabel>
                            <FormDescription className="text-xs">Activa para añadir lecturas de contometros de garitas.</FormDescription>
                          </div>
                          <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} disabled={isSubmittingSuministro}/></FormControl>
                        </FormItem>
                      )}
                    />
                    {watchedIncluirGaritas && (
                      <Card className="p-3 border-primary/30">
                        <CardHeader className="p-2 mb-2"><CardTitle className="text-sm font-medium">Lecturas de Garitas</CardTitle></CardHeader>
                        <CardContent className="space-y-3 p-0">
                          {garitasFields.map((item, index) => {
                            const lectAntGarita = suministroAguaForm.watch(`lecturasGaritas.${index}.lecturaAnterior`);
                            const lectActGarita = suministroAguaForm.watch(`lecturasGaritas.${index}.lecturaActual`);
                            let consumoGaritaMes = 0;
                            if (typeof lectActGarita === 'number' && typeof lectAntGarita === 'number' && lectActGarita >= lectAntGarita) {
                                consumoGaritaMes = parseFloat((lectActGarita - lectAntGarita).toFixed(3));
                            }
                            const costoEstimadoGarita = parseFloat((consumoGaritaMes * precioM3Calculado).toFixed(2));
                            return(
                              <Card key={item.id} className="p-3 bg-muted/30 shadow-sm">
                                 <div className="grid grid-cols-1 sm:grid-cols-1 gap-3 items-end mb-3">
                                  <FormField control={suministroAguaForm.control} name={`lecturasGaritas.${index}.etapaId`}
                                    render={({ field: garitaEtapaField }) => (
                                      <FormItem>
                                        <FormLabel className="text-xs">Garita</FormLabel>
                                         <Select
                                          onValueChange={(valueString) => {
                                            if (valueString) {
                                              const [type, etapaIdFromValue, nombreUnidadFromValue] = valueString.split(':');
                                              garitaEtapaField.onChange(etapaIdFromValue);
                                              suministroAguaForm.setValue(`lecturasGaritas.${index}.nombreUnidad`, nombreUnidadFromValue);
                                            } else {
                                              garitaEtapaField.onChange(undefined);
                                              suministroAguaForm.setValue(`lecturasGaritas.${index}.nombreUnidad`, "");
                                            }
                                          }}
                                          value={ (garitaEtapaField.value && suministroAguaForm.getValues(`lecturasGaritas.${index}.nombreUnidad`)) ? `garita:${garitaEtapaField.value}:${suministroAguaForm.getValues(`lecturasGaritas.${index}.nombreUnidad`)}` : undefined}
                                          disabled={isLoadingEtapas || memoizedDropdownOptionsGaritas.length === 0}
                                        >
                                          <FormControl><SelectTrigger className="h-9 text-xs"><SelectValue placeholder={isLoadingEtapas ? "Cargando..." : (memoizedDropdownOptionsGaritas.length === 0 ? "No hay garitas definidas" : "Seleccionar Garita")}/></SelectTrigger></FormControl>
                                          <SelectContent>{memoizedDropdownOptionsGaritas.map(opt => <SelectItem key={opt.value} value={opt.value} className="text-xs">{opt.label}</SelectItem>)}</SelectContent>
                                        </Select>
                                        <FormMessage className="text-xs"/>
                                    </FormItem>
                                    )}
                                  />
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end mb-3">
                                  <FormField control={suministroAguaForm.control} name={`lecturasGaritas.${index}.lecturaAnterior`}
                                    render={({ field }) => (<FormItem><FormLabel className="text-xs">Lect. Anterior (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...field} value={field.value === undefined || field.value === null ? '' : String(field.value)} onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-9 text-xs"/></FormControl><FormMessage className="text-xs"/></FormItem>)}
                                  />
                                  <FormField control={suministroAguaForm.control} name={`lecturasGaritas.${index}.lecturaActual`}
                                    render={({ field }) => (<FormItem><FormLabel className="text-xs">Lect. Actual (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...field} value={field.value === undefined || field.value === null ? '' : String(field.value)} onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-9 text-xs"/></FormControl><FormMessage className="text-xs"/></FormItem>)}
                                  />
                                  <FormField control={suministroAguaForm.control} name={`lecturasGaritas.${index}.nombreUnidad`} render={({ field }) => (<FormItem className="hidden"><FormControl><Input {...field} value={String(field.value || '')} readOnly/></FormControl></FormItem>)}/>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end mb-3">
                                  <div className="p-2 border rounded-md bg-background/50">
                                      <FormLabel className="text-xs text-muted-foreground">Consumo Garita (m³)</FormLabel>
                                      <p className="text-sm font-medium text-foreground">
                                        {`${consumoGaritaMes.toFixed(3)} m³`}
                                      </p>
                                  </div>
                                  <div className="p-2 border rounded-md bg-background/50">
                                      <FormLabel className="text-xs text-muted-foreground">Costo Estimado Garita (S/.)</FormLabel>
                                      <p className="text-sm font-medium text-foreground">
                                        {`S/. ${costoEstimadoGarita.toFixed(2)}`}
                                      </p>
                                  </div>
                                </div>
                                 <div className="mt-3 flex justify-end">
                                  <Button type="button" variant="destructive" size="sm" onClick={() => removeGarita(index)} className="h-9 text-xs">
                                    <Trash className="mr-1.5 h-3.5 w-3.5"/>Quitar Lectura Garita
                                  </Button>
                                </div>
                              </Card>
                            );
                          })}
                          <Button type="button" variant="outline" size="sm" onClick={() => appendGarita({ id: `g-${Date.now()}`, etapaId: undefined, nombreUnidad: "", lecturaAnterior: undefined, lecturaActual: undefined })} className="mt-2 w-full sm:w-auto h-9 text-xs">
                            <PlusCircle className="mr-2 h-4 w-4" /> Añadir Lectura Garita
                          </Button>
                        </CardContent>
                      </Card>
                    )}

                    <p className="text-xs text-muted-foreground pt-2">
                      La lógica de cómo se distribuye el costo a estas unidades se configurará en el proceso de emisión de recibos.
                    </p>
                  </CardContent>
                </Card>
              )}

              {selectedCondominio && (
                <div className="pt-2">
                  <Button type="submit" className="w-full sm:w-auto" disabled={isSubmittingSuministro || !selectedCondominio || !suministroAguaForm.formState.isValid}>
                    {isSubmittingSuministro ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                    Guardar Datos del Recibo de Agua
                  </Button>
                </div>
              )}
            </form>
          </FormProvider>
        )}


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
              conceptoToEdit={conceptoToEdit as ConceptoHistorialItem}
              etapasDisponibles={etapasDisponibles}
              torresDisponibles={torresDisponibles}
              isLoadingEtapas={isLoadingEtapas}
              isLoadingTorres={isLoadingTorres}
              condominioNombre={selectedCondominio.nombre}
              fetchEtapasParaDialog={fetchEtapasForDialog}
              fetchTorresParaDialog={fetchTorresForDialog}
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
    </ProtectedRouteClient>
  );
}

