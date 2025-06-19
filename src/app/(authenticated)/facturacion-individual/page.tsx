
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { FileText, AlertTriangle, Building, Loader2, PlusCircle, Edit, Trash2 as TrashIcon, ShieldAlert, Droplets, Settings2, Calculator, TrendingUp, Hash, Save, Shield, Users, Layers, Aperture, Flame, Dumbbell, PersonStanding, CalendarDays, History, Edit3 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormProvider, useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form } from "@/components/ui/form"; // Removed specific field imports
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";

// Component imports
import ModoFacturacionSelector from '@/components/facturacion-individual/page-specific/ModoFacturacionSelector';
import FormularioConceptoGeneral from '@/components/facturacion-individual/page-specific/FormularioConceptoGeneral';
import FormularioSuministroAgua from '@/components/facturacion-individual/page-specific/FormularioSuministroAgua';
import SuministroAguaConfirmDialog from '@/components/facturacion-individual/page-specific/SuministroAguaConfirmDialog';
import HistorialConceptosTable from '@/components/facturacion-individual/HistorialConceptosTable';
import EditConceptoDialog from '@/components/facturacion-individual/EditConceptoDialog';

import { useFacturacionIndividualLogic, type ConceptoHistorialItem, type ConceptoGastoFormValues, conceptoGastoSchema } from '@/hooks/useFacturacionIndividualLogic';
import { Timestamp, doc, setDoc, getDoc, collection, query, deleteDoc, getDocs, orderBy as fsOrderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import type { EtapaData as FirestoreEtapaData } from '@/app/(authenticated)/condominio/[nombre]/etapas/page';
import type { TorreData as FirestoreTorreData } from '@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page';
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
  lecturaActual?: number | null;
  fechaLecturaAnterior?: Timestamp | null;
  fechaLecturaActual?: Timestamp | null;
  consumoCalculado?: number | null;
  costoDirectoCalculado?: number | null;
  distribucionCosto?: 'numero_unidades' | 'porcentaje' | null;
  numeroUnidadesParaDistribucion?: number | null;
}
export interface SuministroAguaDataFirestore {
  numeroSuministroPrincipal?: string | null;
  fechaReciboAgua?: Timestamp | null;
  lecturaMedidorGeneralAnterior?: number | null;
  fechaLecturaMedidorGeneralAnterior?: Timestamp | null;
  lecturaMedidorGeneralActual?: number | null;
  // fechaLecturaMedidorGeneralActual se infiere de datosReciboAguaUpdatedAt
  consumoMedidorGeneral?: number | null;
  montoTotalReciboAgua?: number | null;
  precioAguaM3Calculado?: number | null;
  datosReciboAguaUpdatedAt?: Timestamp | null;
  lecturasEtapas?: LecturaDetalladaFirestore[];
  lecturasAreasComunes?: LecturaDetalladaFirestore[];
  lecturasGaritas?: LecturaDetalladaFirestore[];
}

export const lecturaEtapaEspecificaSchema = z.object({
  id: z.string().optional(),
  etapaId: z.string({ required_error: "Debes seleccionar una Etapa." }).min(1,"Debes seleccionar una Etapa."),
  nombreUnidad: z.string().max(100, "Máx 100 chars.").optional().nullable(),
  tieneLecturaPropia: z.literal(true).default(true), 
  lecturaAnterior: z.coerce.number({invalid_type_error: "Debe ser un número."}).min(0, "Lectura anterior de etapa debe ser >= 0.").optional().nullable(),
  fechaLecturaAnterior: z.date().optional().nullable(),
  lecturaActual: z.coerce.number({invalid_type_error: "Debe ser un número."}).min(0, "Lectura actual de etapa debe ser >= 0.").optional().nullable(),
}).superRefine((data, ctx) => {
  if (data.lecturaActual === undefined || data.lecturaActual === null || data.lecturaActual < 0) {
      // ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Lect. actual requerida y >= 0.", path: ["lecturaActual"] });
  }
  if (data.lecturaAnterior === undefined || data.lecturaAnterior === null || data.lecturaAnterior < 0) {
      // ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Lect. anterior requerida y >= 0.", path: ["lecturaAnterior"] });
  }
  if (typeof data.lecturaActual === 'number' && typeof data.lecturaAnterior === 'number' && data.lecturaActual < data.lecturaAnterior) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Lect. actual < Lect. anterior.", path: ["lecturaActual"] });
  }
});

export const lecturaDetalladaSchema = z.object({
  id: z.string().optional(),
  etapaId: z.string().optional().nullable(), 
  areaComunSelectionKey: z.string().optional().nullable(),
  garitaSelectionKey: z.string().optional().nullable(),
  nombreUnidad: z.string().max(100, "Máx 100 chars.").optional().nullable(),
  tieneLecturaPropia: z.boolean().optional().default(false),
  lecturaAnterior: z.coerce.number().min(0, "Lectura debe ser >= 0.").optional().nullable(),
  fechaLecturaAnterior: z.date().optional().nullable(),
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
        // ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Lect. anterior de ${itemType} inválida.`, path: ["lecturaAnterior"] });
      }
      if (data.lecturaActual === undefined || data.lecturaActual === null || data.lecturaActual < 0) {
        // ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Lect. actual de ${itemType} inválida.`, path: ["lecturaActual"] });
      }
      if (typeof data.lecturaActual === 'number' && typeof data.lecturaAnterior === 'number' && data.lecturaActual < data.lecturaAnterior) {
         ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Lect. actual < Lect. anterior.`, path: [`lecturaActual`] });
      }
    }
    if (data.distribucionCosto === "numero_unidades") {
        if (data.numeroUnidadesParaDistribucion === undefined || data.numeroUnidadesParaDistribucion === null || data.numeroUnidadesParaDistribucion < 0 || !Number.isInteger(data.numeroUnidadesParaDistribucion)) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: `N° de unidades inválido.`, path: ["numeroUnidadesParaDistribucion"] });
        }
    }
  }
});

export const suministroAguaSchema = z.object({
  numeroSuministro: z.string().min(1, "El número de suministro es obligatorio.").max(50, "Máximo 50 caracteres."),
  lecturaAnterior: z.coerce.number({invalid_type_error: "Debe ser un número."}).min(0, "La lectura anterior debe ser no negativa.").optional().nullable(),
  fechaLecturaMedidorGeneralAnterior: z.date().optional().nullable(),
  lecturaActual: z.coerce.number({invalid_type_error: "Debe ser un número."}).min(0, "La lectura actual debe ser no negativa.").optional().nullable(),
  montoTotalRecibo: z.coerce.number({required_error: "Monto total del recibo es requerido.", invalid_type_error: "Debe ser un número."}).min(0.01, "El monto debe ser mayor a cero.").positive("El monto debe ser positivo.").optional().nullable(),
  lecturasEtapas: z.array(lecturaEtapaEspecificaSchema).optional(),
  lecturasAreasComunes: z.array(lecturaDetalladaSchema).optional(),
  lecturasGaritas: z.array(lecturaDetalladaSchema).optional(),
  isEditingExistingSuministro: z.boolean().optional(),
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

        if (seleccionPrincipalHecha) { 
            if (item.tieneLecturaPropia) {
                if (item.lecturaAnterior === undefined || item.lecturaAnterior === null || item.lecturaAnterior < 0) {
                    // ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Lect. anterior de ${itemType} inválida.`, path: [`${pathPrefix}.lecturaAnterior`] });
                }
                if (item.lecturaActual === undefined || item.lecturaActual === null || item.lecturaActual < 0) {
                    // ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Lect. actual de ${itemType} inválida.`, path: [`${pathPrefix}.lecturaActual`] });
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

    const montoTotalReciboPrincipal = parseFloat(String(data.montoTotalRecibo)) || 0;
    const lectAntPrincipal = parseFloat(String(data.lecturaAnterior)) || 0;
    const lectActPrincipal = parseFloat(String(data.lecturaActual)) || 0;
    let sumaConsumosDetalladosM3 = 0;
    let sumaCostosDetalladosConMedidor = 0;

    if (montoTotalReciboPrincipal > 0 && lectActPrincipal >= lectAntPrincipal) {
        const consumoPrincipal = lectActPrincipal - lectAntPrincipal;

        if (consumoPrincipal > 0) { 
            const precioM3Principal = montoTotalReciboPrincipal / consumoPrincipal;

            (data.lecturasEtapas || []).forEach(etapa => {
                const la = parseFloat(String(etapa.lecturaAnterior));
                const lc = parseFloat(String(etapa.lecturaActual));
                if (!isNaN(la) && !isNaN(lc) && lc >= la) {
                    const consumoEtapa = lc - la;
                    sumaConsumosDetalladosM3 += consumoEtapa;
                    sumaCostosDetalladosConMedidor += consumoEtapa * precioM3Principal;
                }
            });

            (data.lecturasAreasComunes || []).forEach(ac => {
                if (ac.tieneLecturaPropia) {
                    const la = parseFloat(String(ac.lecturaAnterior));
                    const lc = parseFloat(String(ac.lecturaActual));
                    if (!isNaN(la) && !isNaN(lc) && lc >= la) {
                        const consumoAC = lc - la;
                        sumaConsumosDetalladosM3 += consumoAC;
                        sumaCostosDetalladosConMedidor += consumoAC * precioM3Principal;
                    }
                }
            });

            (data.lecturasGaritas || []).forEach(ga => {
                if (ga.tieneLecturaPropia) {
                    const la = parseFloat(String(ga.lecturaAnterior));
                    const lc = parseFloat(String(ga.lecturaActual));
                    if (!isNaN(la) && !isNaN(lc) && lc >= la) {
                        const consumoGA = lc - la;
                        sumaConsumosDetalladosM3 += consumoGA;
                        sumaCostosDetalladosConMedidor += consumoGA * precioM3Principal;
                    }
                }
            });
            
            if (sumaCostosDetalladosConMedidor > montoTotalReciboPrincipal + 0.01) { 
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: `Suma de costos de unidades con medidor (S/. ${sumaCostosDetalladosConMedidor.toFixed(2)}) excede el Monto Total del Recibo Principal (S/. ${montoTotalReciboPrincipal.toFixed(2)}).`,
                    path: ["montoTotalRecibo"], 
                });
            }
             if (sumaConsumosDetalladosM3 > consumoPrincipal + 0.001) { 
                 ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: `Suma de consumos de unidades con medidor (${sumaConsumosDetalladosM3.toFixed(3)} m³) excede el Consumo del Suministro Principal (${consumoPrincipal.toFixed(3)} m³). Revisa las lecturas.`,
                    path: ["lecturaActual"],
                });
            }
        } else if (consumoPrincipal === 0 && sumaConsumosDetalladosM3 > 0) { 
           ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `El consumo del suministro principal es 0 m³, pero hay consumos registrados en unidades detalladas (${sumaConsumosDetalladosM3.toFixed(3)} m³). Esto es inconsistente.`,
              path: ["lecturaActual"],
          });
        }
    }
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
  const [isSuministroPrincipalCerrado, setIsSuministroPrincipalCerrado] = useState(false);
  const [initialAnteriorShouldBeLocked, setInitialAnteriorShouldBeLocked] = useState(false);
  const [forceUnlockAllSubUnitAnteriores, setForceUnlockAllSubUnitAnteriores] = useState(false);


  const [historialSuministrosAgua, setHistorialSuministrosAgua] = useState<SuministroAguaDataFirestore[]>([]);
  const [isLoadingHistorialSuministros, setIsLoadingHistorialSuministros] = useState(false);
  const [suministroAguaAEliminar, setSuministroAguaAEliminar] = useState<SuministroAguaDataFirestore | null>(null);
  const [isDeleteSuministroAguaDialogOpen, setIsDeleteSuministroAguaDialogOpen] = useState(false);
  const [deleteSuministroAguaConfirmInput, setDeleteSuministroAguaConfirmInput] = useState("");
  const [isDeletingSuministroAgua, setIsDeletingSuministroAgua] = useState(false);

  const logic = useFacturacionIndividualLogic(setFormKeyConceptoGeneral);

  const suministroAguaDefaultValues = useMemo<SuministroAguaFormValues>(() => ({
    numeroSuministro: "", lecturaAnterior: undefined, fechaLecturaMedidorGeneralAnterior: undefined, lecturaActual: undefined, montoTotalRecibo: undefined,
    lecturasEtapas: [],
    lecturasAreasComunes: [],
    lecturasGaritas: [],
    isEditingExistingSuministro: false,
  }), []);

  const suministroAguaForm = useForm<SuministroAguaFormValues>({
    resolver: zodResolver(suministroAguaSchema),
    defaultValues: suministroAguaDefaultValues, mode: "onBlur",
  });

  const { fields: etapasLecturasFields, append: appendEtapaLectura, remove: removeEtapaLectura } = useFieldArray({ control: suministroAguaForm.control, name: "lecturasEtapas" });
  const { fields: areasComunesFields, append: appendAreaComun, remove: removeAreaComun } = useFieldArray({ control: suministroAguaForm.control, name: "lecturasAreasComunes" });
  const { fields: garitasFields, append: appendGarita, remove: removeGarita } = useFieldArray({ control: suministroAguaForm.control, name: "lecturasGaritas" });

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

  const memoizedDropdownOptionsEtapas = useMemo(() => (logic.etapasDisponibles || []).map(etapa => ({ value: etapa.id, label: `${etapa.nombre}` })), [JSON.stringify(logic.etapasDisponibles)]);
  const memoizedDropdownOptionsAreasComunes = useMemo(() => (logic.etapasDisponibles || []).flatMap(etapa => etapa.nombreAreaComun ? [{ value: `ac:${etapa.id}:${etapa.nombreAreaComun}`, label: `${etapa.nombreAreaComun} (Etapa: ${etapa.nombre.replace(/^Etapa\s+/i, '')})` }] : []), [JSON.stringify(logic.etapasDisponibles.map(e=>({id:e.id, nombre:e.nombre, nombreAreaComun:e.nombreAreaComun})))]);
  const memoizedDropdownOptionsGaritas = useMemo(() => (logic.etapasDisponibles || []).flatMap(etapa => etapa.nombreGarita ? [{ value: `ga:${etapa.id}:${etapa.nombreGarita}`, label: `${etapa.nombreGarita} (Etapa: ${etapa.nombre.replace(/^Etapa\s+/i, '')})` }] : []), [JSON.stringify(logic.etapasDisponibles.map(e=>({id:e.id, nombre:e.nombre, nombreGarita:e.nombreGarita})))]);

  const totalCostoEstimadoEtapasConLectura = useMemo(() => {
    if (!watchedLecturasEtapas || watchedLecturasEtapas.length === 0 || precioM3CalculadoSuministro <=0) return 0;
    return watchedLecturasEtapas.reduce((sum, etapa) => {
      const la = Number(etapa.lecturaAnterior); const lc = Number(etapa.lecturaActual);
      if (etapa.etapaId && !isNaN(la) && !isNaN(lc) && lc >= la) {
        return sum + ((lc - la) * precioM3CalculadoSuministro);
      } return sum;
    }, 0);
  }, [JSON.stringify(watchedLecturasEtapas), precioM3CalculadoSuministro]);

  const tieneLecturaPropiaFlagsAC = useMemo(() => (watchedLecturasAreasComunes || []).map(ac => ac.tieneLecturaPropia), [JSON.stringify(watchedLecturasAreasComunes)]);
  const totalCostoEstimadoAreasComunesConLectura = useMemo(() => {
    if (!watchedLecturasAreasComunes || watchedLecturasAreasComunes.length === 0 || precioM3CalculadoSuministro <=0) return 0;
    return watchedLecturasAreasComunes.reduce((sum, ac) => {
      if (ac.areaComunSelectionKey && ac.tieneLecturaPropia) {
        const la = Number(ac.lecturaAnterior); const lc = Number(ac.lecturaActual);
        if (!isNaN(la) && !isNaN(lc) && lc >= la) {
          return sum + ((lc - la) * precioM3CalculadoSuministro);
        }
      } return sum;
    }, 0);
  }, [JSON.stringify(watchedLecturasAreasComunes), precioM3CalculadoSuministro, JSON.stringify(tieneLecturaPropiaFlagsAC)]);

  const tieneLecturaPropiaFlagsGA = useMemo(() => (watchedLecturasGaritas || []).map(ga => ga.tieneLecturaPropia), [JSON.stringify(watchedLecturasGaritas)]);
  const totalCostoEstimadoGaritasConLectura = useMemo(() => {
    if (!watchedLecturasGaritas || watchedLecturasGaritas.length === 0 || precioM3CalculadoSuministro <=0) return 0;
    return watchedLecturasGaritas.reduce((sum, ga) => {
      if (ga.garitaSelectionKey && ga.tieneLecturaPropia) {
        const la = Number(ga.lecturaAnterior); const lc = Number(ga.lecturaActual);
        if (!isNaN(la) && !isNaN(lc) && lc >= la) {
          return sum + ((lc - la) * precioM3CalculadoSuministro);
        }
      } return sum;
    }, 0);
  }, [JSON.stringify(watchedLecturasGaritas), precioM3CalculadoSuministro, JSON.stringify(tieneLecturaPropiaFlagsGA)]);

  const montoRestanteParaDistribucionEquitativa = useMemo(() => {
    const montoTotalReciboNum = parseFloat(String(watchedMontoTotalRecibo)) || 0;
    const totalCostosMedidos = totalCostoEstimadoEtapasConLectura + totalCostoEstimadoAreasComunesConLectura + totalCostoEstimadoGaritasConLectura;
    const restante = montoTotalReciboNum - totalCostosMedidos; 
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

  const fetchHistorialSuministrosAgua = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setHistorialSuministrosAgua([]);
      return;
    }
    setIsLoadingHistorialSuministros(true);
    const today = new Date();
    const year = today.getFullYear();
    const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    const suministrosPath = `condominios/${selectedCondominio.id}/Agua/${currentYearMonth}/Suministros`;
    
    try {
      const q = query(collection(db, suministrosPath), fsOrderBy("datosReciboAguaUpdatedAt", "desc"));
      const querySnapshot = await getDocs(q);
      const fetchedSuministros: SuministroAguaDataFirestore[] = querySnapshot.docs.map(docSnap => ({
        ...(docSnap.data() as SuministroAguaDataFirestore),
        numeroSuministroPrincipal: docSnap.id, 
      }));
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

  const checkIfSuministroExistsAndLoad = useCallback(async (numeroSuministro: string): Promise<boolean> => {
    if (!selectedCondominio?.id || !numeroSuministro.trim()) {
      setSuministroPrincipalExistsError(null);
      setIsEditingExistingSuministro(false);
      setIsSuministroPrincipalCerrado(false);
      setInitialAnteriorShouldBeLocked(false);
      suministroAguaForm.reset({...suministroAguaDefaultValues, numeroSuministro: numeroSuministro.trim()});
      setForceUnlockAllSubUnitAnteriores(false); // Reset force unlock
      return false;
    }
    setIsLoadingSuministroCheck(true);
    setSuministroPrincipalExistsError(null);
    setIsEditingExistingSuministro(false);
    setIsSuministroPrincipalCerrado(false);
    setInitialAnteriorShouldBeLocked(false);
    setForceUnlockAllSubUnitAnteriores(false); // Reset force unlock

    const today = new Date();
    const year = today.getFullYear();
    const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    const docPath = `condominios/${selectedCondominio.id}/Agua/${currentYearMonth}/Suministros/${numeroSuministro.trim()}`;

    try {
      const docSnap = await getDoc(doc(db, docPath));
      if (docSnap.exists()) {
        const data = docSnap.data() as SuministroAguaDataFirestore;
        
        const mapLecturaToForm = (lectura: LecturaDetalladaFirestore) => ({
          ...lectura,
          fechaLecturaAnterior: lectura.fechaLecturaAnterior?.toDate() || undefined,
        });
        
        const formData: SuministroAguaFormValues = {
          numeroSuministro: data.numeroSuministroPrincipal || numeroSuministro.trim(),
          lecturaAnterior: data.lecturaMedidorGeneralAnterior,
          fechaLecturaMedidorGeneralAnterior: data.fechaLecturaMedidorGeneralAnterior?.toDate() || undefined,
          lecturaActual: data.lecturaMedidorGeneralActual,
          montoTotalRecibo: data.montoTotalReciboAgua,
          lecturasEtapas: (data.lecturasEtapas || []).map(mapLecturaToForm),
          lecturasAreasComunes: (data.lecturasAreasComunes || []).map(mapLecturaToForm),
          lecturasGaritas: (data.lecturasGaritas || []).map(mapLecturaToForm),
          isEditingExistingSuministro: true,
        };
        suministroAguaForm.reset(formData);
        setIsEditingExistingSuministro(true);
        setInitialAnteriorShouldBeLocked(formData.lecturaAnterior !== undefined && formData.lecturaAnterior !== null);
        
        if (data.lecturaMedidorGeneralActual !== undefined && data.lecturaMedidorGeneralActual !== null) {
            setSuministroPrincipalExistsError(`Suministro N° ${numeroSuministro.trim()} YA TIENE LECTURA ACTUAL. Solo se pueden editar lecturas/fechas anteriores o detalles de sub-unidades si aplica.`);
            setIsSuministroPrincipalCerrado(true);
        } else {
            setSuministroPrincipalExistsError(`Suministro N° ${numeroSuministro.trim()} ya existe sin lectura actual. Datos cargados. Completa la Lectura Actual y Monto.`);
            setIsSuministroPrincipalCerrado(false);
        }
        return true;
      } else {
         const currentNumero = suministroAguaForm.getValues("numeroSuministro");
         suministroAguaForm.reset({ ...suministroAguaDefaultValues, numeroSuministro: currentNumero.trim() });
         setSuministroPrincipalExistsError(null);
         setIsEditingExistingSuministro(false);
         setIsSuministroPrincipalCerrado(false);
         setInitialAnteriorShouldBeLocked(false);
        return false;
      }
    } catch (error) {
      console.error("Error checking/loading suministro existence:", error);
      toast({ title: "Error", description: "No se pudo verificar/cargar el número de suministro.", variant: "destructive" });
      setIsEditingExistingSuministro(false);
      setIsSuministroPrincipalCerrado(false);
      setInitialAnteriorShouldBeLocked(false);
      return false; 
    } finally {
      setIsLoadingSuministroCheck(false);
    }
  }, [selectedCondominio?.id, toast, suministroAguaForm, suministroAguaDefaultValues]);

  const handleNumeroSuministroBlur = async (numero: string) => {
    if (numero && numero.trim()) {
      setForceUnlockAllSubUnitAnteriores(false); // Ensure this is false for normal blur check
      await checkIfSuministroExistsAndLoad(numero.trim());
    } else {
      setSuministroPrincipalExistsError(null);
      setIsEditingExistingSuministro(false);
      setIsSuministroPrincipalCerrado(false);
      setInitialAnteriorShouldBeLocked(false);
      suministroAguaForm.reset(suministroAguaDefaultValues);
      setForceUnlockAllSubUnitAnteriores(false);
    }
  };

  const onSubmitSuministroAgua = async (data: SuministroAguaFormValues) => {
    if (!selectedCondominio?.id) { toast({ title: "Error", description: "No hay condominio seleccionado.", variant: "destructive" }); return; }
    if (!data.numeroSuministro || data.numeroSuministro.trim() === "") {
        toast({ title: "Error", description: "El Número de Suministro Principal es obligatorio.", variant: "destructive" });
        return;
    }
    
    if (isSuministroPrincipalCerrado && !data.isEditingExistingSuministro) {
        toast({ title: "Error", description: `El suministro N° ${data.numeroSuministro.trim()} ya tiene una lectura actual registrada este mes. No se pueden guardar nuevas lecturas actuales. Edita desde el historial.`, variant: "destructive", duration: 7000 });
        setIsSubmittingSuministro(false);
        return;
    }

    setIsSubmittingSuministro(true);

    const today = new Date(); const year = today.getFullYear(); const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    const docPath = `condominios/${selectedCondominio.id}/Agua/${currentYearMonth}/Suministros/${data.numeroSuministro.trim()}`;

    if (!data.isEditingExistingSuministro) { 
        const docSnap = await getDoc(doc(db, docPath));
        if (docSnap.exists()) {
            toast({ title: "Error: Suministro ya existe", description: `El Suministro N° ${data.numeroSuministro.trim()} ya fue registrado este mes. Edítalo desde el historial.`, variant: "destructive", duration: 7000 });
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

    try {
      const dataToSave: Partial<SuministroAguaDataFirestore> = {
        numeroSuministroPrincipal: data.numeroSuministro.trim(),
        datosReciboAguaUpdatedAt: Timestamp.now(),
        lecturasEtapas: mapLecturasToFirestore(data.lecturasEtapas, 'etapa_medidor_general', null),
        lecturasAreasComunes: mapLecturasToFirestore(data.lecturasAreasComunes, 'area_comun_medidor', 'areaComunSelectionKey'),
        lecturasGaritas: mapLecturasToFirestore(data.lecturasGaritas, 'garita_medidor', 'garitaSelectionKey'),
      };

      if (!isSuministroPrincipalCerrado || !data.isEditingExistingSuministro) {
          dataToSave.fechaReciboAgua = Timestamp.now(); 
          dataToSave.lecturaMedidorGeneralAnterior = data.lecturaAnterior;
          dataToSave.fechaLecturaMedidorGeneralAnterior = data.fechaLecturaMedidorGeneralAnterior ? Timestamp.fromDate(data.fechaLecturaMedidorGeneralAnterior) : null;
          dataToSave.lecturaMedidorGeneralActual = data.lecturaActual;
          dataToSave.consumoMedidorGeneral = consumoCalculadoSuministro;
          dataToSave.montoTotalReciboAgua = data.montoTotalRecibo;
          dataToSave.precioAguaM3Calculado = precioM3CalculadoSuministro;
      } else if (isSuministroPrincipalCerrado && data.isEditingExistingSuministro) {
          if (data.lecturaAnterior !== undefined) dataToSave.lecturaMedidorGeneralAnterior = data.lecturaAnterior;
          if (data.fechaLecturaMedidorGeneralAnterior !== undefined) {
              dataToSave.fechaLecturaMedidorGeneralAnterior = data.fechaLecturaMedidorGeneralAnterior ? Timestamp.fromDate(data.fechaLecturaMedidorGeneralAnterior) : null;
          }
          const existingData = await getDoc(doc(db, docPath));
          if (existingData.exists()) {
            const currentDbData = existingData.data() as SuministroAguaDataFirestore;
            dataToSave.lecturaMedidorGeneralActual = currentDbData.lecturaMedidorGeneralActual;
            dataToSave.montoTotalReciboAgua = currentDbData.montoTotalReciboAgua;
            dataToSave.precioAguaM3Calculado = currentDbData.precioAguaM3Calculado;
            dataToSave.consumoMedidorGeneral = currentDbData.consumoMedidorGeneral;
            dataToSave.fechaReciboAgua = currentDbData.fechaReciboAgua; 
          }
      }


      await setDoc(doc(db, docPath), dataToSave, { merge: true });
      toast({ title: data.isEditingExistingSuministro ? "Datos del Recibo de Agua Actualizados" : "Datos del Recibo de Agua Guardados", description: `Para suministro N° ${data.numeroSuministro.trim()}. Precio: S/. ${precioM3CalculadoSuministro.toFixed(3)}/m³.` });
      
      suministroAguaForm.reset(suministroAguaDefaultValues);
      setFormKeySuministro(Date.now());
      setIsSuministroConfirmOpen(false); setSuministroDataForDialog(null);
      setSuministroPrincipalExistsError(null); 
      setIsEditingExistingSuministro(false);
      setIsSuministroPrincipalCerrado(false);
      setInitialAnteriorShouldBeLocked(false);
      setForceUnlockAllSubUnitAnteriores(false);
      fetchHistorialSuministrosAgua();

    } catch (error: any) { console.error("Error guardando datos del recibo de agua:", error); toast({ title: "Error al Guardar", description: error.message || "No se pudo guardar la información del recibo de agua.", variant: "destructive" });
    } finally { setIsSubmittingSuministro(false); }
  };

  const handleTriggerSuministroSave = () => {
    suministroAguaForm.trigger().then(isValid => {
      if (isValid && !isLoadingSuministroCheck && (!suministroPrincipalExistsError || suministroAguaForm.getValues("isEditingExistingSuministro"))) {
        if (isSuministroPrincipalCerrado && !suministroAguaForm.getValues("isEditingExistingSuministro")) {
          toast({ title: "Suministro con Lectura Actual", description: suministroPrincipalExistsError || "Este suministro ya tiene una lectura actual registrada. No se pueden guardar nuevas lecturas actuales." , variant: "destructive", duration: 7000 });
          return;
        }
        setSuministroDataForDialog(suministroAguaForm.getValues());
        setIsSuministroConfirmOpen(true);
      } else if (suministroPrincipalExistsError && !suministroAguaForm.getValues("isEditingExistingSuministro") && !isSuministroPrincipalCerrado) {
        toast({ title: "Suministro ya Existe", description: suministroPrincipalExistsError , variant: "destructive", duration: 7000 });
      } else if (isSuministroPrincipalCerrado && !suministroAguaForm.getValues("isEditingExistingSuministro")) {
         toast({ title: "Suministro con Lectura Actual", description: suministroPrincipalExistsError || "Este suministro ya tiene una lectura actual registrada." , variant: "destructive", duration: 7000 });
      }
      else {
        toast({ title: "Formulario Inválido", description: "Por favor, revisa los campos marcados con errores." , variant: "destructive", duration: 7000 });
        suministroAguaForm.handleSubmit(() => {}, (errors) => { console.log("Errores validación suministro:", errors); })();
      }
    });
  };

  const { methodsCreate, methodsEdit, historialConceptos, isLoadingConceptos, etapasDisponibles, torresDisponibles, isLoadingEtapas, isLoadingTorres, isDeleteDialogOpen, setIsDeleteDialogOpen, conceptoAEliminar, deleteConfirmInput, setDeleteConfirmInput, isDeleting, isEditDialogOpen, setIsEditDialogOpen, conceptoToEdit, billingDayConfig, isLoadingBillingDayConfig, proximaFechaEmisionEstimada, onSubmitConcepto, onSubmitEditConcepto, handleEditConcepto, handleOpenDeleteDialog, confirmDeleteConcepto, fetchEtapasForDialog, fetchTorresForDialog } = logic;

  useEffect(() => {
    const currentNumeroSuministro = suministroAguaForm.getValues("numeroSuministro");
    const resetValues: SuministroAguaFormValues = { 
        ...suministroAguaDefaultValues,
        numeroSuministro: modoFacturacion === 'agua' ? currentNumeroSuministro : "",
        isEditingExistingSuministro: false, 
    };
    suministroAguaForm.reset(resetValues);
    setSuministroPrincipalExistsError(null);
    setIsEditingExistingSuministro(false);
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
    if (suministro.numeroSuministroPrincipal) {
        setForceUnlockAllSubUnitAnteriores(true); // Force unlock for sub-units
        setInitialAnteriorShouldBeLocked(false);  // Ensure principal anterior is editable
        checkIfSuministroExistsAndLoad(suministro.numeroSuministroPrincipal).then(() => {
            // After data is loaded and form is reset, ensure forceUnlock is applied again
            // if needed, as reset might clear some local states or form values.
            // For now, we assume checkIfSuministroExistsAndLoad correctly sets up for editing.
            // We might need to explicitly call setForceUnlockAllSubUnitAnteriores(true) again
            // if the useEffects in sub-components reset their state based on form values post-reset.
            // However, passing it as a prop to FormularioSuministroAgua should handle it.
        });
        const formElement = document.getElementById("form-suministro-agua-card"); 
        formElement?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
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
    const today = new Date();
    const year = today.getFullYear();
    const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    const docPath = `condominios/${selectedCondominio.id}/Agua/${currentYearMonth}/Suministros/${suministroAguaAEliminar.numeroSuministroPrincipal}`;
    try {
      await deleteDoc(doc(db, docPath));
      toast({ title: "Suministro Eliminado", description: `El registro del suministro N° ${suministroAguaAEliminar.numeroSuministroPrincipal} ha sido eliminado.` });
      fetchHistorialSuministrosAgua(); 
      if (suministroAguaForm.getValues("numeroSuministro") === suministroAguaAEliminar.numeroSuministroPrincipal) {
        suministroAguaForm.reset(suministroAguaDefaultValues);
        setIsEditingExistingSuministro(false);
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
            isNombreTipoSectionValid={true} enableAlcanceSection={true} isAlcanceSelectionValid={true}
            enableMontoSection={true} isMontoGastoValid={true} isNumeroDeptosValid={true}
            enableFrecuenciaSection={true} isSubmitEnabled={true}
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
            isSuministroPrincipalCerrado={isSuministroPrincipalCerrado}
            isEditingExistingSuministro={isEditingExistingSuministro}
            initialAnteriorShouldBeLocked={initialAnteriorShouldBeLocked}
            forceUnlockAllSubUnitAnteriores={forceUnlockAllSubUnitAnteriores} // Pasar la nueva prop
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
                <History className="h-6 w-6 text-primary" />
                <CardTitle className="text-lg">Historial de Suministros de Agua Registrados (Mes Actual)</CardTitle>
              </div>
              <CardDescription className="text-sm">
                Listado de los registros de suministro de agua para el condominio: {selectedCondominio?.nombre || "N/A"} del mes en curso.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              {isLoadingHistorialSuministros ? (
                 <div className="flex justify-center items-center py-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /><p className="ml-3 text-muted-foreground">Cargando historial...</p></div>
              ) : historialSuministrosAgua.length === 0 ? (
                <p className="text-muted-foreground text-center py-4">No hay registros de suministro de agua para este mes.</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader><TableRow><TableHead>N° Suministro</TableHead><TableHead>Fecha Reg.</TableHead><TableHead className="text-right">Monto Recibo (S/.)</TableHead><TableHead className="text-right">Precio m³ (S/.)</TableHead><TableHead className="text-center">Acciones</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {historialSuministrosAgua.map((suministro) => (
                        <TableRow key={suministro.numeroSuministroPrincipal}>
                          <TableCell className="font-medium">{suministro.numeroSuministroPrincipal}</TableCell>
                          <TableCell>{suministro.datosReciboAguaUpdatedAt ? format(suministro.datosReciboAguaUpdatedAt.toDate(), 'dd/MM/yyyy HH:mm') : 'N/A'}</TableCell>
                          <TableCell className="text-right">{suministro.montoTotalReciboAgua?.toFixed(2) ?? 'N/A'}</TableCell>
                          <TableCell className="text-right">{suministro.precioAguaM3Calculado?.toFixed(3) ?? 'N/A'}</TableCell>
                          <TableCell className="text-center">
                            <div className="flex items-center justify-center gap-2">
                              <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => handleEditSuministroAgua(suministro)} disabled={isDeletingSuministroAgua}><Edit className="h-3.5 w-3.5" /><span className="sr-only">Editar</span></Button>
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
        <AlertDialog open={isDeleteSuministroAguaDialogOpen} onOpenChange={setIsDeleteSuministroAguaDialogOpen}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle className="flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-destructive"/>¿Confirmar Eliminación?</AlertDialogTitle>
                    <AlertDialogPrimDescription>
                        Estás a punto de eliminar el registro del suministro N° <strong className="text-foreground">{suministroAguaAEliminar?.numeroSuministroPrincipal}</strong>. Esta acción no se puede deshacer. Escribe <strong className="text-foreground">eliminar</strong> para confirmar.
                    </AlertDialogPrimDescription>
                </AlertDialogHeader>
                <div className="py-2">
                    <Label htmlFor="delete-suministro-confirm-input" className="sr-only">Confirmar</Label>
                    <Input id="delete-suministro-confirm-input" placeholder='Escribe "eliminar"' value={deleteSuministroAguaConfirmInput} onChange={(e) => setDeleteSuministroAguaConfirmInput(e.target.value)} disabled={isDeletingSuministroAgua} className="border-destructive focus:ring-destructive/50"/>
                </div>
                <AlertDialogFooter>
                    <AlertDialogCancel onClick={() => setIsDeleteSuministroAguaDialogOpen(false)} disabled={isDeletingSuministroAgua}>Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={confirmDeleteSuministroAgua} disabled={deleteSuministroAguaConfirmInput.toLowerCase() !== "eliminar" || isDeletingSuministroAgua} className={buttonVariants({ variant: "destructive" })}>
                        {isDeletingSuministroAgua ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <TrashIcon className="mr-2 h-4 w-4"/>}Eliminar Registro de Suministro
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>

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
