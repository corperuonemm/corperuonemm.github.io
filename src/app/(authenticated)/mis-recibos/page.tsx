
"use client";
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { Receipt, AlertTriangle, Building, Loader2, CalendarDays, Eye, CheckCircle, ChevronRight, ChevronDown, CreditCard, GitCommit, Search, ArrowDownWideNarrow, ArrowUpWideNarrow, ArrowDownAZ, Gift, ListFilter, RefreshCw, Settings2 as AdjustmentIcon, FileDown, UploadCloud, BellRing } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery, Timestamp, doc, getDoc, collectionGroup, where, orderBy, writeBatch, serverTimestamp, updateDoc, arrayUnion, type DocumentReference } from 'firebase/firestore';
import { format, isPast, endOfMonth, addMonths, addDays, differenceInDays, startOfDay, setDate as fnsSetDate, isValid } from 'date-fns';
import { es } from 'date-fns/locale';
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { cn } from '@/lib/utils';
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import * as XLSX from 'xlsx';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Separator } from '@/components/ui/separator';
import HistorialPagosDialog, { type Pago } from '@/components/mis-recibos/HistorialPagosDialog';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import EstadoSummaryCard from '@/components/mis-recibos/EstadoSummaryCard';

// --- Type Definitions ---
interface Adjustment {
  tipo: 'anulado' | 'reducido' | 'aumentado';
  nota: string;
  montoAjuste?: number;
  fecha: Timestamp;
  realizadoPor: string;
}

interface ReceiptInfo {
  id: string;
  periodo: string;
  fechaGeneracion: Timestamp;
  fechaVencimiento: Timestamp;
  fechaInicioMorosidad?: Timestamp; 
  fechaCorte?: Timestamp;
  montoTotal: number;
  estado: 'Pendiente' | 'Pagado' | 'Vencido' | 'Moroso' | 'Corte' | 'Al día' | 'Refinanciado' | 'aFavor' | 'Anulado';
  morasAcumuladas?: number;
  esFavor: boolean;
  ajuste?: 'anulado' | 'reducido' | 'aumentado';
  notaAjuste?: string;
  montoAjuste?: number;
  historialAjustes?: Adjustment[];
  deptoInfoSnapshot?: { nombreCliente?: string };
}

interface DeptoInfo {
  id: string; // Composite ID: etapaId-torreId-deptoId
  etapaId: string;
  torreId: string;
  deptoId: string;
  nombreCompleto: string;
  etapaNombre: string;
  torreNombre: string;
  numeroDepto: string;
  nombreCliente?: string;
  createdAt?: Timestamp;
}

interface GroupedReceipt {
  deptoInfo: DeptoInfo;
  receipts: ReceiptInfo[];
  deudaTotalNeta: number;
  primeraFechaGeneracion: Timestamp;
  estadoGeneral: ReceiptInfo['estado'];
}

interface BillingConfig {
  fechaEmision?: Timestamp;
  fechaVencimiento?: Timestamp;
  fechaInicioMorosidad?: Timestamp;
  plazoCorteServicio?: number;
  montoMoraDiaria?: number;
}

interface EtapaInfo { id: string; nombre: string; }
interface TorreInfo { id: string; nombre: string; }
type SortOption = 'default' | 'deuda-desc' | 'deuda-asc' | 'alfabetico' | 'saldo-favor' | 'fecha-creacion';
type StatusFilterOption = 'all' | 'Pendiente' | 'Pagado' | 'Vencido' | 'Moroso' | 'Corte' | 'Al día' | 'Refinanciado' | 'aFavor' | 'Anulado';

// --- Zod Schemas ---
const pagoSchema = z.object({
  montoPagado: z.coerce.number().min(0, "El monto no puede ser negativo."),
  metodoPago: z.enum(["efectivo", "banco", "saldo_favor"], { required_error: "Selecciona un método de pago." }).optional(),
  numeroOperacion: z.string().optional(),
}).refine(data => data.metodoPago === 'banco' ? (data.numeroOperacion && data.numeroOperacion.trim() !== '') : true, {
  message: "El número de operación es obligatorio para pagos por banco.", path: ["numeroOperacion"],
}).refine(data => (data.montoPagado || 0) > 0.009 ? data.metodoPago : true, {
  message: "Debes seleccionar un método de pago si el monto a pagar es mayor a cero.", path: ["metodoPago"],
});

type PagoFormValues = z.infer<typeof pagoSchema>;

const fraccionamientoSchema = z.object({
  numeroCuotas: z.coerce.number().int().min(2, "Mínimo 2 cuotas.").max(36, "Máximo 36 cuotas."),
  fechaPrimeraCuota: z.date({ required_error: "La fecha de la primera cuota es obligatoria." }),
});
type FraccionamientoFormValues = z.infer<typeof fraccionamientoSchema>;

const ajusteSchema = z.object({
  tipoAjuste: z.enum(["anular", "reducir", "aumentar"], { required_error: "Selecciona un tipo de ajuste." }),
  montoAjuste: z.coerce.number().positive("El monto debe ser un número positivo.").optional(),
  notaAjuste: z.string().min(5, "La nota debe tener al menos 5 caracteres.").max(200, "Máximo 200 caracteres."),
}).refine(data => (data.tipoAjuste === 'reducir' || data.tipoAjuste === 'aumentar') ? !!data.montoAjuste : true, {
    message: "El monto es obligatorio para reducir o aumentar.",
    path: ["montoAjuste"],
});
type AjusteFormValues = z.infer<typeof ajusteSchema>;

export default function MisRecibosPage() {
  const { role, user } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();

  const [groupedRecibos, setGroupedRecibos] = useState<GroupedReceipt[]>([]);
  const [isLoadingRecibos, setIsLoadingRecibos] = useState(true);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [selectedReceipts, setSelectedReceipts] = useState<Map<string, Set<string>>>(new Map());
  const [billingConfig, setBillingConfig] = useState<BillingConfig | null>(null);
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);
  
  const [isProcessingExcel, setIsProcessingExcel] = useState(false);
  const excelFileInputRef = React.useRef<HTMLInputElement>(null);

  const [isPagoDialogOpen, setIsPagoDialogOpen] = useState(false);
  const [pagoInfo, setPagoInfo] = useState<{ deptoInfo: DeptoInfo, totalDeudaSeleccionada: number, recibosDeuda: ReceiptInfo[], saldosAFavorDisponibles: ReceiptInfo[] } | null>(null);
  const [selectedSaldosFavor, setSelectedSaldosFavor] = useState<Set<string>>(new Set());
  const [isProcessingPago, setIsProcessingPago] = useState(false);
  const [isFraccionamientoDialogOpen, setIsFraccionamientoDialogOpen] = useState(false);
  const [fraccionamientoInfo, setFraccionamientoInfo] = useState<{ deptoInfo: DeptoInfo, totalDeuda: number, recibosIds: string[] } | null>(null);
  const [isProcessingFraccionamiento, setIsProcessingFraccionamiento] = useState(false);
  const [isHistorialPagosOpen, setIsHistorialPagosOpen] = useState(false);
  const [selectedReciboForHistory, setSelectedReciboForHistory] = useState<{ deptoInfo: DeptoInfo; recibo: ReceiptInfo; } | null>(null);
  const [isAjusteDialogOpen, setIsAjusteDialogOpen] = useState(false);
  const [reciboParaAjuste, setReciboParaAjuste] = useState<{ deptoInfo: DeptoInfo; recibo: ReceiptInfo; } | null>(null);
  const [isProcessingAjuste, setIsProcessingAjuste] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");
  const [etapas, setEtapas] = useState<EtapaInfo[]>([]);
  const [torres, setTorres] = useState<TorreInfo[]>([]);
  const [selectedEtapa, setSelectedEtapa] = useState<string>("all");
  const [selectedTorre, setSelectedTorre] = useState<string>("all");
  const [sortOption, setSortOption] = useState<SortOption>('alfabetico');
  const [statusFilter, setStatusFilter] = useState<StatusFilterOption>('all'); 

  const [overduePendingDocs, setOverduePendingDocs] = useState<DocumentReference[]>([]);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const pagoForm = useForm<PagoFormValues>({ resolver: zodResolver(pagoSchema), defaultValues: { montoPagado: 0, metodoPago: undefined, numeroOperacion: "" } });
  const fraccionamientoForm = useForm<FraccionamientoFormValues>({ resolver: zodResolver(fraccionamientoSchema), defaultValues: { numeroCuotas: 3, fechaPrimeraCuota: addMonths(new Date(), 1) } });
  const ajusteForm = useForm<AjusteFormValues>({ resolver: zodResolver(ajusteSchema), defaultValues: { tipoAjuste: undefined, montoAjuste: undefined, notaAjuste: "" } });

  const saldoFavorSeleccionadoTotal = useMemo(() => {
    if (!pagoInfo) return 0;
    return Array.from(selectedSaldosFavor).reduce((sum, saldoId) => { const saldo = pagoInfo.saldosAFavorDisponibles.find(s => s.id === saldoId); return sum + (saldo?.montoTotal || 0); }, 0);
  }, [selectedSaldosFavor, pagoInfo]);

  const deudaNetaAPagar = useMemo(() => {
    if (!pagoInfo) return 0;
    return Math.max(0, pagoInfo.totalDeudaSeleccionada - saldoFavorSeleccionadoTotal);
  }, [pagoInfo, saldoFavorSeleccionadoTotal]);
  
  useEffect(() => {
    if (isPagoDialogOpen) {
      pagoForm.setValue('montoPagado', parseFloat(deudaNetaAPagar.toFixed(2)));
      if (deudaNetaAPagar < 0.01) {
        pagoForm.setValue('metodoPago', 'saldo_favor');
      } else {
        pagoForm.setValue('metodoPago', undefined);
      }
    }
  }, [isPagoDialogOpen, deudaNetaAPagar, pagoForm]);

  const fetchConfigAndFilters = useCallback(async () => {
    if (!selectedCondominio?.id) { setBillingConfig(null); setIsLoadingConfig(false); setEtapas([]); setTorres([]); return; }
    setIsLoadingConfig(true);
    try {
        const configDocRef = doc(db, `condominios/${selectedCondominio.id}/configuracion/facturacion`);
        const configSnap = await getDoc(configDocRef);
        setBillingConfig(configSnap.exists() ? configSnap.data() as BillingConfig : null);

        const etapasQuery = firestoreQuery(collection(db, `condominios/${selectedCondominio.id}/etapas`), orderBy("nombre"));
        const etapasSnapshot = await getDocs(etapasQuery);
        setEtapas(etapasSnapshot.docs.map(doc => ({ id: doc.id, nombre: doc.data().nombre })));
    } catch (error) { toast({ title: "Error", description: "No se pudo cargar configuración o filtros.", variant: "destructive" }); }
    finally { setIsLoadingConfig(false); }
  }, [selectedCondominio?.id, toast]);

  useEffect(() => { fetchConfigAndFilters(); }, [fetchConfigAndFilters]);

  useEffect(() => {
    const fetchTorres = async () => {
        if (!selectedCondominio?.id || selectedEtapa === 'all') { setTorres([]); return; }
        const torresQuery = firestoreQuery(collection(db, `condominios/${selectedCondominio.id}/etapas/${selectedEtapa}/torres`), orderBy("nombre"));
        const torresSnapshot = await getDocs(torresQuery);
        setTorres(torresSnapshot.docs.map(doc => ({ id: doc.id, nombre: doc.data().nombre })));
    };
    fetchTorres();
  }, [selectedEtapa, selectedCondominio?.id]);
  
  const fetchReceipts = useCallback(async () => {
    if (!selectedCondominio?.id) { setGroupedRecibos([]); setIsLoadingRecibos(false); setOverduePendingDocs([]); return; }
    setIsLoadingRecibos(true);
    try {
      const recibosQuery = firestoreQuery(collectionGroup(db, 'recibos_historicos'), where('condominioIdAplicable', '==', selectedCondominio.id), orderBy('fechaVencimiento', 'desc'));
      const recibosSnapshot = await getDocs(recibosQuery);
      const receiptsByDepto: { [key: string]: Omit<GroupedReceipt, 'deudaTotalNeta' | 'estadoGeneral'> & { receipts: ReceiptInfo[] } } = {};
      const today = startOfDay(new Date());
      const overdueDocsToUpdate: DocumentReference[] = [];

      for (const reciboDoc of recibosSnapshot.docs) {
        const reciboData = reciboDoc.data();
        const deptoInfoFromSnapshot = reciboData.deptoInfoSnapshot;
        if (!deptoInfoFromSnapshot || !deptoInfoFromSnapshot.id) continue;
        const deptoCompositeId = `${deptoInfoFromSnapshot.etapaId}-${deptoInfoFromSnapshot.torreId}-${deptoInfoFromSnapshot.id}`;
        
        const montoTotal = Number(reciboData.montoTotal || 0);
        let estado: ReceiptInfo['estado'] = reciboData.estado || 'Pendiente';
        const fechaVencimiento = reciboData.fechaVencimiento?.toDate();

        if (estado === 'Pendiente' && fechaVencimiento && today > startOfDay(fechaVencimiento)) {
            overdueDocsToUpdate.push(reciboDoc.ref);
        }
        
        let morasAcumuladas = 0;
        const isOverdue = estado === 'Vencido' || estado === 'Moroso' || estado === 'Corte';
        if (isOverdue && billingConfig?.montoMoraDiaria && billingConfig.montoMoraDiaria > 0 && reciboData.fechaInicioMorosidad) {
            const fechaInicioMoraDate = reciboData.fechaInicioMorosidad.toDate(); const startOfMoraDate = startOfDay(fechaInicioMoraDate); if (today >= startOfMoraDate) { const daysPastDue = differenceInDays(today, startOfMoraDate); morasAcumuladas = (daysPastDue + 1) * billingConfig.montoMoraDiaria; }
        }
        
        const currentReceiptInfo: ReceiptInfo = { id: reciboDoc.id, periodo: reciboData.periodo || (reciboData.fechaEmision ? format(reciboData.fechaEmision.toDate(), "MMMM yyyy", { locale: es }) : 'N/A'), fechaGeneracion: reciboData.fechaGeneracion, fechaVencimiento: reciboData.fechaVencimiento, fechaInicioMorosidad: reciboData.fechaInicioMorosidad, fechaCorte: reciboData.fechaCorte, montoTotal: montoTotal, estado: estado, morasAcumuladas: morasAcumuladas, esFavor: estado === 'aFavor', ajuste: reciboData.ajuste, notaAjuste: reciboData.notaAjuste, montoAjuste: reciboData.montoAjuste, historialAjustes: reciboData.historialAjustes || [], deptoInfoSnapshot: reciboData.deptoInfoSnapshot };
        
        if (!receiptsByDepto[deptoCompositeId]) { receiptsByDepto[deptoCompositeId] = { deptoInfo: { id: deptoCompositeId, etapaId: deptoInfoFromSnapshot.etapaId, torreId: deptoInfoFromSnapshot.torreId, deptoId: deptoInfoFromSnapshot.id, nombreCompleto: `${deptoInfoFromSnapshot.etapaNombre || 'S/E'} - ${deptoInfoFromSnapshot.torreNombre || 'S/T'} - ${deptoInfoFromSnapshot.numeroDepto || 'S/D'} (${deptoInfoFromSnapshot.nombreCliente || 'S/N'})`, etapaNombre: deptoInfoFromSnapshot.etapaNombre || '', torreNombre: deptoInfoFromSnapshot.torreNombre || '', numeroDepto: deptoInfoFromSnapshot.numeroDepto || '', nombreCliente: deptoInfoFromSnapshot.nombreCliente || 'S/N', createdAt: deptoInfoFromSnapshot.createdAt }, receipts: [], primeraFechaGeneracion: currentReceiptInfo.fechaGeneracion }; }
        receiptsByDepto[deptoCompositeId].receipts.push(currentReceiptInfo);
        
        if (currentReceiptInfo.fechaGeneracion.toMillis() < receiptsByDepto[deptoCompositeId].primeraFechaGeneracion.toMillis()) {
            receiptsByDepto[deptoCompositeId].primeraFechaGeneracion = currentReceiptInfo.fechaGeneracion;
        }
      }
      
      setOverduePendingDocs(overdueDocsToUpdate);

      const statusPriority: Record<ReceiptInfo['estado'], number> = {
        'Corte': 1, 'Moroso': 2, 'Vencido': 3, 'Pendiente': 4,
        'aFavor': 5, 'Refinanciado': 6, 'Anulado': 7, 'Pagado': 8, 'Al día': 9
      };

      const finalGroupedReceipts: GroupedReceipt[] = Object.values(receiptsByDepto).map(group => {
        const deudaAcumulada = group.receipts.reduce((sum, recibo) => (recibo.estado !== 'Pagado' && recibo.estado !== 'Al día' && recibo.estado !== 'Refinanciado' && recibo.estado !== 'Anulado' && !recibo.esFavor) ? sum + recibo.montoTotal + (recibo.morasAcumuladas || 0) : sum, 0);
        const favorAcumulado = group.receipts.reduce((sum, recibo) => (recibo.esFavor && recibo.estado !== 'Pagado') ? sum + recibo.montoTotal : sum, 0);
        
        let estadoGeneral: ReceiptInfo['estado'] = 'Al día';
        if (group.receipts.length > 0) {
          const sortedByPriority = [...group.receipts].sort((a,b) => statusPriority[a.estado] - statusPriority[b.estado]);
          estadoGeneral = sortedByPriority[0].estado;
        }
        if (deudaAcumulada - favorAcumulado < 0) {
            estadoGeneral = 'aFavor';
        } else if (deudaAcumulada - favorAcumulado < 0.01) {
            const allSettled = group.receipts.every(r => ['Pagado', 'Al día', 'Refinanciado', 'Anulado', 'aFavor'].includes(r.estado));
            if (allSettled) {
                estadoGeneral = 'Al día';
            }
        }

        return {
          ...group,
          deudaTotalNeta: deudaAcumulada - favorAcumulado,
          estadoGeneral: estadoGeneral,
        };
      });

      setGroupedRecibos(finalGroupedReceipts);

    } catch (error) { console.error("Error fetching receipts:", error); toast({ title: "Error al Cargar Recibos", variant: "destructive" }); } 
    finally { setIsLoadingRecibos(false); }
  }, [selectedCondominio, toast, billingConfig]);

  useEffect(() => { if (!isLoadingCondominio && !isLoadingConfig) fetchReceipts(); }, [isLoadingCondominio, isLoadingConfig, selectedCondominio, fetchReceipts]);
  
  const handleUpdateOverdueStatus = async () => {
    if (overduePendingDocs.length === 0) {
      toast({ title: "No hay nada que actualizar", variant: "default" });
      return;
    }
    setIsUpdatingStatus(true);
    toast({ title: "Actualizando estados...", description: `Procesando ${overduePendingDocs.length} recibos.` });

    try {
      const batch = writeBatch(db);
      overduePendingDocs.forEach(docRef => {
        batch.update(docRef, { estado: "Vencido" });
      });
      await batch.commit();
      toast({ title: "Actualización Completa", description: `${overduePendingDocs.length} recibos han sido marcados como 'Vencido'.` });
      fetchReceipts();
    } catch (error: any) {
      console.error("Error updating overdue statuses:", error);
      toast({ title: "Error al Actualizar", description: "No se pudieron actualizar los estados.", variant: "destructive" });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const normalizeString = (str: string) => str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  const filteredAndSortedRecibos = useMemo(() => {
    let result = [...groupedRecibos];
    if (statusFilter !== 'all') {
        result = result.filter(g => g.estadoGeneral === statusFilter);
    }
    if (searchTerm) {
        const normalizedSearchTerm = normalizeString(searchTerm);
        result = result.filter(g => normalizeString(g.deptoInfo.nombreCompleto).includes(normalizedSearchTerm));
    }
    if (selectedEtapa !== 'all') {
        result = result.filter(g => g.deptoInfo.etapaId === selectedEtapa);
    }
    if (selectedTorre !== 'all') {
        result = result.filter(g => g.deptoInfo.torreId === selectedTorre);
    }
    switch (sortOption) {
        case 'deuda-asc': result.sort((a, b) => a.deudaTotalNeta - b.deudaTotalNeta); break;
        case 'alfabetico': result.sort((a, b) => a.deptoInfo.nombreCompleto.localeCompare(b.deptoInfo.nombreCompleto)); break;
        case 'saldo-favor': result.sort((a, b) => (a.deudaTotalNeta < 0 ? -1 : 1) - (b.deudaTotalNeta < 0 ? -1 : 1) || b.deudaTotalNeta - a.deudaTotalNeta); break;
        case 'deuda-desc': result.sort((a, b) => b.deudaTotalNeta - a.deudaTotalNeta); break;
        case 'fecha-creacion':
            result.sort((a, b) => {
                const timeA = a.deptoInfo.createdAt ? a.deptoInfo.createdAt.toMillis() : 0;
                const timeB = b.deptoInfo.createdAt ? b.deptoInfo.createdAt.toMillis() : 0;
                return timeA - timeB;
            });
            break;
        case 'default': 
            result.sort((a, b) => a.primeraFechaGeneracion.toMillis() - b.primeraFechaGeneracion.toMillis()); break; 
    }
    return result;
  }, [groupedRecibos, searchTerm, selectedEtapa, selectedTorre, statusFilter, sortOption]);
  
  const handleResetFilters = () => {
    setSearchTerm("");
    setSelectedEtapa("all");
    setSelectedTorre("all");
    setSortOption("alfabetico");
    setStatusFilter("all");
  };

  const summaryData = useMemo(() => {
    if (statusFilter === 'all' || filteredAndSortedRecibos.length === 0) {
        return null;
    }
    const count = filteredAndSortedRecibos.length;
    let totalAmount = 0;
    if (['Vencido', 'Moroso', 'Corte', 'aFavor'].includes(statusFilter)) {
        totalAmount = filteredAndSortedRecibos.reduce((sum, group) => sum + group.deudaTotalNeta, 0);
    }
    return {
        count,
        totalAmount,
        status: statusFilter as StatusFilterOption,
    };
  }, [filteredAndSortedRecibos, statusFilter]);

  const handleOpenPagoDialog = (deptoInfo: DeptoInfo, recibosDeuda: ReceiptInfo[], saldosAFavorDisponibles: ReceiptInfo[], totalDeudaSeleccionada: number) => { 
    setPagoInfo({ deptoInfo, totalDeudaSeleccionada, recibosDeuda, saldosAFavorDisponibles });
    setSelectedSaldosFavor(new Set());
    pagoForm.reset({ montoPagado: parseFloat(totalDeudaSeleccionada.toFixed(2)), metodoPago: undefined, numeroOperacion: "" });
    setIsPagoDialogOpen(true);
  };
  
  const handleConfirmarPago = async (values: PagoFormValues) => {
    if (!pagoInfo || !selectedCondominio?.id || !user) {
        toast({ title: "Error", description: "Faltan datos requeridos.", variant: "destructive" });
        return;
    }
    setIsProcessingPago(true);
    const { etapaId, torreId, deptoId } = pagoInfo.deptoInfo;
    const pagoBatch = writeBatch(db);
    let deudaRestantePorPagar = pagoInfo.totalDeudaSeleccionada;
    const ahora = serverTimestamp(); 

    const creditosAplicados = [];
    if (selectedSaldosFavor.size > 0) {
        for (const saldoId of selectedSaldosFavor) {
            const saldo = pagoInfo.saldosAFavorDisponibles.find(s => s.id === saldoId);
            if (!saldo) continue;
            const montoAUsarDeSaldo = Math.min(deudaRestantePorPagar, saldo.montoTotal);
            deudaRestantePorPagar -= montoAUsarDeSaldo;
            const nuevoMontoSaldo = saldo.montoTotal - montoAUsarDeSaldo;
            const saldoDocRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos/${saldo.id}`);
            pagoBatch.update(saldoDocRef, {
                montoTotal: nuevoMontoSaldo,
                estado: nuevoMontoSaldo < 0.01 ? "Pagado" : "aFavor"
            });
            creditosAplicados.push({ reciboOrigenId: saldo.id, montoAplicado: montoAUsarDeSaldo });
        }
    }

    let montoPagadoEfectivoBanco = values.montoPagado || 0;
    if (montoPagadoEfectivoBanco > 0.01 || creditosAplicados.length > 0) {
        const recibosDeudaOrdenados = [...pagoInfo.recibosDeuda].sort((a, b) => a.fechaVencimiento.toMillis() - b.fechaVencimiento.toMillis());
        for (const recibo of recibosDeudaOrdenados) {
            const reciboDocRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos/${recibo.id}`);
            const pagoDocRef = doc(collection(reciboDocRef, "pagos"));
            pagoBatch.set(pagoDocRef, {
                montoPagado: montoPagadoEfectivoBanco,
                fechaPago: ahora,
                metodoPago: values.metodoPago || 'saldo_favor',
                numeroOperacion: values.numeroOperacion || null,
                saldosAFavorAplicados: creditosAplicados,
                realizadoPor: user.email || 'desconocido',
            });
            const [nuevoMonto, nuevasMoras] = aplicarPagoParcial(recibo.montoTotal + (recibo.morasAcumuladas || 0), montoPagadoEfectivoBanco, recibo.montoTotal, recibo.morasAcumuladas || 0);
            const updateData: any = { montoTotal: nuevoMonto, morasAcumuladas: nuevasMoras };
            if (nuevoMonto < 0.01 && nuevasMoras < 0.01) { updateData.estado = "Pagado"; updateData.fechaPago = ahora; }
            pagoBatch.update(reciboDocRef, updateData);
            if(montoPagadoEfectivoBanco > 0) break;
        }
    }

    try {
        await pagoBatch.commit();
        toast({ title: "Pago Registrado" });
        fetchReceipts();
        setSelectedReceipts(prev => { const newMap = new Map(prev); newMap.delete(pagoInfo.deptoInfo.id); return newMap; });
        setIsPagoDialogOpen(false);
    } catch (error: any) {
        toast({ title: "Error al Procesar", variant: "destructive" });
    } finally { setIsProcessingPago(false); }
  };
  
  const aplicarPagoParcial = (deudaTotal: number, montoAPagar: number, capital: number, mora: number): [number, number] => {
      const pagoParaMora = Math.min(montoAPagar, mora);
      const moraRestante = mora - pagoParaMora;
      const abonoRestante = montoAPagar - pagoParaMora;
      const pagoParaCapital = Math.min(abonoRestante, capital);
      const capitalRestante = capital - pagoParaCapital;
      return [capitalRestante, moraRestante];
  };

  const handleOpenFraccionamientoDialog = (deptoInfo: DeptoInfo, totalDeuda: number, recibosIds: string[]) => {
    setFraccionamientoInfo({ deptoInfo, totalDeuda, recibosIds });
    fraccionamientoForm.reset({ numeroCuotas: 3, fechaPrimeraCuota: addMonths(new Date(), 1) });
    setIsFraccionamientoDialogOpen(true);
  };
  
  const handleOpenHistorialPagos = (deptoInfo: DeptoInfo, recibo: ReceiptInfo) => {
    setSelectedReciboForHistory({ deptoInfo, recibo });
    setIsHistorialPagosOpen(true);
  };
  
  const handleOpenAjusteDialog = (deptoInfo: DeptoInfo, recibo: ReceiptInfo) => {
    setReciboParaAjuste({ deptoInfo, recibo });
    ajusteForm.reset({ tipoAjuste: undefined, montoAjuste: undefined, notaAjuste: "" });
    setIsAjusteDialogOpen(true);
  };

  const handleConfirmarAjuste = async (values: AjusteFormValues) => {
    if (!reciboParaAjuste || !selectedCondominio?.id || !user?.email) {
        toast({ title: "Error", description: "Datos incompletos.", variant: "destructive" });
        return;
    }
    setIsProcessingAjuste(true);
    const { deptoInfo, recibo } = reciboParaAjuste;
    const reciboDocRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${deptoInfo.etapaId}/torres/${deptoInfo.torreId}/departamentos/${deptoInfo.deptoId}/recibos_historicos/${recibo.id}`);
    let nuevoMonto = recibo.montoTotal;
    if (values.tipoAjuste === 'anular') nuevoMonto = 0;
    else if (values.tipoAjuste === 'reducir' && values.montoAjuste) nuevoMonto -= values.montoAjuste;
    else if (values.tipoAjuste === 'aumentar' && values.montoAjuste) nuevoMonto += values.montoAjuste;
    
    try {
        const nuevoAjuste: Adjustment = { tipo: values.tipoAjuste as 'anulado' | 'reducido' | 'aumentado', nota: values.notaAjuste, montoAjuste: values.montoAjuste || 0, fecha: Timestamp.now(), realizadoPor: user.email };
        const esVencido = recibo.fechaVencimiento && isPast(recibo.fechaVencimiento.toDate());
        let nuevoEstado = recibo.estado;
        if (values.tipoAjuste === 'anular') nuevoEstado = 'Anulado';
        else if (nuevoMonto < 0.01) nuevoEstado = 'Pagado';
        else if (recibo.estado === 'Pagado' || recibo.estado === 'Al día') nuevoEstado = esVencido ? 'Vencido' : 'Pendiente';
        
        await updateDoc(reciboDocRef, { montoTotal: nuevoMonto, ajuste: values.tipoAjuste, notaAjuste: values.notaAjuste, montoAjuste: values.montoAjuste || null, estado: nuevoEstado, historialAjustes: arrayUnion(nuevoAjuste) });
        toast({ title: "Ajuste Aplicado" });
        fetchReceipts();
        setIsAjusteDialogOpen(false);
    } catch (error) { toast({ title: "Error al Aplicar", variant: "destructive" }); }
    finally { setIsProcessingAjuste(false); }
  };

  const handleConfirmarFraccionamiento = async (values: FraccionamientoFormValues) => {
    if (!fraccionamientoInfo || !selectedCondominio?.id) { toast({ title: "Error", variant: "destructive" }); return; }
    setIsProcessingFraccionamiento(true);
    const { deptoInfo, totalDeuda, recibosIds } = fraccionamientoInfo;
    const { numeroCuotas, fechaPrimeraCuota } = values;
    const montoCuota = parseFloat((totalDeuda / numeroCuotas).toFixed(2));
    const batch = writeBatch(db);

    try {
      for (const reciboId of recibosIds) {
        const docRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${deptoInfo.etapaId}/torres/${deptoInfo.torreId}/departamentos/${deptoInfo.deptoId}/recibos_historicos/${reciboId}`);
        batch.update(docRef, { estado: "Refinanciado", montoTotal: 0, morasAcumuladas: 0 });
      }
      for (let i = 0; i < numeroCuotas; i++) {
        const fechaVencimientoCuota = addMonths(fechaPrimeraCuota, i);
        const periodoId = format(fechaVencimientoCuota, 'yyyy-MM') + `-C${i+1}`;
        const cuotaRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${deptoInfo.etapaId}/torres/${deptoInfo.torreId}/departamentos/${deptoInfo.deptoId}/recibos_historicos`, periodoId);
        batch.set(cuotaRef, {
          condominioIdAplicable: selectedCondominio.id,
          deptoInfoSnapshot: { id: deptoInfo.deptoId, etapaId: deptoInfo.etapaId, torreId: deptoInfo.torreId, numeroDepto: deptoInfo.numeroDepto, nombreCliente: deptoInfo.nombreCliente, etapaNombre: deptoInfo.etapaNombre, torreNombre: deptoInfo.torreNombre },
          estado: 'Pendiente', fechaEmision: Timestamp.now(), fechaGeneracion: Timestamp.now(), fechaVencimiento: Timestamp.fromDate(fechaVencimientoCuota), fechaInicioMorosidad: Timestamp.fromDate(addDays(fechaVencimientoCuota, 1)),
          montoTotal: montoCuota, tipo: "REF", periodo: format(fechaVencimientoCuota, "MMMM yyyy", { locale: es }), nombreConcepto: `Refinanciado (Cuota ${i+1}/${numeroCuotas})`, 
        });
      }
      await batch.commit();
      toast({ title: "Fraccionamiento Creado" });
      fetchReceipts(); setIsFraccionamientoDialogOpen(false);
    } catch (error) { toast({ title: "Error al Fraccionar", variant: "destructive" }); }
    finally { setIsProcessingFraccionamiento(false); }
  };
  
  const handleDownloadTemplate = () => {
    const monthHeaders = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
    const headers = ["Etapa", "Torre", "N° Depto", "Propietario", "ID Depto (No editar)", "EXTRAS", ...monthHeaders, "Total Deuda", "Monto Pagado", "Fecha de Pago (YYYY-MM-DD)", "Método de Pago", "N° de Operación"];
    
    let dataForSheet = [];
    if (groupedRecibos.length > 0) {
        const sortedGroups = [...groupedRecibos].sort((a, b) => a.deptoInfo.nombreCompleto.localeCompare(b.deptoInfo.nombreCompleto));
        dataForSheet = sortedGroups.map((group, rowIndex) => {
            const deudasPorMes: { [key: number]: number } = {};
            let extrasTotal = 0;
            const currentYear = new Date().getFullYear();
            const monthNamesSpanish = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
            group.receipts.forEach(receipt => {
                const normalizedPeriodo = receipt.periodo.toLowerCase();
                const monthIndex = monthNamesSpanish.findIndex(m => normalizedPeriodo.includes(m));
                const yearMatch = normalizedPeriodo.match(/\d{4}/);
                const receiptYear = yearMatch ? parseInt(yearMatch[0], 10) : new Date().getFullYear();
                const isDebtState = receipt.estado !== 'Pagado' && receipt.estado !== 'Refinanciado' && receipt.estado !== 'Anulado' && receipt.estado !== 'Al día';
                const debtValue = isDebtState ? (receipt.esFavor ? -receipt.montoTotal : receipt.montoTotal + (receipt.morasAcumuladas || 0)) : 0;
                if (receiptYear === currentYear && monthIndex !== -1) deudasPorMes[monthIndex] = (deudasPorMes[monthIndex] || 0) + debtValue;
                else extrasTotal += debtValue;
            });
            const monthlyData = Array.from({ length: 12 }, (_, i) => deudasPorMes[i] || 0);
            const currentRow = rowIndex + 2;
            const startCol = XLSX.utils.encode_col(5); const endCol = XLSX.utils.encode_col(16);
            const totalFormula = { f: `SUM(${startCol}${currentRow}:${endCol}${currentRow})` };
            return [group.deptoInfo.etapaNombre, group.deptoInfo.torreNombre, group.deptoInfo.numeroDepto, group.deptoInfo.nombreCliente, group.deptoInfo.id, extrasTotal, ...monthlyData, totalFormula, 0, '', '', ''];
        });
    } else {
        dataForSheet = [["Ejemplo Etapa", "Ejemplo Torre", "101", "Juan Perez", "ID-MOCK-123", 0, 150.50, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 150.50, 150.50, format(new Date(), 'yyyy-MM-dd'), "efectivo", "OP-123"]];
    }
  
    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...dataForSheet]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Pagos Masivos");
    worksheet['!cols'] = [{ wch: 15 }, { wch: 15 }, { wch: 10 }, { wch: 25 }, { wch: 20 }, { wch: 10 }, ...Array(12).fill({ wch: 8 }), { wch: 12 }, { wch: 12 }, { wch: 15 }, { wch: 15 }, { wch: 15 }];
    XLSX.writeFile(workbook, "Plantilla_Pagos_Masivos.xlsx");
    toast({ title: "Plantilla Descargada" });
  };

  const handleExcelFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files?.[0]) processExcelFile(event.target.files[0]);
    if (excelFileInputRef.current) excelFileInputRef.current.value = "";
  };
  
  const processExcelFile = async (file: File) => {
    if (!user || !selectedCondominio?.id) return;
    setIsProcessingExcel(true);
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const data = new Uint8Array(e.target?.result as ArrayBuffer);
            const workbook = XLSX.read(data, { type: 'array', cellDates: true });
            const jsonData = XLSX.utils.sheet_to_json(XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]));
            const batch = writeBatch(db);
            let pCount = 0, aCount = 0, nCount = 0;
            const monthHeaders = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
            const monthNamesSpanish = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

            for (const row of jsonData as any[]) {
                const deptoIdCompleto = row['ID Depto (No editar)'];
                const group = groupedRecibos.find(g => g.deptoInfo.id === deptoIdCompleto);
                if (!group) continue;
                const { etapaId, torreId, deptoId } = group.deptoInfo;
                const currentYear = new Date().getFullYear();

                for (let i = 0; i < monthHeaders.length; i++) {
                    const excelMonto = parseFloat(row[monthHeaders[i]]);
                    if (isNaN(excelMonto)) continue;
                    const targetPeriodo = format(new Date(currentYear, i, 15), "MMMM yyyy", { locale: es }).toLowerCase();
                    const rToUpdate = group.receipts.find(r => r.periodo.toLowerCase() === targetPeriodo);
                    if (rToUpdate) {
                        const mActual = rToUpdate.esFavor ? -rToUpdate.montoTotal : rToUpdate.montoTotal;
                        if (Math.abs(mActual - excelMonto) > 0.001) {
                            const dRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos/${rToUpdate.id}`);
                            batch.update(dRef, { montoTotal: Math.abs(excelMonto), estado: excelMonto < 0 ? 'aFavor' : (Math.abs(excelMonto) < 0.01 ? 'Pagado' : 'Vencido') });
                            aCount++;
                        }
                    } else if (excelMonto !== 0) {
                        const rId = format(new Date(currentYear, i, 15), 'yyyy-MM');
                        const nRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos`, rId);
                        batch.set(nRef, { montoTotal: Math.abs(excelMonto), estado: excelMonto < 0 ? 'aFavor' : 'Vencido', periodo: format(new Date(currentYear, i, 15), 'MMMM yyyy', { locale: es }), fechaGeneracion: Timestamp.now(), fechaVencimiento: Timestamp.fromDate(endOfMonth(new Date(currentYear, i, 15))), condominioIdAplicable: selectedCondominio.id, deptoInfoSnapshot: { id: group.deptoInfo.deptoId, etapaId, torreId, etapaNombre: group.deptoInfo.etapaNombre, torreNombre: group.deptoInfo.torreNombre, numeroDepto: group.deptoInfo.numeroDepto, nombreCliente: group.deptoInfo.nombreCliente } });
                        nCount++;
                    }
                }
                const mPagado = parseFloat(row['Monto Pagado']);
                if (mPagado > 0) {
                    pCount++; let mRestante = mPagado;
                    const rDeuda = group.receipts.filter(r => !['Pagado', 'Al día', 'Refinanciado', 'Anulado', 'aFavor'].includes(r.estado)).sort((a,b) => a.fechaVencimiento.toMillis() - b.fechaVencimiento.toMillis());
                    for (const r of rDeuda) {
                        if (mRestante <= 0) break;
                        const dRecibo = r.montoTotal + (r.morasAcumuladas || 0); const mAAplicar = Math.min(mRestante, dRecibo);
                        const rRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos/${r.id}`);
                        batch.set(doc(collection(rRef, "pagos")), { montoPagado: mAAplicar, fechaPago: serverTimestamp(), metodoPago: row['Método de Pago']?.toLowerCase() || 'excel', realizadoPor: `Excel - ${user.email}` });
                        const [nM, nMo] = aplicarPagoParcial(dRecibo, mAAplicar, r.montoTotal, r.morasAcumuladas || 0);
                        batch.update(rRef, { montoTotal: nM, morasAcumuladas: nMo, estado: (nM < 0.01 && nMo < 0.01) ? "Pagado" : r.estado });
                        mRestante -= mAAplicar;
                    }
                }
            }
            if (pCount > 0 || aCount > 0 || nCount > 0) { await batch.commit(); toast({ title: "Procesado", description: `${pCount} pagos y ${aCount + nCount} ajustes realizados.` }); fetchReceipts(); }
        } catch (error) { toast({ title: "Error al Procesar", variant: "destructive" }); }
        finally { setIsProcessingExcel(false); }
    };
    reader.readAsArrayBuffer(file);
  };
  
  const puedeHacerAjustes = ['gerente', 'supervisor', 'administrador'].includes(role as string);
  const toggleRowExpansion = (id: string) => setExpandedRows(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const handleSelectionChange = (dId: string, rId: string) => setSelectedReceipts(prev => { const n = new Map(prev); const s = new Set(n.get(dId) || []); if (s.has(rId)) s.delete(rId); else s.add(rId); n.set(dId, s); return n; });
  const handleSelectAllPending = (dId: string, rs: ReceiptInfo[]) => {
    const pIds = rs.filter(r => !['Pagado', 'Anulado'].includes(r.estado) && !r.esFavor).map(r => r.id);
    setSelectedReceipts(prev => { const n = new Map(prev); const cur = n.get(dId) || new Set(); const allS = pIds.every(id => cur.has(id)); const nS = new Set(cur); if (allS) pIds.forEach(id => nS.delete(id)); else pIds.forEach(id => nS.add(id)); n.set(dId, nS); return n; });
  };

  return (
    <ProtectedRouteClient>
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-2xl shadow-md flex items-center gap-3">
          <Receipt className="h-7 w-7 text-primary" /><h1 className="text-2xl font-bold">Pago de Recibos</h1>
        </div>

        {!selectedCondominio ? (
          <Card className="max-w-3xl mx-auto w-full rounded-2xl"><CardContent className="pt-6 flex flex-col items-center text-center gap-4 py-8"><AlertTriangle className="h-12 w-12 text-amber-500" /><p className="text-lg font-semibold">No has seleccionado un condominio</p></CardContent></Card>
        ) : (
          <>
            <Card className="shadow-lg rounded-2xl">
              <CardHeader>
                <CardTitle>Pagos Masivos con Excel</CardTitle>
                <CardDescription>Descarga el reporte de deudas, edítalo localmente para registrar cobros o ajustar saldos, y súbelo para procesar masivamente.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col sm:flex-row gap-4">
                <Button onClick={handleDownloadTemplate} disabled={isLoadingRecibos || isProcessingExcel} variant="outline" className="flex-1">
                  <FileDown className="mr-2 h-4 w-4"/>
                  Descargar Reporte de Deuda (Plantilla)
                </Button>
                <Button onClick={() => excelFileInputRef.current?.click()} disabled={isProcessingExcel} className="flex-1">
                  {isProcessingExcel ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UploadCloud className="mr-2 h-4 w-4"/>}
                  Subir Plantilla Procesada
                </Button>
                <input type="file" ref={excelFileInputRef} accept=".xlsx, .xls" onChange={handleExcelFileChange} className="hidden"/>
              </CardContent>
            </Card>

            {overduePendingDocs.length > 0 && (
                <Card className="shadow-lg border-amber-500/50 bg-amber-50 dark:bg-amber-900/20"><CardHeader><CardTitle className="text-amber-800 dark:text-amber-300 flex items-center gap-2"><BellRing className="h-5 w-5"/>Acción Requerida</CardTitle></CardHeader><CardContent><Button onClick={handleUpdateOverdueStatus} disabled={isUpdatingStatus}>{isUpdatingStatus ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Actualizar {overduePendingDocs.length} Recibo(s) Vencidos</Button></CardContent></Card>
            )}

            <Card className="shadow-lg rounded-2xl"><CardHeader><CardTitle>Filtros</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 items-end">
                  <div className="space-y-1"><Label>Buscar</Label><div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground"/><Input placeholder="Nombre, Depto..." className="pl-9" value={searchTerm} onChange={e => setSearchTerm(e.target.value)}/></div></div>
                  <div className="space-y-1"><Label>Estado</Label><Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilterOption)}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">Todos</SelectItem><SelectItem value="Vencido">Vencido</SelectItem><SelectItem value="Pendiente">Pendiente</SelectItem><SelectItem value="Al día">Al día</SelectItem></SelectContent></Select></div>
                  <div className="space-y-1"><Label>Orden</Label><Select value={sortOption} onValueChange={(v) => setSortOption(v as SortOption)}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="alfabetico">Alfabético</SelectItem><SelectItem value="deuda-desc">Mayor Deuda</SelectItem></SelectContent></Select></div>
                  <Button onClick={handleResetFilters} variant="outline" className="w-full"><RefreshCw className="mr-2 h-4 w-4"/>Reset</Button>
              </CardContent></Card>

            {summaryData && <EstadoSummaryCard summary={summaryData} />}

            <Card className="shadow-lg rounded-2xl">
              <CardHeader><CardTitle>Lista de Recibos</CardTitle></CardHeader>
              <CardContent>
                {isLoadingRecibos ? (
                  <div className="flex justify-center py-10">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  </div>
                ) : filteredAndSortedRecibos.length === 0 ? (
                  <p className="text-center py-10">No se encontraron recibos.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Departamento</TableHead>
                          <TableHead className="text-right">Monto Sel.</TableHead>
                          <TableHead className="text-right">Deuda Neta</TableHead>
                          <TableHead className="text-center">Estado</TableHead>
                          <TableHead className="text-center">Acciones</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredAndSortedRecibos.map((group) => {
                          const deptoS = selectedReceipts.get(group.deptoInfo.id) || new Set();
                          const totalS = group.receipts.reduce((sum, r) => (deptoS.has(r.id) && !r.esFavor && r.estado !== 'Anulado') ? sum + r.montoTotal + (r.morasAcumuladas || 0) : sum, 0);
                          const isExp = expandedRows.has(group.deptoInfo.id);
                          
                          const rowHighlightClass = cn(
                            group.estadoGeneral === 'Moroso' && 'bg-orange-50 dark:bg-orange-900/20',
                            group.estadoGeneral === 'Vencido' && 'bg-red-50 dark:bg-red-900/20'
                          );

                          return (
                            <React.Fragment key={group.deptoInfo.id}>
                              <TableRow className={rowHighlightClass}>
                                <TableCell className="font-medium flex items-center gap-1">
                                  <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => toggleRowExpansion(group.deptoInfo.id)}>
                                    {isExp ? <ChevronDown className="h-4 w-4"/> : <ChevronRight className="h-4 w-4"/>}
                                  </Button>
                                  {group.deptoInfo.nombreCompleto}
                                </TableCell>
                                <TableCell className="text-right">S/. {totalS.toFixed(2)}</TableCell>
                                <TableCell className={cn("text-right font-bold", group.deudaTotalNeta > 0 ? "text-destructive" : "text-green-600")}>
                                  {`S/. ${group.deudaTotalNeta.toFixed(2)}`}
                                </TableCell>
                                <TableCell className="text-center">
                                  <Badge variant={group.estadoGeneral === 'Pagado' ? 'default' : 'destructive'} className={cn(group.estadoGeneral === 'Pagado' && 'bg-green-600 dark:bg-green-700 text-white')}>
                                    {group.estadoGeneral}
                                  </Badge>
                                </TableCell>
                                <TableCell className="text-center">
                                  <div className="flex gap-1 justify-center">
                                    {puedeHacerAjustes && totalS > 0 && (
                                      <Button size="sm" variant="secondary" className="h-8" onClick={() => handleOpenFraccionamientoDialog(group.deptoInfo, totalS, Array.from(deptoS))}>
                                        <GitCommit className="h-3 w-3" />
                                      </Button>
                                    )}
                                    <Button size="sm" className="h-8" disabled={totalS <= 0.01} onClick={() => handleOpenPagoDialog(group.deptoInfo, group.receipts.filter(r => deptoS.has(r.id) && !r.esFavor), group.receipts.filter(r => r.esFavor), totalS)}>
                                      <CreditCard className="h-3 w-3" />
                                    </Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                              {isExp && (
                                <TableRow className="bg-muted/30">
                                  <TableCell colSpan={5} className="p-3">
                                    <Table className="border rounded-md bg-card">
                                      <TableHeader>
                                        <TableRow>
                                          <TableHead><Checkbox checked={group.receipts.filter(r => !['Pagado', 'Anulado'].includes(r.estado) && !r.esFavor).length > 0 && group.receipts.filter(r => !['Pagado', 'Anulado'].includes(r.estado) && !r.esFavor).every(r => deptoS.has(r.id))} onCheckedChange={() => handleSelectAllPending(group.deptoInfo.id, group.receipts)}/></TableHead>
                                          <TableHead>Periodo</TableHead>
                                          <TableHead className="text-right">Monto</TableHead>
                                          <TableHead className="text-center">Estado</TableHead>
                                          <TableHead className="text-center">Acc.</TableHead>
                                        </TableRow>
                                      </TableHeader>
                                      <TableBody>
                                        {group.receipts.map(recibo => (
                                          <TableRow key={recibo.id}>
                                            <TableCell><Checkbox checked={deptoS.has(recibo.id)} onCheckedChange={() => handleSelectionChange(group.deptoInfo.id, recibo.id)} disabled={['Pagado', 'Anulado'].includes(recibo.estado) || recibo.esFavor}/></TableCell>
                                            <TableCell>{recibo.periodo}</TableCell>
                                            <TableCell className={cn("text-right", recibo.esFavor ? "text-green-600 dark:text-green-400" : "text-destructive")}>
                                              {recibo.esFavor ? `-S/. ${recibo.montoTotal.toFixed(2)}` : `S/. ${recibo.montoTotal.toFixed(2)}`}
                                            </TableCell>
                                            <TableCell className="text-center"><Badge className="text-[10px]" variant="outline">{recibo.estado}</Badge></TableCell>
                                            <TableCell className="text-center">
                                              <div className="flex justify-center gap-1">
                                                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleOpenHistorialPagos(group.deptoInfo, recibo)}><Eye className="h-4 w-4"/></Button>
                                                {puedeHacerAjustes && <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleOpenAjusteDialog(group.deptoInfo, recibo)}><AdjustmentIcon className="h-4 w-4"/></Button>}
                                              </div>
                                            </TableCell>
                                          </TableRow>
                                        ))}
                                      </TableBody>
                                    </Table>
                                  </TableCell>
                                </TableRow>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <Dialog open={isPagoDialogOpen} onOpenChange={setIsPagoDialogOpen}>
        <DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Registrar Pago</DialogTitle></DialogHeader>
            <div className="space-y-4 pt-4">{pagoInfo && pagoInfo.saldosAFavorDisponibles.length > 0 && (
                <div className="space-y-2 p-3 border rounded-lg"><Label className="font-semibold">Saldos a Favor:</Label>{pagoInfo.saldosAFavorDisponibles.map(s => (<div key={s.id} className="flex items-center space-x-2"><Checkbox checked={selectedSaldosFavor.has(s.id)} onCheckedChange={() => setSelectedSaldosFavor(prev => { const n = new Set(prev); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; })} /><label className="text-sm">{s.periodo}: S/. {s.montoTotal.toFixed(2)}</label></div>))}</div>
            )}
            <Form {...pagoForm}><form onSubmit={pagoForm.handleSubmit(handleConfirmarPago)} className="space-y-4">
                <div className="font-semibold text-center">Total a Pagar: S/. {deudaNetaAPagar.toFixed(2)}</div>
                {deudaNetaAPagar > 0.01 ? (<><FormField control={pagoForm.control} name="montoPagado" render={({ field }) => (<FormItem><FormLabel>Monto (S/.)</FormLabel><Input type="number" step="0.01" {...field} /></FormItem>)}/><FormField control={pagoForm.control} name="metodoPago" render={({ field }) => (<FormItem><FormLabel>Método</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue/></SelectTrigger></FormControl><SelectContent><SelectItem value="efectivo">Efectivo</SelectItem><SelectItem value="banco">Banco</SelectItem></SelectContent></Select></FormItem>)} /></>) : <p className="text-sm text-center p-3 bg-muted rounded-md">El saldo a favor cubre la deuda.</p>}
                <DialogFooter><Button type="submit" disabled={isProcessingPago}>{isProcessingPago && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Confirmar</Button></DialogFooter>
            </form></Form></div></DialogContent></Dialog>
      
      <Dialog open={isFraccionamientoDialogOpen} onOpenChange={setIsFraccionamientoDialogOpen}>
        <DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Fraccionar</DialogTitle></DialogHeader>
          <Form {...fraccionamientoForm}><form onSubmit={fraccionamientoForm.handleSubmit(handleConfirmarFraccionamiento)} className="space-y-4 pt-4">
            <FormField control={fraccionamientoForm.control} name="numeroCuotas" render={({ field }) => (<FormItem><FormLabel>Cuotas</FormLabel><Input type="number" {...field} /></FormItem>)} />
            <DialogFooter><Button type="submit" disabled={isProcessingFraccionamiento}>Confirmar</Button></DialogFooter>
          </form></Form></DialogContent></Dialog>
      
      <Dialog open={isAjusteDialogOpen} onOpenChange={setIsAjusteDialogOpen}>
        <DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Ajuste de Recibo</DialogTitle></DialogHeader>
            <Form {...ajusteForm}><form onSubmit={ajusteForm.handleSubmit(handleConfirmarAjuste)} className="space-y-4 pt-4">
                <FormField control={ajusteForm.control} name="tipoAjuste" render={({ field }) => (<RadioGroup onValueChange={field.onChange} value={field.value} className="flex flex-col gap-1"><div className="flex items-center space-x-2"><RadioGroupItem value="anular" /> <Label>Anular</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="reducir" /> <Label>Reducir</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="aumentar" /> <Label>Aumentar</Label></div></RadioGroup>)} />
                {ajusteForm.watch('tipoAjuste') !== 'anular' && <FormField control={ajusteForm.control} name="montoAjuste" render={({ field }) => (<FormItem><FormLabel>Monto</FormLabel><Input type="number" {...field} /></FormItem>)} />}
                <FormField control={ajusteForm.control} name="notaAjuste" render={({ field }) => (<FormItem><FormLabel>Nota</FormLabel><Textarea {...field} /></FormItem>)} />
                <DialogFooter><Button type="submit" disabled={isProcessingAjuste}>Confirmar</Button></DialogFooter>
            </form></Form></DialogContent></Dialog>
      
      <HistorialPagosDialog isOpen={isHistorialPagosOpen} onOpenChange={setIsHistorialPagosOpen} deptoInfo={selectedReciboForHistory?.deptoInfo || null} recibo={selectedReciboForHistory?.recibo || null} condominioId={selectedCondominio?.id} />
    </ProtectedRouteClient>
  );
}
