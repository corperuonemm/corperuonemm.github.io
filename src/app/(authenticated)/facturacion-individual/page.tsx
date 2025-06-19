
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { FileText, AlertTriangle, Building, Loader2, PlusCircle, Edit, Trash2 as TrashIcon, ShieldAlert, Droplets, Settings2, Calculator, TrendingUp, Hash, Save, Shield, Users, Layers, Aperture, Flame, Dumbbell, PersonStanding, CalendarDays, History, Edit3, Info, ListChecks } from "lucide-react"; // Added ListChecks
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
  AlertDialogContent as AlertDialogPrimContent, // Using alias for primary AlertDialog
  AlertDialogDescription as AlertDialogPrimDescription,
  AlertDialogFooter as AlertDialogPrimFooter,
  AlertDialogHeader as AlertDialogPrimHeader,
  AlertDialogTitle as AlertDialogPrimTitle,
} from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { Badge } from "@/components/ui/badge";
import { cn } from '@/lib/utils';

// Component imports
import ModoFacturacionSelector from '@/components/facturacion-individual/page-specific/ModoFacturacionSelector';
import FormularioConceptoGeneral from '@/components/facturacion-individual/page-specific/FormularioConceptoGeneral';
import FormularioSuministroAgua from '@/components/facturacion-individual/page-specific/FormularioSuministroAgua';
import SuministroAguaConfirmDialog from '@/components/facturacion-individual/page-specific/SuministroAguaConfirmDialog';
import EditSuministroAguaDialog from '@/components/facturacion-individual/page-specific/EditSuministroAguaDialog';
import HistorialConceptosTable from '@/components/facturacion-individual/HistorialConceptosTable'; 

import { useFacturacionIndividualLogic, type ConceptoHistorialItem as ConceptoHistorialItemFromHook, type SuministroActivo } from '@/hooks/useFacturacionIndividualLogic'; // Added SuministroActivo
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
  fechaReciboAgua?: Timestamp | null;
  lecturaMedidorGeneralAnterior?: number | null;
  fechaLecturaMedidorGeneralAnterior?: Timestamp | null;
  lecturaMedidorGeneralActual?: number | null;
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

// Nueva interfaz y esquema para las lecturas detalladas DENTRO de un concepto de gasto tipo suministro
export const lecturaDetalladaSuministroItemSchema = z.object({
  id: z.string().optional(), // ID de la fila/item
  tipoUnidad: z.enum(["area_comun", "garita"], { required_error: "Selecciona el tipo de unidad." }),
  unidadId: z.string({ required_error: "Selecciona la unidad específica."}).min(1, "Selecciona la unidad."), // ID de EtapaConDetallesInfo.id + ':area_comun' o ':garita'
  nombreUnidadDisplay: z.string().optional(), // Para mostrar en la UI, ej: "Piscina (Etapa 1)"
  consumoM3: z.coerce.number({ invalid_type_error: "Debe ser un número."}).min(0, "Consumo debe ser >= 0.").optional().nullable(),
  monto: z.coerce.number({ invalid_type_error: "Debe ser un número."}).min(0, "Monto debe ser >= 0.").optional().nullable(),
});
export type LecturaDetalladaSuministroItem = z.infer<typeof lecturaDetalladaSuministroItemSchema>;


export const conceptoGastoSchema = z.object({
  conceptoGeneral: z.string().min(3, "El concepto debe tener al menos 3 caracteres.").max(100, "Máximo 100 caracteres."),
  tipoConcepto: z.enum(["suministro_energia", "suministro_agua", "cuota", "otros"], {
    required_error: "Debes seleccionar un tipo de concepto.",
  }),
  numeroSuministro: z.string().max(50, "El número de suministro no debe exceder los 50 caracteres.").optional().or(z.literal('')),
  tipoConceptoPersonalizado: z.string().max(50, "El tipo personalizado no debe exceder los 50 caracteres.").optional().or(z.literal('')),
  
  tipoCalculoMonto: z.enum(["division", "porcentaje"], {
    required_error: "Debes seleccionar el tipo de cálculo para el monto.",
  }).default("division"),
  montoGasto: z.coerce.number().min(0, { message: "El monto del gasto debe ser cero o un número positivo." }).optional(),
  numeroDepartamentosParaDivision: z.coerce.number().int().min(0, "El número de departamentos no puede ser negativo.").optional(),

  aplicableA: z.enum(["condominio", "etapa", "torre"], {
    required_error: "Debes seleccionar a quién aplica el concepto.",
  }),
  etapaSeleccionadaId: z.string().optional(),
  torreSeleccionadaId: z.string().optional(),
  frecuencia: z.enum(["eliminar_al_facturar", "renovar_mensual"], {
    required_error: "Debes seleccionar la frecuencia.",
  }),
  lecturasDetalladasSuministro: z.array(lecturaDetalladaSuministroItemSchema).optional(), // Nuevo campo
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
})
.refine(data => {
    if ((data.tipoConcepto === 'suministro_energia' || data.tipoConcepto === 'suministro_agua') && (!data.numeroSuministro || data.numeroSuministro.trim() === "")) {
        return false;
    }
    return true;
}, {
    message: "Si seleccionas un tipo de 'Suministro', debes seleccionar el número de suministro.",
    path: ["numeroSuministro"],
})
.superRefine((data, ctx) => {
  // Si el tipo de concepto es suministro y hay lecturas detalladas, el montoGasto principal podría ser calculado
  if ((data.tipoConcepto === 'suministro_agua' || data.tipoConcepto === 'suministro_energia') && data.lecturasDetalladasSuministro && data.lecturasDetalladasSuministro.length > 0) {
    // En este caso, montoGasto podría ser opcional o de solo lectura en la UI.
    // La validación de que la suma de lecturas detalladas sea >= 0 ya está en cada item.
  } else { // Si no es suministro con lecturas detalladas, montoGasto es obligatorio
    if (data.montoGasto === undefined || data.montoGasto === null || data.montoGasto < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "El monto total del gasto debe ser cero o un número positivo.",
        path: ["montoGasto"],
      });
    }
  }

  if (data.tipoCalculoMonto === 'division') {
    if (data.numeroDepartamentosParaDivision !== undefined && data.numeroDepartamentosParaDivision !== null && 
        (typeof data.numeroDepartamentosParaDivision !== 'number' || !Number.isInteger(data.numeroDepartamentosParaDivision) || data.numeroDepartamentosParaDivision < 0)) {
       ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "El número de departamentos debe ser un entero no negativo (0 o más).",
        path: ["numeroDepartamentosParaDivision"],
      });
    }
  }
});

export type ConceptoGastoFormValues = z.infer<typeof conceptoGastoSchema>;

export interface ConceptoHistorialItem extends Omit<ConceptoHistorialItemFromHook, 'montoGasto'> {
  montoGasto: number | null; // Asegurar que permita null
  lecturasDetalladasSuministro?: LecturaDetalladaSuministroItem[]; // Nuevo campo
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
  if (data.etapaId && (data.lecturaActual === undefined || data.lecturaActual === null || data.lecturaActual < 0)) {
      ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Lectura actual es requerida y debe ser >= 0 para la etapa seleccionada.",
          path: ["lecturaActual"]
      });
  }
  if (data.etapaId && data.lecturaAnterior !== undefined && data.lecturaAnterior !== null && data.lecturaActual !== undefined && data.lecturaActual !== null && data.lecturaActual < data.lecturaAnterior) {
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
  const itemType = esAreaComun ? 'Área Común' : (esGarita ? 'Garita' : 'Unidad');

  if (seleccionPrincipalHecha && data.tieneLecturaPropia) {
    if (data.lecturaActual === undefined || data.lecturaActual === null || data.lecturaActual < 0) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Lect. actual de ${itemType} inválida.`, path: [`lecturaActual`] });
    }
    if (data.lecturaAnterior !== undefined && data.lecturaAnterior !== null && data.lecturaAnterior < 0) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Lect. anterior de ${itemType} inválida.`, path: [`lecturaAnterior`] }); 
    }
    // @ts-ignore
    if (typeof data.lecturaActual === 'number' && typeof data.lecturaAnterior === 'number' && data.lecturaActual < data.lecturaAnterior) {
        // @ts-ignore
         ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Lect. actual < Lect. anterior para ${itemType}.`, path: [`${pathPrefix}.lecturaActual`] });
    }
  }
  if (seleccionPrincipalHecha && data.distribucionCosto === "numero_unidades") {
      if (data.numeroUnidadesParaDistribucion === undefined || data.numeroUnidadesParaDistribucion === null || data.numeroUnidadesParaDistribucion < 0 || !Number.isInteger(data.numeroUnidadesParaDistribucion)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: `N° de unidades para ${itemType} inválido.`, path: ["numeroUnidadesParaDistribucion"] });
      }
  }
});


export const suministroAguaSchema = z.object({
  numeroSuministro: z.string().min(1, "El número de suministro es obligatorio.").max(50, "Máximo 50 caracteres."),
  lecturaAnterior: z.coerce.number({invalid_type_error: "Debe ser un número."}).min(0, "La lectura anterior debe ser no negativa.").optional().nullable(),
  fechaLecturaMedidorGeneralAnterior: z.date({invalid_type_error: "Fecha de lectura anterior general es inválida."}).optional().nullable(),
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
.refine(data => {
  if ((data.lecturaAnterior !== undefined && data.lecturaAnterior !== null) && !data.fechaLecturaMedidorGeneralAnterior) {
    return false;
  }
  return true;
}, {
  message: "La Fecha de Lectura Anterior General es obligatoria si se ingresa una Lectura Anterior General.",
  path: ["fechaLecturaMedidorGeneralAnterior"],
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
                if (item.lecturaActual === undefined || item.lecturaActual === null || item.lecturaActual < 0) {
                    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Lect. actual de ${itemType} inválida.`, path: [`${pathPrefix}.lecturaActual`] });
                }
                if (item.lecturaAnterior !== undefined && item.lecturaAnterior !== null && item.lecturaAnterior < 0) {
                    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Lect. anterior de ${itemType} inválida.`, path: [`${pathPrefix}.lecturaAnterior`] }); 
                }
                // @ts-ignore
                if (typeof item.lecturaActual === 'number' && typeof item.lecturaAnterior === 'number' && item.lecturaActual < item.lecturaAnterior) {
                     // @ts-ignore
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
    const consumoPrincipal = (lectActPrincipal >= lectAntPrincipal && !isNaN(lectAntPrincipal) && !isNaN(lectActPrincipal)) ? (lectActPrincipal - lectAntPrincipal) : -1; 

    let sumaConsumosDetalladosM3 = 0;
    (data.lecturasEtapas || []).forEach(etapa => {
        const la = parseFloat(String(etapa.lecturaAnterior)) || 0;
        const lc = parseFloat(String(etapa.lecturaActual)) || 0;
        if (lc >= la && !isNaN(la) && !isNaN(lc)) { sumaConsumosDetalladosM3 += (lc - la); }
    });
    (data.lecturasAreasComunes || []).forEach(ac => {
        if (ac.tieneLecturaPropia) {
            const la = parseFloat(String(ac.lecturaAnterior)) || 0;
            const lc = parseFloat(String(ac.lecturaActual)) || 0;
            if (lc >= la && !isNaN(la) && !isNaN(lc)) { sumaConsumosDetalladosM3 += (lc - la); }
        }
    });
    (data.lecturasGaritas || []).forEach(ga => {
        if (ga.tieneLecturaPropia) {
            const la = parseFloat(String(ga.lecturaAnterior)) || 0;
            const lc = parseFloat(String(ga.lecturaActual)) || 0;
            if (lc >= la && !isNaN(la) && !isNaN(lc)) { sumaConsumosDetalladosM3 += (lc - la); }
        }
    });
    
    if (consumoPrincipal > 0 && montoTotalReciboPrincipal > 0) {
        const precioM3Principal = montoTotalReciboPrincipal / consumoPrincipal;
        let sumaCostosDetalladosConMedidor = 0;

        (data.lecturasEtapas || []).forEach(etapa => {
            const la = parseFloat(String(etapa.lecturaAnterior)) || 0;
            const lc = parseFloat(String(etapa.lecturaActual)) || 0;
            if (lc >= la && !isNaN(la) && !isNaN(lc)) { sumaCostosDetalladosConMedidor += (lc - la) * precioM3Principal; }
        });
        (data.lecturasAreasComunes || []).forEach(ac => {
            if (ac.tieneLecturaPropia) {
                const la = parseFloat(String(ac.lecturaAnterior)) || 0;
                const lc = parseFloat(String(ac.lecturaActual)) || 0;
                if (lc >= la && !isNaN(la) && !isNaN(lc)) { sumaCostosDetalladosConMedidor += (lc - la) * precioM3Principal; }
            }
        });
        (data.lecturasGaritas || []).forEach(ga => {
            if (ga.tieneLecturaPropia) {
                const la = parseFloat(String(ga.lecturaAnterior)) || 0;
                const lc = parseFloat(String(ga.lecturaActual)) || 0;
                if (lc >= la && !isNaN(la) && !isNaN(lc)) { sumaCostosDetalladosConMedidor += (lc - la) * precioM3Principal; }
            }
        });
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
    defaultValues: suministroAguaDefaultValues,
    mode: "onChange",
  });

  const { fields: etapasLecturasFields, append: appendEtapaLectura, remove: removeEtapaLectura } = useFieldArray({ control: suministroAguaForm.control, name: "lecturasEtapas" });
  const { fields: areasComunesFields, append: appendAreaComun, remove: removeAreaComun } = useFieldArray({ control: suministroAguaForm.control, name: "lecturasAreasComunes" });
  const { fields: garitasFields, append: appendGarita, remove: removeGarita } = useFieldArray({ control: suministroAguaForm.control, name: "lecturasGaritas" });

  const watchedNumeroSuministro = suministroAguaForm.watch("numeroSuministro");
  const watchedLecturaAnteriorSuministro = suministroAguaForm.watch("lecturaAnterior");
  const watchedLecturaActualSuministro = suministroAguaForm.watch("lecturaActual");
  const watchedMontoTotalRecibo = suministroAguaForm.watch("montoTotalRecibo");
  
  const watchedLecturasEtapasString = JSON.stringify(suministroAguaForm.watch("lecturasEtapas"));
  const watchedLecturasAreasComunesString = JSON.stringify(suministroAguaForm.watch("lecturasAreasComunes"));
  const watchedLecturasGaritasString = JSON.stringify(suministroAguaForm.watch("lecturasGaritas"));
  
  const watchedLecturasEtapas = useMemo(() => JSON.parse(watchedLecturasEtapasString) || [], [watchedLecturasEtapasString]);
  const watchedLecturasAreasComunes = useMemo(() => JSON.parse(watchedLecturasAreasComunesString) || [], [watchedLecturasAreasComunesString]);
  const watchedLecturasGaritas = useMemo(() => JSON.parse(watchedLecturasGaritasString) || [], [watchedLecturasGaritasString]);


  const consumoPrincipalSuministro_Num = useMemo(() => {
    const la = parseFloat(String(watchedLecturaAnteriorSuministro));
    const lc = parseFloat(String(watchedLecturaActualSuministro));
    return (!isNaN(la) && !isNaN(lc) && lc >= la) ? parseFloat((lc - la).toFixed(3)) : 0;
  }, [watchedLecturaAnteriorSuministro, watchedLecturaActualSuministro]);

  const precioM3CalculadoSuministro = useMemo(() => {
    const monto = parseFloat(String(watchedMontoTotalRecibo));
    return (!isNaN(monto) && monto > 0 && consumoPrincipalSuministro_Num > 0) ? parseFloat((monto / consumoPrincipalSuministro_Num).toFixed(3)) : 0;
  }, [watchedMontoTotalRecibo, consumoPrincipalSuministro_Num]);

  const tieneLecturaPropiaFlagsAC = useMemo(() => JSON.stringify(watchedLecturasAreasComunes?.map((ac: any) => ac.tieneLecturaPropia) || []), [watchedLecturasAreasComunesString]);
  const tieneLecturaPropiaFlagsGA = useMemo(() => JSON.stringify(watchedLecturasGaritas?.map((ga: any) => ga.tieneLecturaPropia) || []), [watchedLecturasGaritasString]);

  const totalCostoEstimadoEtapasConLectura = useMemo(() => {
    return (watchedLecturasEtapas || []).reduce((sum: number, et: any) => {
        const la = parseFloat(String(et.lecturaAnterior));
        const lc = parseFloat(String(et.lecturaActual));
        if (et.etapaId && !isNaN(la) && !isNaN(lc) && lc >= la) { // Asegurar que lc > la
            return sum + ((lc - la) * precioM3CalculadoSuministro);
        } return sum;
    }, 0);
  }, [watchedLecturasEtapasString, precioM3CalculadoSuministro]);
  
  const totalCostoEstimadoAreasComunesConLectura = useMemo(() => {
    return (watchedLecturasAreasComunes || []).reduce((sum: number, ac: any) => {
        if (ac.areaComunSelectionKey && ac.tieneLecturaPropia) {
            const la = parseFloat(String(ac.lecturaAnterior));
            const lc = parseFloat(String(ac.lecturaActual));
            if (!isNaN(la) && !isNaN(lc) && lc >= la) { // Asegurar que lc > la
                return sum + ((lc - la) * precioM3CalculadoSuministro);
            }
        } return sum;
    }, 0);
  }, [watchedLecturasAreasComunesString, tieneLecturaPropiaFlagsAC, precioM3CalculadoSuministro]);

  const totalCostoEstimadoGaritasConLectura = useMemo(() => {
    return (watchedLecturasGaritas || []).reduce((sum: number, ga: any) => {
        if (ga.garitaSelectionKey && ga.tieneLecturaPropia) {
            const la = parseFloat(String(ga.lecturaAnterior));
            const lc = parseFloat(String(ga.lecturaActual));
            if (!isNaN(la) && !isNaN(lc) && lc >= la) { // Asegurar que lc > la
                return sum + ((lc - la) * precioM3CalculadoSuministro);
            }
        } return sum;
    }, 0);
  }, [watchedLecturasGaritasString, tieneLecturaPropiaFlagsGA, precioM3CalculadoSuministro]);
  
  const montoTotalCubiertoPorMedidores_Num = useMemo(() => {
    return totalCostoEstimadoEtapasConLectura + totalCostoEstimadoAreasComunesConLectura + totalCostoEstimadoGaritasConLectura;
  }, [totalCostoEstimadoEtapasConLectura, totalCostoEstimadoAreasComunesConLectura, totalCostoEstimadoGaritasConLectura]);

  const montoRestanteDelReciboPrincipal_Num = useMemo(() => {
    const montoTotal = parseFloat(String(watchedMontoTotalRecibo)) || 0;
    return montoTotal - montoTotalCubiertoPorMedidores_Num;
  }, [watchedMontoTotalRecibo, montoTotalCubiertoPorMedidores_Num]);

  const totalUnidadesSinLecturaParaDistribuirResto = useMemo(() => {
    let count = 0;
    (watchedLecturasAreasComunes || []).forEach((ac: any) => { if (ac.areaComunSelectionKey && !ac.tieneLecturaPropia) count++; });
    (watchedLecturasGaritas || []).forEach((ga: any) => { if (ga.garitaSelectionKey && !ga.tieneLecturaPropia) count++; });
    return count;
  }, [watchedLecturasAreasComunesString, watchedLecturasGaritasString, tieneLecturaPropiaFlagsAC, tieneLecturaPropiaFlagsGA]);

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
    const today = new Date();
    const year = today.getFullYear();
    const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    const suministrosPath = `condominios/${selectedCondominio.id}/Agua/${currentYearMonth}/Suministros`;

    try {
      const q = query(collection(db, suministrosPath), fsOrderBy("datosReciboAguaUpdatedAt", "desc"));
      const querySnapshot = await getDocs(q);
      const fetchedSuministros: SuministroAguaDataFirestore[] = querySnapshot.docs.map(docSnap => {
        const data = docSnap.data() as SuministroAguaDataFirestore;
        const estadoSuministro: SuministroAguaDataFirestore['estadoSuministro'] =
          data.estadoSuministro ? data.estadoSuministro :
          (data.lecturaMedidorGeneralActual !== undefined && data.lecturaMedidorGeneralActual !== null) ? 'Activo' : 'Pendiente';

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

    const today = new Date(); const year = today.getFullYear(); const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    const docPath = `condominios/${selectedCondominio.id}/Agua/${currentYearMonth}/Suministros/${numeroSuministro.trim()}`;

    try {
      const docSnap = await getDoc(doc(db, docPath));
      if (docSnap.exists()) {
        const data = docSnap.data() as SuministroAguaDataFirestore;
        const isCerrado = data.lecturaMedidorGeneralActual !== undefined && data.lecturaMedidorGeneralActual !== null;
        setIsSuministroPrincipalCerrado(isCerrado);
        setInitialAnteriorShouldBeLocked(data.lecturaMedidorGeneralAnterior !== undefined && data.lecturaMedidorGeneralAnterior !== null && !isCerrado);

        suministroAguaForm.setValue("isEditingExistingSuministro", true);
        suministroAguaForm.reset({
            numeroSuministro: data.numeroSuministroPrincipal || numeroSuministro.trim(),
            lecturaAnterior: data.lecturaMedidorGeneralAnterior,
            fechaLecturaMedidorGeneralAnterior: data.fechaLecturaMedidorGeneralAnterior?.toDate() || undefined,
            lecturaActual: data.lecturaMedidorGeneralActual,
            montoTotalRecibo: data.montoTotalReciboAgua,
            lecturasEtapas: (data.lecturasEtapas || []).map(et => ({...et, fechaLecturaAnterior: et.fechaLecturaAnterior?.toDate() || undefined})),
            lecturasAreasComunes: (data.lecturasAreasComunes || []).map(ac => ({...ac, fechaLecturaAnterior: ac.fechaLecturaAnterior?.toDate() || undefined})),
            lecturasGaritas: (data.lecturasGaritas || []).map(ga => ({...ga, fechaLecturaAnterior: ga.fechaLecturaAnterior?.toDate() || undefined})),
            isEditingExistingSuministro: true,
        });

        setSuministroPrincipalExistsError(
          isCerrado
            ? `Suministro N° ${numeroSuministro.trim()} YA TIENE LECTURA ACTUAL Y MONTO.`
            : `Suministro N° ${numeroSuministro.trim()} ya existe con lectura anterior. Datos cargados.`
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

    const today = new Date(); const year = today.getFullYear(); const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    const docPath = `condominios/${selectedCondominio.id}/Agua/${currentYearMonth}/Suministros/${data.numeroSuministro.trim()}`;

    if (!isEditingMode) {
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

    const estadoSuministroFinal: SuministroAguaDataFirestore['estadoSuministro'] =
      (data.lecturaActual !== undefined && data.lecturaActual !== null)
      ? 'Activo'
      : 'Pendiente';
    
    const saldoAFavorNumerico = montoRestanteDelReciboPrincipal_Num < -0.001 ? parseFloat(montoRestanteDelReciboPrincipal_Num.toFixed(2)) : null;


    try {
      const dataToSave: Partial<SuministroAguaDataFirestore> = {
        numeroSuministroPrincipal: data.numeroSuministro.trim(),
        datosReciboAguaUpdatedAt: Timestamp.now(),
        lecturasEtapas: mapLecturasToFirestore(data.lecturasEtapas, 'etapa_medidor_general', null),
        lecturasAreasComunes: mapLecturasToFirestore(data.lecturasAreasComunes, 'area_comun_medidor', 'areaComunSelectionKey'),
        lecturasGaritas: mapLecturasToFirestore(data.lecturasGaritas, 'garita_medidor', 'garitaSelectionKey'),
        estadoSuministro: estadoSuministroFinal,
        saldoAFavor: saldoAFavorNumerico,
      };

      if (isSuministroPrincipalCerrado && isEditingMode) {
          dataToSave.lecturaMedidorGeneralActual = suministroAguaForm.getValues("lecturaActual");
          dataToSave.montoTotalReciboAgua = suministroAguaForm.getValues("montoTotalRecibo");
          dataToSave.precioAguaM3Calculado = precioM3CalculadoSuministro;
          dataToSave.consumoMedidorGeneral = consumoPrincipalSuministro_Num;
          dataToSave.fechaReciboAgua = suministroAguaForm.getValues("fechaLecturaMedidorGeneralAnterior") ? Timestamp.fromDate(suministroAguaForm.getValues("fechaLecturaMedidorGeneralAnterior") as Date) : Timestamp.now();
      } else {
        dataToSave.fechaReciboAgua = Timestamp.now();
        dataToSave.lecturaMedidorGeneralActual = data.lecturaActual;
        dataToSave.montoTotalReciboAgua = data.montoTotalRecibo;
        dataToSave.precioAguaM3Calculado = precioM3CalculadoSuministro;
        dataToSave.consumoMedidorGeneral = consumoPrincipalSuministro_Num;
      }
      dataToSave.lecturaMedidorGeneralAnterior = data.lecturaAnterior;
      dataToSave.fechaLecturaMedidorGeneralAnterior = data.fechaLecturaMedidorGeneralAnterior ? Timestamp.fromDate(data.fechaLecturaMedidorGeneralAnterior) : null;

      await setDoc(doc(db, docPath), dataToSave, { merge: true });
      toast({ title: "Datos del Recibo de Agua Guardados", description: `Para suministro N° ${data.numeroSuministro.trim()}. Precio: S/. ${precioM3CalculadoSuministro.toFixed(3)}/m³.` });

      suministroAguaForm.reset(suministroAguaDefaultValues);
      setFormKeySuministro(Date.now());
      setIsSuministroConfirmOpen(false); setSuministroDataForDialog(null);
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
        setSuministroDataForDialog(suministroAguaForm.getValues());
        setIsSuministroConfirmOpen(true);
      } else {
        toast({ title: "Formulario Inválido", description: "Por favor, revisa los campos marcados con errores." , variant: "destructive", duration: 7000 });
        suministroAguaForm.handleSubmit(() => {}, (errors) => { console.log("Errores validación suministro:", errors); })();
      }
    });
  };

  const { methodsCreate, methodsEdit, historialConceptos, isLoadingConceptos, etapasDisponibles, torresDisponibles, isLoadingEtapas, isLoadingTorres, isDeleteDialogOpen, setIsDeleteDialogOpen, conceptoAEliminar, deleteConfirmInput, setDeleteConfirmInput, isDeleting, isEditDialogOpen, setIsEditDialogOpen, conceptoToEdit, billingDayConfig, isLoadingBillingDayConfig, proximaFechaEmisionEstimada, onSubmitConcepto, onSubmitEditConcepto, handleEditConcepto, handleOpenDeleteDialog, confirmDeleteConcepto, fetchEtapasForDialog, fetchTorresForDialog, suministrosAguaDisponibles, isLoadingSuministrosAgua } = logic;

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

  const memoizedDropdownOptionsAreasComunes = React.useMemo(() => {
    if (logic.isLoadingEtapas || !logic.etapasDisponibles) return [];
    return logic.etapasDisponibles.flatMap(etapa => 
        etapa.nombreAreaComun ? [{
            value: `area_comun:${etapa.id}:${etapa.nombreAreaComun}`,
            label: `${etapa.nombreAreaComun} (Etapa: ${etapa.nombre.replace(/^Etapa\s+/i, '').trim()})`
        }] : []
    );
  }, [logic.isLoadingEtapas, logic.etapasDisponibles]);

  const memoizedDropdownOptionsGaritas = React.useMemo(() => {
    if (logic.isLoadingEtapas || !logic.etapasDisponibles) return [];
    return logic.etapasDisponibles.flatMap(etapa => 
        etapa.nombreGarita ? [{
            value: `garita:${etapa.id}:${etapa.nombreGarita}`,
            label: `${etapa.nombreGarita} (Etapa: ${etapa.nombre.replace(/^Etapa\s+/i, '').trim()})`
        }] : []
    );
  }, [logic.isLoadingEtapas, logic.etapasDisponibles]);

  if (isLoadingCondominio) return (<div className="flex flex-col items-center justify-center h-64"><Loader2 className="h-12 w-12 animate-spin text-primary mb-4" /><p className="text-muted-foreground">Cargando...</p></div>);

  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor', 'administrador']}>
      <div className="flex flex-col gap-5 max-w-3xl mx-auto">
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
            isNombreTipoSectionValid={true} 
            enableAlcanceSection={true} 
            isAlcanceSelectionValid={true} 
            enableMontoSection={true}
            isMontoGastoValid={true} 
            isNumeroDeptosValid={true}
            enableFrecuenciaSection={true}
            isSubmitEnabled={true}
            suministrosAguaDisponibles={suministrosAguaDisponibles} 
            isLoadingSuministrosAgua={isLoadingSuministrosAgua}
            // @ts-ignore
            logic={logic} // Pasando logic para acceso a etapasDisponibles dentro de ConceptoNombreTipoFields
          />
        )}

        {modoFacturacion === 'agua' && (
          <FormularioSuministroAgua
            key={formKeySuministro}
            selectedCondominio={selectedCondominio} suministroAguaForm={suministroAguaForm}
            historialSuministrosAgua={historialSuministrosAgua} 
            etapasLecturasFields={etapasLecturasFields} appendEtapaLectura={appendEtapaLectura} removeEtapaLectura={removeEtapaLectura}
            memoizedDropdownOptionsEtapas={logic.etapasDisponibles.map(e => ({value: e.id, label: e.nombre}))}
            isLoadingEtapas={isLoadingEtapas}
            areasComunesFields={areasComunesFields} appendAreaComun={appendAreaComun} removeAreaComun={removeAreaComun}
            memoizedDropdownOptionsAreasComunes={memoizedDropdownOptionsAreasComunes}
            garitasFields={garitasFields} appendGarita={appendGarita} removeGarita={removeGarita}
            memoizedDropdownOptionsGaritas={memoizedDropdownOptionsGaritas}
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
                suministrosAguaDisponibles={suministrosAguaDisponibles} 
                isLoadingSuministrosAgua={isLoadingSuministrosAgua}
                 // @ts-ignore
                logic={logic} // Pasando logic para acceso a etapasDisponibles dentro de ConceptoNombreTipoFields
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
                    <TableHeader><TableRow><TableHead>N° Suministro</TableHead><TableHead>Estado</TableHead><TableHead>Fecha Reg.</TableHead><TableHead className="text-right">Monto Recibo (S/.)</TableHead><TableHead className="text-right">Precio m³ (S/.)</TableHead><TableHead className="text-center">Acciones</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {historialSuministrosAgua.map((suministro) => (
                        <TableRow key={suministro.numeroSuministroPrincipal}>
                          <TableCell className="font-medium">{suministro.numeroSuministroPrincipal}</TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                suministro.estadoSuministro === 'Activo' ? 'default' :
                                suministro.estadoSuministro === 'Emitido' ? 'outline' :
                                'secondary'
                              }
                              className={cn(
                                "text-white",
                                suministro.estadoSuministro === 'Activo' && 'bg-green-600 hover:bg-green-700',
                                suministro.estadoSuministro === 'Pendiente' && 'bg-amber-500 hover:bg-amber-600',
                                suministro.estadoSuministro === 'Emitido' && 'bg-slate-500 hover:bg-slate-600 text-slate-100 border-slate-600',
                                !suministro.estadoSuministro && 'bg-amber-500 hover:bg-amber-600'
                              )}
                            >
                                <Activity className="mr-1 h-3.5 w-3.5" />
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
                    <AlertDialogCancel onClick={() => setIsDeleteSuministroAguaDialogOpen(false)} disabled={isDeletingSuministroAgua}>Cancelar</AlertDialogCancel>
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


        {suministroDataForDialog && (
          <SuministroAguaConfirmDialog
            isOpen={isSuministroConfirmOpen}
            onOpenChange={setIsSuministroConfirmOpen}
            selectedCondominioNombre={selectedCondominio?.nombre}
            suministroDataForDialog={suministroDataForDialog}
            consumoCalculadoSuministro={consumoPrincipalSuministro_Num}
            precioM3CalculadoSuministro={precioM3CalculadoSuministro}
            etapasDisponibles={etapasDisponibles}
            onSubmitSuministroAgua={onSubmitSuministroAgua}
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
            etapasDisponibles={logic.etapasDisponibles}
            memoizedDropdownOptionsAreasComunes={memoizedDropdownOptionsAreasComunes}
            memoizedDropdownOptionsGaritas={memoizedDropdownOptionsGaritas}
            isLoadingEtapas={isLoadingEtapas}
            onSuccessfulEdit={() => {
              fetchHistorialSuministrosAgua();
              setIsEditSuministroDialogOpen(false);
              setSuministroToEditInDialog(null);
              setForceUnlockAllSubUnitAnteriores(false);
            }}
          />
        )}

      </div>
    </ProtectedRouteClient>
  );
}
    

    