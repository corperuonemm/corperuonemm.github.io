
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
import type { EtapaData as FirestoreEtapaData } from '@/app/(authenticated)/condominio/[nombre]/etapas/page';
import type { TorreData as FirestoreTorreData } from '@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page';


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
  etapaNombre?: string | null; // For display/record, not directly in form value
  areaComunSelectionKey?: string | null; // New: "ac:{etapaId}:{nombreAreaComun}"
  garitaSelectionKey?: string | null;    // New: "ga:{etapaId}:{nombreGarita}"
  tipoUnidad: 'etapa_medidor_general' | 'area_comun_medidor' | 'garita_medidor';
  nombreUnidad: string | null; // Nombre de la unidad (e.g., "Piscina Principal", "Garita Norte")
  tieneLecturaPropia?: boolean | null;
  lecturaAnterior?: number | null;
  lecturaActual?: number | null;
  consumoCalculado?: number | null; // Calculado
  costoDirectoCalculado?: number | null; // Calculado
  distribucionCosto?: 'numero_unidades' | 'porcentaje' | null;
  numeroUnidadesParaDistribucion?: number | null;
}
export interface SuministroAguaDataFirestore {
  numeroSuministroPrincipal?: string | null;
  fechaReciboAgua?: Timestamp | null; // Guardado como Timestamp
  lecturaMedidorGeneralAnterior?: number | null;
  lecturaMedidorGeneralActual?: number | null;
  consumoMedidorGeneral?: number | null; // Calculado
  montoTotalReciboAgua?: number | null;
  precioAguaM3Calculado?: number | null; // Calculado
  datosReciboAguaUpdatedAt?: Timestamp | null;
  lecturasEtapas?: LecturaDetalladaFirestore[];
  lecturasAreasComunes?: LecturaDetalladaFirestore[];
  lecturasGaritas?: LecturaDetalladaFirestore[];
}


// Schema for individual detailed readings (Areas Comunes, Garitas)
export const lecturaDetalladaSchema = z.object({
  id: z.string().optional(), // Client-side ID for react-hook-form field array
  etapaId: z.string().optional().nullable(), // ID de la etapa a la que pertenece el AC o Garita
  areaComunSelectionKey: z.string().optional().nullable(), // "ac:{etapaId}:{nombreAreaComun}"
  garitaSelectionKey: z.string().optional().nullable(),    // "ga:{etapaId}:{nombreGarita}"
  nombreUnidad: z.string().max(100, "Máx 100 chars.").optional().nullable(), // Nombre de la unidad (si se especifica manualmente)
  tieneLecturaPropia: z.boolean().optional().default(false),
  lecturaAnterior: z.coerce.number().min(0, "Lectura debe ser >= 0.").optional().nullable(),
  lecturaActual: z.coerce.number().min(0, "Lectura debe ser >= 0.").optional().nullable(),
  distribucionCosto: z.enum(["numero_unidades", "porcentaje"], {
    errorMap: () => ({ message: "Selecciona un método de distribución." })
  }).optional().nullable(),
  numeroUnidadesParaDistribucion: z.coerce.number().int("Debe ser un número entero.")
    .min(0, "El número de unidades no puede ser negativo.")
    .optional().nullable(),
}).superRefine((data, ctx) => {
  const esAreaComun = !!data.areaComunSelectionKey;
  const esGarita = !!data.garitaSelectionKey;
  const seleccionPrincipalHecha = esAreaComun || esGarita;

  if (seleccionPrincipalHecha) {
    if (data.tieneLecturaPropia) {
      if (data.lecturaAnterior === undefined || data.lecturaAnterior === null || data.lecturaAnterior < 0) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Lect. anterior inválida.`, path: ["lecturaAnterior"] });
      }
      if (data.lecturaActual === undefined || data.lecturaActual === null || data.lecturaActual < 0) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Lect. actual inválida.`, path: ["lecturaActual"] });
      }
      if (typeof data.lecturaActual === 'number' && typeof data.lecturaAnterior === 'number' && data.lecturaActual < data.lecturaAnterior) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Lect. actual < Lect. anterior.`, path: ["lecturaActual"] });
      }
    }
    if (data.distribucionCosto === "numero_unidades") {
      if (data.numeroUnidadesParaDistribucion === undefined || data.numeroUnidadesParaDistribucion === null || data.numeroUnidadesParaDistribucion < 0 || !Number.isInteger(data.numeroUnidadesParaDistribucion)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `N° de unidades inválido.`, path: ["numeroUnidadesParaDistribucion"] });
      }
    }
  } else if (esAreaComun && !data.areaComunSelectionKey) { // Este caso no debería ocurrir si el select es el primer campo a llenar.
    // ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Debes seleccionar una Área Común.`, path: ["areaComunSelectionKey"] });
  } else if (esGarita && !data.garitaSelectionKey) {  // Este caso no debería ocurrir si el select es el primer campo a llenar.
    // ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Debes seleccionar una Garita.`, path: ["garitaSelectionKey"] });
  }
});

export const lecturaEtapaEspecificaSchema = z.object({
  id: z.string().optional(),
  etapaId: z.string({ required_error: "Debes seleccionar una Etapa." }).min(1,"Debes seleccionar una Etapa."),
  nombreUnidad: z.string().max(100, "Máx 100 chars.").optional().nullable(), // Para el nombre de la etapa, aunque se usa el ID
  tieneLecturaPropia: z.literal(true).default(true), // Siempre true para etapas con medidor general
  lecturaAnterior: z.coerce.number({required_error: "Lectura anterior de etapa requerida.", invalid_type_error: "Debe ser un número."}).min(0, "Lectura anterior de etapa debe ser >= 0.").optional().nullable(),
  lecturaActual: z.coerce.number({required_error: "Lectura actual de etapa requerida.", invalid_type_error: "Debe ser un número."}).min(0, "Lectura actual de etapa debe ser >= 0.").optional().nullable(),
  // No tiene campos de distribución de costo a nivel de etapa general.
}).superRefine((data, ctx) => {
  if (data.lecturaActual === undefined || data.lecturaActual === null || data.lecturaActual < 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Lectura actual de etapa requerida y debe ser >= 0.", path: ["lecturaActual"] });
  }
  if (data.lecturaAnterior === undefined || data.lecturaAnterior === null || data.lecturaAnterior < 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Lectura anterior de etapa requerida y debe ser >= 0.", path: ["lecturaAnterior"] });
  }
  if (typeof data.lecturaActual === 'number' && typeof data.lecturaAnterior === 'number' && data.lecturaActual < data.lecturaAnterior) {
     ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Lect. actual < Lect. anterior para etapa.", path: ["lecturaActual"] });
  }
});


export const suministroAguaSchema = z.object({
  numeroSuministro: z.string().min(1, "El número de suministro es obligatorio.").max(50, "Máximo 50 caracteres."),
  lecturaAnterior: z.coerce.number({required_error: "Lectura anterior requerida.", invalid_type_error: "Debe ser un número."}).min(0, "La lectura anterior debe ser no negativa.").optional().nullable(),
  lecturaActual: z.coerce.number({required_error: "Lectura actual requerida.", invalid_type_error: "Debe ser un número."}).min(0, "La lectura actual debe ser no negativa.").optional().nullable(),
  montoTotalRecibo: z.coerce.number({required_error: "Monto total del recibo es requerido.", invalid_type_error: "Debe ser un número."}).min(0.01, "El monto debe ser mayor a cero.").positive("El monto debe ser positivo.").optional().nullable(),
  lecturasEtapas: z.array(lecturaEtapaEspecificaSchema).optional(),
  lecturasAreasComunes: z.array(lecturaDetalladaSchema).optional(),
  lecturasGaritas: z.array(lecturaDetalladaSchema).optional(),
}).refine(data => {
  if (data.lecturaActual !== undefined && data.lecturaAnterior !== undefined && data.lecturaActual !== null && data.lecturaAnterior !== null) {
    if (data.lecturaActual < data.lecturaAnterior) return false;
  }
  return true;
}, {
  message: "La lectura actual del suministro principal no puede ser menor que la anterior.",
  path: ["lecturaActual"],
})
.refine(data => {
  if (data.montoTotalRecibo === undefined || data.montoTotalRecibo === null || data.montoTotalRecibo <= 0) return false;
  return true;
}, {
  message: "El monto total del recibo es obligatorio y debe ser mayor a cero.",
  path: ["montoTotalRecibo"],
})
.superRefine((data, ctx) => {
    const validateSubList = (
      list: z.infer<typeof lecturaDetalladaSchema>[] | undefined,
      listName: "lecturasAreasComunes" | "lecturasGaritas",
      itemType: 'Área Común' | 'Garita'
    ) => {
      if (!list) return;
      list.forEach((item, index) => {
        const pathPrefix = `${listName}.${index}`;
        const seleccionPrincipalHecha = itemType === 'Área Común' ? !!item.areaComunSelectionKey : !!item.garitaSelectionKey;

        if (itemType === 'Área Común' && !item.areaComunSelectionKey) {
           // No agregar error si el item está "vacío" (sin selección principal)
        } else if (itemType === 'Garita' && !item.garitaSelectionKey) {
           // No agregar error si el item está "vacío"
        }

        if (seleccionPrincipalHecha) { // Solo validar si hay una selección principal
            if (item.tieneLecturaPropia) {
                if (item.lecturaAnterior === undefined || item.lecturaAnterior === null || item.lecturaAnterior < 0) {
                    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Lect. anterior de ${itemType} inválida.`, path: [`${pathPrefix}.lecturaAnterior`] });
                }
                if (item.lecturaActual === undefined || item.lecturaActual === null || item.lecturaActual < 0) {
                    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Lect. actual de ${itemType} inválida.`, path: [`${pathPrefix}.lecturaActual`] });
                }
                if (typeof item.lecturaActual === 'number' && typeof item.lecturaAnterior === 'number' && item.lecturaActual < item.lecturaAnterior) {
                     ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Lect. actual < Lect. anterior para ${itemType}.`, path: [`${pathPrefix}.lecturaActual`] });
                }
            }
            if (item.distribucionCosto === "numero_unidades") {
                if (item.numeroUnidadesParaDistribucion === undefined || item.numeroUnidadesParaDistribucion === null || item.numeroUnidadesParaDistribucion < 0 || !Number.isInteger(item.numeroUnidadesParaDistribucion)) {
                    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `N° de unidades para ${itemType} inválido.`, path: [`${pathPrefix}.numeroUnidadesParaDistribucion`] });
                }
            }
        }
      });
    };
    validateSubList(data.lecturasAreasComunes, "lecturasAreasComunes", "Área Común");
    validateSubList(data.lecturasGaritas, "lecturasGaritas", "Garita");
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
  const [isSuministroConfirmOpen, setIsSuministroConfirmOpen] = useState(false);
  const [suministroDataForDialog, setSuministroDataForDialog] = useState<SuministroAguaFormValues | null>(null);

  const [suministroPrincipalExistsError, setSuministroPrincipalExistsError] = useState<string | null>(null);
  const [isLoadingSuministroCheck, setIsLoadingSuministroCheck] = useState(false);
  const [isEditingExistingSuministro, setIsEditingExistingSuministro] = useState(false);

  const logic = useFacturacionIndividualLogic(setFormKeyConceptoGeneral);

  const suministroAguaDefaultValues: SuministroAguaFormValues = useMemo(() => ({
    numeroSuministro: "", lecturaAnterior: undefined, lecturaActual: undefined, montoTotalRecibo: undefined,
    lecturasEtapas: [],
    lecturasAreasComunes: [],
    lecturasGaritas: [],
  }), []);

  const suministroAguaForm = useForm<SuministroAguaFormValues>({
    resolver: zodResolver(suministroAguaSchema),
    defaultValues: suministroAguaDefaultValues, mode: "onBlur",
  });

  const { fields: etapasLecturasFields, append: appendEtapaLectura, remove: removeEtapaLectura, replace: replaceEtapasLecturas } = useFieldArray({ control: suministroAguaForm.control, name: "lecturasEtapas" });
  const { fields: areasComunesFields, append: appendAreaComun, remove: removeAreaComun, replace: replaceAreasComunes } = useFieldArray({ control: suministroAguaForm.control, name: "lecturasAreasComunes" });
  const { fields: garitasFields, append: appendGarita, remove: removeGarita, replace: replaceGaritas } = useFieldArray({ control: suministroAguaForm.control, name: "lecturasGaritas" });

  const watchedNumeroSuministro = suministroAguaForm.watch("numeroSuministro");
  const watchedLecturaAnteriorSuministro = suministroAguaForm.watch("lecturaAnterior");
  const watchedLecturaActualSuministro = suministroAguaForm.watch("lecturaActual");
  const watchedMontoTotalRecibo = suministroAguaForm.watch("montoTotalRecibo");
  const watchedLecturasEtapas = suministroAguaForm.watch("lecturasEtapas");
  const watchedLecturasAreasComunes = suministroAguaForm.watch("lecturasAreasComunes");
  const watchedLecturasGaritas = suministroAguaForm.watch("lecturasGaritas");


  const consumoCalculadoSuministro = useMemo(() => {
    const la = parseFloat(String(watchedLecturaAnteriorSuministro));
    const lc = parseFloat(String(watchedLecturaActualSuministro));
    return (!isNaN(la) && !isNaN(lc) && lc >= la) ? parseFloat((lc - la).toFixed(3)) : 0;
  }, [watchedLecturaAnteriorSuministro, watchedLecturaActualSuministro]);

  const precioM3CalculadoSuministro = useMemo(() => {
    const monto = parseFloat(String(watchedMontoTotalRecibo));
    return (!isNaN(monto) && monto > 0 && consumoCalculadoSuministro > 0) ? parseFloat((monto / consumoCalculadoSuministro).toFixed(3)) : 0;
  }, [watchedMontoTotalRecibo, consumoCalculadoSuministro]);

  const memoizedDropdownOptionsEtapas = useMemo(() => (logic.etapasDisponibles || []).map(etapa => ({ value: etapa.id, label: `${etapa.nombre}` })), [logic.etapasDisponibles]);
  const memoizedDropdownOptionsAreasComunes = useMemo(() => (logic.etapasDisponibles || []).flatMap(etapa => etapa.nombreAreaComun ? [{ value: `ac:${etapa.id}:${etapa.nombreAreaComun}`, label: `${etapa.nombreAreaComun} (Etapa: ${etapa.nombre.replace(/^Etapa\s+/i, '')})` }] : []), [JSON.stringify(logic.etapasDisponibles.map(e=>({id:e.id, nombre:e.nombre, nombreAreaComun:e.nombreAreaComun})))]);
  const memoizedDropdownOptionsGaritas = useMemo(() => (logic.etapasDisponibles || []).flatMap(etapa => etapa.nombreGarita ? [{ value: `ga:${etapa.id}:${etapa.nombreGarita}`, label: `${etapa.nombreGarita} (Etapa: ${etapa.nombre.replace(/^Etapa\s+/i, '')})` }] : []), [JSON.stringify(logic.etapasDisponibles.map(e=>({id:e.id, nombre:e.nombre, nombreGarita:e.nombreGarita})))]);


  const totalCostoEstimadoEtapasConLectura = useMemo(() => {
    if (!watchedLecturasEtapas || watchedLecturasEtapas.length === 0) return 0;
    return watchedLecturasEtapas.reduce((sum, etapa) => {
      const la = Number(etapa.lecturaAnterior); const lc = Number(etapa.lecturaActual);
      if (etapa.etapaId && !isNaN(la) && !isNaN(lc) && lc >= la && precioM3CalculadoSuministro > 0) {
        return sum + ((lc - la) * precioM3CalculadoSuministro);
      } return sum;
    }, 0);
  }, [JSON.stringify(watchedLecturasEtapas), precioM3CalculadoSuministro]);

  const tieneLecturaPropiaFlagsAC = useMemo(() => (watchedLecturasAreasComunes || []).map(ac => ac.tieneLecturaPropia), [JSON.stringify(watchedLecturasAreasComunes)]);
  const totalCostoEstimadoAreasComunesConLectura = useMemo(() => {
    if (!watchedLecturasAreasComunes || watchedLecturasAreasComunes.length === 0) return 0;
    return watchedLecturasAreasComunes.reduce((sum, ac) => {
      if (ac.areaComunSelectionKey && ac.tieneLecturaPropia) {
        const la = Number(ac.lecturaAnterior); const lc = Number(ac.lecturaActual);
        if (!isNaN(la) && !isNaN(lc) && lc >= la && precioM3CalculadoSuministro > 0) {
          return sum + ((lc - la) * precioM3CalculadoSuministro);
        }
      } return sum;
    }, 0);
  }, [JSON.stringify(watchedLecturasAreasComunes), precioM3CalculadoSuministro, JSON.stringify(tieneLecturaPropiaFlagsAC)]);

  const tieneLecturaPropiaFlagsGA = useMemo(() => (watchedLecturasGaritas || []).map(ga => ga.tieneLecturaPropia), [JSON.stringify(watchedLecturasGaritas)]);
  const totalCostoEstimadoGaritasConLectura = useMemo(() => {
    if (!watchedLecturasGaritas || watchedLecturasGaritas.length === 0) return 0;
    return watchedLecturasGaritas.reduce((sum, ga) => {
      if (ga.garitaSelectionKey && ga.tieneLecturaPropia) {
        const la = Number(ga.lecturaAnterior); const lc = Number(ga.lecturaActual);
        if (!isNaN(la) && !isNaN(lc) && lc >= la && precioM3CalculadoSuministro > 0) {
          return sum + ((lc - la) * precioM3CalculadoSuministro);
        }
      } return sum;
    }, 0);
  }, [JSON.stringify(watchedLecturasGaritas), precioM3CalculadoSuministro, JSON.stringify(tieneLecturaPropiaFlagsGA)]);

  const montoRestanteParaDistribucionEquitativa = useMemo(() => {
    const montoTotalReciboNum = parseFloat(String(watchedMontoTotalRecibo)) || 0;
    const totalCostosMedidos = totalCostoEstimadoEtapasConLectura + totalCostoEstimadoAreasComunesConLectura + totalCostoEstimadoGaritasConLectura;
    const restante = Math.max(0, montoTotalReciboNum - totalCostosMedidos);
    return restante;
  }, [watchedMontoTotalRecibo, totalCostoEstimadoEtapasConLectura, totalCostoEstimadoAreasComunesConLectura, totalCostoEstimadoGaritasConLectura]);

  const totalUnidadesSinLecturaParaDistribuirResto = useMemo(() => {
    let count = 0;
    if (watchedLecturasAreasComunes) count += (watchedLecturasAreasComunes || []).filter(ac => ac.areaComunSelectionKey && !ac.tieneLecturaPropia).length;
    if (watchedLecturasGaritas) count += (watchedLecturasGaritas || []).filter(g => g.garitaSelectionKey && !g.tieneLecturaPropia).length;
    return count;
  }, [JSON.stringify(watchedLecturasAreasComunes), JSON.stringify(watchedLecturasGaritas)]);

  const costoEstimadoPorUnidadSinLectura = useMemo(() => {
    const costo = (totalUnidadesSinLecturaParaDistribuirResto > 0 && montoRestanteParaDistribucionEquitativa >= 0)
      ? montoRestanteParaDistribucionEquitativa / totalUnidadesSinLecturaParaDistribuirResto
      : 0;
    return costo;
  }, [montoRestanteParaDistribucionEquitativa, totalUnidadesSinLecturaParaDistribuirResto]);


  const checkIfSuministroExistsAndLoad = useCallback(async (numeroSuministro: string) => {
    if (!selectedCondominio?.id || !numeroSuministro.trim()) {
      setSuministroPrincipalExistsError(null);
      setIsEditingExistingSuministro(false);
      // Reset only if it's a new number being typed, keep otherwise for manual clear
      // suministroAguaForm.reset({ ...suministroAguaDefaultValues, numeroSuministro: numeroSuministro.trim() });
      return false;
    }
    setIsLoadingSuministroCheck(true);
    setSuministroPrincipalExistsError(null);
    setIsEditingExistingSuministro(false);

    const today = new Date();
    const year = today.getFullYear();
    const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    const docPath = `condominios/${selectedCondominio.id}/Agua/${currentYearMonth}/Suministros/${numeroSuministro.trim()}`;

    try {
      const docSnap = await getDoc(doc(db, docPath));
      if (docSnap.exists()) {
        const data = docSnap.data() as SuministroAguaDataFirestore;
        
        // Transform Firestore data to form values
        const formData: SuministroAguaFormValues = {
          numeroSuministro: data.numeroSuministroPrincipal || numeroSuministro.trim(),
          lecturaAnterior: data.lecturaMedidorGeneralAnterior,
          lecturaActual: data.lecturaMedidorGeneralActual,
          montoTotalRecibo: data.montoTotalReciboAgua,
          lecturasEtapas: (data.lecturasEtapas || []).map(le => ({
            id: `etapa-${Date.now()}-${Math.random()}`, // Generate client-side ID
            etapaId: le.etapaId || undefined,
            nombreUnidad: le.nombreUnidad || undefined,
            tieneLecturaPropia: true, // Always true for etapas
            lecturaAnterior: le.lecturaAnterior,
            lecturaActual: le.lecturaActual,
          })),
          lecturasAreasComunes: (data.lecturasAreasComunes || []).map(lac => ({
            id: `ac-${Date.now()}-${Math.random()}`,
            etapaId: lac.etapaId || undefined,
            areaComunSelectionKey: lac.areaComunSelectionKey || undefined,
            nombreUnidad: lac.nombreUnidad || undefined,
            tieneLecturaPropia: lac.tieneLecturaPropia ?? false,
            lecturaAnterior: lac.lecturaAnterior,
            lecturaActual: lac.lecturaActual,
            distribucionCosto: lac.distribucionCosto || 'porcentaje',
            numeroUnidadesParaDistribucion: lac.numeroUnidadesParaDistribucion,
          })),
           lecturasGaritas: (data.lecturasGaritas || []).map(lg => ({
            id: `ga-${Date.now()}-${Math.random()}`,
            etapaId: lg.etapaId || undefined,
            garitaSelectionKey: lg.garitaSelectionKey || undefined,
            nombreUnidad: lg.nombreUnidad || undefined,
            tieneLecturaPropia: lg.tieneLecturaPropia ?? false,
            lecturaAnterior: lg.lecturaAnterior,
            lecturaActual: lg.lecturaActual,
            distribucionCosto: lg.distribucionCosto || 'porcentaje',
            numeroUnidadesParaDistribucion: lg.numeroUnidadesParaDistribucion,
          })),
        };
        suministroAguaForm.reset(formData);
        setSuministroPrincipalExistsError(`Datos existentes para el suministro N° ${numeroSuministro.trim()} cargados. Puedes editar y actualizar.`);
        setIsEditingExistingSuministro(true);
        return true;
      } else {
        // Suministro no existe, resetear campos excepto el numeroSuministro
         const currentNumero = suministroAguaForm.getValues("numeroSuministro");
         suministroAguaForm.reset({ ...suministroAguaDefaultValues, numeroSuministro: currentNumero });
         setIsEditingExistingSuministro(false);
        return false;
      }
    } catch (error) {
      console.error("Error checking/loading suministro existence:", error);
      toast({ title: "Error", description: "No se pudo verificar/cargar el número de suministro.", variant: "destructive" });
      setIsEditingExistingSuministro(false);
      return false; 
    } finally {
      setIsLoadingSuministroCheck(false);
    }
  }, [selectedCondominio?.id, toast, suministroAguaForm, suministroAguaDefaultValues]);

  const handleNumeroSuministroBlur = async (numero: string) => {
    if (numero && numero.trim()) {
      await checkIfSuministroExistsAndLoad(numero.trim());
    } else {
      setSuministroPrincipalExistsError(null);
      setIsEditingExistingSuministro(false);
      suministroAguaForm.reset(suministroAguaDefaultValues);
    }
  };


  const onSubmitSuministroAgua = async (data: SuministroAguaFormValues) => {
    if (!selectedCondominio?.id) { toast({ title: "Error", description: "No hay condominio seleccionado.", variant: "destructive" }); return; }
    if (!data.numeroSuministro || data.numeroSuministro.trim() === "") {
        toast({ title: "Error", description: "El Número de Suministro Principal es obligatorio.", variant: "destructive" });
        return;
    }
    setIsSubmittingSuministro(true);

    // Final check before saving - only necessary if not relying on form state from onBlur loading
    if (!isEditingExistingSuministro) {
        const suministroExistsForSave = await checkIfSuministroExistsAndLoad(data.numeroSuministro.trim());
        // If it exists AND we weren't already editing it (i.e., it was loaded by this final check),
        // it means another user might have created it. For now, we'll allow overwriting via merge:true.
        // A more robust solution might involve a "version" field or more complex conflict resolution.
        if (suministroExistsForSave && !isEditingExistingSuministro) {
            toast({
                title: "Aviso: Datos Cargados",
                description: `Se encontraron datos para el suministro N° ${data.numeroSuministro.trim()}. Se actualizará con la información actual del formulario.`,
                variant: "default",
                duration: 7000,
            });
            // No need to return, form is now populated, submission will act as update.
        }
    }


    const mapLecturasToFirestore = (
      lecturas: SuministroAguaFormValues['lecturasEtapas'] | SuministroAguaFormValues['lecturasAreasComunes'] | SuministroAguaFormValues['lecturasGaritas'],
      defaultTipoUnidad: LecturaDetalladaFirestore['tipoUnidad'],
      selectionKeyField: 'areaComunSelectionKey' | 'garitaSelectionKey' | null // 'etapaId' handled differently
    ): LecturaDetalladaFirestore[] => (lecturas || []).map(lectura => {
      let consumoUnidad: number | null = null; let costoDirectoUnidad: number | null = null;
      const esEtapa = defaultTipoUnidad === 'etapa_medidor_general';
      const tieneLecturaPropiaFinal = esEtapa ? true : !!lectura.tieneLecturaPropia;

      if (tieneLecturaPropiaFinal && lectura.lecturaActual !== undefined && lectura.lecturaActual !== null && lectura.lecturaAnterior !== undefined && lectura.lecturaAnterior !== null && !isNaN(Number(lectura.lecturaActual)) && !isNaN(Number(lectura.lecturaAnterior))) {
        const la = Number(lectura.lecturaAnterior); const lc = Number(lectura.lecturaActual);
        if (lc >= la) { consumoUnidad = lc - la; if (precioM3CalculadoSuministro > 0) costoDirectoUnidad = consumoUnidad * precioM3CalculadoSuministro; }
      } else if (!tieneLecturaPropiaFinal) {
         costoDirectoUnidad = costoEstimadoPorUnidadSinLectura;
         consumoUnidad = 0; // Consumo es 0 si no hay lectura propia, costo viene de distribución.
      }

      let finalEtapaId: string | null = null; let finalNombreUnidad: string | null = null; let finalEtapaNombre: string | null = null;
      let finalAreaComunSelectionKey: string | null = null;
      let finalGaritaSelectionKey: string | null = null;

      if (esEtapa && lectura.etapaId) {
        finalEtapaId = lectura.etapaId;
        const etapaOriginal = logic.etapasDisponibles.find(e => e.id === lectura.etapaId);
        finalNombreUnidad = etapaOriginal?.nombre || lectura.nombreUnidad || null;
        finalEtapaNombre = etapaOriginal?.nombre || null;
      } else if (selectionKeyField === 'areaComunSelectionKey' && lectura.areaComunSelectionKey) {
        finalAreaComunSelectionKey = lectura.areaComunSelectionKey;
        const parts = finalAreaComunSelectionKey.split(':');
        if (parts.length === 3) { finalEtapaId = parts[1]; finalNombreUnidad = parts[2]; const etapaOriginal = logic.etapasDisponibles.find(e => e.id === finalEtapaId); finalEtapaNombre = etapaOriginal?.nombre || null; }
        else { finalNombreUnidad = lectura.nombreUnidad || null; }
      } else if (selectionKeyField === 'garitaSelectionKey' && lectura.garitaSelectionKey) {
        finalGaritaSelectionKey = lectura.garitaSelectionKey;
        const parts = finalGaritaSelectionKey.split(':');
        if (parts.length === 3) { finalEtapaId = parts[1]; finalNombreUnidad = parts[2]; const etapaOriginal = logic.etapasDisponibles.find(e => e.id === finalEtapaId); finalEtapaNombre = etapaOriginal?.nombre || null; }
        else { finalNombreUnidad = lectura.nombreUnidad || null; }
      } else { // Fallback si no hay selectionKey pero se espera (no debería pasar con validación)
        finalEtapaId = lectura.etapaId || null; finalNombreUnidad = lectura.nombreUnidad || null;
      }

      return {
        id: lectura.id, // Mantener ID de cliente si existe, para la UI
        etapaId: finalEtapaId, etapaNombre: finalEtapaNombre, 
        areaComunSelectionKey: finalAreaComunSelectionKey,
        garitaSelectionKey: finalGaritaSelectionKey,
        tipoUnidad: defaultTipoUnidad, nombreUnidad: finalNombreUnidad,
        tieneLecturaPropia: tieneLecturaPropiaFinal,
        lecturaAnterior: (tieneLecturaPropiaFinal && typeof lectura.lecturaAnterior === 'number') ? lectura.lecturaAnterior : null,
        lecturaActual: (tieneLecturaPropiaFinal && typeof lectura.lecturaActual === 'number') ? lectura.lecturaActual : null,
        consumoCalculado: (tieneLecturaPropiaFinal && typeof consumoUnidad === 'number') ? consumoUnidad : (tieneLecturaPropiaFinal === false ? 0 : null),
        costoDirectoCalculado: (typeof costoDirectoUnidad === 'number' && !isNaN(costoDirectoUnidad)) ? costoDirectoUnidad : null,
        distribucionCosto: esEtapa ? null : (lectura.distribucionCosto || 'porcentaje'),
        numeroUnidadesParaDistribucion: esEtapa ? null : ((lectura.distribucionCosto === 'numero_unidades' && typeof lectura.numeroUnidadesParaDistribucion === 'number') ? lectura.numeroUnidadesParaDistribucion : null),
      };
    });

    try {
      const today = new Date(); const year = today.getFullYear(); const month = (today.getMonth() + 1).toString().padStart(2, '0');
      const currentYearMonth = `${year}-${month}`;
      const docPath = `condominios/${selectedCondominio.id}/Agua/${currentYearMonth}/Suministros/${data.numeroSuministro.trim()}`;

      const dataToSave: SuministroAguaDataFirestore = {
        numeroSuministroPrincipal: data.numeroSuministro.trim(),
        fechaReciboAgua: Timestamp.now(), // O tomar de un input de fecha si se añade
        lecturaMedidorGeneralAnterior: data.lecturaAnterior,
        lecturaMedidorGeneralActual: data.lecturaActual,
        consumoMedidorGeneral: consumoCalculadoSuministro,
        montoTotalReciboAgua: data.montoTotalRecibo,
        precioAguaM3Calculado: precioM3CalculadoSuministro,
        datosReciboAguaUpdatedAt: Timestamp.now(),
        lecturasEtapas: (data.lecturasEtapas && data.lecturasEtapas.length > 0) ? mapLecturasToFirestore(data.lecturasEtapas, 'etapa_medidor_general', null) : [],
        lecturasAreasComunes: (data.lecturasAreasComunes && data.lecturasAreasComunes.length > 0) ? mapLecturasToFirestore(data.lecturasAreasComunes, 'area_comun_medidor', 'areaComunSelectionKey') : [],
        lecturasGaritas: (data.lecturasGaritas && data.lecturasGaritas.length > 0) ? mapLecturasToFirestore(data.lecturasGaritas, 'garita_medidor', 'garitaSelectionKey') : [],
      };
      await setDoc(doc(db, docPath), dataToSave, { merge: true });
      toast({ title: isEditingExistingSuministro ? "Datos del Recibo de Agua Actualizados" : "Datos del Recibo de Agua Guardados", description: `Para suministro N° ${data.numeroSuministro.trim()}. Precio: S/. ${precioM3CalculadoSuministro.toFixed(3)}/m³.` });
      
      // No resetear el formulario si se está editando, para que el usuario vea los datos guardados.
      // Solo resetear a valores por defecto si NO se estaba editando (es decir, era una nueva entrada)
      if (!isEditingExistingSuministro) {
        suministroAguaForm.reset(suministroAguaDefaultValues);
      }
      // Forzar re-render del formulario de suministro para limpiar estados si es necesario, o simplemente para reflejar
      // que la operación terminó. Si `isEditingExistingSuministro` es true, la forma ya está con los datos "guardados".
      setFormKeySuministro(Date.now());
      setIsSuministroConfirmOpen(false); setSuministroDataForDialog(null);
      // No limpiar suministroPrincipalExistsError si se está editando, para que el mensaje de "Datos existentes cargados" persista.
      // setSuministroPrincipalExistsError(null); 
      //setIsEditingExistingSuministro(true); // After save, we are technically editing the existing record if user makes more changes.
    } catch (error: any) { console.error("Error guardando datos del recibo de agua:", error); toast({ title: "Error al Guardar", description: error.message || "No se pudo guardar la información del recibo de agua.", variant: "destructive" });
    } finally { setIsSubmittingSuministro(false); }
  };

  const handleTriggerSuministroSave = () => {
    suministroAguaForm.trigger().then(isValid => {
      if (isValid && !isLoadingSuministroCheck && (isEditingExistingSuministro || !suministroPrincipalExistsError)) {
        setSuministroDataForDialog(suministroAguaForm.getValues());
        setIsSuministroConfirmOpen(true);
      }
      else {
        let errorMsg = "Por favor, revisa los campos marcados con errores.";
        if (suministroPrincipalExistsError && !isEditingExistingSuministro) { // Solo mostrar error de "ya existe" si no estamos ya editando
            errorMsg = suministroPrincipalExistsError;
        }
        toast({ title: "Formulario Inválido", description: errorMsg , variant: "destructive" });
        suministroAguaForm.handleSubmit(() => {}, (errors) => { console.log("Errores validación suministro:", errors); })();
      }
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

  useEffect(() => {
    // Reset to default when condominio or mode changes, but preserve numeroSuministro if user was typing it
    const currentNumeroSuministro = suministroAguaForm.getValues("numeroSuministro");
    suministroAguaForm.reset({
        ...suministroAguaDefaultValues,
        numeroSuministro: modoFacturacion === 'agua' ? currentNumeroSuministro : "",
    });
    setSuministroPrincipalExistsError(null);
    setIsEditingExistingSuministro(false);
    // Si el modo cambia y había un número de suministro, verificarlo
    if (modoFacturacion === 'agua' && currentNumeroSuministro && currentNumeroSuministro.trim()) {
        checkIfSuministroExistsAndLoad(currentNumeroSuministro.trim());
    }
  }, [selectedCondominio, modoFacturacion, suministroAguaForm, suministroAguaDefaultValues, checkIfSuministroExistsAndLoad]);


  if (isLoadingCondominio) return (<div className="flex flex-col items-center justify-center h-64"><Loader2 className="h-12 w-12 animate-spin text-primary mb-4" /><p className="text-muted-foreground">Cargando...</p></div>);

  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor', 'administrador']}>
      <div className="flex flex-col gap-5 items-center">
        <div className="bg-secondary p-3 rounded-2xl shadow-md w-full max-w-5xl"><div className="flex items-center gap-2"><FileText className="h-6 w-6 text-primary" /><h1 className="text-xl font-bold text-foreground">Facturación Individual y Conceptos de Gasto</h1></div></div>
        <ModoFacturacionSelector modoFacturacion={modoFacturacion} setModoFacturacion={setModoFacturacion} />
        
        {modoFacturacion === 'general' && (
          <FormularioConceptoGeneral
            selectedCondominio={selectedCondominio} role={role} formKey={formKeyConceptoGeneral} methodsCreate={methodsCreate}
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
            key={formKeySuministro}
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
            onNumeroSuministroBlur={handleNumeroSuministroBlur}
            suministroPrincipalExistsError={suministroPrincipalExistsError}
            isLoadingSuministroCheck={isLoadingSuministroCheck}
          />
        )}

        {modoFacturacion === 'general' && selectedCondominio && (
          <>
            <HistorialConceptosTable
              conceptos={historialConceptos}
              condominioNombre={selectedCondominio?.nombre}
              isLoadingConceptos={isLoadingConceptos}
              onEdit={handleEditConcepto}
              onDelete={handleOpenDeleteDialog}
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
              />
            )}
            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle className="flex items-center gap-2"><ShieldAlert className="h-6 w-6 text-destructive" />¿Confirmar Eliminación de Concepto?</AlertDialogTitle>
                  <AlertDialogPrimDescription asChild>
                    <div className="text-justify space-y-2">
                      <div>Estás a punto de eliminar el concepto <strong className="text-foreground">{conceptoAEliminar?.nombre}</strong>. Esta acción <strong className="text-destructive">no se puede deshacer</strong>.</div>
                      <div>Para confirmar, escribe <strong className="text-foreground">eliminar</strong> abajo.</div>
                    </div>
                  </AlertDialogPrimDescription>
                </AlertDialogHeader>
                <div className="py-2">
                  <Label htmlFor="delete-confirm-input" className="sr-only">Confirmar</Label>
                  <Input id="delete-confirm-input" placeholder='Escribe "eliminar"' value={deleteConfirmInput} onChange={(e) => setDeleteConfirmInput(e.target.value)} disabled={isDeleting} className="border-destructive focus:ring-destructive/50" />
                </div>
                <AlertDialogFooter>
                  <AlertDialogCancel onClick={() => setIsDeleteDialogOpen(false)} disabled={isDeleting}>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={confirmDeleteConcepto} disabled={deleteConfirmInput.toLowerCase() !== "eliminar" || isDeleting} className={buttonVariants({ variant: "destructive" })}>
                    {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <TrashIcon className="mr-2 h-4 w-4" />}Eliminar Concepto
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        )}

        {modoFacturacion === 'agua' && selectedCondominio && (
          <Card className="shadow-lg w-full mt-8 max-w-5xl rounded-2xl">
            <CardHeader className="p-4">
              <div className="flex items-center gap-2">
                <Droplets className="h-6 w-6 text-primary" />
                <CardTitle className="text-lg">Historial de Suministros de Agua Registrados (Mes Actual)</CardTitle>
              </div>
              <CardDescription className="text-sm">
                Listado de los registros de suministro de agua para el condominio: {selectedCondominio?.nombre || "N/A"} del mes en curso.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              <p className="text-muted-foreground text-center py-4">
                Funcionalidad para mostrar historial de suministros de agua en desarrollo. Aquí podrás editar registros existentes.
              </p>
            </CardContent>
          </Card>
        )}

        {suministroDataForDialog && (
          <SuministroAguaConfirmDialog
            isOpen={isSuministroConfirmOpen}
            onOpenChange={setIsSuministroConfirmOpen}
            selectedCondominioNombre={selectedCondominio?.nombre}
            suministroDataForDialog={suministroDataForDialog}
            consumoCalculadoSuministro={consumoCalculadoSuministro}
            precioM3CalculadoSuministro={precioM3CalculadoSuministro}
            etapasDisponibles={logic.etapasDisponibles}
            onSubmitSuministroAgua={onSubmitSuministroAgua}
            isSubmittingSuministro={isSubmittingSuministro}
          />
        )}
      </div>
    </ProtectedRouteClient>
  );
}
    
