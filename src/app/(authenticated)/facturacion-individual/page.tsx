
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { FileText, AlertTriangle, Building, Loader2, PlusCircle, Edit, Trash2 as TrashIcon, ShieldAlert, Droplets, Settings2, Calculator, TrendingUp, Hash, Save, Shield, Users, Layers, Trash, Divide, MinusCircle, Aperture, Flame, Dumbbell, PersonStanding, Edit2 as Edit2Icon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormProvider, useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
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
import type { EtapaConDetallesInfo, TorreInfo, LecturaDetalladaFirestore, DocumentoMesDatosReciboAgua } from '@/hooks/useFacturacionIndividualLogic';


const lecturaDetalladaSchema = z.object({
  id: z.string().optional(),
  etapaId: z.string().optional().nullable(),
  nombreUnidad: z.string().max(100, "Máx 100 chars.").optional().nullable(),
  
  areaComunSelectionKey: z.string().optional().nullable(),
  garitaSelectionKey: z.string().optional().nullable(),

  tieneLecturaPropia: z.boolean().optional().default(false),
  lecturaAnterior: z.coerce.number().min(0, "Lectura debe ser >= 0.").optional().nullable(),
  lecturaActual: z.coerce.number().min(0, "Lectura debe ser >= 0.").optional().nullable(),
  
  distribucionCosto: z.enum(["numero_unidades", "porcentaje"], {
    errorMap: () => ({ message: "Selecciona un método de distribución." })
  }).optional().default("porcentaje"),
  numeroUnidadesParaDistribucion: z.coerce.number().int("Debe ser un número entero.")
    .min(0, "El número de unidades no puede ser negativo.")
    .optional().nullable(),
}).superRefine((data, ctx) => {
  if (data.tieneLecturaPropia) {
    if (data.lecturaActual === undefined || data.lecturaActual === null || data.lecturaActual < 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Lectura actual requerida y debe ser >= 0.", path: ["lecturaActual"] });
    }
    if (data.lecturaAnterior === undefined || data.lecturaAnterior === null || data.lecturaAnterior < 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Lectura anterior requerida y debe ser >= 0.", path: ["lecturaAnterior"] });
    }
    if (typeof data.lecturaActual === 'number' && typeof data.lecturaAnterior === 'number' && data.lecturaActual < data.lecturaAnterior) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Lectura actual no puede ser menor que la anterior.", path: ["lecturaActual"] });
    }
  }
  if (data.distribucionCosto === "numero_unidades") {
    if (data.numeroUnidadesParaDistribucion === undefined || data.numeroUnidadesParaDistribucion === null || data.numeroUnidadesParaDistribucion < 0 || !Number.isInteger(data.numeroUnidadesParaDistribucion)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Si distribuyes por N° Unidades, debes ingresar un número entero válido (0 o más).", path: ["numeroUnidadesParaDistribucion"] });
    }
  }
}).refine(data => {
    if (data.etapaId === null && (data.areaComunSelectionKey || data.garitaSelectionKey)) {
        // This condition is for Areas Comunes or Garitas, their specific selection key should be checked
        if (data.areaComunSelectionKey && data.distribucionCosto && !data.areaComunSelectionKey.startsWith("areaComun:")) {
             //This condition is only to satisfy TypeScript, it should not occur due to select logic
        } else if (data.garitaSelectionKey && data.distribucionCosto && !data.garitaSelectionKey.startsWith("garita:")) {
            //This condition is only to satisfy TypeScript, it should not occur due to select logic
        }
    } else if (data.etapaId && data.distribucionCosto) {
        // This is for Etapas
    } else if (!data.etapaId && !data.areaComunSelectionKey && !data.garitaSelectionKey && data.distribucionCosto) {
        // This means no selection was made but distribucionCosto might be set by default
        // return false; // Or add a specific check based on which type of unit it is
    }
    return true;
}, {
    message: "Debe seleccionar una unidad (Etapa, Área Común o Garita) si define una distribución de costo.",
    path: ["etapaId"], // General path, could be more specific if we know the unit type
});


const suministroAguaSchema = z.object({
  numeroSuministro: z.string().min(1, "El número de suministro es obligatorio.").max(50, "Máximo 50 caracteres."),
  lecturaAnterior: z.coerce.number({required_error: "Lectura anterior requerida.", invalid_type_error: "Debe ser un número."}).min(0, "La lectura anterior debe ser no negativa."),
  lecturaActual: z.coerce.number({required_error: "Lectura actual requerida.", invalid_type_error: "Debe ser un número."}).min(0, "La lectura actual debe ser no negativa."),
  montoTotalRecibo: z.coerce.number({required_error: "Monto total del recibo es requerido.", invalid_type_error: "Debe ser un número."}).min(0.01, "El monto debe ser mayor a cero.").positive("El monto debe ser positivo."),

  incluirEtapasEnDistribucion: z.boolean().optional().default(false),
  lecturasEtapas: z.array(lecturaDetalladaSchema.refine(data => data.incluirEtapasEnDistribucion && !data.etapaId && data.distribucionCosto ? false : true, { message: "Debe seleccionar una etapa.", path: ["etapaId"]})).optional(),
  
  incluirAreasComunesEnDistribucion: z.boolean().optional().default(false),
  lecturasAreasComunes: z.array(lecturaDetalladaSchema.refine(data => data.incluirAreasComunesEnDistribucion && !data.areaComunSelectionKey && data.distribucionCosto ? false : true, { message: "Debe seleccionar un área común.", path: ["areaComunSelectionKey"]})).optional(),

  incluirGaritasEnDistribucion: z.boolean().optional().default(false),
  lecturasGaritas: z.array(lecturaDetalladaSchema.refine(data => data.incluirGaritasEnDistribucion && !data.garitaSelectionKey && data.distribucionCosto ? false : true, { message: "Debe seleccionar una garita.", path: ["garitaSelectionKey"]})).optional(),
}).refine(data => {
  if (data.lecturaActual !== undefined && data.lecturaAnterior !== undefined && data.lecturaActual !== null && data.lecturaAnterior !== null) {
    return data.lecturaActual >= data.lecturaAnterior;
  }
  return true; 
}, {
  message: "La lectura actual del suministro principal no puede ser menor que la anterior.",
  path: ["lecturaActual"],
})
.superRefine((data, ctx) => { // Global form validation
  let valid = true;
  if (data.incluirEtapasEnDistribucion && data.lecturasEtapas) {
    data.lecturasEtapas.forEach((etapa, index) => {
      if (!etapa.etapaId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Debe seleccionar una etapa.", path: [`lecturasEtapas.${index}.etapaId`] });
        valid = false;
      }
    });
  }
  if (data.incluirAreasComunesEnDistribucion && data.lecturasAreasComunes) {
    data.lecturasAreasComunes.forEach((ac, index) => {
      if (!ac.areaComunSelectionKey) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Debe seleccionar un área común.", path: [`lecturasAreasComunes.${index}.areaComunSelectionKey`] });
        valid = false;
      }
    });
  }
  if (data.incluirGaritasEnDistribucion && data.lecturasGaritas) {
    data.lecturasGaritas.forEach((g, index) => {
      if (!g.garitaSelectionKey) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Debe seleccionar una garita.", path: [`lecturasGaritas.${index}.garitaSelectionKey`] });
        valid = false;
      }
    });
  }
  return valid;
});

type SuministroAguaFormValues = z.infer<typeof suministroAguaSchema>;

export default function FacturacionIndividualPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();
  const [formKey, setFormKey] = useState(Date.now());
  const [modoFacturacion, setModoFacturacion] = useState<'general' | 'agua'>('general');
  const [isSubmittingSuministro, setIsSubmittingSuministro] = useState(false);

  const [isSuministroConfirmOpen, setIsSuministroConfirmOpen] = useState(false);
  const [suministroDataForDialog, setSuministroDataForDialog] = useState<SuministroAguaFormValues | null>(null);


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
      montoTotalRecibo: undefined,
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

  const watchedLecturaAnteriorSuministro = suministroAguaForm.watch("lecturaAnterior");
  const watchedLecturaActualSuministro = suministroAguaForm.watch("lecturaActual");
  const watchedMontoTotalRecibo = suministroAguaForm.watch("montoTotalRecibo");
  const watchedLecturasEtapas = suministroAguaForm.watch("lecturasEtapas");
  const watchedLecturasAreasComunes = suministroAguaForm.watch("lecturasAreasComunes");
  const watchedLecturasGaritas = suministroAguaForm.watch("lecturasGaritas");


  const watchedIncluirEtapas = suministroAguaForm.watch("incluirEtapasEnDistribucion");
  const watchedIncluirAreasComunes = suministroAguaForm.watch("incluirAreasComunesEnDistribucion");
  const watchedIncluirGaritas = suministroAguaForm.watch("incluirGaritasEnDistribucion");
  
  const consumoCalculadoSuministro = useMemo(() => {
    const la = Number(watchedLecturaAnteriorSuministro);
    const lc = Number(watchedLecturaActualSuministro);
    if (!isNaN(la) && !isNaN(lc) && lc >= la) {
      return parseFloat((lc - la).toFixed(3));
    }
    return 0;
  }, [watchedLecturaAnteriorSuministro, watchedLecturaActualSuministro]);

  const precioM3CalculadoSuministro = useMemo(() => {
    const monto = Number(watchedMontoTotalRecibo);
    if (!isNaN(monto) && monto > 0 && consumoCalculadoSuministro > 0) {
      return parseFloat((monto / consumoCalculadoSuministro).toFixed(3));
    }
    return 0;
  }, [watchedMontoTotalRecibo, consumoCalculadoSuministro]);

  const memoizedDropdownOptionsEtapas = useMemo(() => {
    return (etapasDisponibles || []).map(etapa => ({
      value: etapa.id,
      label: `${etapa.nombre}`, 
    }));
  }, [etapasDisponibles]);

  const memoizedDropdownOptionsAreasComunes = useMemo(() => {
    return (etapasDisponibles || []).flatMap(etapa =>
      etapa.nombreAreaComun ? [{
        value: `areaComun:${etapa.id}:${etapa.nombreAreaComun}`,
        label: `${etapa.nombreAreaComun} (Etapa: ${etapa.nombre.replace(/^Etapa\s+/i, '')})`,
      }] : []
    );
  }, [etapasDisponibles]);

  const memoizedDropdownOptionsGaritas = useMemo(() => {
    return (etapasDisponibles || []).flatMap(etapa =>
      etapa.nombreGarita ? [{
        value: `garita:${etapa.id}:${etapa.nombreGarita}`,
        label: `${etapa.nombreGarita} (Etapa: ${etapa.nombre.replace(/^Etapa\s+/i, '')})`,
      }] : []
    );
  }, [etapasDisponibles]);
  
  const montoTotalReciboSuministro = Number(watchedMontoTotalRecibo) || 0;

  const totalCostoEstimadoEtapasConLectura = useMemo(() => {
    if (!watchedIncluirEtapas || !watchedLecturasEtapas) return 0;
    return watchedLecturasEtapas.reduce((sum, etapa) => {
      if (etapa.tieneLecturaPropia) {
        const la = Number(etapa.lecturaAnterior); // Coerce here if not already a number
        const lc = Number(etapa.lecturaActual);
        if (!isNaN(la) && !isNaN(lc) && lc >= la && precioM3CalculadoSuministro > 0) {
          const consumoEtapa = lc - la;
          return sum + (consumoEtapa * precioM3CalculadoSuministro);
        }
      }
      return sum;
    }, 0);
  }, [watchedIncluirEtapas, watchedLecturasEtapas, precioM3CalculadoSuministro]);

  const totalCostoEstimadoAreasComunesConLectura = useMemo(() => {
    if (!watchedIncluirAreasComunes || !watchedLecturasAreasComunes) return 0;
    return watchedLecturasAreasComunes.reduce((sum, ac) => {
      if (ac.tieneLecturaPropia) {
        const la = Number(ac.lecturaAnterior);
        const lc = Number(ac.lecturaActual);
        if (!isNaN(la) && !isNaN(lc) && lc >= la && precioM3CalculadoSuministro > 0) {
          const consumoAC = lc - la;
          return sum + (consumoAC * precioM3CalculadoSuministro);
        }
      }
      return sum;
    }, 0);
  }, [watchedIncluirAreasComunes, watchedLecturasAreasComunes, precioM3CalculadoSuministro]);

  const totalCostoEstimadoGaritasConLectura = useMemo(() => {
    if (!watchedIncluirGaritas || !watchedLecturasGaritas) return 0;
    return watchedLecturasGaritas.reduce((sum, ga) => {
      if (ga.tieneLecturaPropia) {
        const la = Number(ga.lecturaAnterior);
        const lc = Number(ga.lecturaActual);
        if (!isNaN(la) && !isNaN(lc) && lc >= la && precioM3CalculadoSuministro > 0) {
          const consumoGA = lc - la;
          return sum + (consumoGA * precioM3CalculadoSuministro);
        }
      }
      return sum;
    }, 0);
  }, [watchedIncluirGaritas, watchedLecturasGaritas, precioM3CalculadoSuministro]);

  const montoRestanteParaDistribucionEquitativa = useMemo(() => {
    return Math.max(0, 
      montoTotalReciboSuministro - 
      totalCostoEstimadoEtapasConLectura -
      totalCostoEstimadoAreasComunesConLectura -
      totalCostoEstimadoGaritasConLectura
    );
  }, [montoTotalReciboSuministro, totalCostoEstimadoEtapasConLectura, totalCostoEstimadoAreasComunesConLectura, totalCostoEstimadoGaritasConLectura]);

  const countAreasComunesSinLectura = useMemo(() => {
    if (!watchedIncluirAreasComunes || !watchedLecturasAreasComunes) return 0;
    return watchedLecturasAreasComunes.filter(ac => !ac.tieneLecturaPropia).length;
  }, [watchedIncluirAreasComunes, watchedLecturasAreasComunes]);

  const countGaritasSinLectura = useMemo(() => {
    if (!watchedIncluirGaritas || !watchedLecturasGaritas) return 0;
    return watchedLecturasGaritas.filter(g => !g.tieneLecturaPropia).length;
  }, [watchedIncluirGaritas, watchedLecturasGaritas]);
  
  const totalUnidadesSinLecturaParaDistribuirResto = useMemo(() => {
    let count = 0;
    if (watchedIncluirAreasComunes && watchedLecturasAreasComunes) {
      count += watchedLecturasAreasComunes.filter(ac => !ac.tieneLecturaPropia).length;
    }
    if (watchedIncluirGaritas && watchedLecturasGaritas) {
      count += watchedLecturasGaritas.filter(g => !g.tieneLecturaPropia).length;
    }
    return count;
  }, [watchedIncluirAreasComunes, watchedLecturasAreasComunes, watchedIncluirGaritas, watchedLecturasGaritas]);
  
  const costoEstimadoPorUnidadSinLectura = useMemo(() => {
    if (totalUnidadesSinLecturaParaDistribuirResto > 0 && montoRestanteParaDistribucionEquitativa >= 0) { // Allow montoRestante to be 0
      return montoRestanteParaDistribucionEquitativa / totalUnidadesSinLecturaParaDistribuirResto;
    }
    return 0;
  }, [montoRestanteParaDistribucionEquitativa, totalUnidadesSinLecturaParaDistribuirResto]);


  const onSubmitSuministroAgua = async (data: SuministroAguaFormValues) => {
    if (!selectedCondominio?.id) {
        toast({ title: "Error", description: "No hay condominio seleccionado.", variant: "destructive"});
        return;
    }
    setIsSubmittingSuministro(true);

    const mapLecturasToFirestore = (
      lecturas: SuministroAguaFormValues['lecturasEtapas'] | SuministroAguaFormValues['lecturasAreasComunes'] | SuministroAguaFormValues['lecturasGaritas'],
      defaultTipoUnidad: LecturaDetalladaFirestore['tipoUnidad'],
      selectionKeyField: 'areaComunSelectionKey' | 'garitaSelectionKey' | null 
    ): LecturaDetalladaFirestore[] => {
      return (lecturas || []).map(lectura => {
        let consumoUnidad: number | null = null;
        let costoDirectoUnidad: number | null = null;
        if (lectura.tieneLecturaPropia && 
            lectura.lecturaActual !== undefined && lectura.lecturaActual !== null &&
            lectura.lecturaAnterior !== undefined && lectura.lecturaAnterior !== null &&
            !isNaN(Number(lectura.lecturaActual)) && !isNaN(Number(lectura.lecturaAnterior))) {
          const la = Number(lectura.lecturaAnterior);
          const lc = Number(lectura.lecturaActual);
          if (lc >= la) {
            consumoUnidad = lc - la;
            if (precioM3CalculadoSuministro > 0) {
                 costoDirectoUnidad = consumoUnidad * precioM3CalculadoSuministro;
            }
          }
        }

        let finalEtapaId: string | null = null;
        let finalNombreUnidad: string | null = null;
        let finalEtapaNombre: string | null = null;
        
        const selectionKeyValue = selectionKeyField ? lectura[selectionKeyField] : null;

        if (selectionKeyValue) { 
            const parts = selectionKeyValue.split(':'); 
            if (parts.length === 3) { 
                finalEtapaId = parts[1];
                finalNombreUnidad = parts[2]; // Este es el nombre específico del área o garita
                const etapaOriginal = etapasDisponibles.find(e => e.id === finalEtapaId);
                finalEtapaNombre = etapaOriginal?.nombre || null; // Nombre de la etapa a la que pertenece
            } else {
                finalNombreUnidad = lectura.nombreUnidad || null; 
            }
        } else if (defaultTipoUnidad === 'etapa_medidor_general' && lectura.etapaId) { 
             finalEtapaId = lectura.etapaId;
             const etapaOriginal = etapasDisponibles.find(e => e.id === lectura.etapaId);
             finalNombreUnidad = etapaOriginal?.nombre || lectura.nombreUnidad || null; 
             finalEtapaNombre = etapaOriginal?.nombre || null;
        } else { 
            finalEtapaId = lectura.etapaId || null;
            finalNombreUnidad = lectura.nombreUnidad || null;
        }
        
        const firestoreLectura: LecturaDetalladaFirestore = {
          etapaId: finalEtapaId,
          etapaNombre: finalEtapaNombre,
          tipoUnidad: defaultTipoUnidad,
          nombreUnidad: finalNombreUnidad,
          tieneLecturaPropia: !!lectura.tieneLecturaPropia,
          lecturaAnterior: (lectura.tieneLecturaPropia && typeof lectura.lecturaAnterior === 'number') ? lectura.lecturaAnterior : null,
          lecturaActual: (lectura.tieneLecturaPropia && typeof lectura.lecturaActual === 'number') ? lectura.lecturaActual : null,
          consumoCalculado: (lectura.tieneLecturaPropia && typeof consumoUnidad === 'number') ? consumoUnidad : null,
          costoDirectoCalculado: (lectura.tieneLecturaPropia && typeof costoDirectoUnidad === 'number') ? costoDirectoUnidad : null,
          distribucionCosto: lectura.distribucionCosto || 'porcentaje',
          numeroUnidadesParaDistribucion: (lectura.distribucionCosto === 'numero_unidades' && typeof lectura.numeroUnidadesParaDistribucion === 'number')
              ? lectura.numeroUnidadesParaDistribucion
              : null,
        };
        return firestoreLectura;
      });
    };

    try {
        const today = new Date();
        const year = today.getFullYear();
        const month = (today.getMonth() + 1).toString().padStart(2, '0');
        const currentYearMonth = `${year}-${month}`;
        const docPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}`;
        
        const dataToSave: DocumentoMesDatosReciboAgua = {
            numeroSuministroPrincipal: data.numeroSuministro,
            fechaReciboAgua: Timestamp.now(), 
            lecturaMedidorGeneralAnterior: data.lecturaAnterior,
            lecturaMedidorGeneralActual: data.lecturaActual,
            consumoMedidorGeneral: consumoCalculadoSuministro,
            montoTotalReciboAgua: data.montoTotalRecibo,
            precioAguaM3Calculado: precioM3CalculadoSuministro,
            datosReciboAguaUpdatedAt: Timestamp.now(),
            incluirEtapasEnDistribucion: data.incluirEtapasEnDistribucion,
            lecturasEtapas: data.incluirEtapasEnDistribucion ? mapLecturasToFirestore(data.lecturasEtapas, 'etapa_medidor_general', null) : [],
            incluirAreasComunesEnDistribucion: data.incluirAreasComunesEnDistribucion,
            lecturasAreasComunes: data.incluirAreasComunesEnDistribucion ? mapLecturasToFirestore(data.lecturasAreasComunes, 'area_comun_medidor', 'areaComunSelectionKey') : [],
            incluirGaritasEnDistribucion: data.incluirGaritasEnDistribucion,
            lecturasGaritas: data.incluirGaritasEnDistribucion ? mapLecturasToFirestore(data.lecturasGaritas, 'garita_medidor', 'garitaSelectionKey') : [],
        };

        await setDoc(doc(db, docPath), dataToSave, { merge: true });

        toast({ title: "Datos del Recibo de Agua Guardados", description: `Precio calculado: S/. ${precioM3CalculadoSuministro.toFixed(3)} por m³.` });
        suministroAguaForm.reset(suministroAguaDefaultValues);
        setFormKey(Date.now()); 
        setIsSuministroConfirmOpen(false);
        setSuministroDataForDialog(null);
    } catch (error: any) {
        console.error("Error guardando datos del recibo de agua:", error);
        toast({ title: "Error al Guardar", description: error.message || "No se pudo guardar la información del recibo de agua.", variant: "destructive"});
    } finally {
        setIsSubmittingSuministro(false);
    }
  };
  
  const handleTriggerSuministroSave = () => {
    suministroAguaForm.trigger().then(isValid => {
      if (isValid) {
        setSuministroDataForDialog(suministroAguaForm.getValues());
        setIsSuministroConfirmOpen(true);
      } else {
        toast({
          title: "Formulario Inválido",
          description: "Por favor, revisa los campos marcados con errores antes de continuar.",
          variant: "destructive"
        });
        suministroAguaForm.handleSubmit(
            () => {}, // onSuccess (no-op because we handle it with trigger)
            (errors) => { console.log("Errores de validación del formulario de suministro:", errors); } // onError
        )(); // Immediately invoke to log errors
      }
    });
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
  const watchedTipoCalculoMonto = methodsCreate.watch("tipoCalculoMonto");
  const watchedNumeroDeptosDivision = methodsCreate.watch("numeroDepartamentosParaDivision");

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
  
  const isNumeroDeptosValid = 
    watchedTipoCalculoMonto !== 'division' || 
    (watchedTipoCalculoMonto === 'division' && 
     (watchedNumeroDeptosDivision === undefined || watchedNumeroDeptosDivision === null || (typeof watchedNumeroDeptosDivision === 'number' && watchedNumeroDeptosDivision >= 0 && Number.isInteger(watchedNumeroDeptosDivision))
     )
    );

  const enableFrecuenciaSection = enableMontoSection && isMontoGastoValid && isNumeroDeptosValid;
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
                    <Form {...methodsCreate}>
                    <form key={formKey} onSubmit={methodsCreate.handleSubmit(onSubmitConcepto)} className="space-y-4">
                        <div className={cn("transition-opacity duration-300", isNombreTipoSectionValid ? "opacity-100" : "opacity-60")}>
                            <ConceptoNombreTipoFields />
                        </div>
                        
                        {enableAlcanceSection && (
                            <div className={cn("transition-opacity duration-300", isAlcanceSelectionValid ? "opacity-100" : "opacity-60")}>
                                <ConceptoAlcanceFields
                                    etapasDisponibles={etapasDisponibles}
                                    torresDisponibles={torresDisponibles}
                                    isLoadingEtapas={isLoadingEtapas}
                                    isLoadingTorres={isLoadingTorres}
                                    condominioNombre={selectedCondominio.nombre}
                                />
                            </div>
                        )}
                        
                        {enableMontoSection && (
                            <div className={cn("transition-opacity duration-300", isMontoGastoValid && isNumeroDeptosValid ? "opacity-100" : "opacity-60")}>
                                <ConceptoMontoFields />
                            </div>
                        )}

                        {enableFrecuenciaSection && (
                            <ConceptoFrecuenciaFields
                                proximaFechaEmisionEstimada={proximaFechaEmisionEstimada}
                                isLoadingBillingDayConfig={isLoadingBillingDayConfig}
                            />
                        )}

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
                      <FormField control={suministroAguaForm.control} name="numeroSuministro" render={({ field }) => (<FormItem><FormLabel>Número de Suministro Principal</FormLabel><FormControl><Input placeholder="Ej: 9876543" {...field} /></FormControl><FormMessage /></FormItem>)} />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <FormField control={suministroAguaForm.control} name="lecturaAnterior" render={({ field }) => (<FormItem><FormLabel>Lect. Anterior Medidor General (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="Ej: 15000.000" {...field} onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={suministroAguaForm.control} name="lecturaActual" render={({ field }) => (<FormItem><FormLabel>Lect. Actual Medidor General (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="Ej: 15120.500" {...field} onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} /></FormControl><FormMessage /></FormItem>)} />
                      </div>
                      <FormField control={suministroAguaForm.control} name="montoTotalRecibo" render={({ field }) => (<FormItem><FormLabel>Monto Total del Recibo de Agua (S/.)</FormLabel><FormControl><Input type="number" step="0.01" placeholder="Ej: 850.75" {...field} onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} /></FormControl><FormMessage /></FormItem>)} />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                        <div><Label className="text-sm">Consumo Total del Condominio (m³)</Label><Input type="text" value={`${consumoCalculadoSuministro} m³`} readOnly className="bg-muted font-medium"/></div>
                        <div><Label className="text-sm">Precio Calculado por m³ (S/.)</Label><Input type="text" value={`S/. ${precioM3CalculadoSuministro} / m³`} readOnly className="bg-muted font-bold text-primary"/>
                         {consumoCalculadoSuministro <= 0 && (Number(suministroAguaForm.getValues("montoTotalRecibo")) || 0) > 0 && <p className="text-xs text-destructive mt-1">El consumo debe ser > 0 para calcular precio.</p>}</div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
              
              {selectedCondominio && (
                <Card className="shadow-lg rounded-2xl">
                  <CardHeader className="p-4"><CardTitle className="text-base">Distribución de Agua (Opcional)</CardTitle><CardDescription className="text-xs">Si el condominio tiene medidores generales para etapas, áreas comunes o garitas, puedes registrar sus consumos aquí para prorratear parte del costo del recibo principal.</CardDescription></CardHeader>
                  <CardContent className="p-4 space-y-4">
                    <FormField control={suministroAguaForm.control} name="incluirEtapasEnDistribucion" render={({ field }) => (<FormItem className="flex flex-row items-center justify-between rounded-lg border p-3"><div className="space-y-0.5"><FormLabel>Incluir Lecturas de Medidores Generales de Etapas</FormLabel></div><FormControl><Switch checked={field.value} onCheckedChange={field.onChange}/></FormControl></FormItem>)}/>
                    {watchedIncluirEtapas && (
                      <div className="pl-4 border-l-2 ml-2 space-y-3">
                        {etapasLecturasFields.map((item, index) => {
                          const currentLecturaEtapa = watchedLecturasEtapas?.[index];
                          const lectAntEtapa = Number(currentLecturaEtapa?.lecturaAnterior);
                          const lectActEtapa = Number(currentLecturaEtapa?.lecturaActual);
                          const consumoEtapa = (currentLecturaEtapa?.tieneLecturaPropia && !isNaN(lectActEtapa) && !isNaN(lectAntEtapa) && lectActEtapa >= lectAntEtapa) ? (lectActEtapa - lectAntEtapa) : 0;
                          const costoEstimadoEtapa = consumoEtapa * precioM3CalculadoSuministro;
                          
                          const distribucionCosto = currentLecturaEtapa?.distribucionCosto;
                          const numUnidades = Number(currentLecturaEtapa?.numeroUnidadesParaDistribucion);
                          let costoPorUnidadEtapa = 0;
                          if (distribucionCosto === 'numero_unidades' && costoEstimadoEtapa > 0 && !isNaN(numUnidades) && numUnidades > 0) {
                            costoPorUnidadEtapa = costoEstimadoEtapa / numUnidades;
                          }

                          return (
                            <Card key={item.id} className="p-3 bg-muted/30">
                              <div className="flex justify-between items-center mb-2">
                                  <FormField control={suministroAguaForm.control} name={`lecturasEtapas.${index}.etapaId`}
                                      render={({ field: etapaField }) => ( 
                                          <FormItem className="flex-1 mr-2">
                                              <Select onValueChange={etapaField.onChange} value={etapaField.value || ""} disabled={isLoadingEtapas || memoizedDropdownOptionsEtapas.length === 0}>
                                              <FormControl><SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Seleccionar Etapa"/></SelectTrigger></FormControl>
                                              <SelectContent>{memoizedDropdownOptionsEtapas.map(opt => <SelectItem key={opt.value} value={opt.value} className="text-xs">{opt.label}</SelectItem>)}</SelectContent>
                                              </Select><FormMessage />
                                          </FormItem>
                                      )}
                                  />
                                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeEtapaLectura(index)}><Trash className="h-4 w-4 text-destructive"/></Button>
                              </div>
                               <FormField control={suministroAguaForm.control} name={`lecturasEtapas.${index}.tieneLecturaPropia`} render={({ field: swField }) => (<FormItem className="flex flex-row items-center justify-between rounded-lg border p-2 mb-2 bg-background/50"><Label htmlFor={`etapa-lectura-${index}`} className="text-xs">Tiene Lectura Propia?</Label><FormControl><Switch id={`etapa-lectura-${index}`} checked={swField.value} onCheckedChange={swField.onChange}/></FormControl></FormItem>)}/>
                              <div className={cn("grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs", !currentLecturaEtapa?.tieneLecturaPropia && "opacity-60 pointer-events-none")}>
                                <FormField control={suministroAguaForm.control} name={`lecturasEtapas.${index}.lecturaAnterior`} render={({ field: laField }) => (<FormItem><FormLabel className="text-[11px]">Lect. Anterior Etapa (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...laField} disabled={!currentLecturaEtapa?.tieneLecturaPropia} onChange={e => laField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-7"/></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={suministroAguaForm.control} name={`lecturasEtapas.${index}.lecturaActual`} render={({ field: lcField }) => (<FormItem><FormLabel className="text-[11px]">Lect. Actual Etapa (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...lcField} disabled={!currentLecturaEtapa?.tieneLecturaPropia} onChange={e => lcField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-7"/></FormControl><FormMessage /></FormItem>)} />
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs mt-2">
                                  <div><Label className="text-[11px]">Consumo Etapa (m³)</Label><Input type="text" value={`${currentLecturaEtapa?.tieneLecturaPropia ? consumoEtapa.toFixed(3) : '0.000'} m³`} readOnly className={cn("h-7 bg-background/50 font-medium", !currentLecturaEtapa?.tieneLecturaPropia && "opacity-60")}/></div>
                                  <div><Label className="text-[11px]">Costo Estimado Etapa (S/.)</Label><Input type="text" value={`S/. ${currentLecturaEtapa?.tieneLecturaPropia ? costoEstimadoEtapa.toFixed(2) : '0.00'}`} readOnly className={cn("h-7 bg-background/50 font-bold text-primary", !currentLecturaEtapa?.tieneLecturaPropia && "opacity-60")}/></div>
                              </div>
                              <Separator className="my-2" />
                              <FormField
                                control={suministroAguaForm.control}
                                name={`lecturasEtapas.${index}.distribucionCosto`}
                                render={({ field: distField }) => (
                                  <FormItem className="space-y-1">
                                    <FormLabel className="text-[11px] font-semibold">Distribuir Costo de Etapa por:</FormLabel>
                                    <FormControl>
                                      <RadioGroup onValueChange={distField.onChange} value={distField.value} className="flex flex-row gap-2">
                                        <FormItem className="flex items-center space-x-1"><FormControl><RadioGroupItem value="numero_unidades" /></FormControl><FormLabel className="text-[11px] font-normal">N° Unidades</FormLabel></FormItem>
                                        <FormItem className="flex items-center space-x-1"><FormControl><RadioGroupItem value="porcentaje" /></FormControl><FormLabel className="text-[11px] font-normal">% Participación</FormLabel></FormItem>
                                      </RadioGroup>
                                    </FormControl>
                                    <FormMessage className="text-[10px]" />
                                  </FormItem>
                                )}
                              />
                              {suministroAguaForm.getValues(`lecturasEtapas.${index}.distribucionCosto`) === 'numero_unidades' && (
                                <>
                                  <FormField
                                    control={suministroAguaForm.control}
                                    name={`lecturasEtapas.${index}.numeroUnidadesParaDistribucion`}
                                    render={({ field: numUnidadesField }) => (
                                      <FormItem className="mt-1">
                                        <FormLabel className="text-[11px]">N° Unidades en esta Etapa para División</FormLabel>
                                        <FormControl><Input type="number" step="1" min="0" placeholder="0" {...numUnidadesField} onChange={e => numUnidadesField.onChange(e.target.value === '' ? undefined : parseInt(e.target.value, 10))} className="h-7 text-xs"/></FormControl>
                                        <FormMessage className="text-[10px]" />
                                      </FormItem>
                                    )}
                                  />
                                  <div className="mt-1">
                                      <Label className="text-[11px]">S/. por Unidad (Etapa Calculado)</Label>
                                      <Input type="text" value={`S/. ${costoPorUnidadEtapa.toFixed(2)}`} readOnly className="h-7 text-xs bg-background/50 font-semibold"/>
                                  </div>
                                </>
                              )}
                              {suministroAguaForm.getValues(`lecturasEtapas.${index}.distribucionCosto`) === 'porcentaje' && (
                                <p className="text-[10px] text-muted-foreground mt-1">El costo se distribuirá según el % de participación de cada departamento de esta etapa.</p>
                              )}
                            </Card>
                          );
                        })}
                        <Button type="button" variant="outline" size="sm" className="text-xs h-7" onClick={() => appendEtapaLectura({ id: `etapa-${Date.now()}`, etapaId: '', nombreUnidad: '', tieneLecturaPropia: false, lecturaAnterior: undefined, lecturaActual: undefined, distribucionCosto: 'porcentaje', numeroUnidadesParaDistribucion: undefined })}>Añadir Lectura de Etapa</Button>
                      </div>
                    )}
                   
                    <FormField control={suministroAguaForm.control} name="incluirAreasComunesEnDistribucion" render={({ field }) => (<FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 mt-3"><div className="space-y-0.5"><FormLabel>Incluir Lecturas de Medidores de Áreas Comunes</FormLabel></div><FormControl><Switch checked={field.value} onCheckedChange={field.onChange}/></FormControl></FormItem>)}/>
                     {watchedIncluirAreasComunes && (
                      <div className="pl-4 border-l-2 ml-2 space-y-3">
                        {areasComunesFields.map((item, index) => {
                           const currentLecturaAC = watchedLecturasAreasComunes?.[index];
                           const tieneLecturaPropiaAC = currentLecturaAC?.tieneLecturaPropia;
                           let costoEstimadoAC_Display = 0;
                           let consumoAC = 0;

                           if (tieneLecturaPropiaAC) {
                               const lectAntAC = Number(currentLecturaAC?.lecturaAnterior);
                               const lectActAC = Number(currentLecturaAC?.lecturaActual);
                               if (!isNaN(lectAntAC) && !isNaN(lectActAC) && lectActAC >= lectAntAC && precioM3CalculadoSuministro > 0) {
                                   consumoAC = lectActAC - lectAntAC;
                                   costoEstimadoAC_Display = consumoAC * precioM3CalculadoSuministro;
                               }
                           } else {
                               costoEstimadoAC_Display = costoEstimadoPorUnidadSinLectura;
                           }
                           
                           const distribucionCostoAC = currentLecturaAC?.distribucionCosto;
                           const numUnidadesAC = Number(currentLecturaAC?.numeroUnidadesParaDistribucion);
                           let costoPorUnidadAC = 0;
                           if (distribucionCostoAC === 'numero_unidades' && costoEstimadoAC_Display > 0 && !isNaN(numUnidadesAC) && numUnidadesAC > 0) {
                             costoPorUnidadAC = costoEstimadoAC_Display / numUnidadesAC;
                           }

                          return (
                          <Card key={item.id} className="p-3 bg-muted/30">
                             <div className="flex justify-between items-center mb-2">
                                <FormField control={suministroAguaForm.control} name={`lecturasAreasComunes.${index}.areaComunSelectionKey`}
                                    render={({ field: areaSelectField }) => (
                                        <FormItem className="flex-1 mr-2">
                                            <Select onValueChange={areaSelectField.onChange} value={areaSelectField.value || ""} disabled={isLoadingEtapas || memoizedDropdownOptionsAreasComunes.length === 0}>
                                            <FormControl><SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Seleccionar Área Común"/></SelectTrigger></FormControl>
                                            <SelectContent>{memoizedDropdownOptionsAreasComunes.map(opt => <SelectItem key={opt.value} value={opt.value} className="text-xs">{opt.label}</SelectItem>)}</SelectContent>
                                            </Select><FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeAreaComun(index)}><Trash className="h-4 w-4 text-destructive"/></Button>
                            </div>
                            <FormField control={suministroAguaForm.control} name={`lecturasAreasComunes.${index}.tieneLecturaPropia`} render={({ field }) => (<FormItem className="flex flex-row items-center justify-between rounded-lg border p-2 mb-2 bg-background/50"><Label htmlFor={`ac-lectura-${index}`} className="text-xs">Tiene Lectura Propia?</Label><FormControl><Switch id={`ac-lectura-${index}`} checked={field.value} onCheckedChange={field.onChange}/></FormControl></FormItem>)}/>
                            <div className={cn("grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs", !tieneLecturaPropiaAC && "opacity-60 pointer-events-none")}>
                                <FormField control={suministroAguaForm.control} name={`lecturasAreasComunes.${index}.lecturaAnterior`} render={({ field: laField }) => (<FormItem><FormLabel className="text-[11px]">Lect. Anterior Área (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...laField} disabled={!tieneLecturaPropiaAC} onChange={e => laField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-7"/></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={suministroAguaForm.control} name={`lecturasAreasComunes.${index}.lecturaActual`} render={({ field: lcField }) => (<FormItem><FormLabel className="text-[11px]">Lect. Actual Área (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...lcField} disabled={!tieneLecturaPropiaAC} onChange={e => lcField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-7"/></FormControl><FormMessage /></FormItem>)} />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs mt-2">
                                <div><Label className="text-[11px]">Consumo Área (m³)</Label><Input type="text" value={`${tieneLecturaPropiaAC ? consumoAC.toFixed(3) : '0.000'} m³`} readOnly className={cn("h-7 bg-background/50 font-medium", !tieneLecturaPropiaAC && "opacity-60")}/></div>
                                <div><Label className="text-[11px]">Costo Estimado Área (S/.)</Label><Input type="text" value={`S/. ${costoEstimadoAC_Display.toFixed(2)}`} readOnly className="h-7 bg-background/50 font-bold text-primary"/></div>
                            </div>
                            {!tieneLecturaPropiaAC && <p className="text-[10px] text-blue-600 dark:text-blue-400 mt-1">Costo estimado basado en el remanente del recibo general distribuido equitativamente.</p>}
                            <Separator className="my-2" />
                            <FormField control={suministroAguaForm.control} name={`lecturasAreasComunes.${index}.distribucionCosto`} render={({ field: distField }) => (<FormItem className="space-y-1"><FormLabel className="text-[11px] font-semibold">Distribuir Costo por:</FormLabel><FormControl><RadioGroup onValueChange={distField.onChange} value={distField.value} className="flex flex-row gap-2"><FormItem className="flex items-center space-x-1"><FormControl><RadioGroupItem value="numero_unidades" /></FormControl><FormLabel className="text-[11px] font-normal">N° Unidades</FormLabel></FormItem><FormItem className="flex items-center space-x-1"><FormControl><RadioGroupItem value="porcentaje" /></FormControl><FormLabel className="text-[11px] font-normal">% Participación</FormLabel></FormItem></RadioGroup></FormControl><FormMessage className="text-[10px]" /></FormItem>)}/>
                            {suministroAguaForm.getValues(`lecturasAreasComunes.${index}.distribucionCosto`) === 'numero_unidades' && (<><FormField control={suministroAguaForm.control} name={`lecturasAreasComunes.${index}.numeroUnidadesParaDistribucion`} render={({ field: numUnidadesField }) => (<FormItem className="mt-1"><FormLabel className="text-[11px]">N° Unidades para División</FormLabel><FormControl><Input type="number" step="1" min="0" placeholder="0" {...numUnidadesField} onChange={e => numUnidadesField.onChange(e.target.value === '' ? undefined : parseInt(e.target.value, 10))} className="h-7 text-xs"/></FormControl><FormMessage className="text-[10px]" /></FormItem>)}/><div className="mt-1"><Label className="text-[11px]">S/. por Unidad (Calculado)</Label><Input type="text" value={`S/. ${costoPorUnidadAC.toFixed(2)}`} readOnly className="h-7 text-xs bg-background/50 font-semibold"/></div></>)}
                            <p className="text-[10px] text-muted-foreground mt-1">
                              Define cómo se distribuirá el costo de esta área (medido o asignado) a los departamentos.
                            </p>                          
                          </Card>
                        );
                        })}
                        <Button type="button" variant="outline" size="sm" className="text-xs h-7" onClick={() => appendAreaComun({ id: `ac-${Date.now()}`, areaComunSelectionKey: null, etapaId: '', nombreUnidad: '', tieneLecturaPropia: false, lecturaAnterior: undefined, lecturaActual: undefined, distribucionCosto: 'porcentaje', numeroUnidadesParaDistribucion: undefined })}>Añadir Lectura de Área Común</Button>
                      </div>
                    )}
                    
                    <FormField control={suministroAguaForm.control} name="incluirGaritasEnDistribucion" render={({ field }) => (<FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 mt-3"><div className="space-y-0.5"><FormLabel>Incluir Lecturas de Medidores de Garitas</FormLabel></div><FormControl><Switch checked={field.value} onCheckedChange={field.onChange}/></FormControl></FormItem>)}/>
                    {watchedIncluirGaritas && (
                      <div className="pl-4 border-l-2 ml-2 space-y-3">
                        {garitasFields.map((item, index) => {
                           const currentLecturaGA = watchedLecturasGaritas?.[index];
                           const tieneLecturaPropiaGA = currentLecturaGA?.tieneLecturaPropia;
                           let costoEstimadoGA_Display = 0;
                           let consumoGA = 0;

                           if (tieneLecturaPropiaGA) {
                               const lectAntGA = Number(currentLecturaGA?.lecturaAnterior);
                               const lectActGA = Number(currentLecturaGA?.lecturaActual);
                               if (!isNaN(lectAntGA) && !isNaN(lectActGA) && lectActGA >= lectAntGA && precioM3CalculadoSuministro > 0) {
                                   consumoGA = lectActGA - lectAntGA;
                                   costoEstimadoGA_Display = consumoGA * precioM3CalculadoSuministro;
                               }
                           } else {
                               costoEstimadoGA_Display = costoEstimadoPorUnidadSinLectura;
                           }

                           const distribucionCostoGA = currentLecturaGA?.distribucionCosto;
                           const numUnidadesGA = Number(currentLecturaGA?.numeroUnidadesParaDistribucion);
                           let costoPorUnidadGA = 0;
                           if (distribucionCostoGA === 'numero_unidades' && costoEstimadoGA_Display > 0 && !isNaN(numUnidadesGA) && numUnidadesGA > 0) {
                             costoPorUnidadGA = costoEstimadoGA_Display / numUnidadesGA;
                           }

                          return (
                          <Card key={item.id} className="p-3 bg-muted/30">
                            <div className="flex justify-between items-center mb-2">
                                 <FormField control={suministroAguaForm.control} name={`lecturasGaritas.${index}.garitaSelectionKey`}
                                    render={({ field: garitaSelectField }) => (
                                        <FormItem className="flex-1 mr-2">
                                            <Select onValueChange={garitaSelectField.onChange} value={garitaSelectField.value || ""} disabled={isLoadingEtapas || memoizedDropdownOptionsGaritas.length === 0}>
                                            <FormControl><SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Seleccionar Garita"/></SelectTrigger></FormControl>
                                            <SelectContent>{memoizedDropdownOptionsGaritas.map(opt => <SelectItem key={opt.value} value={opt.value} className="text-xs">{opt.label}</SelectItem>)}</SelectContent>
                                            </Select><FormMessage />
                                        </FormItem>
                                    )}
                                />
                               <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeGarita(index)}><Trash className="h-4 w-4 text-destructive"/></Button>
                            </div>
                             <FormField control={suministroAguaForm.control} name={`lecturasGaritas.${index}.tieneLecturaPropia`} render={({ field }) => (<FormItem className="flex flex-row items-center justify-between rounded-lg border p-2 mb-2 bg-background/50"><Label htmlFor={`ga-lectura-${index}`} className="text-xs">Tiene Lectura Propia?</Label><FormControl><Switch id={`ga-lectura-${index}`} checked={field.value} onCheckedChange={field.onChange}/></FormControl></FormItem>)}/>
                            <div className={cn("grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs", !tieneLecturaPropiaGA && "opacity-60 pointer-events-none")}>
                                <FormField control={suministroAguaForm.control} name={`lecturasGaritas.${index}.lecturaAnterior`} render={({ field: laField }) => (<FormItem><FormLabel className="text-[11px]">Lect. Anterior Garita (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...laField} disabled={!tieneLecturaPropiaGA} onChange={e => laField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-7"/></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={suministroAguaForm.control} name={`lecturasGaritas.${index}.lecturaActual`} render={({ field: lcField }) => (<FormItem><FormLabel className="text-[11px]">Lect. Actual Garita (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...lcField} disabled={!tieneLecturaPropiaGA} onChange={e => lcField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-7"/></FormControl><FormMessage /></FormItem>)} />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs mt-2">
                                <div><Label className="text-[11px]">Consumo Garita (m³)</Label><Input type="text" value={`${tieneLecturaPropiaGA ? consumoGA.toFixed(3) : '0.000'} m³`} readOnly className={cn("h-7 bg-background/50 font-medium", !tieneLecturaPropiaGA && "opacity-60")}/></div>
                                <div><Label className="text-[11px]">Costo Estimado Garita (S/.)</Label><Input type="text" value={`S/. ${costoEstimadoGA_Display.toFixed(2)}`} readOnly className="h-7 bg-background/50 font-bold text-primary"/></div>
                            </div>
                            {!tieneLecturaPropiaGA && <p className="text-[10px] text-blue-600 dark:text-blue-400 mt-1">Costo estimado basado en el remanente del recibo general distribuido equitativamente.</p>}
                            <Separator className="my-2" />
                            <FormField control={suministroAguaForm.control} name={`lecturasGaritas.${index}.distribucionCosto`} render={({ field: distField }) => (<FormItem className="space-y-1"><FormLabel className="text-[11px] font-semibold">Distribuir Costo por:</FormLabel><FormControl><RadioGroup onValueChange={distField.onChange} value={distField.value} className="flex flex-row gap-2"><FormItem className="flex items-center space-x-1"><FormControl><RadioGroupItem value="numero_unidades" /></FormControl><FormLabel className="text-[11px] font-normal">N° Unidades</FormLabel></FormItem><FormItem className="flex items-center space-x-1"><FormControl><RadioGroupItem value="porcentaje" /></FormControl><FormLabel className="text-[11px] font-normal">% Participación</FormLabel></FormItem></RadioGroup></FormControl><FormMessage className="text-[10px]" /></FormItem>)}/>
                            {suministroAguaForm.getValues(`lecturasGaritas.${index}.distribucionCosto`) === 'numero_unidades' && (<><FormField control={suministroAguaForm.control} name={`lecturasGaritas.${index}.numeroUnidadesParaDistribucion`} render={({ field: numUnidadesField }) => (<FormItem className="mt-1"><FormLabel className="text-[11px]">N° Unidades para División</FormLabel><FormControl><Input type="number" step="1" min="0" placeholder="0" {...numUnidadesField} onChange={e => numUnidadesField.onChange(e.target.value === '' ? undefined : parseInt(e.target.value, 10))} className="h-7 text-xs"/></FormControl><FormMessage className="text-[10px]" /></FormItem>)}/><div className="mt-1"><Label className="text-[11px]">S/. por Unidad (Calculado)</Label><Input type="text" value={`S/. ${costoPorUnidadGA.toFixed(2)}`} readOnly className="h-7 text-xs bg-background/50 font-semibold"/></div></>)}
                             <p className="text-[10px] text-muted-foreground mt-1">
                                Define cómo se distribuirá el costo de esta garita (medido o asignado) a los departamentos.
                            </p>
                          </Card>
                        );
                        })}
                        <Button type="button" variant="outline" size="sm" className="text-xs h-7" onClick={() => appendGarita({ id: `ga-${Date.now()}`, garitaSelectionKey: null, etapaId: '', nombreUnidad: '', tieneLecturaPropia: false, lecturaAnterior: undefined, lecturaActual: undefined, distribucionCosto: 'porcentaje', numeroUnidadesParaDistribucion: undefined })}>Añadir Lectura de Garita</Button>
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground mt-4 text-center">
                        El costo de áreas/garitas sin medidor propio se distribuirá entre las unidades finales según la configuración de "Distribuir Costo por".
                        El monto exacto dependerá del costo total no asignado del condominio y las configuraciones de distribución para cada una.
                    </p>
                  </CardContent>
                </Card>
              )}
              {selectedCondominio && (
                <div className="pt-2">
                  <Button 
                    type="button" 
                    onClick={handleTriggerSuministroSave}
                    className="w-full sm:w-auto" 
                    disabled={isSubmittingSuministro || !selectedCondominio || !suministroAguaForm.formState.isValid}
                  >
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

        {suministroDataForDialog && (
            <AlertDialog open={isSuministroConfirmOpen} onOpenChange={setIsSuministroConfirmOpen}>
                <AlertDialogContent className="sm:max-w-lg">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2"><Shield className="h-5 w-5 text-primary"/>Confirmar Guardado de Datos del Recibo de Agua</AlertDialogTitle>
                        <AlertDialogPrimDescription>
                            Por favor, revisa los datos antes de confirmar. Estos valores se usarán para los cálculos de facturación del mes actual para <strong className="text-foreground">{selectedCondominio?.nombre}</strong>.
                        </AlertDialogPrimDescription>
                    </AlertDialogHeader>
                    <div className="max-h-[50vh] overflow-y-auto text-xs space-y-3 pr-2">
                        <p><strong>Suministro Principal:</strong> {suministroDataForDialog.numeroSuministro}</p>
                        <p><strong>Lect. Anterior General:</strong> {suministroDataForDialog.lecturaAnterior?.toFixed(3) ?? 'N/A'} m³</p>
                        <p><strong>Lect. Actual General:</strong> {suministroDataForDialog.lecturaActual?.toFixed(3) ?? 'N/A'} m³</p>
                        <p><strong>Consumo General:</strong> {consumoCalculadoSuministro.toFixed(3)} m³</p>
                        <p><strong>Monto Total Recibo:</strong> S/. {suministroDataForDialog.montoTotalRecibo?.toFixed(2) ?? 'N/A'}</p>
                        <p className="font-semibold text-primary"><strong>Precio por m³ Calculado:</strong> S/. {precioM3CalculadoSuministro.toFixed(3)}</p>
                        
                        {suministroDataForDialog.incluirEtapasEnDistribucion && suministroDataForDialog.lecturasEtapas && suministroDataForDialog.lecturasEtapas.length > 0 && (
                            <div className="mt-2 pt-2 border-t">
                                <p className="font-semibold">Distribución por Etapas:</p>
                                {suministroDataForDialog.lecturasEtapas.map((et, i) => {
                                    const etapaInfo = etapasDisponibles.find(e => e.id === et.etapaId);
                                    const consumo = (et.tieneLecturaPropia && et.lecturaActual && et.lecturaAnterior && et.lecturaActual >= et.lecturaAnterior) ? et.lecturaActual - et.lecturaAnterior : 0;
                                    return (<p key={`confirm-et-${i}`}>- {etapaInfo?.nombre || et.etapaId}: Consumo {consumo.toFixed(3)} m³. Distribuir por {et.distribucionCosto === 'numero_unidades' ? `N° Unidades (${et.numeroUnidadesParaDistribucion || 'N/A'})` : '% Participación'}.</p>);
                                })}
                            </div>
                        )}
                         {suministroDataForDialog.incluirAreasComunesEnDistribucion && suministroDataForDialog.lecturasAreasComunes && suministroDataForDialog.lecturasAreasComunes.length > 0 && (
                            <div className="mt-2 pt-2 border-t">
                                <p className="font-semibold">Distribución por Áreas Comunes:</p>
                                {suministroDataForDialog.lecturasAreasComunes.map((ac, i) => {
                                    const keyParts = ac.areaComunSelectionKey?.split(':');
                                    const nombreAC = keyParts && keyParts.length === 3 ? keyParts[2] : ac.areaComunSelectionKey || "Desconocida";
                                    const consumo = (ac.tieneLecturaPropia && ac.lecturaActual && ac.lecturaAnterior && ac.lecturaActual >= ac.lecturaAnterior) ? ac.lecturaActual - ac.lecturaAnterior : 0;
                                    return (<p key={`confirm-ac-${i}`}>- {nombreAC}: {ac.tieneLecturaPropia ? `Consumo ${consumo.toFixed(3)} m³` : 'Sin lectura propia'}. Distribuir por {ac.distribucionCosto === 'numero_unidades' ? `N° Unidades (${ac.numeroUnidadesParaDistribucion || 'N/A'})` : '% Participación'}.</p>);
                                })}
                            </div>
                        )}
                         {suministroDataForDialog.incluirGaritasEnDistribucion && suministroDataForDialog.lecturasGaritas && suministroDataForDialog.lecturasGaritas.length > 0 && (
                            <div className="mt-2 pt-2 border-t">
                                <p className="font-semibold">Distribución por Garitas:</p>
                                {suministroDataForDialog.lecturasGaritas.map((ga, i) => {
                                    const keyParts = ga.garitaSelectionKey?.split(':');
                                    const nombreGA = keyParts && keyParts.length === 3 ? keyParts[2] : ga.garitaSelectionKey || "Desconocida";
                                    const consumo = (ga.tieneLecturaPropia && ga.lecturaActual && ga.lecturaAnterior && ga.lecturaActual >= ga.lecturaAnterior) ? ga.lecturaActual - ga.lecturaAnterior : 0;
                                    return (<p key={`confirm-ga-${i}`}>- {nombreGA}: {ga.tieneLecturaPropia ? `Consumo ${consumo.toFixed(3)} m³` : 'Sin lectura propia'}. Distribuir por {ga.distribucionCosto === 'numero_unidades' ? `N° Unidades (${ga.numeroUnidadesParaDistribucion || 'N/A'})` : '% Participación'}.</p>);
                                })}
                            </div>
                        )}
                    </div>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => { setIsSuministroConfirmOpen(false); setSuministroDataForDialog(null);}} disabled={isSubmittingSuministro}>Cancelar</AlertDialogCancel>
                        <AlertDialogAction onClick={() => onSubmitSuministroAgua(suministroDataForDialog!)} disabled={isSubmittingSuministro}>
                            {isSubmittingSuministro ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}
                            Confirmar Guardado
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        )}
      </div>
    </ProtectedRouteClient>
  );
}
    
