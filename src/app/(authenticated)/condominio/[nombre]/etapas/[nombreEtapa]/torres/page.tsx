
"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, PlusCircle, Loader2, AlertTriangle, Building2, Layers, Hash, ShieldAlert, Trash2 as TrashIcon, Landmark, Banknote, KeyRound, UserCircle as UserCircleIcon, Edit, FileUp, FileDown, FileCheck2, List } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { db } from '@/lib/firebase';
import { doc, getDoc, collection, getDocs, query, orderBy, Timestamp, setDoc, deleteDoc, writeBatch, updateDoc, where, collectionGroup, limit } from 'firebase/firestore'; 
import type { CondominioDisplayData } from "@/app/(authenticated)/condominio/page";
import type { EtapaData } from "@/app/(authenticated)/condominio/[nombre]/etapas/page";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import * as XLSX from 'xlsx';
import { format as formatDateFns, parse as parseDateFns, isValid } from 'date-fns';
import { es as esLocale } from 'date-fns/locale';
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
import {
  Dialog,
  DialogContent,
  DialogHeader as DialogPrimHeader, 
  DialogTitle as DialogPrimTitle,   
  DialogDescription as DialogPrimDescription, 
  DialogFooter as DialogPrimFooter, 
  DialogClose,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { DepartamentoData, UnidadInmobiliariaAdicional } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import { cn } from "@/lib/utils";

const NONE_BANK_VALUE = "__NONE_BANK_SELECTION_TORRE__";

const createTorreSchema = z.object({
  nombreTorre: z.string().min(1, { message: "El identificador de la torre es obligatorio." }).max(44, { message: "El identificador no puede exceder los 44 caracteres (total 50 con 'Torre ')." }),
  ingresarDetallesBancariosTorre: z.boolean().default(false).optional(),
  cuentaRecaudacionTorre: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  cciTorre: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  nombreTitularCuentaTorre: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  bancoRecaudacionTorre: z.string().max(50, "Máximo 50 caracteres.").optional().or(z.literal('')).or(z.literal(NONE_BANK_VALUE)),
});
type CreateTorreFormValues = z.infer<typeof createTorreSchema>;

const editTorreSchema = z.object({
  ingresarDetallesBancariosTorre: z.boolean().default(false).optional(),
  cuentaRecaudacionTorre: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  cciTorre: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  nombreTitularCuentaTorre: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  bancoRecaudacionTorre: z.string().max(50, "Máximo 50 caracteres.").optional().or(z.literal('')).or(z.literal(NONE_BANK_VALUE)),
});
type EditTorreFormValues = z.infer<typeof editTorreSchema>;

export interface TorreData {
  id: string;
  nombre: string;
  createdAt?: Timestamp;
  ingresarDetallesBancariosTorre?: boolean;
  cuentaRecaudacionTorre?: string;
  cciTorre?: string;
  nombreTitularCuentaTorre?: string;
  bancoRecaudacionTorre?: string;
  // Firestore field compatibility
  cuentaRecaudacion?: string;
  cci?: string;
}

export default function GestionarTorresPorEtapaPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const { role } = useAuth();
  const isSupervisor = role === 'supervisor';

  const condominioNombre = React.useMemo(() => decodeURIComponent(params?.nombre as string || ''), [params?.nombre]);
  const etapaNombre = React.useMemo(() => decodeURIComponent(params?.nombreEtapa as string || ''), [params?.nombreEtapa]);

  const [condominio, setCondominio] = React.useState<CondominioDisplayData | null>(null);
  const [etapa, setEtapa] = React.useState<EtapaData | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);

  const [torresList, setTorresList] = React.useState<TorreData[]>([]);
  const [isLoadingTorres, setIsLoadingTorres] = React.useState(true);
  
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false);
  const [torreToDelete, setTorreToDelete] = React.useState<TorreData | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = React.useState("");
  const [isDeleting, setIsDeleting] = React.useState(false);

  const [isEditTorreDialogOpen, setIsEditTorreDialogOpen] = React.useState(false);
  const [torreToEdit, setTorreToEdit] = React.useState<TorreData | null>(null);
  
  const [selectedExcelFile, setSelectedExcelFile] = React.useState<File | null>(null);
  const [isProcessingUpload, setIsProcessingUpload] = React.useState(false);
  const excelFileInputRef = React.useRef<HTMLInputElement>(null);

  const formCreate = useForm<CreateTorreFormValues>({
    resolver: zodResolver(createTorreSchema),
    defaultValues: { nombreTorre: "", ingresarDetallesBancariosTorre: false, cuentaRecaudacionTorre: "", cciTorre: "", nombreTitularCuentaTorre: "", bancoRecaudacionTorre: "" },
  });
  const watchedIngresarDetallesTorreCreate = formCreate.watch("ingresarDetallesBancariosTorre");

  const formEdit = useForm<EditTorreFormValues>({
    resolver: zodResolver(editTorreSchema),
    defaultValues: { ingresarDetallesBancariosTorre: false, cuentaRecaudacionTorre: "", cciTorre: "", nombreTitularCuentaTorre: "", bancoRecaudacionTorre: "" },
  });
  const watchedIngresarDetallesTorreEdit = formEdit.watch("ingresarDetallesBancariosTorre");

  const fetchData = React.useCallback(async () => {
    if (!condominioNombre || !etapaNombre) {
      toast({ title: "Error", description: "Falta información del condominio o etapa.", variant: "destructive" });
      router.push("/condominio");
      return;
    }
    setIsLoading(true);
    try {
      const condominioDocRef = doc(db, "condominios", condominioNombre);
      const condominioSnap = await getDoc(condominioDocRef);
      if (!condominioSnap.exists()) {
        setNotFound(true);
        toast({ title: "Condominio no Encontrado", description: `Condominio "${condominioNombre}" no existe.`, variant: "destructive" });
        router.push("/condominio");
        return;
      }
      setCondominio({ id: condominioSnap.id, ...condominioSnap.data() } as CondominioDisplayData);

      const etapaDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre);
      const etapaSnap = await getDoc(etapaDocRef);
      if (!etapaSnap.exists()) {
        setNotFound(true);
        toast({ title: "Etapa no Encontrada", description: `Etapa "${etapaNombre}" no existe en ${condominioNombre}.`, variant: "destructive" });
        router.push(`/condominio/${encodeURIComponent(condominioNombre)}/etapas`);
        return;
      }
      setEtapa({ id: etapaSnap.id, ...etapaSnap.data() } as EtapaData);
      setNotFound(false);

    } catch (error) {
      console.error("Error loading condominio/etapa data:", error);
      setNotFound(true);
      toast({ title: "Error al Cargar Datos", description: "No se pudo cargar la información del condominio o la etapa.", variant: "destructive" });
      router.push("/condominio");
    } finally {
      setIsLoading(false);
    }
  }, [condominioNombre, etapaNombre, router, toast]);
  
  const fetchTorres = React.useCallback(async () => {
    if (!condominioNombre || !etapaNombre) return;
    setIsLoadingTorres(true);
    try {
      const torresCollectionRef = collection(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres");
      const q = query(torresCollectionRef, orderBy("createdAt", "asc"));
      const querySnapshot = await getDocs(q);
      const fetchedTorres: TorreData[] = [];
      querySnapshot.forEach((docSnap) => {
        fetchedTorres.push({ id: docSnap.id, ...docSnap.data() } as TorreData);
      });
      setTorresList(fetchedTorres);
    } catch (error) {
      console.error("Error fetching torres:", error);
      toast({ title: "Error al Cargar Torres", description: "No se pudieron cargar las torres de la etapa.", variant: "destructive" });
    } finally {
      setIsLoadingTorres(false);
    }
  }, [condominioNombre, etapaNombre, toast]);

  React.useEffect(() => { fetchData(); }, [fetchData]);
  React.useEffect(() => { if (condominio && etapa && !notFound) fetchTorres(); }, [condominio, etapa, notFound, fetchTorres]);

  async function onSubmitTorre(data: CreateTorreFormValues) {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", description: "Los supervisores no pueden crear torres.", variant: "destructive"});
      return;
    }
    if (!condominioNombre || !etapaNombre || !condominio) {
        toast({ title: "Error", description: "No se ha cargado la información del condominio o etapa.", variant: "destructive" });
        return;
    }

    let rawIdentifier = data.nombreTorre.trim(); 

    let cleanIdentifier = rawIdentifier;
    while (cleanIdentifier.toUpperCase().startsWith("TORRE ")) {
      cleanIdentifier = cleanIdentifier.substring(6).trim();
    }
    
    if (!cleanIdentifier) {
        formCreate.setError("nombreTorre", { type: "manual", message: "El identificador de la torre es inválido o resulta vacío después de procesar 'Torre'."});
        return;
    }
    
    const fullTorreName = `Torre ${cleanIdentifier}`;


    try {
      const torreDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", fullTorreName);
      const torreDocSnap = await getDoc(torreDocRef);
      if (torreDocSnap.exists()) {
        toast({ title: "Torre Duplicada", description: `La torre "${fullTorreName}" ya existe in esta etapa.`, variant: "destructive" });
        return;
      }
      
      const torreDataToSave: Omit<TorreData, 'id'> = {
        nombre: fullTorreName,
        createdAt: Timestamp.fromDate(new Date()),
        ingresarDetallesBancariosTorre: condominio.cobros === 'torre' ? data.ingresarDetallesBancariosTorre : false,
        cuentaRecaudacionTorre: (condominio.cobros === 'torre' && data.ingresarDetallesBancariosTorre) ? (data.cuentaRecaudacionTorre || "") : "",
        cciTorre: (condominio.cobros === 'torre' && data.ingresarDetallesBancariosTorre) ? (data.cciTorre || "") : "",
        nombreTitularCuentaTorre: (condominio.cobros === 'torre' && data.ingresarDetallesBancariosTorre) ? (data.nombreTitularCuentaTorre || "") : "",
        bancoRecaudacionTorre: (condominio.cobros === 'torre' && data.ingresarDetallesBancariosTorre && data.bancoRecaudacionTorre !== NONE_BANK_VALUE) ? (data.bancoRecaudacionTorre || "") : "",
      };

      await setDoc(torreDocRef, torreDataToSave);
      toast({ title: "Torre Creada", description: `La torre "${fullTorreName}" ha sido creada.` });
      formCreate.reset({ nombreTorre: "", ingresarDetallesBancariosTorre: false, cuentaRecaudacionTorre: "", cciTorre: "", nombreTitularCuentaTorre: "", bancoRecaudacionTorre: "" });
      fetchTorres();
    } catch (error) {
      console.error("Error creating torre:", error);
      toast({ title: "Error al Crear Torre", description: "No se pudo crear la torre.", variant: "destructive" });
    }
  }

  const handleOpenEditTorreDialog = (torre: TorreData) => {
    if (isSupervisor || !condominio) return;
    setTorreToEdit(torre);
    formEdit.reset({
      ingresarDetallesBancariosTorre: (condominio.cobros === 'torre' && torre.ingresarDetallesBancariosTorre) ? torre.ingresarDetallesBancariosTorre : false,
      cuentaRecaudacionTorre: torre.cuentaRecaudacion || "",
      cciTorre: torre.cci || "",
      nombreTitularCuentaTorre: torre.nombreTitularCuentaTorre || "",
      bancoRecaudacionTorre: torre.bancoRecaudacionTorre || "",
    });
    setIsEditTorreDialogOpen(true);
  };

  async function onSubmitEditTorre(data: EditTorreFormValues) {
    if (isSupervisor || !torreToEdit || !condominioNombre || !etapaNombre || !condominio) {
      toast({ title: "Error", description: "No se puede editar la torre.", variant: "destructive" });
      return;
    }
    try {
      const torreDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreToEdit.id);
      const updateData: Partial<TorreData> = {
        ingresarDetallesBancariosTorre: condominio.cobros === 'torre' ? data.ingresarDetallesBancariosTorre : false,
        cuentaRecaudacionTorre: (condominio.cobros === 'torre' && data.ingresarDetallesBancariosTorre) ? (data.cuentaRecaudacionTorre || "") : "",
        cciTorre: (condominio.cobros === 'torre' && data.ingresarDetallesBancariosTorre) ? (data.cciTorre || "") : "",
        nombreTitularCuentaTorre: (condominio.cobros === 'torre' && data.ingresarDetallesBancariosTorre) ? (data.nombreTitularCuentaTorre || "") : "",
        bancoRecaudacionTorre: (condominio.cobros === 'torre' && data.ingresarDetallesBancariosTorre && data.bancoRecaudacionTorre !== NONE_BANK_VALUE) ? (data.bancoRecaudacionTorre || "") : "",
      };
      await updateDoc(torreDocRef, updateData);
      toast({ title: "Torre Actualizada" });
      setIsEditTorreDialogOpen(false);
      setTorreToEdit(null);
      fetchTorres();
    } catch (error) {
      console.error("Error updating torre:", error);
      toast({ title: "Error al Actualizar Torre", variant: "destructive" });
    }
  }

  const openDeleteDialog = (torre: TorreData) => {
    if (isSupervisor) return;
    setTorreToDelete(torre);
    setDeleteConfirmInput("");
    setIsDeleteDialogOpen(true);
  };

  const confirmDeleteTorre = async () => {
    if (isSupervisor) {
        toast({ title: "Acción no permitida", description: "Los supervisores no pueden eliminar torres.", variant: "destructive"});
        return;
    }
    if (!torreToDelete || !condominioNombre || !etapaNombre || deleteConfirmInput.toLowerCase() !== "eliminar") {
      toast({
        title: "Confirmación Incorrecta",
        description: "Debes escribir 'eliminar' para confirmar.",
        variant: "destructive",
      });
      return;
    }
    setIsDeleting(true);
    try {
      const departamentosCollectionRef = collection(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreToDelete.id, "departamentos");
      const departamentosSnapshot = await getDocs(departamentosCollectionRef);
      const batch = writeBatch(db);
      
      departamentosSnapshot.forEach((doc) => {
        batch.delete(doc.ref);
      });
      
      const torreDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreToDelete.id);
      batch.delete(torreDocRef);
      
      await batch.commit();
      
      toast({ title: "Torre Eliminada", description: `La torre "${torreToDelete.nombre}" y todos sus departamentos han sido eliminados.` });
      fetchTorres();
    } catch (error: any) {
      console.error("Error deleting torre and its departments:", error);
      toast({ title: "Error al Eliminar Torre", description: error.message || "No se pudo eliminar la torre y sus departamentos.", variant: "destructive" });
    } finally {
      setIsDeleting(false);
      setIsDeleteDialogOpen(false);
      setTorreToDelete(null);
      setDeleteConfirmInput("");
    }
  };

  const handleDownloadTemplate = () => {
    const ws_data = [
      ["Identificador de Etapa", "Identificador de Torre", "N° Departamento", "Propietario (Titular)", "Inquilino (Opcional)", "Correo Electrónico", "Celular", "% Participación CONDOMINIO", "% Participación ETAPA", "% Participación TORRE", "Tipo Unidad 1", "Número Unidad 1", "m² Unidad 1", "Tipo Unidad 2", "Número Unidad 2", "m² Unidad 2", "Tipo Unidad 3", "Número Unidad 3", "m² Unidad 3", "Tiene deuda anterior o a favor (si/no)", "Monto Deuda (S/.)", "Periodo Deuda (YYYY-MM)", "Vencimiento Deuda (YYYY-MM-DD)", "Inicio Mora Deuda (YYYY-MM-DD)"],
      [etapa?.nombre.replace(/^Etapa\s+/i, '') || "1", "A", "101", "Juan Pérez", "Ana López", "juan.perez@email.com", "987654321", "1.25", "5.50", "12.00", "departamento", "101", 75.5, "estacionamiento", "E-01", 12.5, "deposito", "D-01", 4.0, "SI", 150.50, "2024-05", "2024-06-15", "2024-06-16"],
    ];

    const ws = XLSX.utils.aoa_to_sheet(ws_data);
    ws['!cols'] = [
      { wch: 20 }, { wch: 25 }, { wch: 20 }, { wch: 30 }, { wch: 30 }, { wch: 30 }, { wch: 20 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, 
      { wch: 18 }, { wch: 18 }, { wch: 10 }, { wch: 18 }, { wch: 18 }, { wch: 10 }, { wch: 18 }, { wch: 18 }, { wch: 10 }, 
      { wch: 35 }, { wch: 18 }, { wch: 22 }, { wch: 30 }, { wch: 30 }
    ];
    
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Departamentos_Multi_Torre");
    XLSX.writeFile(wb, `Plantilla_Deptos_Multi-Torre_${etapa?.nombre.replace(/\s+/g, '_') || 'Etapa'}.xlsx`);
    toast({ title: "Plantilla Descargada", description: "El archivo de plantilla ha sido descargado." });
  };
  
  const handleDownloadReport = async () => {
    if (!condominioNombre || !etapaNombre || torresList.length === 0) {
      toast({ title: "Sin datos", description: "No hay torres para generar el reporte.", variant: "default" });
      return;
    }

    setIsProcessingUpload(true); 
    toast({ title: "Generando Reporte...", description: "Obteniendo datos de departamentos y deudas." });

    try {
      // 1. Fetch all active/overdue debts for this stage using Collection Group for efficiency
      const debtsMap = new Map<string, any>(); // key: torreId::deptoFirestoreId
      const qAllDebts = query(
          collectionGroup(db, "recibos_historicos"),
          where("condominioIdAplicable", "==", condominioNombre),
          where("deptoInfoSnapshot.etapaId", "==", etapaNombre),
          where("estado", "in", ["Vencido", "aFavor", "Pendiente"])
      );
      const allDebtsSnap = await getDocs(qAllDebts);
      allDebtsSnap.forEach(dDoc => {
          const dData = dDoc.data();
          const torreId = dData.deptoInfoSnapshot?.torreId;
          const deptoId = dData.deptoInfoSnapshot?.id; // This is the firestoreDocumentId (TorreID-DeptoNum)
          if (torreId && deptoId) {
              const key = `${torreId}::${deptoId}`;
              // We prioritize Vencido/aFavor for the report.
              if (!debtsMap.has(key) || dData.estado !== 'Pendiente') {
                  debtsMap.set(key, { docId: dDoc.id, ...dData });
              }
          }
      });

      const allRows: any[] = [];
      const headers = ["Identificador de Etapa", "Identificador de Torre", "N° Departamento", "Propietario (Titular)", "Inquilino (Opcional)", "Correo Electrónico", "Celular", "% Participación CONDOMINIO", "% Participación ETAPA", "% Participación TORRE", "Tipo Unidad 1", "Número Unidad 1", "m² Unidad 1", "Tipo Unidad 2", "Número Unidad 2", "m² Unidad 2", "Tipo Unidad 3", "Número Unidad 3", "m² Unidad 3", "Tiene deuda anterior o a favor (si/no)", "Monto Deuda (S/.)", "Periodo Deuda (YYYY-MM)", "Vencimiento Deuda (YYYY-MM-DD)", "Inicio Mora Deuda (YYYY-MM-DD)"];

      const currentEtapaIdSimple = etapa?.nombre.replace(/^Etapa\s+/i, '') || etapaNombre;

      for (const torre of torresList) {
        const torreIdSimple = torre.nombre.replace(/^Torre\s+/i, '');
        const deparamentosCollectionRef = collection(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torre.id, "departamentos");
        const qDepartamentos = query(deparamentosCollectionRef, orderBy("numero", "asc"));
        const querySnapshot = await getDocs(qDepartamentos);

        querySnapshot.forEach((docSnap) => {
          const data = docSnap.data() as DepartamentoData;
          const row = [
            currentEtapaIdSimple,
            torreIdSimple,
            data.numero,
            data.propietarioNombre,
            data.inquilinoNombre || "",
            data.correo || "",
            data.celular || "",
            data.participacionCondominio ?? "",
            data.participacionEtapa ?? "",
            data.participacionTorre ?? "",
          ];

          const units = data.unidadesAdicionales || [];
          for (let i = 0; i < 3; i++) {
            if (units[i]) {
              row.push(units[i].tipo, units[i].numero, units[i].metrosCuadrados);
            } else {
              row.push("", "", "");
            }
          }

          // 2. Check for active debt in our memory map
          const debtData = debtsMap.get(`${torre.id}::${docSnap.id}`);
          if (debtData) {
            const monto = debtData.estado === 'aFavor' ? -debtData.montoTotal : debtData.montoTotal;
            row.push(
              "SI",
              monto,
              debtData.docId, // Periodo (YYYY-MM)
              debtData.fechaVencimiento ? formatDateFns(debtData.fechaVencimiento.toDate(), 'yyyy-MM-dd') : "",
              debtData.fechaInicioMorosidad ? formatDateFns(debtData.fechaInicioMorosidad.toDate(), 'yyyy-MM-dd') : ""
            );
          } else {
            row.push("NO", "", "", "", "");
          }

          allRows.push(row);
        });
      }

      if (allRows.length === 0) {
        toast({ title: "Sin Departamentos", description: "No se encontraron departamentos registrados en esta etapa.", variant: "default" });
        setIsProcessingUpload(false);
        return;
      }

      const ws = XLSX.utils.aoa_to_sheet([headers, ...allRows]);
      ws['!cols'] = [
        { wch: 20 }, { wch: 25 }, { wch: 20 }, { wch: 30 }, { wch: 30 }, { wch: 30 }, { wch: 20 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, 
        { wch: 18 }, { wch: 18 }, { wch: 10 }, { wch: 18 }, { wch: 18 }, { wch: 10 }, { wch: 18 }, { wch: 18 }, { wch: 10 }, 
        { wch: 35 }, { wch: 18 }, { wch: 22 }, { wch: 30 }, { wch: 30 }
      ];
      
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Datos_Actuales_Etapa");
      XLSX.writeFile(wb, `Reporte_Datos_Deptos_Etapa_${etapa?.nombre.replace(/\s+/g, '_') || 'Etapa'}.xlsx`);
      toast({ title: "Reporte Descargado", description: "Se ha generado el reporte con los datos actuales y deudas." });

    } catch (error: any) {
      console.error("Error generating report:", error);
      toast({ title: "Error al Generar Reporte", description: error.message, variant: "destructive" });
    } finally {
      setIsProcessingUpload(false);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      setSelectedExcelFile(event.target.files[0]);
    } else {
      setSelectedExcelFile(null);
    }
  };

  const handleProcessUpload = async () => {
    if (isSupervisor) {
        toast({ title: "Acción no permitida", description: "Los supervisores no pueden realizar cargas masivas.", variant: "destructive" });
        return;
    }
    if (!selectedExcelFile || !condominioNombre || !etapaNombre) {
        toast({ title: "Error", description: "Selecciona un archivo.", variant: "destructive" });
        return;
    }
    setIsProcessingUpload(true);
    toast({ title: "Validando y comparando...", description: "Analizando cambios en los departamentos." });

    const reader = new FileReader();
    reader.onload = async (event) => {
        try {
            const data = event.target?.result;
            if (!data) throw new Error("No se pudo leer el archivo.");

            const workbook = XLSX.read(data, { type: "array", cellDates: true });
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: "" });

            if (jsonData.length === 0) throw new Error("El archivo no contiene filas de datos.");

            const expectedHeaders = ["Identificador de Etapa", "Identificador de Torre", "N° Departamento", "Propietario (Titular)", "Inquilino (Opcional)", "Correo Electrónico", "Celular", "% Participación CONDOMINIO", "% Participación ETAPA", "% Participación TORRE", "Tipo Unidad 1", "Número Unidad 1", "m² Unidad 1", "Tipo Unidad 2", "Número Unidad 2", "m² Unidad 2", "Tipo Unidad 3", "Número Unidad 3", "m² Unidad 3", "Tiene deuda anterior o a favor (si/no)", "Monto Deuda (S/.)", "Periodo Deuda (YYYY-MM)", "Vencimiento Deuda (YYYY-MM-DD)", "Inicio Mora Deuda (YYYY-MM-DD)"];
            const excelDataHeaders = Object.keys(jsonData[0] as any);
            const missingHeaders = expectedHeaders.filter(h => !excelDataHeaders.includes(h));
            
            if (missingHeaders.length > 0) {
              throw new Error(`El formato del archivo es incorrecto. Faltan las siguientes columnas: ${missingHeaders.join(", ")}`);
            }

            // Fetch current stage data for comparison to save quotas
            const currentDeptosMap = new Map<string, any>();
            for (const t of torresList) {
                const q = query(collection(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", t.id, "departamentos"));
                const snap = await getDocs(q);
                snap.forEach(d => {
                  currentDeptosMap.set(`${t.id}::${d.id}`, { id: d.id, ...d.data() });
                });
            }

            const batchSize = 450;
            let currentBatch = writeBatch(db);
            let operationsInBatch = 0;
            let createdDeptoCount = 0;
            let updatedDeptoCount = 0;
            let skippedDeptoCount = 0;
            let createdTorreCount = 0;
            let createdDebtCount = 0;
            let noChangesCount = 0;
            const torresExistentes = new Set(torresList.map(t => t.id));

            for (const row of jsonData as any[]) {
                const rowEtapaId = row["Identificador de Etapa"]?.toString().trim();
                const torreIdentifier = row["Identificador de Torre"]?.toString().trim();
                const numeroDepto = row["N° Departamento"]?.toString().trim();
                const propietario = row["Propietario (Titular)"]?.toString().trim();

                if (!rowEtapaId || !torreIdentifier || !numeroDepto || !propietario) {
                    skippedDeptoCount++;
                    continue;
                }

                // SECURITY CHECK: Verify stage identity
                const cleanedEtapaFromRow = rowEtapaId.toUpperCase().startsWith("ETAPA ") ? rowEtapaId : `Etapa ${rowEtapaId}`;
                if (cleanedEtapaFromRow.toUpperCase() !== etapa?.nombre.toUpperCase()) {
                  throw new Error(`El archivo contiene datos de la "${cleanedEtapaFromRow}", pero estás intentando subirlo a la "${etapa?.nombre}". Por seguridad, la carga se ha cancelado.`);
                }

                const fullTorreName = `Torre ${torreIdentifier}`;
                if (!torresExistentes.has(fullTorreName)) {
                    const torreDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", fullTorreName);
                    currentBatch.set(torreDocRef, { nombre: fullTorreName, createdAt: Timestamp.now() });
                    operationsInBatch++;
                    createdTorreCount++;
                    torresExistentes.add(fullTorreName);
                }

                const firestoreDocumentId = `${torreIdentifier}-${numeroDepto}`;
                const compositeKey = `${fullTorreName}::${firestoreDocumentId}`;
                const existingData = currentDeptosMap.get(compositeKey);
                
                const unidades: Omit<UnidadInmobiliariaAdicional, 'id'>[] = [];
                for (let i = 1; i <= 3; i++) {
                    const tipo = row[`Tipo Unidad ${i}`]?.toString().trim().toLowerCase();
                    const numero = row[`Número Unidad ${i}`]?.toString().trim();
                    const m2 = row[`m² Unidad ${i}`] !== "" ? parseFloat(row[`m² Unidad ${i}`]) : NaN;
                    if (tipo && numero && !isNaN(m2) && m2 > 0 && ['departamento', 'estacionamiento', 'deposito'].includes(tipo)) {
                        unidades.push({ tipo: tipo as any, numero: numero.toUpperCase(), metrosCuadrados: m2 });
                    }
                }

                const newData: any = {
                    numero: numeroDepto,
                    propietarioNombre: propietario,
                    inquilinoNombre: row["Inquilino (Opcional)"]?.toString().trim() || "",
                    correo: row["Correo Electrónico"]?.toString().trim() || "",
                    celular: row["Celular"]?.toString().trim() || "",
                    participacionCondominio: row["% Participación CONDOMINIO"] !== "" ? Number(row["% Participación CONDOMINIO"]) : null,
                    participacionEtapa: row["% Participación ETAPA"] !== "" ? Number(row["% Participación ETAPA"]) : null,
                    participacionTorre: row["% Participación TORRE"] !== "" ? Number(row["% Participación TORRE"]) : null,
                    unidadesAdicionales: unidades,
                    updatedAt: Timestamp.now(),
                    condominioId: condominioNombre,
                    etapaId: etapaNombre,
                    etapaNombre: etapa?.nombre,
                    torreId: fullTorreName,
                    torreNombre: fullTorreName,
                };

                // Check for Debt Existence to decide if we process the row even if depto data is same
                const hasDebtToProcess = row["Tiene deuda anterior o a favor (si/no)"]?.toString().toUpperCase() === 'SI';

                let hasChanged = false;
                if (!existingData) {
                    hasChanged = true;
                    newData.createdAt = Timestamp.now();
                } else {
                    const fieldsToCompare = ["propietarioNombre", "inquilinoNombre", "correo", "celular", "participacionCondominio", "participacionEtapa", "participacionTorre"];
                    for (const f of fieldsToCompare) {
                        if (JSON.stringify(existingData[f]) !== JSON.stringify(newData[f])) {
                            hasChanged = true;
                            break;
                        }
                    }
                    if (!hasChanged) {
                        if (JSON.stringify(existingData.unidadesAdicionales || []) !== JSON.stringify(newData.unidadesAdicionales)) {
                            hasChanged = true;
                        }
                    }
                }

                if (hasChanged) {
                    const departamentoDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", fullTorreName, "departamentos", firestoreDocumentId);
                    if (existingData) {
                      currentBatch.update(departamentoDocRef, newData);
                      updatedDeptoCount++;
                    } else {
                      currentBatch.set(departamentoDocRef, newData);
                      createdDeptoCount++;
                    }
                    operationsInBatch++;
                }

                // Process Debt (Overwrites existing document for the same period)
                if (hasDebtToProcess) {
                  const montoDeuda = row["Monto Deuda (S/.)"] !== "" ? parseFloat(row["Monto Deuda (S/.)"].toString()) : NaN;
                  const periodoDeudaStr = row["Periodo Deuda (YYYY-MM)"]?.toString().trim();
                  const rawVencimiento = row["Vencimiento Deuda (YYYY-MM-DD)"];
                  const rawInicioMora = row["Inicio Mora Deuda (YYYY-MM-DD)"];

                  const parseExcelDate = (val: any, format: string) => {
                    if (val instanceof Date) return val;
                    if (typeof val === 'string') return parseDateFns(val.trim(), format, new Date());
                    return new Date(NaN);
                  };

                  const vencimientoDeudaDate = parseExcelDate(rawVencimiento, 'yyyy-MM-dd');
                  const inicioMoraDate = parseExcelDate(rawInicioMora, 'yyyy-MM-dd');
                  const periodoDeudaDate = (typeof periodoDeudaStr === 'string' && periodoDeudaStr !== "") ? parseDateFns(periodoDeudaStr, 'yyyy-MM', new Date()) : new Date(NaN);

                  if (!isNaN(montoDeuda) && montoDeuda !== 0 && isValid(periodoDeudaDate) && isValid(vencimientoDeudaDate) && isValid(inicioMoraDate)) {
                      const periodoId = formatDateFns(periodoDeudaDate, 'yyyy-MM');
                      const reciboHistoricoRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", fullTorreName, "departamentos", firestoreDocumentId, "recibos_historicos", periodoId);
                      const deudaData = {
                          montoTotal: Math.abs(montoDeuda),
                          fechaVencimiento: Timestamp.fromDate(vencimientoDeudaDate),
                          fechaInicioMorosidad: Timestamp.fromDate(inicioMoraDate),
                          fechaGeneracion: Timestamp.now(),
                          estado: montoDeuda > 0 ? 'Vencido' : 'aFavor',
                          periodo: `Migración ${formatDateFns(periodoDeudaDate, 'MMMM yyyy', { locale: esLocale })}`,
                          condominioIdAplicable: condominioNombre,
                          deptoInfoSnapshot: { id: firestoreDocumentId, nombreCliente: propietario, numeroDepto: numeroDepto, etapaId: etapaNombre, etapaNombre: etapa?.nombre, torreId: fullTorreName, torreNombre: fullTorreName }
                      };
                      currentBatch.set(reciboHistoricoRef, deudaData, { merge: true }); // SET with merge true OVERWRITES instead of appending
                      operationsInBatch++;
                      createdDebtCount++;
                  }
                }

                if (!hasChanged && !hasDebtToProcess) {
                   noChangesCount++;
                }

                if (operationsInBatch >= batchSize) {
                    await currentBatch.commit();
                    currentBatch = writeBatch(db);
                    operationsInBatch = 0;
                }
            }
            
            if (operationsInBatch > 0) {
              await currentBatch.commit();
            }

            if (createdTorreCount === 0 && createdDeptoCount === 0 && updatedDeptoCount === 0 && createdDebtCount === 0) {
                toast({ title: "Información", description: "No hay actualizaciones pendientes. El archivo coincide con los datos actuales." });
            } else {
                toast({ 
                  title: "Carga Masiva Completa", 
                  description: `${createdTorreCount} torres nuevas, ${createdDeptoCount} deptos creados, ${updatedDeptoCount} actualizados y ${createdDebtCount} deudas registradas/actualizadas.`, 
                  duration: 10000 
                });
            }
            fetchTorres(); 
        } catch (uploadError: any) {
            console.error("Error processing Excel file:", uploadError);
            toast({ title: "Error al Procesar Archivo", description: uploadError.message, variant: "destructive" });
        } finally {
            setIsProcessingUpload(false);
            setSelectedExcelFile(null); 
            if (excelFileInputRef.current) excelFileInputRef.current.value = "";
        }
    };
    reader.readAsArrayBuffer(selectedExcelFile);
  };


  const watchedNombreTorreIdentifier = formCreate.watch("nombreTorre");
  const previewTorreText = watchedNombreTorreIdentifier ? `Torre ${watchedNombreTorreIdentifier.toUpperCase()}` : 'Torre ...';

  if (isLoading) { return <div className="flex h-full items-center justify-center"><Loader2 className="h-12 w-12 animate-spin" /></div>; }
  if (notFound || !condominio || !etapa) { return <div className="text-center"><AlertTriangle /><h2>No Encontrado</h2></div>; }

  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor']}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="bg-secondary p-3 rounded-lg shadow-md flex-grow w-full"><div className="flex items-center gap-2"><Building2 className="h-7 text-primary"/> <h1 className="text-2xl font-bold">Torres en Etapa: {etapa.nombre} ({condominio.nombre})</h1></div></div>
          <Link href={`/condominio/${encodeURIComponent(condominioNombre)}/etapas`} className="w-full sm:w-auto"><Button variant="outline" className="w-full" disabled={isDeleting}><ArrowLeft className="mr-2 h-4 w-4"/> Volver a Etapas</Button></Link>
        </div>
        
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle>Añadir Nueva Torre Manualmente a Etapa: {etapa.nombre}</CardTitle>
            <CardDescription>Ingresa identificador para torre en {condominio.nombre}, Etapa {etapa.nombre}. Nombre final: "Torre [identificador]".
              {condominio.cobros === 'torre' && (<span className="block mt-1 text-primary font-medium">Condominio con cobros por torre. Puedes añadir detalles bancarios.</span>)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <fieldset disabled={isSupervisor}>
              <Form {...formCreate}>
                <form onSubmit={formCreate.handleSubmit(onSubmitTorre)} className="space-y-4">
                  <div className="flex flex-col sm:flex-row gap-4 items-end">
                    <FormField control={formCreate.control} name="nombreTorre" render={({ field }) => (
                      <FormItem className="flex-grow w-full">
                        <FormLabel htmlFor="nombreTorreIdentifier" className="sr-only">Identificador Torre</FormLabel>
                        <div className="flex items-stretch gap-0 border rounded-md focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-background focus-within:border-primary"><span className="px-3 py-2 bg-muted border-r border-input text-sm text-muted-foreground whitespace-nowrap flex items-center">Torre&nbsp;</span><FormControl><Input id="nombreTorreIdentifier" placeholder="Ej: A, B" {...field} value={field.value} onChange={(e) => field.onChange(e.target.value.toUpperCase())} className="rounded-none h-full border-0 shadow-none focus-visible:ring-0"/></FormControl><span className="px-3 py-2 bg-muted border-l border-input text-sm text-foreground whitespace-nowrap flex items-center min-w-[120px] justify-center">{previewTorreText}</span></div>
                        <FormMessage />
                      </FormItem>)} />
                    <Button type="submit" disabled={isSupervisor || formCreate.formState.isSubmitting || isDeleting} className="w-full sm:w-auto mt-4 sm:mt-0">{formCreate.formState.isSubmitting ? <Loader2 className="animate-spin mr-2"/> : <PlusCircle className="mr-2"/>}Añadir Torre</Button>
                  </div>
                  {condominio.cobros === 'torre' && (
                    <div className="space-y-4 pt-4 border-t mt-4">
                      <FormField control={formCreate.control} name="ingresarDetallesBancariosTorre" render={({ field }) => (<FormItem className="flex items-center justify-between rounded-lg border p-3 shadow-sm bg-muted/30"><div className="space-y-0.5"><FormLabel>Ingresar Detalles Bancarios Torre</FormLabel><FormDescription className="text-xs">Activa para añadir cuenta, CCI, etc., para esta torre.</FormDescription></div><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} disabled={isSupervisor || isDeleting}/></FormControl></FormItem>)} />
                      {watchedIngresarDetallesTorreCreate && (
                        <>
                          <FormField control={formCreate.control} name="cuentaRecaudacionTorre" render={({ field }) => (<FormItem><FormLabel>Cta. Recaudación Torre</FormLabel><FormControl><div className="relative"><Landmark className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: 002-123-TORRE" {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={formCreate.control} name="cciTorre" render={({ field }) => (<FormItem><FormLabel>CCI Torre</FormLabel><FormControl><div className="relative"><KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: 002123TORRE..." {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={formCreate.control} name="nombreTitularCuentaTorre" render={({ field }) => (<FormItem><FormLabel>Titular Cta. Torre</FormLabel><FormControl><div className="relative"><UserCircleIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: Torre Los Pinos SAC" {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={formCreate.control} name="bancoRecaudacionTorre" render={({ field }) => (<FormItem><FormLabel>Banco Recaudación Torre</FormLabel><div className="relative"><Banknote className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><FormControl><Select onValueChange={field.onChange} value={field.value || ""} defaultValue={field.value || ""} disabled={isSupervisor || isDeleting}><SelectTrigger className="pl-10"><SelectValue placeholder="Banco"/></SelectTrigger><SelectContent><SelectItem value="BCP">BCP</SelectItem><SelectItem value="BBVA">BBVA</SelectItem><SelectItem value="Interbank">Interbank</SelectItem><SelectItem value="MiBanco">MiBanco</SelectItem><SelectItem value="Scotiabank">Scotiabank</SelectItem><SelectItem value="Banco de la Nacion">Banco de la Nación</SelectItem><SelectItem value={NONE_BANK_VALUE}>Ninguno/Otro</SelectItem></SelectContent></Select></FormControl></div><FormMessage /></FormItem>)} />
                        </>
                      )}
                    </div>
                  )}
                </form>
              </Form>
            </fieldset>
            {isSupervisor && (<p className="text-xs text-destructive mt-2">Supervisores no pueden añadir torres.</p>)}
          </CardContent>
        </Card>
        
        {!isSupervisor && (
            <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><FileUp/>Carga Masiva de Departamentos</CardTitle>
                    <CardDescription>
                    Sube un archivo Excel (.xlsx) para crear o actualizar torres y departamentos. Solo se procesarán las filas con cambios reales.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex flex-col sm:flex-row gap-4 items-center">
                        <Button variant="outline" className="w-full sm:w-auto" onClick={handleDownloadTemplate} disabled={isProcessingUpload}>
                            <FileDown className="mr-2 h-4 w-4"/> Descargar Plantilla
                        </Button>
                        <Button variant="outline" className="w-full sm:w-auto" onClick={handleDownloadReport} disabled={isProcessingUpload}>
                            <List className="mr-2 h-4 w-4"/> Descargar Reporte de Datos
                        </Button>
                        <div className="w-full sm:flex-1">
                            <Label htmlFor="excel-file-depto" className="sr-only">Seleccionar archivo Excel</Label>
                            <Input id="excel-file-depto" ref={excelFileInputRef} type="file" accept=".xlsx, .xls" onChange={handleFileChange} className="hidden" />
                            <Button 
                                variant="outline" 
                                className={cn(
                                    "w-full justify-start text-left font-normal",
                                    selectedExcelFile && "border-green-500 text-green-700 ring-2 ring-green-200"
                                )}
                                onClick={() => excelFileInputRef.current?.click()}
                                disabled={isProcessingUpload}
                            >
                                {selectedExcelFile ? (
                                    <FileCheck2 className="mr-2 h-4 w-4" />
                                ) : (
                                    <FileUp className="mr-2 h-4 w-4" />
                                )}
                                {selectedExcelFile ? `Archivo: ${selectedExcelFile.name}` : "Seleccionar archivo Excel..."}
                            </Button>
                        </div>
                    </div>
                    <Button onClick={handleProcessUpload} disabled={isProcessingUpload || !selectedExcelFile} className="w-full mt-4">
                        {isProcessingUpload ? <Loader2 className="animate-spin mr-2"/> : <FileUp className="mr-2"/>}
                        {isProcessingUpload ? "Validando cambios..." : "Subir y Procesar"}
                    </Button>
                </CardContent>
            </Card>
        )}

        <Card className="shadow-lg mt-6">
           <CardHeader className="flex-grow"><CardTitle>Torres Existentes en Etapa: {etapa.nombre}</CardTitle><CardDescription>Condominio: {condominio.nombre}</CardDescription></CardHeader>
          <CardContent>
            {isLoadingTorres ? (<div className="flex justify-center items-center py-8"><Loader2 className="animate-spin h-8 w-8"/></div>)
            : torresList.length === 0 ? (<p className="text-center text-muted-foreground py-4">No hay torres creadas.</p>)
            : (<div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {torresList.map((torre) => (
                  <Card key={torre.id} className="shadow-md flex flex-col">
                    <CardHeader className="flex-grow">
                      <CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5 text-primary"/>{torre.nombre}</CardTitle>
                      {condominio.cobros === 'torre' && torre.ingresarDetallesBancariosTorre && (<CardDescription className="text-xs text-green-600 flex items-center gap-1 mt-1"><Landmark className="h-3"/>Detalles bancarios definidos</CardDescription>)}
                    </CardHeader>
                    <CardFooter className="flex flex-col items-stretch gap-2 pt-4 mt-auto">
                      <Link href={`/condominio/${encodeURIComponent(condominioNombre)}/etapas/${encodeURIComponent(etapaNombre)}/torres/${encodeURIComponent(torre.id)}/agregar-departamento`} className="w-full">
                        <Button variant="outline" size="sm" className="w-full text-xs" disabled={isDeleting}>
                            Gestionar Departamentos
                        </Button>
                      </Link>
                      <Button variant="secondary" size="sm" className="w-full text-xs" onClick={() => handleOpenEditTorreDialog(torre)} disabled={isSupervisor || isDeleting}>
                          <Edit className="mr-1.5 h-3.5"/>Editar
                      </Button>
                      <Button variant="destructive" size="sm" className="w-full text-xs" onClick={() => openDeleteDialog(torre)} disabled={isSupervisor || isDeleting}>
                          <TrashIcon className="mr-1.5 h-3.5"/>Eliminar
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>)}
          </CardContent>
        </Card>
      </div>

      {torreToEdit && (
        <Dialog open={isEditTorreDialogOpen} onOpenChange={setIsEditTorreDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogPrimHeader>
              <DialogPrimTitle>Editar Torre: {torreToEdit.nombre}</DialogPrimTitle>
              <DialogPrimDescription>Modifica los detalles bancarios de la torre.</DialogPrimDescription>
            </DialogPrimHeader>
            <Form {...formEdit}>
              <form onSubmit={formEdit.handleSubmit(onSubmitEditTorre)} className="space-y-4 py-4">
                {condominio.cobros === 'torre' ? (
                  <>
                    <FormField control={formEdit.control} name="ingresarDetallesBancariosTorre" render={({ field }) => (<FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm"><div className="space-y-0.5"><FormLabel>Ingresar/Editar Detalles Bancarios</FormLabel><FormDescription className="text-xs">Activa para modificar cuenta, CCI, etc.</FormDescription></div><FormControl><Switch checked={field.value} onCheckedChange={field.onChange}/></FormControl></FormItem>)} />
                    {watchedIngresarDetallesTorreEdit && (
                      <div className="space-y-3 pl-2 border-l-2 ml-1">
                        <FormField control={formEdit.control} name="cuentaRecaudacionTorre" render={({ field }) => (<FormItem><FormLabel>Cta. Recaudación Torre</FormLabel><FormControl><div className="relative"><Landmark className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: 002-123-TORRE" {...field} className="pl-10"/></div></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={formEdit.control} name="cciTorre" render={({ field }) => (<FormItem><FormLabel>CCI Torre</FormLabel><FormControl><div className="relative"><KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: 002123TORRE..." {...field} className="pl-10"/></div></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={formEdit.control} name="nombreTitularCuentaTorre" render={({ field }) => (<FormItem><FormLabel>Titular Cta. Torre</FormLabel><FormControl><div className="relative"><UserCircleIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input placeholder="Ej: Torre Los Pinos SAC" {...field} className="pl-10"/></div></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={formEdit.control} name="bancoRecaudacionTorre" render={({ field }) => (<FormItem><FormLabel>Banco Recaudación Torre</FormLabel><div className="relative"><Banknote className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><FormControl><Select onValueChange={field.onChange} value={field.value || ""} defaultValue={field.value || ""}><SelectTrigger className="pl-10"><SelectValue placeholder="Banco"/></SelectTrigger><SelectContent><SelectItem value="BCP">BCP</SelectItem><SelectItem value="BBVA">BBVA</SelectItem><SelectItem value="Interbank">Interbank</SelectItem><SelectItem value="MiBanco">MiBanco</SelectItem><SelectItem value="Scotiabank">Scotiabank</SelectItem><SelectItem value="Banco de la Nacion">Banco de la Nación</SelectItem><SelectItem value={NONE_BANK_VALUE}>Ninguno/Otro</SelectItem></SelectContent></Select></FormControl></div><FormMessage /></FormItem>)} />
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">El condominio no está configurado para cobros a nivel de torre.</p>
                )}
                <DialogPrimFooter className="pt-4">
                  <DialogClose asChild><Button type="button" variant="outline">Cancelar</Button></DialogClose>
                  <Button type="submit" disabled={formEdit.formState.isSubmitting || (condominio.cobros !== 'torre' && watchedIngresarDetallesTorreEdit) }>
                    {formEdit.formState.isSubmitting ? <Loader2 className="animate-spin mr-2"/> : null} Guardar Cambios
                  </Button>
                </DialogPrimFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      )}

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogPrimContent>
            <AlertDialogPrimHeader>
            <AlertDialogPrimTitle className="flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-destructive"/>Confirmar Eliminación de Torre</AlertDialogPrimTitle>
            <AlertDialogPrimDescription>
                Estás a punto de eliminar la torre <strong className="text-foreground">{torreToDelete?.nombre}</strong>. Esta acción es irreversible.
                Para confirmar, escribe <strong className="text-foreground">eliminar</strong> en el campo de abajo.
            </AlertDialogPrimDescription>
            </AlertDialogPrimHeader>
            <div className="py-2">
            <Label htmlFor="delete-confirm-input" className="sr-only">Confirmar</Label>
            <Input
                id="delete-confirm-input"
                placeholder='Escribe "eliminar" aquí'
                value={deleteConfirmInput}
                onChange={(e) => setDeleteConfirmInput(e.target.value)}
                disabled={isDeleting}
                className="border-destructive focus:ring-destructive/50"
            />
            </div>
            <AlertDialogPrimFooter>
            <AlertDialogCancel onClick={() => setIsDeleteDialogOpen(false)} disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
                onClick={confirmDeleteTorre}
                disabled={deleteConfirmInput.toLowerCase() !== "eliminar" || isDeleting}
                className={buttonVariants({ variant: "destructive" })}
            >
                {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <TrashIcon className="mr-2"/>}Eliminar Torre y Deptos.
            </AlertDialogAction>
            </AlertDialogPrimFooter>
        </AlertDialogPrimContent>
      </AlertDialog>
    </ProtectedRouteClient>
  );
}
