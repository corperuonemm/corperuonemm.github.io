
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { FileText, AlertTriangle, Building, Loader2, PlusCircle, Edit, Trash2 as TrashIcon, ShieldAlert, Droplets, Settings2, Calculator, TrendingUp, Hash, Save, Shield, Users, Layers, Aperture, Flame, Dumbbell, PersonStanding, CalendarDays, History, Edit3, Info, ListChecks, CheckSquare, Square, Activity, Repeat, Trash2, CalendarClock, Divide, FileDown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormProvider, useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { Badge } from "@/components/ui/badge";
import { cn } from '@/lib/utils';
import * as XLSX from 'xlsx';

// Component imports
import ModoFacturacionSelector from '@/components/facturacion-individual/page-specific/ModoFacturacionSelector';
import FormularioConceptoGeneral from '@/components/facturacion-individual/page-specific/FormularioConceptoGeneral';
import FormularioSuministroAgua from '@/components/facturacion-individual/page-specific/FormularioSuministroAgua';
import SuministroAguaConfirmDialog from '@/components/facturacion-individual/page-specific/SuministroAguaConfirmDialog';
import EditSuministroAguaDialog from '@/components/facturacion-individual/page-specific/EditSuministroAguaDialog';
import HistorialConceptosTable from '@/components/facturacion-individual/HistorialConceptosTable';
import EditConceptoDialog from '@/components/facturacion-individual/EditConceptoDialog';

import { useFacturacionIndividualLogic, type ConceptoHistorialItem as ConceptoHistorialItemFromHook } from '@/hooks/useFacturacionIndividualLogic';
import { Timestamp, doc, setDoc, getDoc, collection, query, deleteDoc, getDocs, orderBy as fsOrderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import type { EtapaData as FirestoreEtapaData } from '@/app/(authenticated)/condominio/[nombre]/etapas/page';
import type { TorreData as FirestoreTorreData } from '@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page';
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import { format, parseISO, isValid } from 'date-fns';

export interface EtapaConDetallesInfo {
  id: string;
  nombre: string;
  nombreGarita?: string | null;
  nombreAreaComun?: string | null;
}
export interface TorreInfo { id: string; nombre: string; }

export interface LecturaDetalladaFirestore {
  id?: string;
  etapaId?: string | null;
  etapaNombre?: string | null;
  areaComunSelectionKey?: string | null;
  garitaSelectionKey?: string | null;
  tipoUnidad: 'etapa_medidor_general' | 'area_comun_medidor' | 'garita_medidor';
  nombreUnidad: string | null;
  tieneLecturaPropia?: boolean | null;
  lecturaAnterior?: number | null;
  fechaLecturaAnterior?: Timestamp | null;
  lecturaActual?: number | null;
  fechaLecturaActual?: Timestamp | null;
  consumoCalculado?: number | null;
  costoDirectoCalculado?: number | null;
  distribucionCosto?: 'numero_unidades' | 'porcentaje' | null;
  numeroUnidadesParaDistribucion?: number | null;
}
export interface SuministroAguaDataFirestore {
  numeroSuministroPrincipal?: string | null;
  consumoMedidorGeneral?: number | null;
  montoTotalReciboAgua?: number | null;
  precioAguaM3Calculado?: number | null;
  datosReciboAguaUpdatedAt?: Timestamp | null;
  lecturasEtapas?: LecturaDetalladaFirestore[];
  lecturasAreasComunes?: LecturaDetalladaFirestore[];
  lecturasGaritas?: LecturaDetalladaFirestore[];
  estadoSuministro?: 'Pendiente' | 'Activo' | 'Emitido';
  saldoAFavor?: number | null;
}

export const lecturaDetalladaSuministroItemSchema = z.object({
  id: z.string().optional(),
  tipoUnidad: z.enum(["area_comun", "garita"], { required_error: "Selecciona el tipo de unidad." }),
  unidadId: z.string({ required_error: "Selecciona la unidad específica."}).min(1, "Selecciona la unidad."),
  nombreUnidadDisplay: z.string().optional(),
  consumoM3: z.coerce.number({ invalid_type_error: "Debe ser un número."}).min(0, "Consumo debe ser >= 0.").optional().nullable(),
  monto: z.coerce.number({ invalid_type_error: "Debe ser un número."}).optional().nullable(),
});
export type LecturaDetalladaSuministroItem = z.infer<typeof lecturaDetalladaSuministroItemSchema>;

export const suministroSeleccionadoParaConceptoSchema = z.object({
  id: z.string(),
  numeroSuministro: z.string({required_error: "Debe seleccionar un número de suministro."}).min(1, "Debe seleccionar un número de suministro."),
  precioAguaM3CalculadoDelSuministro: z.number().optional().nullable(),
  lecturasDetalladasParaEsteConcepto: z.array(lecturaDetalladaSuministroItemSchema).optional(),
});
export type SuministroSeleccionadoParaConcepto = z.infer<typeof suministroSeleccionadoParaConceptoSchema>;

export const conceptoGastoSchema = z.object({
  conceptoGeneral: z.string().min(3, "El concepto debe tener al menos 3 caracteres.").max(100, "Máximo 100 caracteres."),
  tipoConcepto: z.enum(["suministro_energia", "suministro_agua", "cuota", "otros"], {
    required_error: "Debes seleccionar un tipo de concepto.",
  }).optional(),
  numeroSuministro: z.string().max(50, "Máximo 50 caracteres.").optional().or(z.literal('')),
  suministrosParaConcepto: z.array(suministroSeleccionadoParaConceptoSchema).optional(),
  
  suministroAguaTieneMontoFijo: z.enum(['si', 'no'], { required_error: "Debes especificar si se agregará un monto fijo para Suministro de Agua." }).optional(),
  suministroAguaMontoFijo: z.coerce.number().optional(),

  tipoConceptoPersonalizado: z.string().max(50, "El tipo personalizado no debe exceder los 50 caracteres.").optional().or(z.literal('')),

  tipoCalculoMonto: z.enum(["division", "porcentaje", "porcentaje_proporcional"], {
    required_error: "Debes seleccionar el tipo de cálculo para el monto.",
  }).optional(),
  nivelParticipacion: z.enum(["condominio", "etapa", "torre"]).optional(),
  sumaParticipacionesScope: z.number().optional().nullable(),

  montoGasto: z.coerce.number().min(0, { message: "El monto del gasto debe ser cero o un número positivo." }).optional(),
  numeroDepartamentosParaDivision: z.coerce.number().int().min(0, "El número de departamentos no puede ser negativo.").optional(),

  aplicableA: z.enum(["condominio", "etapa", "torre"], {
    required_error: "Debes seleccionar a quién aplica el concepto.",
  }).optional(),
  etapasMultiplesIds: z.array(z.string()).optional(),
  etapaUnicaFiltroTorresId: z.string().optional(),
  torresMultiplesIds: z.array(z.string()).optional(),

  frecuencia: z.enum(["eliminar_al_facturar", "renovar_mensual", "fraccionado"], {
    required_error: "Debes seleccionar la frecuencia.",
  }).optional(),
  numeroMesesFraccionamiento: z.coerce.number().int().min(1).max(24).optional(),
}).refine(data => {
  if (data.tipoConcepto === 'otros' && (!data.tipoConceptoPersonalizado || data.tipoConceptoPersonalizado.trim() === "")) {
    return false;
  }
  return true;
}, { message: "Si seleccionas 'Otros', debes especificar el tipo de concepto personalizado.", path: ["tipoConceptoPersonalizado"] })
.refine(data => {
  if (data.tipoConcepto === 'suministro_energia' && (!data.numeroSuministro || data.numeroSuministro.trim() === "")) {
    return false;
  }
  return true;
}, { message: "Si el tipo es 'Suministro Energía', debes ingresar el Número de Suministro.", path: ["numeroSuministro"] })
.refine(data => {
  if (data.aplicableA === 'etapa' && (!data.etapasMultiplesIds || data.etapasMultiplesIds.length === 0)) {
    return false;
  }
  return true;
}, { message: "Debes seleccionar al menos una etapa si aplicas a 'Etapa(s) Específica(s)'.", path: ["etapasMultiplesIds"] })
.refine(data => {
  if (data.aplicableA === 'torre' && !data.etapaUnicaFiltroTorresId) {
    return false;
  }
  return true;
}, { message: "Debes seleccionar una etapa padre para aplicar a torres.", path: ["etapaUnicaFiltroTorresId"] })
.refine(data => {
  if (data.aplicableA === 'torre' && (!data.torresMultiplesIds || data.torresMultiplesIds.length === 0)) {
    return false;
  }
  return true;
}, { message: "Debes seleccionar al menos una torre si aplicas a 'Torre(s) Específica(s)'.", path: ["torresMultiplesIds"] })
.refine(data => {
  if (data.frecuencia === 'fraccionado' && (data.numeroMesesFraccionamiento === undefined || data.numeroMesesFraccionamiento === null || data.numeroMesesFraccionamiento < 1)) {
    return false;
  }
  return true;
}, { message: "Debes seleccionar el número de meses para el fraccionamiento.", path: ["numeroMesesFraccionamiento"] })
.superRefine((data, ctx) => {
  if ((data.tipoCalculoMonto === 'porcentaje' || data.tipoCalculoMonto === 'porcentaje_proporcional') && !data.nivelParticipacion) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Debes seleccionar el nivel de participación.", path: ["nivelParticipacion"] });
  }

  if (data.tipoConcepto === 'suministro_agua') {
    if (data.suministroAguaTieneMontoFijo === undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Debes especificar si se agregará un monto fijo para Suministro de Agua.", path: ["suministroAguaTieneMontoFijo"] });
      return;
    }
  } else if (data.tipoConcepto !== 'suministro_energia' && data.tipoConcepto !== 'suministro_agua') {
    if (data.montoGasto === undefined || data.montoGasto === null || data.montoGasto < 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "El monto total del gasto debe ser cero o un número positivo.", path: ["montoGasto"] });
    }
  } else if (data.tipoConcepto === 'suministro_energia') {
    if (data.montoGasto === undefined || data.montoGasto === null || data.montoGasto < 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "El monto total del gasto de energía debe ser cero o un número positivo.", path: ["montoGasto"] });
    }
  }

  if (data.tipoCalculoMonto === 'division') {
    if (data.numeroDepartamentosParaDivision !== undefined && data.numeroDepartamentosParaDivision !== null &&
        (typeof data.numeroDepartamentosParaDivision !== 'number' || !Number.isInteger(data.numeroDepartamentosParaDivision) || data.numeroDepartamentosParaDivision < 0)) {
       ctx.addIssue({ code: z.ZodIssueCode.custom, message: "El número de departamentos debe ser un entero no negativo (0 o más).", path: ["numeroDepartamentosParaDivision"] });
    }
  }
});

export type ConceptoGastoFormValues = z.infer<typeof conceptoGastoSchema>;
export interface SuministroActivo {
  numeroSuministro: string;
  precioAguaM3CalculadoDelSuministro?: number | null;
  lecturasAreasComunes?: LecturaDetalladaFirestore[];
  lecturasGaritas?: LecturaDetalladaFirestore[];
}
export interface ConceptoHistorialItem extends Omit<ConceptoHistorialItemFromHook, 'montoGasto' | 'etapaSeleccionadaId' | 'torreSeleccionadaId' | 'nombreEtapaAplicable' | 'nombreTorreAplicable' | 'numeroSuministro' | 'lecturasDetalladasSuministro'> {
  montoGasto: number | null;
  montoPorDepartamentoFraccionado?: number | null;
  numeroSuministro?: string | null;
  suministrosParaConcepto?: SuministroSeleccionadoParaConcepto[];
  etapasSeleccionadasIds?: string[] | null;
  nombresEtapasAplicables?: string[] | null;
  etapaUnicaFiltroTorresId?: string | null;
  nombreEtapaUnicaFiltroTorres?: string | null;
  torresSeleccionadasIds?: string[] | null;
  nombresTorresAplicables?: string[] | null;
  nivelParticipacion?: 'condominio' | 'etapa' | 'torre';
  sumaParticipacionesScope?: number | null;
}

export const suministroAguaSchema = z.object({
  numeroSuministro: z.string().min(1, "El número de suministro es obligatorio.").max(50, "Máximo 50 caracteres."),
  consumoMedidorGeneral: z.coerce.number({
    required_error: "El consumo total es obligatorio.",
    invalid_type_error: "El consumo debe ser un número.",
  }).min(0.001, "El consumo debe ser mayor a cero."),
  montoTotalRecibo: z.coerce.number({
    required_error: "El monto total es obligatorio.",
    invalid_type_error: "Monto debe ser un número.",
  }).min(0, "Monto no puede ser negativo."),
  isEditingExistingSuministro: z.boolean().optional(),
  lecturasEtapas: z.array(z.object({
    id: z.string().optional(),
    etapaId: z.string().optional().nullable(),
    nombreUnidad: z.string().optional().nullable(),
    tieneLecturaPropia: z.boolean().default(true).optional(),
    lecturaAnterior: z.coerce.number().min(0).optional().nullable(),
    fechaLecturaAnterior: z.date().optional().nullable(),
    lecturaActual: z.coerce.number().min(0).optional().nullable(),
  })).optional(),
  lecturasAreasComunes: z.array(z.object({
    id: z.string().optional(),
    areaComunSelectionKey: z.string().optional().nullable(),
    etapaId: z.string().optional().nullable(),
    nombreUnidad: z.string().optional().nullable(),
    tieneLecturaPropia: z.boolean().default(false).optional(),
    lecturaAnterior: z.coerce.number().min(0).optional().nullable(),
    fechaLecturaAnterior: z.date().optional().nullable(),
    lecturaActual: z.coerce.number().min(0).optional().nullable(),
    distribucionCosto: z.enum(['numero_unidades', 'porcentaje']).default('porcentaje').optional().nullable(),
    numeroUnidadesParaDistribucion: z.coerce.number().int().min(0).optional().nullable(),
  })).optional(),
  lecturasGaritas: z.array(z.object({
    id: z.string().optional(),
    garitaSelectionKey: z.string().optional().nullable(),
    etapaId: z.string().optional().nullable(),
    nombreUnidad: z.string().optional().nullable(),
    tieneLecturaPropia: z.boolean().default(false).optional(),
    lecturaAnterior: z.coerce.number().min(0).optional().nullable(),
    fechaLecturaAnterior: z.date().optional().nullable(),
    lecturaActual: z.coerce.number().min(0).optional().nullable(),
    distribucionCosto: z.enum(['numero_unidades', 'porcentaje']).default('porcentaje').optional().nullable(),
    numeroUnidadesParaDistribucion: z.coerce.number().int().min(0).optional().nullable(),
  })).optional(),
}).superRefine((data, ctx) => {
  (data.lecturasEtapas || []).forEach((et, index) => {
    if (et.lecturaAnterior !== undefined && et.lecturaAnterior !== null &&
        et.lecturaActual !== undefined && et.lecturaActual !== null &&
        et.lecturaActual < et.lecturaAnterior) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Lect. actual no puede ser menor a la anterior.", path: [`lecturasEtapas.${index}.lecturaActual`] });
    }
  });
  (data.lecturasAreasComunes || []).forEach((ac, index) => {
    if (ac.tieneLecturaPropia && ac.lecturaAnterior !== undefined && ac.lecturaAnterior !== null &&
        ac.lecturaActual !== undefined && ac.lecturaActual !== null &&
        ac.lecturaActual < ac.lecturaAnterior) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Lect. actual no puede ser menor a la anterior.", path: [`lecturasAreasComunes.${index}.lecturaActual`] });
    }
  });
  (data.lecturasGaritas || []).forEach((ga, index) => {
    if (ga.tieneLecturaPropia && ga.lecturaAnterior !== undefined && ga.lecturaAnterior !== null &&
        ga.lecturaActual !== undefined && ga.lecturaActual !== null &&
        ga.lecturaActual < ga.lecturaAnterior) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Lect. actual no puede ser menor a la anterior.", path: [`lecturasGaritas.${index}.lecturaActual`] });
    }
  });
});
export type SuministroAguaFormValues = z.infer<typeof suministroAguaSchema>;

export default function FacturacionIndividualPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();
  const [formKeyConceptoGeneral, setFormKeyConceptoGeneral] = useState(Date.now());
  const [formKeySuministro, setFormKeySuministro] = useState(Date.now());
  const [modoFacturacion, setModoFacturacion] = useState<'general' | 'agua'>('general');
  const [isSubmittingSuministro, setIsSubmittingSuministro] = useState(false);
  
  // State for SuministroAguaConfirmDialog
  const [isConfirmDialogOpen, setIsConfirmDialogOpen] = useState(false);
  const [dataForConfirmation, setDataForConfirmation] = useState<SuministroAguaFormValues | null>(null);


  const [suministroPrincipalExistsError, setSuministroPrincipalExistsError] = useState<string | null>(null);
  const [isLoadingSuministroCheck, setIsLoadingSuministroCheck] = useState(false);
  const [isSuministroPrincipalCerrado, setIsSuministroPrincipalCerrado] = useState(false);

  const [initialAnteriorShouldBeLocked, setInitialAnteriorShouldBeLocked] = useState(false);
  const [forceUnlockAllSubUnitAnteriores, setForceUnlockAllSubUnitAnteriores] = useState(false);

  const [historialSuministrosAgua, setHistorialSuministrosAgua] = useState<SuministroAguaDataFirestore[]>([]);
  const [isLoadingHistorialSuministros, setIsLoadingHistorialSuministros] = useState(false);
  const [suministroAguaAEliminar, setSuministroAguaAEliminar] = useState<SuministroAguaDataFirestore | null>(null);
  const [isDeleteSuministroAguaDialogOpen, setIsDeleteSuministroAguaDialogOpen] = useState(false);
  const [deleteSuministroAguaConfirmInput, setDeleteSuministroAguaConfirmInput] = useState("");
  const [isDeletingSuministroAgua, setIsDeletingSuministroAgua] = useState(false);

  const [isEditSuministroDialogOpen, setIsEditSuministroDialogOpen] = useState(false);
  const [suministroToEditInDialog, setSuministroToEditInDialog] = useState<SuministroAguaDataFirestore | null>(null);

  const [isPreEditConfirmOpen, setIsPreEditConfirmOpen] = useState(false);
  const [suministroForPreEditConfirm, setSuministroForPreEditConfirm] = useState<SuministroAguaDataFirestore | null>(null);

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
    suministrosAguaDisponibles,
    isLoadingSuministrosAgua,
    validityFlagsCreate,
    validityFlagsEdit,
    fetchHistorialConceptos,
    isCalculatingSumaCreate,
    isCalculatingSumaEdit,
    handleCalculateSumaParticipaciones,
  } = useFacturacionIndividualLogic(setFormKeyConceptoGeneral);

  const suministroAguaDefaultValues = useMemo<SuministroAguaFormValues>(() => ({
    numeroSuministro: "",
    consumoMedidorGeneral: undefined,
    montoTotalRecibo: undefined,
    lecturasEtapas: [],
    lecturasAreasComunes: [],
    lecturasGaritas: [],
    isEditingExistingSuministro: false,
  }), []);

  const suministroAguaForm = useForm<SuministroAguaFormValues>({
    resolver: zodResolver(suministroAguaSchema),
    defaultValues: suministroAguaDefaultValues,
    mode: "onChange",
  });

  const { fields: etapasLecturasFields, append: appendEtapaLectura, remove: removeEtapaLectura } = useFieldArray({ control: suministroAguaForm.control, name: "lecturasEtapas" });
  const { fields: areasComunesFields, append: appendAreaComun, remove: removeAreaComun } = useFieldArray({ control: suministroAguaForm.control, name: "lecturasAreasComunes" });
  const { fields: garitasFields, append: appendGarita, remove: removeGarita } = useFieldArray({ control: suministroAguaForm.control, name: "lecturasGaritas" });

  const watchedConsumoMedidorGeneral = suministroAguaForm.watch("consumoMedidorGeneral");
  const watchedMontoTotalRecibo = suministroAguaForm.watch("montoTotalRecibo");

  const watchedLecturasEtapasString = JSON.stringify(suministroAguaForm.watch("lecturasEtapas"));
  const watchedLecturasAreasComunesString = JSON.stringify(suministroAguaForm.watch("lecturasAreasComunes"));
  const watchedLecturasGaritasString = JSON.stringify(suministroAguaForm.watch("lecturasGaritas"));

  const watchedLecturasEtapas = useMemo(() => JSON.parse(watchedLecturasEtapasString) || [], [watchedLecturasEtapasString]);
  const watchedLecturasAreasComunes = useMemo(() => JSON.parse(watchedLecturasAreasComunesString) || [], [watchedLecturasAreasComunesString]);
  const watchedLecturasGaritas = useMemo(() => JSON.parse(watchedLecturasGaritasString) || [], [watchedLecturasGaritasString]);

  const consumoPrincipalSuministro_Num = useMemo(() => {
    return parseFloat(String(watchedConsumoMedidorGeneral)) || 0;
  }, [watchedConsumoMedidorGeneral]);

  const precioM3CalculadoSuministro = useMemo(() => {
    const monto = parseFloat(String(watchedMontoTotalRecibo));
    return (!isNaN(monto) && monto > 0 && consumoPrincipalSuministro_Num > 0) ? parseFloat((monto / consumoPrincipalSuministro_Num).toFixed(3)) : 0;
  }, [watchedMontoTotalRecibo, consumoPrincipalSuministro_Num]);

  const totalCostoEstimadoEtapasConMedidor_Num = useMemo(() => {
    return (watchedLecturasEtapas || []).reduce((sum: number, et: any) => {
        const la = parseFloat(String(et.lecturaAnterior));
        const lc = parseFloat(String(et.lecturaActual));
        if (et.etapaId && !isNaN(la) && !isNaN(lc) && lc >= la) {
            return sum + ((lc - la) * precioM3CalculadoSuministro);
        } return sum;
    }, 0);
  }, [watchedLecturasEtapas, precioM3CalculadoSuministro]);

  const totalCostoEstimadoAreasComunesConMedidor_Num = useMemo(() => {
    return (watchedLecturasAreasComunes || []).reduce((sum: number, ac: any) => {
        if (ac.areaComunSelectionKey && ac.tieneLecturaPropia) {
            const la = parseFloat(String(ac.lecturaAnterior));
            const lc = parseFloat(String(ac.lecturaActual));
            if (!isNaN(la) && !isNaN(lc) && lc >= la) {
                return sum + ((lc - la) * precioM3CalculadoSuministro);
            }
        } return sum;
    }, 0);
  }, [watchedLecturasAreasComunes, precioM3CalculadoSuministro]);

  const totalCostoEstimadoGaritasConMedidor_Num = useMemo(() => {
    return (watchedLecturasGaritas || []).reduce((sum: number, ga: any) => {
        if (ga.garitaSelectionKey && ga.tieneLecturaPropia) {
            const la = parseFloat(String(ga.lecturaAnterior));
            const lc = parseFloat(String(ga.lecturaActual));
            if (!isNaN(la) && !isNaN(lc) && lc >= la) {
                return sum + ((lc - la) * precioM3CalculadoSuministro);
            }
        } return sum;
    }, 0);
  }, [watchedLecturasGaritas, precioM3CalculadoSuministro]);

  const montoTotalCubiertoPorMedidores_Num = useMemo(() => {
    return totalCostoEstimadoEtapasConMedidor_Num + totalCostoEstimadoAreasComunesConMedidor_Num + totalCostoEstimadoGaritasConMedidor_Num;
  }, [totalCostoEstimadoEtapasConMedidor_Num, totalCostoEstimadoAreasComunesConMedidor_Num, totalCostoEstimadoGaritasConMedidor_Num]);

  const montoRestanteDelReciboPrincipal_Num = useMemo(() => {
    const montoTotal = parseFloat(String(watchedMontoTotalRecibo)) || 0;
    return montoTotal - montoTotalCubiertoPorMedidores_Num;
  }, [watchedMontoTotalRecibo, montoTotalCubiertoPorMedidores_Num]);

  const totalUnidadesSinLecturaParaDistribuirResto = useMemo(() => {
    let count = 0;
    (watchedLecturasAreasComunes || []).forEach((ac: any) => { if (ac.areaComunSelectionKey && !ac.tieneLecturaPropia) count++; });
    (watchedLecturasGaritas || []).forEach((ga: any) => { if (ga.garitaSelectionKey && !ga.tieneLecturaPropia) count++; });
    return count;
  }, [watchedLecturasAreasComunes, watchedLecturasGaritas]);

  const costoEstimadoPorUnidadSinLectura = useMemo(() => {
    if (totalUnidadesSinLecturaParaDistribuirResto > 0 && montoRestanteDelReciboPrincipal_Num !== 0) {
      return montoRestanteDelReciboPrincipal_Num / totalUnidadesSinLecturaParaDistribuirResto;
    }
    return 0;
  }, [montoRestanteDelReciboPrincipal_Num, totalUnidadesSinLecturaParaDistribuirResto]);

  const fetchHistorialSuministrosAgua = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setHistorialSuministrosAgua([]);
      return;
    }
    setIsLoadingHistorialSuministros(true);
    const suministrosPath = `condominios/${selectedCondominio.id}/Agua`;

    try {
      const q = query(collection(db, suministrosPath), fsOrderBy("datosReciboAguaUpdatedAt", "desc"));
      const querySnapshot = await getDocs(q);
      const fetchedSuministros: SuministroAguaDataFirestore[] = querySnapshot.docs.map(docSnap => {
        const data = docSnap.data() as SuministroAguaDataFirestore;
        const estadoSuministro: SuministroAguaDataFirestore['estadoSuministro'] =
          data.estadoSuministro ? data.estadoSuministro :
          (data.consumoMedidorGeneral !== undefined && data.consumoMedidorGeneral !== null) ? 'Activo' : 'Pendiente';

        return {
          ...data,
          numeroSuministroPrincipal: docSnap.id,
          estadoSuministro,
        };
      });
      setHistorialSuministrosAgua(fetchedSuministros);
    } catch (error) {
      console.error("Error fetching historial de suministros de agua:", error);
      toast({ title: "Error", description: "No se pudo cargar el historial de suministros.", variant: "destructive" });
    } finally {
      setIsLoadingHistorialSuministros(false);
    }
  }, [selectedCondominio?.id, toast]);

  useEffect(() => {
    if (modoFacturacion === 'agua') {
      fetchHistorialSuministrosAgua();
    }
  }, [modoFacturacion, fetchHistorialSuministrosAgua, selectedCondominio?.id]);

  const checkIfSuministroExistsAndLoad = useCallback(async (numeroSuministro: string): Promise<SuministroAguaDataFirestore | null> => {
    if (!selectedCondominio?.id || !numeroSuministro.trim()) {
      setSuministroPrincipalExistsError(null);
      setIsSuministroPrincipalCerrado(false);
      setInitialAnteriorShouldBeLocked(false);
      suministroAguaForm.setValue("isEditingExistingSuministro", false);
      return null;
    }
    setIsLoadingSuministroCheck(true);
    setSuministroPrincipalExistsError(null);

    const docPath = `condominios/${selectedCondominio.id}/Agua/${numeroSuministro.trim()}`;

    try {
      const docSnap = await getDoc(doc(db, docPath));
      if (docSnap.exists()) {
        const data = docSnap.data() as SuministroAguaDataFirestore;
        const isCerrado = data.consumoMedidorGeneral !== undefined && data.consumoMedidorGeneral !== null;
        setIsSuministroPrincipalCerrado(isCerrado);
        setInitialAnteriorShouldBeLocked(false); 

        suministroAguaForm.setValue("isEditingExistingSuministro", true);
        suministroAguaForm.reset({
            numeroSuministro: data.numeroSuministroPrincipal || numeroSuministro.trim(),
            consumoMedidorGeneral: data.consumoMedidorGeneral,
            montoTotalRecibo: data.montoTotalReciboAgua,
            lecturasEtapas: (data.lecturasEtapas || []).map(et => ({...et, fechaLecturaAnterior: et.fechaLecturaAnterior?.toDate() || undefined})),
            lecturasAreasComunes: (data.lecturasAreasComunes || []).map(ac => ({...ac, fechaLecturaAnterior: ac.fechaLecturaAnterior?.toDate() || undefined})),
            lecturasGaritas: (data.lecturasGaritas || []).map(ga => ({...ga, fechaLecturaAnterior: ga.fechaLecturaAnterior?.toDate() || undefined})),
            isEditingExistingSuministro: true,
        });

        setSuministroPrincipalExistsError(
          isCerrado
            ? `Suministro N° ${numeroSuministro.trim()} YA TIENE DATOS DE CONSUMO Y MONTO REGISTRADOS.`
            : `Suministro N° ${numeroSuministro.trim()} ya existe. Datos cargados para edición.`
        );
        return data;
      } else {
        suministroAguaForm.setValue("isEditingExistingSuministro", false);
        setSuministroPrincipalExistsError(null);
        setIsSuministroPrincipalCerrado(false);
        setInitialAnteriorShouldBeLocked(false);
        return null;
      }
    } catch (error) {
      console.error("Error checking suministro existence:", error);
      toast({ title: "Error", description: "No se pudo verificar el número de suministro.", variant: "destructive" });
      suministroAguaForm.setValue("isEditingExistingSuministro", false);
      setIsSuministroPrincipalCerrado(false);
      setInitialAnteriorShouldBeLocked(false);
      return null;
    } finally {
      setIsLoadingSuministroCheck(false);
    }
  }, [selectedCondominio?.id, toast, suministroAguaForm]);

  const handleNumeroSuministroBlur = async (numero: string) => {
    if (numero && numero.trim()) {
      await checkIfSuministroExistsAndLoad(numero.trim());
    } else {
      setSuministroPrincipalExistsError(null);
      setIsSuministroPrincipalCerrado(false);
      setInitialAnteriorShouldBeLocked(false);
      suministroAguaForm.setValue("isEditingExistingSuministro", false);
      suministroAguaForm.reset(suministroAguaDefaultValues);
    }
  };

  const onSubmitSuministroAgua = async (data: SuministroAguaFormValues) => {
    if (!selectedCondominio?.id) { toast({ title: "Error", description: "No hay condominio seleccionado.", variant: "destructive" }); return; }
    if (!data.numeroSuministro || data.numeroSuministro.trim() === "") {
        toast({ title: "Error", description: "El Número de Suministro Principal es obligatorio.", variant: "destructive" });
        return;
    }

    const isEditingMode = !!data.isEditingExistingSuministro;
    setIsSubmittingSuministro(true);

    const docPath = `condominios/${selectedCondominio.id}/Agua/${data.numeroSuministro.trim()}`;

    if (!isEditingMode) {
        const docSnap = await getDoc(doc(db, docPath));
        if (docSnap.exists()) {
            toast({ title: "Error: Suministro ya existe", description: `El Suministro N° ${data.numeroSuministro.trim()} ya fue registrado. Edítalo desde el historial.`, variant: "destructive", duration: 7000 });
            setIsSubmittingSuministro(false);
            return;
        }
    }

    const mapLecturasToFirestore = (
      lecturas: (SuministroAguaFormValues['lecturasEtapas'] | SuministroAguaFormValues['lecturasAreasComunes'] | SuministroAguaFormValues['lecturasGaritas']) = [],
      defaultTipoUnidad: LecturaDetalladaFirestore['tipoUnidad'],
      selectionKeyField: 'areaComunSelectionKey' | 'garitaSelectionKey' | null
    ): LecturaDetalladaFirestore[] => (lecturas || []).map(lectura => {
      let consumoUnidad: number | null = null; let costoDirectoUnidad: number | null = null;
      const esEtapa = defaultTipoUnidad === 'etapa_medidor_general';
      const tieneLecturaPropiaFinal = esEtapa ? true : !!lectura.tieneLecturaPropia;

      let fechaLecturaActualFinal: Timestamp | null = null;
      let fechaLecturaAnteriorFinal: Timestamp | null = null;

      if (tieneLecturaPropiaFinal && lectura.lecturaActual !== undefined && lectura.lecturaActual !== null && lectura.lecturaAnterior !== undefined && lectura.lecturaAnterior !== null && !isNaN(Number(lectura.lecturaActual)) && !isNaN(Number(lectura.lecturaAnterior))) {
        const la = Number(lectura.lecturaAnterior); const lc = Number(lectura.lecturaActual);
        if (lc >= la) { consumoUnidad = lc - la; if (precioM3CalculadoSuministro > 0) costoDirectoUnidad = consumoUnidad * precioM3CalculadoSuministro; }
        if (lectura.lecturaActual !== undefined && lectura.lecturaActual !== null) fechaLecturaActualFinal = Timestamp.now();
      } else if (!tieneLecturaPropiaFinal) {
         costoDirectoUnidad = costoEstimadoPorUnidadSinLectura;
         consumoUnidad = 0;
      }

      if (lectura.fechaLecturaAnterior && isValid(lectura.fechaLecturaAnterior)) {
        fechaLecturaAnteriorFinal = Timestamp.fromDate(lectura.fechaLecturaAnterior);
      }

      let finalEtapaId: string | null = null; let finalNombreUnidad: string | null = null; let finalEtapaNombre: string | null = null;
      let finalAreaComunSelectionKey: string | null = null;
      let finalGaritaSelectionKey: string | null = null;

      if (esEtapa && lectura.etapaId) {
        finalEtapaId = lectura.etapaId;
        const etapaOriginal = etapasDisponibles.find(e => e.id === lectura.etapaId);
        finalNombreUnidad = etapaOriginal?.nombre || lectura.nombreUnidad || null;
        finalEtapaNombre = etapaOriginal?.nombre || null;
      } else if (selectionKeyField === 'areaComunSelectionKey' && lectura.areaComunSelectionKey) {
        finalAreaComunSelectionKey = lectura.areaComunSelectionKey;
        const parts = finalAreaComunSelectionKey.split(':');
        if (parts.length === 3) { finalEtapaId = parts[1]; finalNombreUnidad = parts[2]; const etapaOriginal = etapasDisponibles.find(e => e.id === finalEtapaId); finalEtapaNombre = etapaOriginal?.nombre || null; }
        else { finalNombreUnidad = lectura.nombreUnidad || null; }
      } else if (selectionKeyField === 'garitaSelectionKey' && lectura.garitaSelectionKey) {
        finalGaritaSelectionKey = lectura.garitaSelectionKey;
        const parts = finalGaritaSelectionKey.split(':');
        if (parts.length === 3) { finalEtapaId = parts[1]; finalNombreUnidad = parts[2]; const etapaOriginal = etapasDisponibles.find(e => e.id === finalEtapaId); finalEtapaNombre = etapaOriginal?.nombre || null; }
        else { finalNombreUnidad = lectura.nombreUnidad || null; }
      } else {
        finalEtapaId = lectura.etapaId || null; finalNombreUnidad = lectura.nombreUnidad || null;
      }

      return {
        id: lectura.id,
        etapaId: finalEtapaId, etapaNombre: finalEtapaNombre,
        areaComunSelectionKey: finalAreaComunSelectionKey,
        garitaSelectionKey: finalGaritaSelectionKey,
        tipoUnidad: defaultTipoUnidad, nombreUnidad: finalNombreUnidad,
        tieneLecturaPropia: tieneLecturaPropiaFinal,
        lecturaAnterior: (tieneLecturaPropiaFinal && typeof lectura.lecturaAnterior === 'number') ? lectura.lecturaAnterior : null,
        lecturaActual: (tieneLecturaPropiaFinal && typeof lectura.lecturaActual === 'number') ? lectura.lecturaActual : null,
        fechaLecturaAnterior: fechaLecturaAnteriorFinal,
        fechaLecturaActual: fechaLecturaActualFinal,
        consumoCalculado: (tieneLecturaPropiaFinal && typeof consumoUnidad === 'number') ? consumoUnidad : (tieneLecturaPropiaFinal === false ? 0 : null),
        costoDirectoCalculado: (typeof costoDirectoUnidad === 'number' && !isNaN(costoDirectoUnidad)) ? costoDirectoUnidad : null,
        distribucionCosto: esEtapa ? null : (lectura.distribucionCosto || 'porcentaje'),
        numeroUnidadesParaDistribucion: esEtapa ? null : ((lectura.distribucionCosto === 'numero_unidades' && typeof lectura.numeroUnidadesParaDistribucion === 'number') ? lectura.numeroUnidadesParaDistribucion : null),
      };
    });

    const estadoSuministroFinal: SuministroAguaDataFirestore['estadoSuministro'] =
      (data.consumoMedidorGeneral !== undefined && data.consumoMedidorGeneral !== null)
      ? 'Activo'
      : 'Pendiente';

    const saldoAFavorNumerico = montoRestanteDelReciboPrincipal_Num < -0.001 ? parseFloat(montoRestanteDelReciboPrincipal_Num.toFixed(2)) : null;

    try {
      const dataToSave: Partial<SuministroAguaDataFirestore> = {
        numeroSuministroPrincipal: data.numeroSuministro.trim(),
        datosReciboAguaUpdatedAt: Timestamp.now(),
        consumoMedidorGeneral: data.consumoMedidorGeneral,
        montoTotalReciboAgua: data.montoTotalRecibo,
        precioAguaM3Calculado: precioM3CalculadoSuministro,
        lecturasEtapas: mapLecturasToFirestore(data.lecturasEtapas, 'etapa_medidor_general', null),
        lecturasAreasComunes: mapLecturasToFirestore(data.lecturasAreasComunes, 'area_comun_medidor', 'areaComunSelectionKey'),
        lecturasGaritas: mapLecturasToFirestore(data.lecturasGaritas, 'garita_medidor', 'garitaSelectionKey'),
        estadoSuministro: estadoSuministroFinal,
        saldoAFavor: saldoAFavorNumerico,
      };
      
      await setDoc(doc(db, docPath), dataToSave, { merge: true });
      toast({ title: "Datos del Recibo de Agua Guardados", description: `Para suministro N° ${data.numeroSuministro.trim()}. Precio: S/. ${precioM3CalculadoSuministro.toFixed(3)}/m³.` });

      suministroAguaForm.reset(suministroAguaDefaultValues);
      setFormKeySuministro(Date.now());
      setIsConfirmDialogOpen(false); setDataForConfirmation(null);
      setSuministroPrincipalExistsError(null);
      setIsSuministroPrincipalCerrado(false);
      setInitialAnteriorShouldBeLocked(false);
      setForceUnlockAllSubUnitAnteriores(false);
      fetchHistorialSuministrosAgua();

    } catch (error: any) { console.error("Error guardando datos del recibo de agua:", error); toast({ title: "Error al Guardar", description: error.message || "No se pudo guardar la información del recibo de agua.", variant: "destructive" });
    } finally { setIsSubmittingSuministro(false); }
  };

  const handleTriggerSuministroSave = () => {
    suministroAguaForm.trigger().then(isValid => {
      if (isValid) {
        setDataForConfirmation(suministroAguaForm.getValues());
        setIsConfirmDialogOpen(true);
      } else {
        toast({ title: "Formulario Inválido", description: "Por favor, revisa los campos marcados con errores." , variant: "destructive", duration: 7000 });
        suministroAguaForm.handleSubmit(() => {}, (errors) => { console.log("Errores validación suministro:", errors); })();
      }
    });
  };

  const handleActualSubmit = async (data: SuministroAguaFormValues) => {
    await onSubmitSuministroAgua(data);
  };


  const handleDownloadConceptoReport = async (concepto: ConceptoHistorialItem) => {
    if (!selectedCondominio?.id) return;
    setIsLoadingConceptos(true);
    toast({ title: "Generando reporte...", description: "Obteniendo departamentos implicados." });

    try {
      const allAffectedUnits: any[] = [];
      const headers = ["Etapa", "Torre", "Departamento", "Propietario", "Monto Cobrado (S/.)"];

      // Fetch all departments hierarchically to ensure we have location context
      const etapasSnapshot = await getDocs(collection(db, `condominios/${selectedCondominio.id}/etapas`));
      
      for (const etapaDoc of etapasSnapshot.docs) {
          const stageData = etapaDoc.data() as FirestoreEtapaData;
          
          // Optimization: check if stage is included in concept scope
          let stageIsAffected = false;
          if (concepto.aplicableA === 'condominio') stageIsAffected = true;
          else if (concepto.aplicableA === 'etapa' && concepto.etapasSeleccionadasIds?.includes(etapaDoc.id)) stageIsAffected = true;
          else if (concepto.aplicableA === 'torre' && concepto.etapaUnicaFiltroTorresId === etapaDoc.id) stageIsAffected = true;
          
          if (!stageIsAffected) continue;

          const torresSnapshot = await getDocs(collection(db, etapaDoc.ref.path, "torres"));
          for (const torreDoc of torresSnapshot.docs) {
              const towerData = torreDoc.data() as FirestoreTorreData;
              
              // Optimization: check if tower is included in concept scope
              let towerIsAffected = false;
              if (concepto.aplicableA === 'condominio' || concepto.aplicableA === 'etapa') towerIsAffected = true;
              else if (concepto.aplicableA === 'torre' && concepto.torresSeleccionadasIds?.includes(torreDoc.id)) towerIsAffected = true;

              if (!towerIsAffected) continue;

              const deptosSnapshot = await getDocs(collection(db, torreDoc.ref.path, "departamentos"));
              deptosSnapshot.forEach(deptoDoc => {
                  const data = deptoDoc.data() as FirestoreDepartamentoData;
                  
                  // Calculate amount for this specific depto
                  let montoCobrado = 0;
                  if (concepto.frecuencia === 'fraccionado' && typeof concepto.montoPorDepartamentoFraccionado === 'number') {
                      montoCobrado = concepto.montoPorDepartamentoFraccionado;
                  } else if ((concepto.tipoCalculoMonto === 'porcentaje' || concepto.tipoCalculoMonto === 'porcentaje_proporcional') && typeof concepto.montoGasto === 'number') {
                      const nivel = concepto.nivelParticipacion || 'condominio';
                      let participacion = 0;
                      if (nivel === 'condominio') participacion = data.participacionCondominio || 0;
                      else if (nivel === 'etapa') participacion = data.participacionEtapa || 0;
                      else if (nivel === 'torre') participacion = data.participacionTorre || 0;
                      
                      if (concepto.tipoCalculoMonto === 'porcentaje_proporcional' && concepto.sumaParticipacionesScope && concepto.sumaParticipacionesScope > 0) {
                          montoCobrado = (participacion / concepto.sumaParticipacionesScope) * concepto.montoGasto;
                      } else {
                          montoCobrado = (participacion / 100) * concepto.montoGasto;
                      }
                  } else if (concepto.tipoCalculoMonto === 'division' && typeof concepto.montoPorDepartamentoCalculado === 'number') {
                      montoCobrado = concepto.montoPorDepartamentoCalculado;
                  }

                  allAffectedUnits.push([
                      stageData.nombre,
                      towerData.nombre,
                      data.numero,
                      data.propietarioNombre,
                      parseFloat(montoCobrado.toFixed(2))
                  ]);
              });
          }
      }

      if (allAffectedUnits.length === 0) {
          toast({ title: "Sin datos", description: "No se encontraron departamentos que coincidan con el alcance del concepto." });
          return;
      }

      // Sort by Etapa, then Torre, then Number
      allAffectedUnits.sort((a,b) => (a[0] + a[1] + a[2]).localeCompare(b[0] + b[1] + b[2], undefined, { numeric: true }));

      const ws = XLSX.utils.aoa_to_sheet([headers, ...allAffectedUnits]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Detalle Cobros");
      
      const fileName = `Reporte_Cobros_${concepto.conceptoGeneral.replace(/\s+/g, '_')}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast({ title: "Reporte Generado", description: `Se ha descargado el archivo ${fileName}` });

    } catch (error: any) {
        console.error("Error generating concepto detailed report:", error);
        toast({ title: "Error", description: "No se pudo generar el reporte detallado.", variant: "destructive" });
    } finally {
        setIsLoadingConceptos(false);
    }
  };


  const memoizedDropdownOptionsEtapasLogic = useMemo(() => etapasDisponibles.map(e => ({ value: e.id, label: e.nombre })), [etapasDisponibles]);

  const memoizedDropdownOptionsAreasComunesLogic = useMemo(() => {
    if (isLoadingEtapas || !etapasDisponibles) return [];
    return etapasDisponibles.flatMap(etapa =>
        etapa.nombreAreaComun ? [{
            value: `area_comun:${etapa.id}:${etapa.nombreAreaComun}`,
            label: `${etapa.nombreAreaComun} (Etapa: ${etapa.nombre.replace(/^Etapa\s+/i, '').trim()})`
        }] : []
    );
  }, [isLoadingEtapas, etapasDisponibles]);

  const memoizedDropdownOptionsGaritasLogic = useMemo(() => {
    if (isLoadingEtapas || !etapasDisponibles) return [];
    return etapasDisponibles.flatMap(etapa =>
        etapa.nombreGarita ? [{
            value: `garita:${etapa.id}:${etapa.nombreGarita}`,
            label: `${etapa.nombreGarita} (Etapa: ${etapa.nombre.replace(/^Etapa\s+/i, '').trim()})`
        }] : []
    );
  }, [isLoadingEtapas, etapasDisponibles]);


  useEffect(() => {
    const currentNumeroSuministro = suministroAguaForm.getValues("numeroSuministro");
    const resetValues: SuministroAguaFormValues = {
        ...suministroAguaDefaultValues,
        numeroSuministro: modoFacturacion === 'agua' ? currentNumeroSuministro : "",
    };
    suministroAguaForm.reset(resetValues);
    setSuministroPrincipalExistsError(null);
    setIsSuministroPrincipalCerrado(false);
    setInitialAnteriorShouldBeLocked(false);
    setForceUnlockAllSubUnitAnteriores(false);

    if (modoFacturacion === 'agua') {
      fetchHistorialSuministrosAgua();
      if (currentNumeroSuministro && currentNumeroSuministro.trim()) {
          checkIfSuministroExistsAndLoad(currentNumeroSuministro.trim());
      }
    }
  }, [selectedCondominio, modoFacturacion, suministroAguaForm, suministroAguaDefaultValues, checkIfSuministroExistsAndLoad, fetchHistorialSuministrosAgua]);


  const handleEditSuministroAgua = (suministro: SuministroAguaDataFirestore) => {
    if (suministro.estadoSuministro === 'Emitido') {
      toast({ title: "Acción no permitida", description: "No se puede editar un suministro que ya ha sido emitido.", variant: "destructive" });
      return;
    }
    setSuministroToEditInDialog(suministro);
    setIsEditSuministroDialogOpen(true);
    setForceUnlockAllSubUnitAnteriores(true);
  };

  const handleRequestEditSuministroAgua = (suministro: SuministroAguaDataFirestore) => {
    if (suministro.estadoSuministro === 'Emitido') {
      toast({ title: "Acción no permitida", description: "No se puede editar un suministro que ya ha sido emitido.", variant: "destructive" });
      return;
    }
    setSuministroForPreEditConfirm(suministro);
    setIsPreEditConfirmOpen(true);
  };

  const handleConfirmAndProceedWithEdit = () => {
    if (suministroForPreEditConfirm) {
       handleEditSuministroAgua(suministroForPreEditConfirm);
    }
    setIsPreEditConfirmOpen(false);
    setSuministroForPreEditConfirm(null);
  };

  const handleCancelPreEditConfirmation = () => {
    setIsPreEditConfirmOpen(false);
    setSuministroForPreEditConfirm(null);
  };

  const handleDeleteSuministroAguaRequest = (suministro: SuministroAguaDataFirestore) => {
    setSuministroAguaAEliminar(suministro);
    setIsDeleteSuministroAguaDialogOpen(true);
  };

  const confirmDeleteSuministroAgua = async () => {
    if (!selectedCondominio?.id || !suministroAguaAEliminar?.numeroSuministroPrincipal || deleteSuministroAguaConfirmInput.toLowerCase() !== "eliminar") {
      toast({ title: "Error", description: "Confirmación incorrecta o datos faltantes.", variant: "destructive" });
      return;
    }
    setIsDeletingSuministroAgua(true);
    const docPath = `condominios/${selectedCondominio.id}/Agua/${suministroAguaAEliminar.numeroSuministroPrincipal}`;
    try {
      await deleteDoc(doc(db, docPath));
      toast({ title: "Suministro Eliminado", description: `El registro del suministro N° ${suministroAguaAEliminar.numeroSuministroPrincipal} ha sido eliminado.` });
      fetchHistorialSuministrosAgua();
      if (suministroAguaForm.getValues("numeroSuministro") === suministroAguaAEliminar?.numeroSuministroPrincipal) {
        suministroAguaForm.reset(suministroAguaDefaultValues);
        setSuministroPrincipalExistsError(null);
        setIsSuministroPrincipalCerrado(false);
        setInitialAnteriorShouldBeLocked(false);
        setForceUnlockAllSubUnitAnteriores(false);
      }
    } catch (error: any) {
      console.error("Error deleting suministro de agua:", error);
      toast({ title: "Error al Eliminar", description: error.message, variant: "destructive" });
    } finally {
      setIsDeletingSuministroAgua(false);
      setIsDeleteSuministroAguaDialogOpen(false);
      setSuministroAguaAEliminar(null);
      setDeleteSuministroAguaConfirmInput("");
    }
  };

  if (isLoadingCondominio) return (<div className="flex flex-col items-center justify-center h-64"><Loader2 className="h-12 w-12 animate-spin text-primary mb-4" /><p className="text-muted-foreground">Cargando...</p></div>);

  return (
    <>
      <div className="flex flex-col gap-5 w-full">
        <div className="flex flex-col gap-6 w-full items-center">
            <div className="bg-secondary p-3 rounded-2xl shadow-md w-full">
                <div className="flex items-center gap-2">
                    <FileText className="h-6 w-6 text-primary" />
                    <h1 className="text-xl font-bold text-foreground">Facturación Individual y Conceptos de Gasto</h1>
                </div>
            </div>
            <ModoFacturacionSelector modoFacturacion={modoFacturacion} setModoFacturacion={setModoFacturacion} />

            {modoFacturacion === 'general' && (
              <FormularioConceptoGeneral
                selectedCondominio={selectedCondominio} role={role} formKey={formKeyConceptoGeneral} methodsCreate={methodsCreate}
                etapasDisponibles={etapasDisponibles} torresDisponibles={torresDisponibles}
                isLoadingEtapas={isLoadingEtapas} isLoadingTorres={isLoadingTorres}
                proximaFechaEmisionEstimada={proximaFechaEmisionEstimada} isLoadingBillingDayConfig={isLoadingBillingDayConfig}
                onSubmitConcepto={onSubmitConcepto}
                isNombreTipoSectionValid={validityFlagsCreate.isNombreTipoSectionValid}
                isAlcanceSelectionValid={validityFlagsCreate.isAlcanceSelectionValid}
                isMontoSectionValid={validityFlagsCreate.isMontoSectionValid}
                isFrecuenciaValid={validityFlagsCreate.isFrecuenciaValid}
                isSubmitEnabled={validityFlagsCreate.isSubmitEnabled}
                suministrosAguaDisponibles={suministrosAguaDisponibles}
                isLoadingSuministrosAgua={isLoadingSuministrosAgua}
                isCalculatingSuma={isCalculatingSumaCreate}
                onCalculateSuma={() => handleCalculateSumaParticipaciones('create')}
              />
            )}

            {modoFacturacion === 'agua' && (
              <FormularioSuministroAgua
                key={formKeySuministro}
                selectedCondominio={selectedCondominio} suministroAguaForm={suministroAguaForm}
                historialSuministrosAgua={historialSuministrosAgua}
                etapasLecturasFields={etapasLecturasFields} appendEtapaLectura={appendEtapaLectura} removeEtapaLectura={removeEtapaLectura}
                memoizedDropdownOptionsEtapas={memoizedDropdownOptionsEtapasLogic}
                isLoadingEtapas={isLoadingEtapas}
                areasComunesFields={areasComunesFields} appendAreaComun={appendAreaComun} removeAreaComun={removeAreaComun}
                memoizedDropdownOptionsAreasComunes={memoizedDropdownOptionsAreasComunesLogic}
                garitasFields={garitasFields} appendGarita={appendGarita} removeGarita={removeGarita}
                memoizedDropdownOptionsGaritas={memoizedDropdownOptionsGaritasLogic}
                consumoCalculadoSuministro={consumoPrincipalSuministro_Num}
                precioM3CalculadoSuministro={precioM3CalculadoSuministro}
                costoEstimadoPorUnidadSinLectura={costoEstimadoPorUnidadSinLectura}
                handleTriggerSuministroSave={handleTriggerSuministroSave} isSubmittingSuministro={isSubmittingSuministro}
                onNumeroSuministroBlur={handleNumeroSuministroBlur}
                suministroPrincipalExistsError={suministroPrincipalExistsError}
                isLoadingSuministroCheck={isLoadingSuministroCheck}
                isSuministroPrincipalCerrado={isSuministroPrincipalCerrado}
                isEditingExistingSuministro={!!suministroAguaForm.getValues("isEditingExistingSuministro")}
                initialAnteriorShouldBeLocked={initialAnteriorShouldBeLocked}
                forceUnlockAllSubUnitAnteriores={forceUnlockAllSubUnitAnteriores}
              />
            )}
        </div>
        <div className="w-full">
          {modoFacturacion === 'general' && selectedCondominio && (
            <>
              <HistorialConceptosTable
                conceptos={historialConceptos}
                condominioNombre={selectedCondominio?.nombre}
                isLoadingConceptos={isLoadingConceptos}
                onEdit={handleEditConcepto}
                onDelete={handleOpenDeleteDialog}
                onDownloadReport={handleDownloadConceptoReport}
              />
              {conceptoToEdit && (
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
                  fetchEtapasParaDialog={fetchEtapasForDialog}
                  fetchTorresParaDialog={fetchTorresForDialog}
                  proximaFechaEmisionEstimada={proximaFechaEmisionEstimada}
                  isLoadingBillingDayConfig={isLoadingBillingDayConfig}
                  suministrosAguaDisponibles={suministrosAguaDisponibles}
                  isLoadingSuministrosAgua={isLoadingSuministrosAgua}
                  isNombreTipoSectionValid={validityFlagsEdit.isNombreTipoSectionValid}
                  isAlcanceSelectionValid={validityFlagsEdit.isAlcanceSelectionValid}
                  isMontoSectionValid={validityFlagsEdit.isMontoSectionValid}
                  isFrecuenciaValid={validityFlagsEdit.isFrecuenciaValid}
                  isSubmitEnabled={validityFlagsEdit.isSubmitEnabled}
                  isCalculatingSuma={isCalculatingSumaEdit}
                  onCalculateSuma={() => handleCalculateSumaParticipaciones('edit')}
                />
              )}
              <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogPrimContent>
                  <AlertDialogPrimHeader>
                    <AlertDialogPrimTitle className="flex items-center gap-2"><ShieldAlert className="h-6 w-6 text-destructive" />¿Confirmar Eliminación de Concepto?</AlertDialogPrimTitle>
                    <AlertDialogPrimDescription asChild>
                      <div className="text-justify space-y-2">
                        <div>Estás a punto de eliminar el concepto <strong className="text-foreground">{conceptoAEliminar?.nombre}</strong>. Esta acción <strong className="text-destructive">no se puede deshacer</strong>.</div>
                        <div>Para confirmar, escribe <strong className="text-foreground">eliminar</strong> abajo.</div>
                      </div>
                    </AlertDialogPrimDescription>
                  </AlertDialogPrimHeader>
                  <div className="py-2">
                    <Label htmlFor="delete-confirm-input" className="sr-only">Confirmar</Label>
                    <Input id="delete-confirm-input" placeholder='Escribe "eliminar"' value={deleteConfirmInput} onChange={(e) => setDeleteConfirmInput(e.target.value)} disabled={isDeleting} className="border-destructive focus:ring-destructive/50" />
                  </div>
                  <AlertDialogPrimFooter>
                    <AlertDialogCancel onClick={() => setIsDeleteDialogOpen(false)} disabled={isDeleting}>Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={confirmDeleteConcepto} disabled={deleteConfirmInput.toLowerCase() !== "eliminar" || isDeleting} className={buttonVariants({ variant: "destructive" })}>
                      {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <TrashIcon className="mr-2 h-4 w-4" />}Eliminar Concepto
                    </AlertDialogAction>
                  </AlertDialogPrimFooter>
                </AlertDialogPrimContent>
              </AlertDialog>
            </>
          )}

          {modoFacturacion === 'agua' && selectedCondominio && (
            <Card className="shadow-lg w-full mt-8 rounded-2xl">
              <CardHeader className="p-4">
                <div className="flex items-center gap-2">
                  <History className="h-6 w-6 text-primary" />
                  <CardTitle className="text-lg">Historial de Suministros de Agua</CardTitle>
                </div>
                <CardDescription className="text-sm">
                  Listado de los registros de suministro de agua para el condominio: {selectedCondominio?.nombre || "N/A"}.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4">
                {isLoadingHistorialSuministros ? (
                  <div className="flex justify-center items-center py-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /><p className="ml-3 text-muted-foreground">Cargando historial...</p></div>
                ) : historialSuministrosAgua.length === 0 ? (
                  <p className="text-muted-foreground text-center py-4">No hay registros de suministro de agua.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader><TableRow><TableHead>N° Suministro</TableHead><TableHead>Estado</TableHead><TableHead>Fecha Reg.</TableHead><TableHead className="text-right">Monto Recibo (S/.)</TableHead><TableHead className="text-right">Precio m³ (S/.)</TableHead><TableHead className="text-center">Acciones</TableHead></TableRow></TableHeader>
                      <TableBody>
                        {historialSuministrosAgua.map((suministro) => (
                          <TableRow key={suministro.numeroSuministroPrincipal}>
                            <TableCell className="font-medium">{suministro.numeroSuministroPrincipal}</TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  suministro.estadoSuministro === 'Active' ? 'default' :
                                  suministro.estadoSuministro === 'Emitido' ? 'outline' :
                                  'secondary'
                                }
                                className={cn(
                                  "text-white",
                                  suministro.estadoSuministro === 'Active' && 'bg-green-600 hover:bg-green-700',
                                  suministro.estadoSuministro === 'Pendiente' && 'bg-amber-500 hover:bg-amber-600',
                                  suministro.estadoSuministro === 'Emitido' && 'bg-slate-500 hover:bg-slate-600 text-slate-100 border-slate-600',
                                  !suministro.estadoSuministro && 'bg-amber-500 hover:bg-amber-600'
                                )}
                              >
                                  {suministro.estadoSuministro === 'Active' && <CheckSquare className="mr-1 h-3.5 w-3.5" />}
                                  {suministro.estadoSuministro === 'Pendiente' && <AlertTriangle className="mr-1 h-3.5 w-3.5" />}
                                  {suministro.estadoSuministro === 'Emitido' && <Square className="mr-1 h-3.5 w-3.5" />}
                                  {!suministro.estadoSuministro && <AlertTriangle className="mr-1 h-3.5 w-3.5" />}
                                  {suministro.estadoSuministro || 'Pendiente'}
                              </Badge>
                            </TableCell>
                            <TableCell>{suministro.datosReciboAguaUpdatedAt ? format(suministro.datosReciboAguaUpdatedAt.toDate(), 'dd/MM/yyyy HH:mm') : 'N/A'}</TableCell>
                            <TableCell className="text-right">{suministro.montoTotalReciboAgua?.toFixed(2) ?? 'N/A'}</TableCell>
                            <TableCell className="text-right">{suministro.precioAguaM3Calculado?.toFixed(3) ?? 'N/A'}</TableCell>
                            <TableCell className="text-center">
                              <div className="flex items-center justify-center gap-2">
                                <Button
                                  variant="outline"
                                  size="icon"
                                  className="h-7 w-7"
                                  onClick={() => handleRequestEditSuministroAgua(suministro)}
                                  disabled={isDeletingSuministroAgua || suministro.estadoSuministro === 'Emitido'}
                                ><Edit className="h-3.5 w-3.5" /><span className="sr-only">Editar</span></Button>
                                <Button variant="destructive" size="icon" className="h-7 w-7" onClick={() => handleDeleteSuministroAguaRequest(suministro)} disabled={isDeletingSuministroAgua}><TrashIcon className="h-3.5 w-3.5" /><span className="sr-only">Eliminar</span></Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <AlertDialog open={isDeleteSuministroAguaDialogOpen} onOpenChange={setIsDeleteSuministroAguaDialogOpen}>
        <AlertDialogPrimContent>
          <AlertDialogPrimHeader>
            <AlertDialogPrimTitle className="flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-destructive"/>¿Confirmar Eliminación?</AlertDialogPrimTitle>
            <AlertDialogPrimDescription>
              Estás a punto de eliminar el registro del suministro N° <strong className="text-foreground">{suministroAguaAEliminar?.numeroSuministroPrincipal}</strong>. Esta acción no se puede deshacer. Escribe <strong className="text-foreground">eliminar</strong> para confirmar.
            </AlertDialogPrimDescription>
          </AlertDialogPrimHeader>
          <div className="py-2">
            <Label htmlFor="delete-suministro-confirm-input" className="sr-only">Confirmar</Label>
            <Input id="delete-suministro-confirm-input" placeholder='Escribe "eliminar"' value={deleteSuministroAguaConfirmInput} onChange={(e) => setDeleteSuministroAguaConfirmInput(e.target.value)} disabled={isDeletingSuministroAgua} className="border-destructive focus:ring-destructive/50"/>
          </div>
          <AlertDialogPrimFooter>
            <AlertDialogCancel onClick={() => setIsDeleteSuministroAguaDialogOpen(false)} disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteSuministroAgua} disabled={deleteSuministroAguaConfirmInput.toLowerCase() !== "eliminar" || isDeletingSuministroAgua} className={buttonVariants({ variant: "destructive" })}>
              {isDeletingSuministroAgua ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <TrashIcon className="mr-2 h-4 w-4"/>}Eliminar Registro de Suministro
            </AlertDialogAction>
          </AlertDialogPrimFooter>
        </AlertDialogPrimContent>
      </AlertDialog>

      <AlertDialog open={isPreEditConfirmOpen} onOpenChange={setIsPreEditConfirmOpen}>
        <AlertDialogPrimContent>
          <AlertDialogPrimHeader>
            <AlertDialogPrimTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-amber-500"/>¿Confirmar Edición?</AlertDialogPrimTitle>
            <AlertDialogPrimDescription>
              Vas a editar el suministro N° <strong className="text-foreground">{suministroForPreEditConfirm?.numeroSuministroPrincipal}</strong>.
              Cualquier cambio podría afectar cálculos o reportes previos basados en los datos actuales.
              ¿Estás seguro de que deseas continuar?
            </AlertDialogPrimDescription>
          </AlertDialogPrimHeader>
          <AlertDialogPrimFooter>
            <AlertDialogCancel onClick={handleCancelPreEditConfirmation}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmAndProceedWithEdit}>
              Continuar Editando
            </AlertDialogAction>
          </AlertDialogPrimFooter>
        </AlertDialogPrimContent>
      </AlertDialog>

      {dataForConfirmation && (
        <SuministroAguaConfirmDialog
          isOpen={isConfirmDialogOpen}
          onOpenChange={setIsConfirmDialogOpen}
          selectedCondominioNombre={selectedCondominio?.nombre}
          suministroDataForDialog={dataForConfirmation}
          consumoCalculadoSuministro={parseFloat(String(watchedConsumoMedidorGeneral)) || 0}
          precioM3CalculadoSuministro={precioM3CalculadoSuministro}
          etapasDisponibles={etapasDisponibles}
          onSubmitSuministroAgua={handleActualSubmit}
          isSubmittingSuministro={isSubmittingSuministro}
        />
      )}

      {isEditSuministroDialogOpen && suministroToEditInDialog && selectedCondominio && (
        <EditSuministroAguaDialog
          isOpen={isEditSuministroDialogOpen}
          onOpenChange={setIsEditSuministroDialogOpen}
          suministroToEdit={suministroToEditInDialog}
          historialSuministrosAgua={historialSuministrosAgua}
          selectedCondominioId={selectedCondominio.id}
          selectedCondominioNombre={selectedCondominio.nombre}
          etapasDisponibles={etapasDisponibles}
          memoizedDropdownOptionsAreasComunes={memoizedDropdownOptionsAreasComunesLogic}
          memoizedDropdownOptionsGaritas={memoizedDropdownOptionsGaritasLogic}
          isLoadingEtapas={isLoadingEtapas}
          onSuccessfulEdit={() => {
            fetchHistorialSuministrosAgua();
            setIsEditSuministroDialogOpen(false);
            setSuministroToEditInDialog(null);
            setForceUnlockAllSubUnitAnteriores(false);
          }}
        />
      )}
    </>
  );
}
