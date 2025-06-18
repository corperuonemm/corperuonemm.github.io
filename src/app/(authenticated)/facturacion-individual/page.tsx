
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

// Component imports from the new structure
import ModoFacturacionSelector from '@/components/facturacion-individual/page-specific/ModoFacturacionSelector';
import FormularioConceptoGeneral from '@/components/facturacion-individual/page-specific/FormularioConceptoGeneral';
import FormularioSuministroAgua from '@/components/facturacion-individual/page-specific/FormularioSuministroAgua';
import SuministroAguaConfirmDialog from '@/components/facturacion-individual/page-specific/SuministroAguaConfirmDialog';

import HistorialConceptosTable from '@/components/facturacion-individual/HistorialConceptosTable';
import EditConceptoDialog from '@/components/facturacion-individual/EditConceptoDialog';

import { useFacturacionIndividualLogic, type ConceptoHistorialItem, type ConceptoGastoFormValues, conceptoGastoSchema } from '@/hooks/useFacturacionIndividualLogic';
import { Timestamp, doc, setDoc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import type { EtapaConDetallesInfo as HookEtapaInfo, TorreInfo as HookTorreInfo, LecturaDetalladaFirestore as HookLecturaDetalladaFirestore, DocumentoMesDatosReciboAgua as HookDocumentoMesDatosReciboAgua } from '@/hooks/useFacturacionIndividualLogic';

// Renaming imported types to avoid conflict if necessary, though their structure is the same
export type EtapaInfo = HookEtapaInfo;
export type TorreInfo = HookTorreInfo;
export type LecturaDetalladaFirestore = HookLecturaDetalladaFirestore;
export type DocumentoMesDatosReciboAgua = HookDocumentoMesDatosReciboAgua;


export const lecturaDetalladaSchema = z.object({
  id: z.string().optional(),
  etapaId: z.string().optional().nullable(),
  areaComunSelectionKey: z.string().optional().nullable(),
  garitaSelectionKey: z.string().optional().nullable(),
  nombreUnidad: z.string().max(100, "Máx 100 chars.").optional().nullable(),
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
  return true;
});

export const suministroAguaSchema = z.object({
  numeroSuministro: z.string().min(1, "El número de suministro es obligatorio.").max(50, "Máximo 50 caracteres."),
  lecturaAnterior: z.coerce.number({required_error: "Lectura anterior requerida.", invalid_type_error: "Debe ser un número."}).min(0, "La lectura anterior debe ser no negativa.").optional().nullable(),
  lecturaActual: z.coerce.number({required_error: "Lectura actual requerida.", invalid_type_error: "Debe ser un número."}).min(0, "La lectura actual debe ser no negativa.").optional().nullable(),
  montoTotalRecibo: z.coerce.number({required_error: "Monto total del recibo es requerido.", invalid_type_error: "Debe ser un número."}).min(0.01, "El monto debe ser mayor a cero.").positive("El monto debe ser positivo.").optional().nullable(),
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
  message: "La lectura actual del suministro principal no puede ser menor que la anterior.",
  path: ["lecturaActual"],
})
.superRefine((data, ctx) => {
  let isValidOverall = true;
  const validateSection = (
    includeFlag: boolean | undefined, 
    lecturas: z.infer<typeof lecturaDetalladaSchema>[] | undefined, 
    sectionName: string, 
    idField: 'etapaId' | 'areaComunSelectionKey' | 'garitaSelectionKey'
  ) => {
    if (includeFlag && lecturas) {
      lecturas.forEach((lectura, index) => {
        if (!lectura[idField]) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Debe seleccionar una opción para ${sectionName.toLowerCase()} ${index + 1}.`, path: [`lecturas${sectionName}.${index}.${idField}`]});
          isValidOverall = false;
        }
        if (lectura.tieneLecturaPropia) {
          if (lectura.lecturaActual === undefined || lectura.lecturaActual === null || lectura.lecturaActual < 0) {
             ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Lectura actual requerida y >= 0.", path: [`lecturas${sectionName}.${index}.lecturaActual`] });
             isValidOverall = false;
          }
          if (lectura.lecturaAnterior === undefined || lectura.lecturaAnterior === null || lectura.lecturaAnterior < 0) {
             ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Lectura anterior requerida y >= 0.", path: [`lecturas${sectionName}.${index}.lecturaAnterior`] });
             isValidOverall = false;
          }
           if (typeof lectura.lecturaActual === 'number' && typeof lectura.lecturaAnterior === 'number' && lectura.lecturaActual < lectura.lecturaAnterior) {
             ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Lect. actual < Lect. anterior.", path: [`lecturas${sectionName}.${index}.lecturaActual`] });
             isValidOverall = false;
          }
        }
        if (lectura.distribucionCosto === 'numero_unidades' && (lectura.numeroUnidadesParaDistribucion === undefined || lectura.numeroUnidadesParaDistribucion === null || lectura.numeroUnidadesParaDistribucion < 0)) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: "N° de unidades para división debe ser >= 0.", path: [`lecturas${sectionName}.${index}.numeroUnidadesParaDistribucion`] });
            isValidOverall = false;
        }
      });
    }
  };
  validateSection(data.incluirEtapasEnDistribucion, data.lecturasEtapas, "Etapas", "etapaId");
  validateSection(data.incluirAreasComunesEnDistribucion, data.lecturasAreasComunes, "AreasComunes", "areaComunSelectionKey");
  validateSection(data.incluirGaritasEnDistribucion, data.lecturasGaritas, "Garitas", "garitaSelectionKey");
  return isValidOverall;
});

export type SuministroAguaFormValues = z.infer<typeof suministroAguaSchema>;

export default function FacturacionIndividualPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();
  const [formKey, setFormKey] = useState(Date.now());
  const [modoFacturacion, setModoFacturacion] = useState<'general' | 'agua'>('general');
  const [isSubmittingSuministro, setIsSubmittingSuministro] = useState(false);
  const [isSuministroConfirmOpen, setIsSuministroConfirmOpen] = useState(false);
  const [suministroDataForDialog, setSuministroDataForDialog] = useState<SuministroAguaFormValues | null>(null);

  const logic = useFacturacionIndividualLogic(setFormKey);

  const suministroAguaDefaultValues: SuministroAguaFormValues = {
    numeroSuministro: "", lecturaAnterior: undefined, lecturaActual: undefined, montoTotalRecibo: undefined,
    incluirEtapasEnDistribucion: false, lecturasEtapas: [],
    incluirAreasComunesEnDistribucion: false, lecturasAreasComunes: [],
    incluirGaritasEnDistribucion: false, lecturasGaritas: [],
  };

  const suministroAguaForm = useForm<SuministroAguaFormValues>({
    resolver: zodResolver(suministroAguaSchema),
    defaultValues: suministroAguaDefaultValues, mode: "onChange",
  });

  const { fields: etapasLecturasFields, append: appendEtapaLectura, remove: removeEtapaLectura } = useFieldArray({ control: suministroAguaForm.control, name: "lecturasEtapas" });
  const { fields: areasComunesFields, append: appendAreaComun, remove: removeAreaComun } = useFieldArray({ control: suministroAguaForm.control, name: "lecturasAreasComunes" });
  const { fields: garitasFields, append: appendGarita, remove: removeGarita } = useFieldArray({ control: suministroAguaForm.control, name: "lecturasGaritas" });

  const watchedLecturaAnteriorSuministro = suministroAguaForm.watch("lecturaAnterior");
  const watchedLecturaActualSuministro = suministroAguaForm.watch("lecturaActual");
  const watchedMontoTotalRecibo = suministroAguaForm.watch("montoTotalRecibo");

  const consumoCalculadoSuministro = useMemo(() => {
    const la = Number(watchedLecturaAnteriorSuministro); const lc = Number(watchedLecturaActualSuministro);
    return (!isNaN(la) && !isNaN(lc) && lc >= la) ? parseFloat((lc - la).toFixed(3)) : 0;
  }, [watchedLecturaAnteriorSuministro, watchedLecturaActualSuministro]);

  const precioM3CalculadoSuministro = useMemo(() => {
    const monto = Number(watchedMontoTotalRecibo);
    return (!isNaN(monto) && monto > 0 && consumoCalculadoSuministro > 0) ? parseFloat((monto / consumoCalculadoSuministro).toFixed(3)) : 0;
  }, [watchedMontoTotalRecibo, consumoCalculadoSuministro]);

  const memoizedDropdownOptionsEtapas = useMemo(() => (logic.etapasDisponibles || []).map(etapa => ({ value: etapa.id, label: `${etapa.nombre}` })), [logic.etapasDisponibles]);
  const memoizedDropdownOptionsAreasComunes = useMemo(() => (logic.etapasDisponibles || []).flatMap(etapa => etapa.nombreAreaComun ? [{ value: `areaComun:${etapa.id}:${etapa.nombreAreaComun}`, label: `${etapa.nombreAreaComun} (Etapa: ${etapa.nombre.replace(/^Etapa\s+/i, '')})` }] : []), [logic.etapasDisponibles]);
  const memoizedDropdownOptionsGaritas = useMemo(() => (logic.etapasDisponibles || []).flatMap(etapa => etapa.nombreGarita ? [{ value: `garita:${etapa.id}:${etapa.nombreGarita}`, label: `${etapa.nombreGarita} (Etapa: ${etapa.nombre.replace(/^Etapa\s+/i, '')})` }] : []), [logic.etapasDisponibles]);

  const montoTotalReciboSuministro = Number(suministroAguaForm.watch("montoTotalRecibo")) || 0;
  const watchedLecturasEtapas = suministroAguaForm.watch("lecturasEtapas");
  const watchedLecturasAreasComunes = suministroAguaForm.watch("lecturasAreasComunes");
  const watchedLecturasGaritas = suministroAguaForm.watch("lecturasGaritas");

  const totalCostoEstimadoEtapasConLectura = useMemo(() => {
    if (!suministroAguaForm.getValues("incluirEtapasEnDistribucion") || !watchedLecturasEtapas) return 0;
    return watchedLecturasEtapas.reduce((sum, etapa) => {
      if (etapa.tieneLecturaPropia) {
        const la = Number(etapa.lecturaAnterior); const lc = Number(etapa.lecturaActual);
        if (!isNaN(la) && !isNaN(lc) && lc >= la && precioM3CalculadoSuministro > 0) {
          return sum + ((lc - la) * precioM3CalculadoSuministro);
        }
      } return sum;
    }, 0);
  }, [suministroAguaForm, watchedLecturasEtapas, precioM3CalculadoSuministro]);

  const totalCostoEstimadoAreasComunesConLectura = useMemo(() => {
    if (!suministroAguaForm.getValues("incluirAreasComunesEnDistribucion") || !watchedLecturasAreasComunes) return 0;
    return watchedLecturasAreasComunes.reduce((sum, ac) => {
      if (ac.tieneLecturaPropia) {
        const la = Number(ac.lecturaAnterior); const lc = Number(ac.lecturaActual);
        if (!isNaN(la) && !isNaN(lc) && lc >= la && precioM3CalculadoSuministro > 0) {
          return sum + ((lc - la) * precioM3CalculadoSuministro);
        }
      } return sum;
    }, 0);
  }, [suministroAguaForm, watchedLecturasAreasComunes, precioM3CalculadoSuministro]);

  const totalCostoEstimadoGaritasConLectura = useMemo(() => {
    if (!suministroAguaForm.getValues("incluirGaritasEnDistribucion") || !watchedLecturasGaritas) return 0;
    return watchedLecturasGaritas.reduce((sum, ga) => {
      if (ga.tieneLecturaPropia) {
        const la = Number(ga.lecturaAnterior); const lc = Number(ga.lecturaActual);
        if (!isNaN(la) && !isNaN(lc) && lc >= la && precioM3CalculadoSuministro > 0) {
          return sum + ((lc - la) * precioM3CalculadoSuministro);
        }
      } return sum;
    }, 0);
  }, [suministroAguaForm, watchedLecturasGaritas, precioM3CalculadoSuministro]);

  const montoRestanteParaDistribucionEquitativa = useMemo(() => Math.max(0, montoTotalReciboSuministro - totalCostoEstimadoEtapasConLectura - totalCostoEstimadoAreasComunesConLectura - totalCostoEstimadoGaritasConLectura), [montoTotalReciboSuministro, totalCostoEstimadoEtapasConLectura, totalCostoEstimadoAreasComunesConLectura, totalCostoEstimadoGaritasConLectura]);

  const totalUnidadesSinLecturaParaDistribuirResto = useMemo(() => {
    let count = 0;
    if (suministroAguaForm.getValues("incluirAreasComunesEnDistribucion") && watchedLecturasAreasComunes) count += watchedLecturasAreasComunes.filter(ac => !ac.tieneLecturaPropia).length;
    if (suministroAguaForm.getValues("incluirGaritasEnDistribucion") && watchedLecturasGaritas) count += watchedLecturasGaritas.filter(g => !g.tieneLecturaPropia).length;
    return count;
  }, [suministroAguaForm, watchedLecturasAreasComunes, watchedLecturasGaritas]);

  const costoEstimadoPorUnidadSinLectura = useMemo(() => (totalUnidadesSinLecturaParaDistribuirResto > 0 && montoRestanteParaDistribucionEquitativa >= 0) ? montoRestanteParaDistribucionEquitativa / totalUnidadesSinLecturaParaDistribuirResto : 0, [montoRestanteParaDistribucionEquitativa, totalUnidadesSinLecturaParaDistribuirResto]);

  const onSubmitSuministroAgua = async (data: SuministroAguaFormValues) => {
    if (!selectedCondominio?.id) { toast({ title: "Error", description: "No hay condominio seleccionado.", variant: "destructive" }); return; }
    setIsSubmittingSuministro(true);
    const mapLecturasToFirestore = (
      lecturas: SuministroAguaFormValues['lecturasEtapas'] | SuministroAguaFormValues['lecturasAreasComunes'] | SuministroAguaFormValues['lecturasGaritas'],
      defaultTipoUnidad: LecturaDetalladaFirestore['tipoUnidad'],
      selectionKeyField: 'areaComunSelectionKey' | 'garitaSelectionKey' | null
    ): LecturaDetalladaFirestore[] => (lecturas || []).map(lectura => {
      let consumoUnidad: number | null = null; let costoDirectoUnidad: number | null = null;
      if (lectura.tieneLecturaPropia && lectura.lecturaActual !== undefined && lectura.lecturaActual !== null && lectura.lecturaAnterior !== undefined && lectura.lecturaAnterior !== null && !isNaN(Number(lectura.lecturaActual)) && !isNaN(Number(lectura.lecturaAnterior))) {
        const la = Number(lectura.lecturaAnterior); const lc = Number(lectura.lecturaActual);
        if (lc >= la) { consumoUnidad = lc - la; if (precioM3CalculadoSuministro > 0) costoDirectoUnidad = consumoUnidad * precioM3CalculadoSuministro; }
      }
      let finalEtapaId: string | null = null; let finalNombreUnidad: string | null = null; let finalEtapaNombre: string | null = null;
      const selectionKeyValue = selectionKeyField ? lectura[selectionKeyField] : null;
      if (selectionKeyValue) {
        const parts = selectionKeyValue.split(':');
        if (parts.length === 3) { finalEtapaId = parts[1]; finalNombreUnidad = parts[2]; const etapaOriginal = logic.etapasDisponibles.find(e => e.id === finalEtapaId); finalEtapaNombre = etapaOriginal?.nombre || null; }
        else { finalNombreUnidad = lectura.nombreUnidad || null; }
      } else if (defaultTipoUnidad === 'etapa_medidor_general' && lectura.etapaId) {
        finalEtapaId = lectura.etapaId; const etapaOriginal = logic.etapasDisponibles.find(e => e.id === lectura.etapaId); finalNombreUnidad = etapaOriginal?.nombre || lectura.nombreUnidad || null; finalEtapaNombre = etapaOriginal?.nombre || null;
      } else { finalEtapaId = lectura.etapaId || null; finalNombreUnidad = lectura.nombreUnidad || null; }
      return {
        etapaId: finalEtapaId, etapaNombre: finalEtapaNombre, tipoUnidad: defaultTipoUnidad, nombreUnidad: finalNombreUnidad,
        tieneLecturaPropia: !!lectura.tieneLecturaPropia,
        lecturaAnterior: (lectura.tieneLecturaPropia && typeof lectura.lecturaAnterior === 'number') ? lectura.lecturaAnterior : null,
        lecturaActual: (lectura.tieneLecturaPropia && typeof lectura.lecturaActual === 'number') ? lectura.lecturaActual : null,
        consumoCalculado: (lectura.tieneLecturaPropia && typeof consumoUnidad === 'number') ? consumoUnidad : null,
        costoDirectoCalculado: (lectura.tieneLecturaPropia && typeof costoDirectoUnidad === 'number') ? costoDirectoUnidad : null,
        distribucionCosto: defaultTipoUnidad === 'etapa_medidor_general' ? null : (lectura.distribucionCosto || 'porcentaje'),
        numeroUnidadesParaDistribucion: defaultTipoUnidad === 'etapa_medidor_general' ? null : ((lectura.distribucionCosto === 'numero_unidades' && typeof lectura.numeroUnidadesParaDistribucion === 'number') ? lectura.numeroUnidadesParaDistribucion : null),
      };
    });
    try {
      const today = new Date(); const year = today.getFullYear(); const month = (today.getMonth() + 1).toString().padStart(2, '0');
      const currentYearMonth = `${year}-${month}`; const docPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}`;
      const dataToSave: DocumentoMesDatosReciboAgua = {
        numeroSuministroPrincipal: data.numeroSuministro, fechaReciboAgua: Timestamp.now(),
        lecturaMedidorGeneralAnterior: data.lecturaAnterior, lecturaMedidorGeneralActual: data.lecturaActual,
        consumoMedidorGeneral: consumoCalculadoSuministro, montoTotalReciboAgua: data.montoTotalRecibo,
        precioAguaM3Calculado: precioM3CalculadoSuministro, datosReciboAguaUpdatedAt: Timestamp.now(),
        incluirEtapasEnDistribucion: data.incluirEtapasEnDistribucion, lecturasEtapas: data.incluirEtapasEnDistribucion ? mapLecturasToFirestore(data.lecturasEtapas, 'etapa_medidor_general', null) : [],
        incluirAreasComunesEnDistribucion: data.incluirAreasComunesEnDistribucion, lecturasAreasComunes: data.incluirAreasComunesEnDistribucion ? mapLecturasToFirestore(data.lecturasAreasComunes, 'area_comun_medidor', 'areaComunSelectionKey') : [],
        incluirGaritasEnDistribucion: data.incluirGaritasEnDistribucion, lecturasGaritas: data.incluirGaritasEnDistribucion ? mapLecturasToFirestore(data.lecturasGaritas, 'garita_medidor', 'garitaSelectionKey') : [],
      };
      await setDoc(doc(db, docPath), dataToSave, { merge: true });
      toast({ title: "Datos del Recibo de Agua Guardados", description: `Precio calculado: S/. ${precioM3CalculadoSuministro.toFixed(3)} por m³.` });
      suministroAguaForm.reset(suministroAguaDefaultValues); setFormKey(Date.now());
      setIsSuministroConfirmOpen(false); setSuministroDataForDialog(null);
    } catch (error: any) { console.error("Error guardando datos del recibo de agua:", error); toast({ title: "Error al Guardar", description: error.message || "No se pudo guardar la información del recibo de agua.", variant: "destructive" });
    } finally { setIsSubmittingSuministro(false); }
  };

  const handleTriggerSuministroSave = () => {
    suministroAguaForm.trigger().then(isValid => {
      if (isValid) { setSuministroDataForDialog(suministroAguaForm.getValues()); setIsSuministroConfirmOpen(true); }
      else { toast({ title: "Formulario Inválido", description: "Por favor, revisa los campos marcados con errores.", variant: "destructive" }); suministroAguaForm.handleSubmit(() => {}, (errors) => { console.log("Errores validación suministro:", errors); })(); }
    });
  };

  const { methodsCreate, methodsEdit, historialConceptos, isLoadingConceptos, etapasDisponibles, torresDisponibles, isLoadingEtapas, isLoadingTorres, isDeleteDialogOpen, setIsDeleteDialogOpen, conceptoAEliminar, deleteConfirmInput, setDeleteConfirmInput, isDeleting, isEditDialogOpen, setIsEditDialogOpen, conceptoToEdit, billingDayConfig, isLoadingBillingDayConfig, proximaFechaEmisionEstimada, onSubmitConcepto, onSubmitEditConcepto, handleEditConcepto, handleOpenDeleteDialog, confirmDeleteConcepto, fetchEtapasForDialog, fetchTorresForDialog } = logic;
  const watchedConceptoGeneral = methodsCreate.watch("conceptoGeneral"); const watchedTipoConcepto = methodsCreate.watch("tipoConcepto"); const watchedTipoPersonalizado = methodsCreate.watch("tipoConceptoPersonalizado"); const watchedNumeroSuministroCreate = methodsCreate.watch("numeroSuministro"); const watchedAplicableA = methodsCreate.watch("aplicableA"); const watchedEtapaId = methodsCreate.watch("etapaSeleccionadaId"); const watchedTorreId = methodsCreate.watch("torreSeleccionadaId"); const watchedMontoGasto = methodsCreate.watch("montoGasto"); const watchedFrecuencia = methodsCreate.watch("frecuencia"); const watchedTipoCalculoMonto = methodsCreate.watch("tipoCalculoMonto"); const watchedNumeroDeptosDivision = methodsCreate.watch("numeroDepartamentosParaDivision");
  const isNombreTipoSectionValid = !!(watchedConceptoGeneral && watchedConceptoGeneral.trim().length >= 3 && watchedTipoConcepto) && (watchedTipoConcepto !== 'otros' || (!!watchedTipoPersonalizado && watchedTipoPersonalizado.trim().length > 0)) && (watchedTipoConcepto !== 'suministro' || (!!watchedNumeroSuministroCreate && watchedNumeroSuministroCreate.trim().length > 0));
  const enableAlcanceSection = isNombreTipoSectionValid;
  const isAlcanceSelectionValid = (watchedAplicableA === 'condominio') || (watchedAplicableA === 'etapa' && !!watchedEtapaId) || (watchedAplicableA === 'torre' && !!watchedEtapaId && !!watchedTorreId);
  const enableMontoSection = enableAlcanceSection && isAlcanceSelectionValid;
  const isMontoGastoValid = typeof watchedMontoGasto === 'number' && !isNaN(watchedMontoGasto) && watchedMontoGasto >= 0;
  const isNumeroDeptosValid = watchedTipoCalculoMonto !== 'division' || (watchedTipoCalculoMonto === 'division' && (watchedNumeroDeptosDivision === undefined || watchedNumeroDeptosDivision === null || (typeof watchedNumeroDeptosDivision === 'number' && watchedNumeroDeptosDivision >= 0 && Number.isInteger(watchedNumeroDeptosDivision))));
  const enableFrecuenciaSection = enableMontoSection && isMontoGastoValid && isNumeroDeptosValid;
  const isSubmitEnabled = enableFrecuenciaSection && !!watchedFrecuencia && methodsCreate.formState.isValid;

  if (isLoadingCondominio) return (<div className="flex flex-col items-center justify-center h-64"><Loader2 className="h-12 w-12 animate-spin text-primary mb-4" /><p className="text-muted-foreground">Cargando...</p></div>);

  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor', 'administrador']}>
      <div className="flex flex-col gap-5 items-center">
        <div className="bg-secondary p-3 rounded-2xl shadow-md w-full max-w-5xl"><div className="flex items-center gap-2"><FileText className="h-6 w-6 text-primary" /><h1 className="text-xl font-bold text-foreground">Facturación Individual y Conceptos de Gasto</h1></div></div>
        <ModoFacturacionSelector modoFacturacion={modoFacturacion} setModoFacturacion={setModoFacturacion} />
        {modoFacturacion === 'general' && (
          <FormularioConceptoGeneral
            selectedCondominio={selectedCondominio} role={role} formKey={formKey} methodsCreate={methodsCreate}
            etapasDisponibles={etapasDisponibles} torresDisponibles={torresDisponibles}
            isLoadingEtapas={isLoadingEtapas} isLoadingTorres={isLoadingTorres}
            proximaFechaEmisionEstimada={proximaFechaEmisionEstimada} isLoadingBillingDayConfig={isLoadingBillingDayConfig}
            onSubmitConcepto={onSubmitConcepto}
            isNombreTipoSectionValid={isNombreTipoSectionValid} enableAlcanceSection={enableAlcanceSection}
            isAlcanceSelectionValid={isAlcanceSelectionValid} enableMontoSection={enableMontoSection}
            isMontoGastoValid={isMontoGastoValid} isNumeroDeptosValid={isNumeroDeptosValid}
            enableFrecuenciaSection={enableFrecuenciaSection} isSubmitEnabled={isSubmitEnabled}
          />
        )}
        {modoFacturacion === 'agua' && (
          <FormularioSuministroAgua
            selectedCondominio={selectedCondominio} suministroAguaForm={suministroAguaForm}
            etapasLecturasFields={etapasLecturasFields} appendEtapaLectura={appendEtapaLectura} removeEtapaLectura={removeEtapaLectura}
            memoizedDropdownOptionsEtapas={memoizedDropdownOptionsEtapas} isLoadingEtapas={isLoadingEtapas}
            areasComunesFields={areasComunesFields} appendAreaComun={appendAreaComun} removeAreaComun={removeAreaComun}
            memoizedDropdownOptionsAreasComunes={memoizedDropdownOptionsAreasComunes}
            garitasFields={garitasFields} appendGarita={appendGarita} removeGarita={removeGarita}
            memoizedDropdownOptionsGaritas={memoizedDropdownOptionsGaritas}
            consumoCalculadoSuministro={consumoCalculadoSuministro} precioM3CalculadoSuministro={precioM3CalculadoSuministro}
            costoEstimadoPorUnidadSinLectura={costoEstimadoPorUnidadSinLectura}
            handleTriggerSuministroSave={handleTriggerSuministroSave} isSubmittingSuministro={isSubmittingSuministro}
          />
        )}
        {selectedCondominio && (<HistorialConceptosTable conceptos={historialConceptos} condominioNombre={selectedCondominio?.nombre} isLoadingConceptos={isLoadingConceptos} onEdit={handleEditConcepto} onDelete={handleOpenDeleteDialog} />)}
        {conceptoToEdit && selectedCondominio && (<EditConceptoDialog isOpen={isEditDialogOpen} onOpenChange={setIsEditDialogOpen} editForm={methodsEdit} onSubmitEdit={onSubmitEditConcepto} conceptoToEdit={conceptoToEdit} etapasDisponibles={etapasDisponibles} torresDisponibles={torresDisponibles} isLoadingEtapas={isLoadingEtapas} isLoadingTorres={isLoadingTorres} condominioNombre={selectedCondominio.nombre} fetchEtapasParaDialog={fetchEtapasForDialog} fetchTorresParaDialog={fetchTorresForDialog} proximaFechaEmisionEstimada={proximaFechaEmisionEstimada} isLoadingBillingDayConfig={isLoadingBillingDayConfig} />)}
        <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
          <AlertDialogContent><AlertDialogHeader><AlertDialogTitle className="flex items-center gap-2"><ShieldAlert className="h-6 w-6 text-destructive" />¿Confirmar Eliminación de Concepto?</AlertDialogTitle><AlertDialogPrimDescription asChild><div className="text-justify space-y-2"><div>Estás a punto de eliminar el concepto <strong className="text-foreground">{conceptoAEliminar?.nombre}</strong>. Esta acción <strong className="text-destructive">no se puede deshacer</strong>.</div><div>Para confirmar, escribe <strong className="text-foreground">eliminar</strong> abajo.</div></div></AlertDialogPrimDescription></AlertDialogHeader><div className="py-2"><Label htmlFor="delete-confirm-input" className="sr-only">Confirmar</Label><Input id="delete-confirm-input" placeholder='Escribe "eliminar"' value={deleteConfirmInput} onChange={(e) => setDeleteConfirmInput(e.target.value)} disabled={isDeleting} className="border-destructive focus:ring-destructive/50" /></div><AlertDialogFooter><AlertDialogCancel onClick={() => setIsDeleteDialogOpen(false)} disabled={isDeleting}>Cancelar</AlertDialogCancel><AlertDialogAction onClick={confirmDeleteConcepto} disabled={deleteConfirmInput.toLowerCase() !== "eliminar" || isDeleting} className={buttonVariants({ variant: "destructive" })}>{isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <TrashIcon className="mr-2 h-4 w-4" />}Eliminar Concepto</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
        </AlertDialog>
        {suministroDataForDialog && (<SuministroAguaConfirmDialog isOpen={isSuministroConfirmOpen} onOpenChange={setIsSuministroConfirmOpen} selectedCondominioNombre={selectedCondominio?.nombre} suministroDataForDialog={suministroDataForDialog} consumoCalculadoSuministro={consumoCalculadoSuministro} precioM3CalculadoSuministro={precioM3CalculadoSuministro} etapasDisponibles={etapasDisponibles} onSubmitSuministroAgua={onSubmitSuministroAgua} isSubmittingSuministro={isSubmittingSuministro}/>)}
      </div>
    </ProtectedRouteClient>
  );
}
