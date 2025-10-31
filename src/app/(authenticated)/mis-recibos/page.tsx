
"use client";
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { Receipt, AlertTriangle, Building, Loader2, CalendarDays, Eye, CheckCircle, ChevronRight, ChevronDown, Scissors, CreditCard, GitCommit, MinusCircle, PlusCircle, ShieldCheck, Search, SlidersHorizontal, ArrowDownWideNarrow, ArrowUpWideNarrow, ArrowDownAZ, Gift, ListFilter, RefreshCw, Settings2 as AdjustmentIcon, FileDown, UploadCloud, BellRing, BadgeInfo } from "lucide-react";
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
import { collection, getDocs, query as firestoreQuery, Timestamp, doc, getDoc, collectionGroup, where, orderBy, writeBatch, addDoc, serverTimestamp, updateDoc, arrayUnion, type DocumentReference } from 'firebase/firestore';
import { format, isPast, parse, endOfMonth, addMonths, addDays, differenceInDays, startOfDay, set, getDate as dfnsGetDate, subMonths, isValid } from 'date-fns';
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
import HistorialPagosDialog, { type Pago } from '@/components/mis-recibos/HistorialPagosDialog'; // Import new component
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
  ajuste?: 'anulado' | 'reducido' | 'aumentado'; // Still useful for a quick badge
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
  nombreCliente?: string; // Added for snapshot consistency
  createdAt?: Timestamp;
}

interface GroupedReceipt {
  deptoInfo: DeptoInfo;
  receipts: ReceiptInfo[];
  deudaTotalNeta: number; // Add this for sorting
  primeraFechaGeneracion: Timestamp; // For default sorting
  estadoGeneral: ReceiptInfo['estado']; // Added for correct filtering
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

  // States for data and UI control
  const [groupedRecibos, setGroupedRecibos] = useState<GroupedReceipt[]>([]);
  const [isLoadingRecibos, setIsLoadingRecibos] = useState(true);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [selectedReceipts, setSelectedReceipts] = useState<Map<string, Set<string>>>(new Map());
  const [billingConfig, setBillingConfig] = useState<BillingConfig | null>(null);
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);
  
  // Excel states
  const [isProcessingExcel, setIsProcessingExcel] = useState(false);
  const excelFileInputRef = React.useRef<HTMLInputElement>(null);

  // States for dialogs
  const [isPagoDialogOpen, setIsPagoDialogOpen] = useState(false);
  const [pagoInfo, setPagoInfo] = useState<{ deptoInfo: DeptoInfo, totalDeudaSeleccionada: number, recibosDeuda: ReceiptInfo[], saldosAFavorDisponibles: ReceiptInfo[] } | null>(null);
  const [selectedSaldosFavor, setSelectedSaldosFavor] = useState<Set<string>>(new Set());
  const [isProcessingPago, setIsProcessingPago] = useState(false);
  const [isFraccionamientoDialogOpen, setIsFraccionamientoDialogOpen] = useState(false);
  const [fraccionamientoInfo, setFraccionamientoInfo] = useState<{ deptoInfo: DeptoInfo, totalDeuda: number, recibosIds: string[] } | null>(null);
  const [isProcessingFraccionamiento, setIsProcessingFraccionamiento] = useState(false);
  const [isHistorialPagosOpen, setIsHistorialPagosOpen] = useState(false);
  const [selectedReciboForHistory, setSelectedReciboForHistory] = useState<{ deptoInfo: DeptoInfo; recibo: ReceiptInfo; } | null>(null);

  // New states for Ajuste Dialog
  const [isAjusteDialogOpen, setIsAjusteDialogOpen] = useState(false);
  const [reciboParaAjuste, setReciboParaAjuste] = useState<{ deptoInfo: DeptoInfo; recibo: ReceiptInfo; } | null>(null);
  const [isProcessingAjuste, setIsProcessingAjuste] = useState(false);

  // States for filtering and sorting
  const [searchTerm, setSearchTerm] = useState("");
  const [etapas, setEtapas] = useState<EtapaInfo[]>([]);
  const [torres, setTorres] = useState<TorreInfo[]>([]);
  const [selectedEtapa, setSelectedEtapa] = useState<string>("all");
  const [selectedTorre, setSelectedTorre] = useState<string>("all");
  const [sortOption, setSortOption] = useState<SortOption>('alfabetico');
  const [statusFilter, setStatusFilter] = useState<StatusFilterOption>('all'); 

  // New state for overdue update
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
            // Check if all are paid/anulado/refinanciado to set 'Al día'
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
      fetchReceipts(); // Refresh all data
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
    // Filtering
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
    if (statusFilter !== 'all') {
        result = result.filter(g => g.estadoGeneral === statusFilter);
    }
    // Sorting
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
        toast({ title: "Error", description: "No hay información de pago, condominio o usuario.", variant: "destructive" });
        return;
    }
    setIsProcessingPago(true);
    const { etapaId, torreId, deptoId } = pagoInfo.deptoInfo;

    const pagoBatch = writeBatch(db);
    let deudaRestantePorPagar = pagoInfo.totalDeudaSeleccionada;
    const ahora = serverTimestamp(); 

    // 1. Aplicar saldos a favor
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

    // 2. Aplicar pago con efectivo/banco
    let montoPagadoEfectivoBanco = values.montoPagado || 0;
    let pagoRegistrado = false;

    if (montoPagadoEfectivoBanco > 0.01 || creditosAplicados.length > 0) {
        const recibosDeudaOrdenados = [...pagoInfo.recibosDeuda].sort((a, b) => a.fechaVencimiento.toMillis() - b.fechaVencimiento.toMillis());

        for (const recibo of recibosDeudaOrdenados) {
            const reciboDocRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos/${recibo.id}`);
            const pagosSubcollectionRef = collection(reciboDocRef, "pagos");
            const pagoDocRef = doc(pagosSubcollectionRef);

            const pagoData: Pago = {
                montoPagado: montoPagadoEfectivoBanco,
                fechaPago: ahora,
                metodoPago: values.metodoPago || 'saldo_favor',
                numeroOperacion: values.numeroOperacion || null,
                saldosAFavorAplicados: creditosAplicados,
                realizadoPor: user.email || 'desconocido',
            };
            pagoBatch.set(pagoDocRef, pagoData);
            pagoRegistrado = true;

            const [nuevoMonto, nuevasMoras] = aplicarPagoParcial(recibo.montoTotal + (recibo.morasAcumuladas || 0), montoPagadoEfectivoBanco, recibo.montoTotal, recibo.morasAcumuladas || 0);

            const updateData: any = { montoTotal: nuevoMonto, morasAcumuladas: nuevasMoras };
            if (nuevoMonto < 0.01 && nuevasMoras < 0.01) {
                updateData.estado = "Pagado";
                updateData.fechaPago = ahora;
            }
            pagoBatch.update(reciboDocRef, updateData);

            if(montoPagadoEfectivoBanco > 0) break; // Stop after first payment if it was a cash/bank one
        }
    }

    try {
        await pagoBatch.commit();
        toast({ title: "Pago Registrado Exitosamente" });
        fetchReceipts();
        setSelectedReceipts(prev => { const newMap = new Map(prev); newMap.delete(pagoInfo.deptoInfo.id); return newMap; });
        setIsPagoDialogOpen(false); pagoForm.reset();
    } catch (error: any) {
        console.error("Error processing payment:", error); toast({ title: "Error al Procesar el Pago", variant: "destructive" });
    } finally {
        setIsProcessingPago(false);
    }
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
        toast({ title: "Error", description: "Datos de ajuste incompletos.", variant: "destructive" });
        return;
    }
    setIsProcessingAjuste(true);
    const { deptoInfo, recibo } = reciboParaAjuste;
    const reciboDocRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${deptoInfo.etapaId}/torres/${deptoInfo.torreId}/departamentos/${deptoInfo.deptoId}/recibos_historicos/${recibo.id}`);
    
    let nuevoMonto = recibo.montoTotal;
    if (values.tipoAjuste === 'anular') {
        nuevoMonto = 0;
    } else if (values.tipoAjuste === 'reducir' && values.montoAjuste) {
        nuevoMonto -= values.montoAjuste;
    } else if (values.tipoAjuste === 'aumentar' && values.montoAjuste) {
        nuevoMonto += values.montoAjuste;
    }
    
    try {
        const nuevoAjuste: Adjustment = {
            tipo: values.tipoAjuste as 'anulado' | 'reducido' | 'aumentado',
            nota: values.notaAjuste,
            montoAjuste: values.montoAjuste || 0,
            fecha: Timestamp.now(),
            realizadoPor: user.email,
        };

        const esVencido = recibo.fechaVencimiento && isPast(recibo.fechaVencimiento.toDate());

        let nuevoEstado = recibo.estado;
        if (values.tipoAjuste === 'anular') {
            nuevoEstado = 'Anulado';
        } else if (nuevoMonto < 0.01) {
            nuevoEstado = 'Pagado';
        } else if (recibo.estado === 'Pagado' || recibo.estado === 'Al día') {
            nuevoEstado = esVencido ? 'Vencido' : 'Pendiente';
        }
        
        await updateDoc(reciboDocRef, {
            montoTotal: nuevoMonto,
            ajuste: values.tipoAjuste,
            notaAjuste: values.notaAjuste,
            montoAjuste: values.montoAjuste || null,
            estado: nuevoEstado,
            historialAjustes: arrayUnion(nuevoAjuste)
        });
        toast({ title: "Ajuste Aplicado", description: "El recibo ha sido modificado exitosamente." });
        fetchReceipts();
        setIsAjusteDialogOpen(false);
    } catch (error: any) {
        console.error("Error applying adjustment:", error);
        toast({ title: "Error al Aplicar Ajuste", variant: "destructive" });
    } finally {
        setIsProcessingAjuste(false);
    }
  };

  const handleConfirmarFraccionamiento = async (values: FraccionamientoFormValues) => {
    if (!fraccionamientoInfo || !selectedCondominio?.id) { toast({ title: "Error", description: "Datos de fraccionamiento incompletos.", variant: "destructive" }); return; }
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
        const fechaInicioMorosidadCuota = addDays(fechaVencimientoCuota, 1);
        batch.set(cuotaRef, {
          condominioIdAplicable: selectedCondominio.id,
          deptoInfoSnapshot: { id: deptoInfo.deptoId, etapaId: deptoInfo.etapaId, torreId: deptoInfo.torreId, numeroDepto: deptoInfo.numeroDepto, nombreCliente: deptoInfo.nombreCliente, etapaNombre: deptoInfo.etapaNombre, torreNombre: deptoInfo.torreNombre },
          estado: 'Pendiente', fechaEmision: Timestamp.now(), fechaGeneracion: Timestamp.now(), fechaVencimiento: Timestamp.fromDate(fechaVencimientoCuota), fechaInicioMorosidad: Timestamp.fromDate(fechaInicioMorosidadCuota),
          montoTotal: montoCuota, tipo: "REF", periodo: format(fechaVencimientoCuota, "MMMM yyyy", { locale: es }), nombreConcepto: `Refinanciado (Cuota ${i+1}/${numeroCuotas})`, 
        });
      }

      await batch.commit();
      toast({ title: "Fraccionamiento Creado" });
      fetchReceipts(); setIsFraccionamientoDialogOpen(false);
    } catch (error: any) { console.error("Error creating installment plan:", error); toast({ title: "Error al Fraccionar", variant: "destructive" }); }
    finally { setIsProcessingFraccionamiento(false); }
  };
  
  const handleDownloadTemplate = () => {
    if (isLoadingRecibos) {
      toast({ title: "Espere por favor", description: "Los datos aún se están cargando.", variant: "default" });
      return;
    }
  
    const monthHeaders = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
    const headers = ["Etapa", "Torre", "N° Depto", "Propietario", "ID Depto (No editar)", "EXTRAS", ...monthHeaders, "Total Deuda", "Monto Pagado", "Fecha de Pago (YYYY-MM-DD)", "Método de Pago", "N° de Operación"];
    
    // Sort the data for the Excel sheet
    const sortedGroups = [...groupedRecibos].sort((a, b) => {
        const etapaComp = a.deptoInfo.etapaNombre.localeCompare(b.deptoInfo.etapaNombre);
        if (etapaComp !== 0) return etapaComp;
        const torreComp = a.deptoInfo.torreNombre.localeCompare(b.deptoInfo.torreNombre);
        if (torreComp !== 0) return torreComp;
        return a.deptoInfo.numeroDepto.localeCompare(b.deptoInfo.numeroDepto, undefined, { numeric: true });
    });

    const dataForSheet = sortedGroups.map((group, rowIndex) => {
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

            if (receiptYear === currentYear && monthIndex !== -1) {
                deudasPorMes[monthIndex] = (deudasPorMes[monthIndex] || 0) + debtValue;
            } else {
                extrasTotal += debtValue;
            }
        });

        const monthlyData = Array.from({ length: 12 }, (_, i) => deudasPorMes[i] || 0);
        
        const currentRow = rowIndex + 2;
        const startCol = XLSX.utils.encode_col(5); // Column F (EXTRAS)
        const endCol = XLSX.utils.encode_col(16); // Column Q (December)
        const totalFormula = { f: `SUM(${startCol}${currentRow}:${endCol}${currentRow})` };

        return [
            group.deptoInfo.etapaNombre,
            group.deptoInfo.torreNombre,
            group.deptoInfo.numeroDepto,
            group.deptoInfo.nombreCliente,
            group.deptoInfo.id,
            extrasTotal,
            ...monthlyData,
            totalFormula, 
            0.00,
            '',
            '',
            ''
        ];
    });

    if (dataForSheet.length === 0) {
      toast({ title: "Sin Datos", description: "No hay departamentos para generar la plantilla.", variant: "default" });
      return;
    }
  
    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...dataForSheet]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Pagos Masivos");
    worksheet['!cols'] = [
      { wch: 20 }, { wch: 20 }, { wch: 10 }, { wch: 30 }, { wch: 25 },
      { wch: 12 }, // EXTRAS
      ...Array(12).fill({ wch: 10 }), // Monthly columns
      { wch: 15 }, { wch: 15 }, { wch: 25 }, { wch: 15 }, { wch: 20 }
    ];
    XLSX.writeFile(workbook, "Plantilla_Pagos_Masivos_Detallada.xlsx");
    toast({ title: "Plantilla de Pagos Descargada", description: "Completa el archivo y súbelo para procesar." });
  };

  const handleExcelFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      const file = event.target.files[0];
      processExcelFile(file);
      if (excelFileInputRef.current) {
        excelFileInputRef.current.value = "";
      }
    }
  };
  
  const processExcelFile = async (file: File) => {
    if (!user || !selectedCondominio?.id) { toast({title: "Error", description: "Faltan datos de sesión o condominio.", variant: "destructive"}); return; }

    setIsProcessingExcel(true);
    toast({ title: "Procesando Archivo...", duration: 10000 });

    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const data = new Uint8Array(e.target?.result as ArrayBuffer);
            const workbook = XLSX.read(data, { type: 'array', cellDates: true });
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            const jsonData = XLSX.utils.sheet_to_json(worksheet);

            const batch = writeBatch(db);
            let pagosProcesados = 0, ajustesProcesados = 0, nuevosRecibos = 0, extrasSaldados = 0;
            const monthHeaders = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
            const monthNamesSpanish = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

            for (const row of jsonData as any[]) {
                const deptoIdCompleto = row['ID Depto (No editar)'];
                if (!deptoIdCompleto) continue;

                const group = groupedRecibos.find(g => g.deptoInfo.id === deptoIdCompleto);
                if (!group) continue;
                
                const { etapaId, torreId, deptoId } = group.deptoInfo;

                // --- 1. Procesar columna EXTRAS ---
                const extrasMontoExcel = row['EXTRAS'];
                if (extrasMontoExcel !== undefined && parseFloat(extrasMontoExcel) === 0) {
                    const currentYear = new Date().getFullYear();
                    const recibosNoMensuales = group.receipts.filter(r => {
                         const normalizedPeriodo = r.periodo.toLowerCase();
                         const monthIndex = monthNamesSpanish.findIndex(m => normalizedPeriodo.includes(m));
                         const yearMatch = normalizedPeriodo.match(/\d{4}/);
                         const receiptYear = yearMatch ? parseInt(yearMatch[0], 10) : new Date().getFullYear();
                         return !(monthIndex !== -1 && receiptYear === currentYear);
                    });

                    if (recibosNoMensuales.length > 0) {
                        extrasSaldados++;
                        recibosNoMensuales.forEach(recibo => {
                            if (recibo.estado !== 'Pagado' && recibo.estado !== 'Anulado') {
                                const docRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos/${recibo.id}`);
                                batch.update(docRef, { montoTotal: 0, estado: 'Pagado' });
                            }
                        });
                    }
                }

                // --- 2. Procesar Ajustes y Creación de Deuda Retroactiva (Meses) ---
                const currentYear = new Date().getFullYear();
                for (let i = 0; i < monthHeaders.length; i++) {
                    const monthName = monthHeaders[i];
                    const excelMonto = parseFloat(row[monthName]);
                    if (isNaN(excelMonto)) continue;

                    const targetPeriodo = format(new Date(currentYear, i, 15), "MMMM yyyy", { locale: es }).toLowerCase();
                    const receiptToUpdate = group.receipts.find(r => r.periodo.toLowerCase() === targetPeriodo);
                    
                    if (receiptToUpdate) {
                        const montoActualEnBd = receiptToUpdate.esFavor ? -receiptToUpdate.montoTotal : receiptToUpdate.montoTotal;
                        if (Math.abs(montoActualEnBd - excelMonto) > 0.001) {
                            const docRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos/${receiptToUpdate.id}`);
                            const montoGuardar = Math.abs(excelMonto);
                            const nuevoEstado = excelMonto < 0 ? 'aFavor' : (montoGuardar < 0.01 ? 'Pagado' : 'Vencido');
                            const updateData: any = { 
                                montoTotal: montoGuardar,
                                estado: nuevoEstado
                            };
                            batch.update(docRef, updateData);
                            ajustesProcesados++;
                        }
                    } else if (excelMonto !== 0) {
                        nuevosRecibos++;
                        const fechaBase = new Date(currentYear, i, 15);
                        const fechaVencimiento = endOfMonth(fechaBase);
                        const reciboId = format(fechaBase, 'yyyy-MM');
                        const nuevoReciboRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos`, reciboId);
                        
                        const deptoInfoForSnapshot = {
                          id: group.deptoInfo.deptoId,
                          etapaId: group.deptoInfo.etapaId,
                          torreId: group.deptoInfo.torreId,
                          nombreCliente: group.deptoInfo.nombreCliente || null,
                          numeroDepto: group.deptoInfo.numeroDepto || null,
                          etapaNombre: group.deptoInfo.etapaNombre,
                          torreNombre: group.deptoInfo.torreNombre,
                          createdAt: group.deptoInfo.createdAt || null,
                        };
                        
                        batch.set(nuevoReciboRef, {
                            montoTotal: Math.abs(excelMonto),
                            estado: excelMonto < 0 ? 'aFavor' : 'Vencido',
                            periodo: format(fechaBase, 'MMMM yyyy', { locale: es }),
                            fechaGeneracion: Timestamp.fromDate(fechaBase),
                            fechaVencimiento: Timestamp.fromDate(fechaVencimiento),
                            fechaInicioMorosidad: Timestamp.fromDate(addDays(fechaVencimiento, 1)),
                            condominioIdAplicable: selectedCondominio.id,
                            deptoInfoSnapshot: deptoInfoForSnapshot,
                            nombreConcepto: "Deuda Migrada via Excel",
                        });
                    }
                }
                
                // --- 3. Procesar Pagos (si existen) ---
                const montoPagado = parseFloat(row['Monto Pagado']);
                if (!isNaN(montoPagado) && montoPagado > 0) {
                    pagosProcesados++;
                    const fechaPagoInput = row['Fecha de Pago (YYYY-MM-DD)'];
                    const metodoPago = row['Método de Pago']?.toLowerCase() || 'no especificado';
                    const numOperacion = row['N° de Operación']?.toString();
                    
                    let montoRestanteAPagar = montoPagado;
                    let lastPaidReceiptRef: DocumentReference | null = null;
                    
                    const recibosDeudaOrdenados = group.receipts
                        .filter(r => r.estado !== 'Pagado' && r.estado !== 'Al día' && r.estado !== 'Refinanciado' && r.estado !== 'Anulado' && !r.esFavor)
                        .sort((a, b) => a.fechaVencimiento.toMillis() - b.fechaVencimiento.toMillis());

                    for (const recibo of recibosDeudaOrdenados) {
                        if (montoRestanteAPagar <= 0) break;
                        
                        const deudaRecibo = recibo.montoTotal + (recibo.morasAcumuladas || 0);
                        const montoAAplicar = Math.min(montoRestanteAPagar, deudaRecibo);
                        const [nuevoMonto, nuevasMoras] = aplicarPagoParcial(deudaRecibo, montoAAplicar, recibo.montoTotal, recibo.morasAcumuladas || 0);
                        
                        const reciboDocRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos/${recibo.id}`);
                        lastPaidReceiptRef = reciboDocRef; 

                        const pagoDocRef = doc(collection(reciboDocRef, "pagos"));

                        batch.set(pagoDocRef, {
                            montoPagado: montoAAplicar,
                            fechaPago: isValid(fechaPagoInput) ? Timestamp.fromDate(fechaPagoInput) : serverTimestamp(),
                            metodoPago, numeroOperacion: numOperacion || null,
                            realizadoPor: `Excel - ${user.email}`,
                        });
                        
                        const updateData: any = { montoTotal: nuevoMonto, morasAcumuladas: nuevasMoras };
                        if (nuevoMonto < 0.01 && nuevasMoras < 0.01) { 
                            updateData.estado = "Pagado"; 
                            updateData.fechaPago = serverTimestamp(); 
                        }
                        batch.update(reciboDocRef, updateData);
                        
                        montoRestanteAPagar -= montoAAplicar;
                    }
                    
                    if (montoRestanteAPagar > 0.009 && lastPaidReceiptRef) {
                       const deptoInfoSnapshotForFavor = {
                          id: group.deptoInfo.deptoId,
                          etapaId: group.deptoInfo.etapaId,
                          torreId: group.deptoInfo.torreId,
                          nombreCliente: group.deptoInfo.nombreCliente || null,
                          numeroDepto: group.deptoInfo.numeroDepto || null,
                          etapaNombre: group.deptoInfo.etapaNombre,
                          torreNombre: group.deptoInfo.torreNombre,
                          createdAt: group.deptoInfo.createdAt || null,
                       };
                       const fechaPagoValida = isValid(fechaPagoInput) ? fechaPagoInput : new Date();
                       const nuevoFavorRef = doc(collection(db, `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos`));
                       batch.set(nuevoFavorRef, {
                          montoTotal: montoRestanteAPagar,
                          estado: 'aFavor',
                          periodo: `Saldo a favor del ${format(fechaPagoValida, 'dd/MM/yyyy')}`,
                          nombreConcepto: `Excedente de Pago (Op: ${numOperacion || 'N/A'})`,
                          fechaGeneracion: Timestamp.now(),
                          fechaVencimiento: Timestamp.fromDate(endOfMonth(new Date())),
                          condominioIdAplicable: selectedCondominio.id,
                          deptoInfoSnapshot: deptoInfoSnapshotForFavor,
                       });
                    }
                }
            }

            if (pagosProcesados > 0 || ajustesProcesados > 0 || nuevosRecibos > 0 || extrasSaldados > 0) {
                await batch.commit();
                toast({ title: "Proceso Completado", description: `${pagosProcesados} pagos, ${ajustesProcesados} ajustes, ${nuevosRecibos} deudas y ${extrasSaldados} limpiezas de extras procesados.`, duration: 8000 });
                fetchReceipts();
            } else {
                toast({ title: "Sin Cambios", description: "No se encontraron pagos o ajustes válidos para registrar.", variant: "default" });
            }
        } catch (error) {
            console.error("Error processing Excel file:", error);
            toast({ title: "Error al Procesar Excel", variant: "destructive" });
        } finally {
            setIsProcessingExcel(false);
        }
    };
    reader.readAsArrayBuffer(file);
  };
  
  const puedeHacerAjustes = role === 'gerente' || role === 'supervisor' || role === 'administrador';
  const mostrarColumnaMora = billingConfig?.montoMoraDiaria !== undefined && billingConfig.montoMoraDiaria > 0;


  const toggleRowExpansion = (deptoId: string) => setExpandedRows(prev => { const newSet = new Set(prev); if (newSet.has(deptoId)) { newSet.delete(deptoId); } else { newSet.add(deptoId); } return newSet; });
  const handleSelectionChange = (deptoId: string, reciboId: string) => setSelectedReceipts(prev => { const newMap = new Map(prev); const selections = new Set(newMap.get(deptoId) || []); if (selections.has(reciboId)) { selections.delete(reciboId); } else { selections.add(reciboId); } newMap.set(deptoId, selections); return newMap; });
  const handleSelectAllPending = (deptoId: string, receipts: ReceiptInfo[]) => {
    const pendingReceiptIds = receipts.filter(r => r.estado !== 'Pagado' && r.estado !== 'Al día' && r.estado !== 'Refinanciado' && r.estado !== 'Anulado' && !r.esFavor).map(r => r.id);
    setSelectedReceipts(prev => {
      const newMap = new Map(prev); const currentSelections = newMap.get(deptoId) || new Set(); const allPendingSelected = pendingReceiptIds.every(id => currentSelections.has(id));
      const newSelections = new Set(currentSelections);
      if (allPendingSelected) { pendingReceiptIds.forEach(id => newSelections.delete(id)); } else { pendingReceiptIds.forEach(id => newSelections.add(id)); }
      newMap.set(deptoId, newSelections); return newMap;
    });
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
    <ProtectedRouteClient>
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-2xl shadow-md">
          <div className="flex items-center gap-3">
            <Receipt className="h-7 w-7 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">
              Pago de Recibos
            </h1>
          </div>
        </div>

        {!selectedCondominio ? (
          <Card className="max-w-3xl mx-auto w-full shadow-lg rounded-2xl">
            <CardContent className="pt-6">
              <div className="flex flex-col items-center text-center gap-4 py-8">
                <AlertTriangle className="h-12 w-12 text-amber-500" />
                <p className="text-lg font-semibold">No has seleccionado un condominio</p>
                <p className="text-muted-foreground text-justify px-4 sm:px-8">
                  Para ver los recibos, primero debes seleccionar un condominio activo desde el panel de gestión.
                </p>
                {role === 'gerente' && (<Link href="/condominio" passHref><Button variant="outline"><Building className="mr-2 h-4 w-4" /> Ir a Gestión</Button></Link>)}
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="shadow-lg rounded-2xl">
              <CardHeader>
                <CardTitle>Pagos Masivos con Excel</CardTitle>
                <CardDescription>Descarga una plantilla con todas las deudas pendientes, complétala y súbela para registrar múltiples pagos de una sola vez.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col sm:flex-row gap-4 items-center">
                <Button onClick={handleDownloadTemplate} disabled={isLoadingRecibos || isProcessingExcel}>
                  <FileDown className="mr-2 h-4 w-4"/>
                  Descargar Plantilla de Deudas
                </Button>
                <Button onClick={() => excelFileInputRef.current?.click()} disabled={isProcessingExcel}>
                  {isProcessingExcel ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UploadCloud className="mr-2 h-4 w-4"/>}
                  {isProcessingExcel ? 'Procesando...' : 'Subir Plantilla de Pagos'}
                </Button>
                <input
                  type="file"
                  ref={excelFileInputRef}
                  accept=".xlsx, .xls"
                  onChange={handleExcelFileChange}
                  className="hidden"
                />
              </CardContent>
            </Card>

            {overduePendingDocs.length > 0 && (
                <Card className="shadow-lg rounded-2xl border-amber-500/50 bg-amber-50 dark:bg-amber-900/20">
                    <CardHeader>
                        <CardTitle className="text-amber-800 dark:text-amber-300 flex items-center gap-2"><BellRing className="h-5 w-5"/>Acción Requerida</CardTitle>
                        <CardDescription className="text-amber-700 dark:text-amber-400">
                           Se han detectado <strong>{overduePendingDocs.length} recibo(s)</strong> con estado "Pendiente" cuya fecha de vencimiento ya pasó. Es necesario actualizar su estado a "Vencido" para que la deuda anterior se refleje correctamente en los nuevos recibos.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Button onClick={handleUpdateOverdueStatus} disabled={isUpdatingStatus}>
                            {isUpdatingStatus ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                            {isUpdatingStatus ? "Actualizando..." : `Actualizar ${overduePendingDocs.length} Recibo(s)`}
                        </Button>
                    </CardContent>
                </Card>
            )}

            <Card className="shadow-lg rounded-2xl">
              <CardHeader><CardTitle>Filtros y Búsqueda</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-4 items-end">
                  <div className="space-y-1"><Label htmlFor="search-depto">Buscar</Label><div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground"/><Input id="search-depto" placeholder="Nombre, Depto, Etapa, Torre..." className="pl-9" value={searchTerm} onChange={e => setSearchTerm(e.target.value)}/></div></div>
                  <div className="space-y-1"><Label htmlFor="filter-etapa">Filtrar por Etapa</Label><Select value={selectedEtapa} onValueChange={setSelectedEtapa}><SelectTrigger id="filter-etapa"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">Todas las Etapas</SelectItem>{etapas.map(e => <SelectItem key={e.id} value={e.id}>{e.nombre}</SelectItem>)}</SelectContent></Select></div>
                  <div className="space-y-1"><Label htmlFor="filter-torre">Filtrar por Torre</Label><Select value={selectedTorre} onValueChange={setSelectedTorre} disabled={selectedEtapa === 'all'}><SelectTrigger id="filter-torre"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">Todas las Torres</SelectItem>{torres.map(t => <SelectItem key={t.id} value={t.id}>{t.nombre}</SelectItem>)}</SelectContent></Select></div>
                  <div className="space-y-1"><Label htmlFor="filter-status">Filtrar por Estado</Label><Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilterOption)}><SelectTrigger id="filter-status"><SelectValue/></SelectTrigger><SelectContent>
                      <SelectItem value="all">Todos los Estados</SelectItem>
                      <SelectItem value="Vencido">Vencido</SelectItem>
                      <SelectItem value="Pendiente">Pendiente</SelectItem>
                      <SelectItem value="Pagado">Pagado</SelectItem>
                      <SelectItem value="Al día">Al día</SelectItem>
                      <SelectItem value="aFavor">Con Saldo a Favor</SelectItem>
                      <SelectItem value="Anulado">Anulado</SelectItem>
                      <SelectItem value="Refinanciado">Refinanciado</SelectItem>
                      <SelectItem value="Moroso">Moroso</SelectItem>
                      <SelectItem value="Corte">En Corte</SelectItem>
                  </SelectContent></Select></div>
                  <div className="space-y-1"><Label htmlFor="sort-by">Ordenar por</Label><Select value={sortOption} onValueChange={(v) => setSortOption(v as SortOption)}><SelectTrigger id="sort-by"><SelectValue/></SelectTrigger><SelectContent>
                      <SelectItem value="alfabetico"><div className="flex items-center gap-2"><ArrowDownAZ className="h-4 w-4"/>Alfabético</div></SelectItem>
                      <SelectItem value="deuda-desc"><div className="flex items-center gap-2"><ArrowDownWideNarrow className="h-4 w-4"/>Deuda (Mayor a Menor)</div></SelectItem>
                      <SelectItem value="deuda-asc"><div className="flex items-center gap-2"><ArrowUpWideNarrow className="h-4 w-4"/>Deuda (Menor a Mayor)</div></SelectItem>
                      <SelectItem value="saldo-favor"><div className="flex items-center gap-2"><Gift className="h-4 w-4"/>Con Saldo a Favor</div></SelectItem>
                      <SelectItem value="default"><div className="flex items-center gap-2"><ListFilter className="h-4 w-4"/>Sin Filtro (Antigüedad)</div></SelectItem>
                      <SelectItem value="fecha-creacion"><div className="flex items-center gap-2"><CalendarDays className="h-4 w-4"/>Fecha Creación Depto.</div></SelectItem>
                  </SelectContent></Select></div>
                  <div className="space-y-1"><Button onClick={handleResetFilters} variant="outline" className="w-full"><RefreshCw className="mr-2 h-4 w-4"/>Restablecer</Button></div>
              </CardContent>
            </Card>

            {summaryData && <EstadoSummaryCard summary={summaryData} />}

            <Card className="shadow-lg rounded-2xl"><CardHeader><CardTitle>Recibos de Condominio</CardTitle><CardDescription>Historial de recibos para {selectedCondominio?.nombre || 'el condominio seleccionado'}.</CardDescription></CardHeader>
              <CardContent>{isLoadingRecibos || isLoadingCondominio ? ( <div className="flex justify-center items-center py-10"><Loader2 className="h-8 w-8 animate-spin text-primary" /><p className="ml-3 text-muted-foreground">Cargando recibos...</p></div>) : filteredAndSortedRecibos.length === 0 ? (<p className="text-center text-muted-foreground py-10">No hay recibos que coincidan con los filtros.</p>) : (
                <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Departamento</TableHead><TableHead>Vencimiento</TableHead><TableHead className="text-right">Monto Seleccionado</TableHead><TableHead className="text-right">Deuda / Saldo Neto</TableHead><TableHead className="text-center">Estado</TableHead><TableHead className="text-center">Acciones</TableHead></TableRow></TableHeader>
                    <TableBody>{filteredAndSortedRecibos.map((group) => {
                        const deptoSelections = selectedReceipts.get(group.deptoInfo.id) || new Set();
                        const totalSeleccionado = group.receipts.reduce((sum, recibo) => (deptoSelections.has(recibo.id) && !recibo.esFavor && recibo.estado !== 'Anulado') ? sum + recibo.montoTotal + (recibo.morasAcumuladas || 0) : sum, 0);

                        const latestReceipt = group.receipts[0]; const latestDueDate = latestReceipt?.fechaVencimiento ? format(latestReceipt.fechaVencimiento.toDate(), 'dd/MM/yyyy') : 'N/A';
                        
                        const isExpanded = expandedRows.has(group.deptoInfo.id); const hasOlderReceipts = group.receipts.length > 0;
                        const puedePagar = totalSeleccionado > 0.009;
                        const puedeFraccionarTotal = puedeHacerAjustes && totalSeleccionado > 0.009;

                        return (<React.Fragment key={group.deptoInfo.id}>
                            <TableRow className={group.estadoGeneral === 'Corte' ? 'bg-red-800/20 hover:bg-red-800/30 text-white' : group.estadoGeneral === 'Moroso' ? 'bg-red-600/15 hover:bg-red-600/25' : group.estadoGeneral === 'Vencido' ? 'bg-destructive/10 hover:bg-destructive/15' : ''}>
                              <TableCell className="font-medium"><div className="flex items-center gap-1">{hasOlderReceipts && (<Button variant="ghost" size="icon" className="h-6 w-6 rounded-full" onClick={() => toggleRowExpansion(group.deptoInfo.id)}>{isExpanded ? <ChevronDown className="h-4 w-4"/> : <ChevronRight className="h-4 w-4"/>}<span className="sr-only">Expandir</span></Button>)}<span className={cn(!hasOlderReceipts && "pl-7")}>{group.deptoInfo.nombreCompleto}</span></div></TableCell>
                              <TableCell>{latestDueDate}</TableCell><TableCell className="text-right font-semibold">S/. {totalSeleccionado.toFixed(2)}</TableCell><TableCell className={cn("text-right font-bold", group.deudaTotalNeta > 0 ? "text-destructive" : "text-green-600")}>{`S/. ${group.deudaTotalNeta.toFixed(2)}`}</TableCell>
                              <TableCell className="text-center"><Badge variant={group.estadoGeneral === 'Pagado' || group.estadoGeneral === 'Al día' ? 'default' : group.estadoGeneral === 'aFavor' ? 'secondary' : 'destructive'} className={cn((group.estadoGeneral === 'Pagado' || group.estadoGeneral === 'Al día') && 'bg-green-600', (group.estadoGeneral === 'aFavor') && 'bg-teal-500', (group.estadoGeneral === 'Moroso') && 'bg-orange-600', (group.estadoGeneral === 'Corte') && 'bg-red-800')}>{group.estadoGeneral}</Badge></TableCell>
                              <TableCell className="text-center"><div className="flex gap-1 justify-center">{puedeFraccionarTotal && (<Button size="sm" variant="secondary" className="h-8 text-xs" onClick={() => handleOpenFraccionamientoDialog(group.deptoInfo, totalSeleccionado, Array.from(deptoSelections))}><GitCommit className="mr-1 h-3 w-3" /> Fraccionar</Button>)}<Button size="sm" className="h-8 text-xs" disabled={!puedePagar} onClick={() => handleOpenPagoDialog(group.deptoInfo, group.receipts.filter(r => deptoSelections.has(r.id) && !r.esFavor), group.receipts.filter(r => r.esFavor), totalSeleccionado)}><CreditCard className="mr-1 h-3 w-3" /> Pagar</Button></div></TableCell>
                            </TableRow>
                            {isExpanded && (<TableRow className="bg-muted/30 hover:bg-muted/40"><TableCell colSpan={6} className="p-0"><div className="p-3"><h4 className="font-semibold text-xs mb-2 text-foreground">Historial de Recibos:</h4><div className="overflow-y-auto max-h-80 rounded-lg border"><Table><TableHeader><TableRow>
                                <TableHead className="h-8 w-12"><Checkbox checked={group.receipts.filter(r => r.estado !== 'Pagado' && r.estado !== 'Al día' && r.estado !== 'Refinanciado' && r.estado !== 'Anulado' && !r.esFavor).length > 0 && group.receipts.filter(r => r.estado !== 'Pagado' && r.estado !== 'Al día' && r.estado !== 'Refinanciado' && r.estado !== 'Anulado' && !r.esFavor).every(r => deptoSelections.has(r.id))} onCheckedChange={() => handleSelectAllPending(group.deptoInfo.id, group.receipts)} aria-label="Seleccionar todos los pendientes"/></TableHead>
                                <TableHead className="h-8 text-xs">Periodo</TableHead><TableHead className="h-8 text-xs">Vencimiento</TableHead><TableHead className="h-8 text-xs text-right">Monto (S/.)</TableHead>
                                {mostrarColumnaMora && <TableHead className="h-8 text-xs text-right">Moras (S/.)</TableHead>}
                                <TableHead className="h-8 text-xs text-center">Estado</TableHead><TableHead className="h-8 text-xs text-center">Acciones</TableHead>
                            </TableRow></TableHeader><TableBody>{group.receipts.map(recibo => {
                                const isSelectable = recibo.estado !== 'Pagado' && recibo.estado !== 'Al día' && recibo.estado !== 'Refinanciado' && recibo.estado !== 'Anulado' && !recibo.esFavor;
                                return (<TableRow key={recibo.id} className={cn(recibo.estado === 'Refinanciado' && 'bg-gray-200/50 dark:bg-gray-700/50', recibo.esFavor && 'bg-green-100/50 dark:bg-green-900/40', recibo.estado === 'Anulado' && 'bg-slate-400/50 dark:bg-gray-600/50 line-through')}>
                                    <TableCell className="py-1"><Checkbox checked={deptoSelections.has(recibo.id)} onCheckedChange={() => handleSelectionChange(group.deptoInfo.id, recibo.id)} disabled={!isSelectable}/></TableCell>
                                    <TableCell className="py-1 text-xs capitalize">{recibo.periodo}{recibo.ajuste && (<Badge variant="outline" className="ml-2 px-1 py-0 text-[9px]">{recibo.ajuste}</Badge>)}</TableCell><TableCell className="py-1 text-xs">{format(recibo.fechaVencimiento.toDate(), 'dd/MM/yyyy')}</TableCell>
                                    <TableCell className={cn("py-1 text-xs text-right font-medium", recibo.esFavor ? "text-green-600" : "text-destructive")}>{recibo.esFavor ? `-S/. ${recibo.montoTotal.toFixed(2)}` : `S/. ${recibo.montoTotal.toFixed(2)}`}</TableCell>
                                    {mostrarColumnaMora && <TableCell className="py-1 text-xs text-right font-medium text-destructive">{recibo.morasAcumuladas?.toFixed(2) || '0.00'}</TableCell>}
                                    <TableCell className="py-1 text-xs text-center"><Badge variant={recibo.estado === 'Pagado' || recibo.estado === 'Al día' ? 'default' : recibo.estado === 'aFavor' ? 'secondary' : 'destructive'} className={cn('text-[10px] px-1.5 py-0', (recibo.estado === 'Pagado' || recibo.estado === 'Al día') && 'bg-green-600', (recibo.estado === 'aFavor') && 'bg-teal-500', (recibo.estado === 'Moroso') && 'bg-orange-600', (recibo.estado === 'Corte') && 'bg-red-800', recibo.estado === 'Refinanciado' && 'bg-gray-500 text-white', recibo.estado === 'Anulado' && 'bg-slate-400')}>{recibo.estado}</Badge></TableCell>
                                    <TableCell className="py-1 text-center"><div className="flex gap-1 justify-center"><Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleOpenHistorialPagos(group.deptoInfo, recibo)}><Eye className="h-4 w-4"/></Button>{puedeHacerAjustes && <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleOpenAjusteDialog(group.deptoInfo, recibo)}><AdjustmentIcon className="h-4 w-4"/></Button>}</div></TableCell>
                                </TableRow>);
                            })}</TableBody></Table></div></div></TableCell></TableRow>)}
                        </React.Fragment>)})}
                    </TableBody>
                </Table></div>)}
              </CardContent></Card>
          </>
        )}
      </div>

      <Dialog open={isPagoDialogOpen} onOpenChange={setIsPagoDialogOpen}>
        <DialogContent className="sm:max-w-md">
            <DialogHeader><DialogTitle>Registrar Pago</DialogTitle><DialogDescription>Deuda seleccionada para {pagoInfo?.deptoInfo.nombreCompleto}: <strong>S/. {pagoInfo?.totalDeudaSeleccionada.toFixed(2)}</strong></DialogDescription></DialogHeader>
            <div className="space-y-4 pt-4 max-h-[60vh] overflow-y-auto">
                {pagoInfo && pagoInfo.saldosAFavorDisponibles.length > 0 && (
                <div className="space-y-2 p-3 border rounded-lg">
                    <Label className="font-semibold flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-green-600"/> Usar Saldos a Favor Disponibles</Label>
                    <div className="space-y-1 max-h-24 overflow-y-auto">
                    {pagoInfo.saldosAFavorDisponibles.map(saldo => (
                        <div key={saldo.id} className="flex items-center space-x-2">
                            <Checkbox id={`saldo-${saldo.id}`} checked={selectedSaldosFavor.has(saldo.id)} onCheckedChange={() => setSelectedSaldosFavor(prev => { const newSet = new Set(prev); if (newSet.has(saldo.id)) newSet.delete(saldo.id); else newSet.add(saldo.id); return newSet; })} />
                            <label htmlFor={`saldo-${saldo.id}`} className="text-sm font-normal cursor-pointer">Saldo de {saldo.periodo}: <span className="font-semibold text-green-600">S/. {saldo.montoTotal.toFixed(2)}</span></label>
                        </div>
                    ))}
                    </div>
                </div>
                )}
                <Form {...pagoForm}>
                <form onSubmit={pagoForm.handleSubmit(handleConfirmarPago)} className="space-y-4">
                    <Separator />
                    <div className="font-semibold text-lg text-center">Nuevo Total a Pagar: S/. {deudaNetaAPagar.toFixed(2)}</div>
                    
                    {deudaNetaAPagar > 0.009 ? (
                        <>
                          <FormField control={pagoForm.control} name="montoPagado" render={({ field }) => (<FormItem><FormLabel>Monto a Pagar (S/.)</FormLabel><FormControl><Input type="number" step="0.01" placeholder="0.00" {...field} disabled={isProcessingPago} /></FormControl><FormMessage /></FormItem>)}/>
                          <FormField control={pagoForm.control} name="metodoPago" render={({ field }) => (<FormItem><FormLabel>Método de Pago</FormLabel><Select onValueChange={field.onChange} value={field.value} disabled={isProcessingPago}><FormControl><SelectTrigger><SelectValue placeholder="Seleccionar método" /></SelectTrigger></FormControl><SelectContent><SelectItem value="efectivo">Efectivo</SelectItem><SelectItem value="banco">Banco (Transferencia/Depósito)</SelectItem></SelectContent></Select><FormMessage /></FormItem>)} />
                          {pagoForm.watch("metodoPago") === 'banco' && (<FormField control={pagoForm.control} name="numeroOperacion" render={({ field }) => (<FormItem><FormLabel>Número de Operación</FormLabel><FormControl><Input placeholder="Ej: 123456789" {...field} disabled={isProcessingPago} /></FormControl><FormMessage /></FormItem>)} />)}
                        </>
                    ) : (
                      <p className="text-sm text-center text-muted-foreground p-3 bg-muted rounded-md">El saldo a favor cubre la deuda seleccionada. Confirma para aplicar el crédito.</p>
                    )}
                    <DialogFooter className="pt-4"><Button type="button" variant="outline" onClick={() => setIsPagoDialogOpen(false)} disabled={isProcessingPago}>Cancelar</Button><Button type="submit" disabled={isProcessingPago}>{isProcessingPago && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Confirmar Pago</Button></DialogFooter>
                </form>
                </Form>
            </div>
        </DialogContent>
      </Dialog>
      
      <Dialog open={isFraccionamientoDialogOpen} onOpenChange={setIsFraccionamientoDialogOpen}>
        <DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Fraccionar Deuda</DialogTitle><DialogDescription>Deuda total a fraccionar para {fraccionamientoInfo?.deptoInfo.nombreCompleto}: <strong>S/. {fraccionamientoInfo?.totalDeuda.toFixed(2)}</strong></DialogDescription></DialogHeader>
          <Form {...fraccionamientoForm}><form onSubmit={fraccionamientoForm.handleSubmit(handleConfirmarFraccionamiento)} className="space-y-4 pt-4">
            <FormField control={fraccionamientoForm.control} name="numeroCuotas" render={({ field }) => (<FormItem><FormLabel>Número de Cuotas</FormLabel><Select onValueChange={(v) => field.onChange(parseInt(v, 10))} value={field.value?.toString()}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent>{[2, 3, 4, 6, 9, 12, 18, 24, 36].map(c => (<SelectItem key={c} value={c.toString()}>{c} cuotas</SelectItem>))}</SelectContent></Select><FormMessage /></FormItem>)} />
            <FormField control={fraccionamientoForm.control} name="fechaPrimeraCuota" render={({ field }) => (<FormItem className="flex flex-col"><FormLabel>Fecha Vencimiento 1ra Cuota</FormLabel><Popover><PopoverTrigger asChild><FormControl><Button variant={"outline"} className={cn("w-full pl-3 text-left font-normal", !field.value && "text-muted-foreground")}><CalendarDays className="mr-2 h-4 w-4" />{field.value ? format(field.value, "PPP", { locale: es }) : (<span>Seleccionar fecha</span>)}</Button></FormControl></PopoverTrigger><PopoverContent className="w-auto p-0" align="start"><Calendar mode="single" selected={field.value} onSelect={field.onChange} disabled={(date) => date < startOfDay(new Date())} initialFocus /></PopoverContent></Popover><FormMessage /></FormItem>)} />
            <DialogFooter className="pt-4"><Button type="button" variant="outline" onClick={() => setIsFraccionamientoDialogOpen(false)} disabled={isProcessingFraccionamiento}>Cancelar</Button><Button type="submit" disabled={isProcessingFraccionamiento}>{isProcessingFraccionamiento && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Confirmar Fraccionamiento</Button></DialogFooter>
          </form></Form>
        </DialogContent>
      </Dialog>
      
      <Dialog open={isAjusteDialogOpen} onOpenChange={setIsAjusteDialogOpen}>
        <DialogContent className="sm:max-w-md">
            <DialogHeader>
                <DialogTitle>Ajuste de Recibo</DialogTitle>
                <DialogDescription>
                  Periodo: <strong>{reciboParaAjuste?.recibo.periodo}</strong>. Depto: {reciboParaAjuste?.deptoInfo.nombreCompleto}. Monto actual: S/. {reciboParaAjuste?.recibo.montoTotal.toFixed(2)}.
                </DialogDescription>
            </DialogHeader>
            <Form {...ajusteForm}>
                <form onSubmit={ajusteForm.handleSubmit(handleConfirmarAjuste)} className="space-y-4 pt-4">
                    <FormField
                      control={ajusteForm.control} name="tipoAjuste"
                      render={({ field }) => (
                        <FormItem className="space-y-3"><FormLabel>Tipo de Ajuste</FormLabel><FormControl>
                            <RadioGroup onValueChange={field.onChange} value={field.value} className="flex flex-col space-y-1">
                                <FormItem className="flex items-center space-x-3 space-y-0"><FormControl><RadioGroupItem value="anular" /></FormControl><FormLabel className="font-normal">Anular Recibo (Monto a S/. 0)</FormLabel></FormItem>
                                <FormItem className="flex items-center space-x-3 space-y-0"><FormControl><RadioGroupItem value="reducir" /></FormControl><FormLabel className="font-normal">Reducir Monto</FormLabel></FormItem>
                                <FormItem className="flex items-center space-x-3 space-y-0"><FormControl><RadioGroupItem value="aumentar" /></FormControl><FormLabel className="font-normal">Aumentar Monto</FormLabel></FormItem>
                            </RadioGroup>
                        </FormControl><FormMessage /></FormItem>
                      )}
                    />
                    {(ajusteForm.watch('tipoAjuste') === 'reducir' || ajusteForm.watch('tipoAjuste') === 'aumentar') && (
                       <FormField
                         control={ajusteForm.control} name="montoAjuste"
                         render={({ field }) => (<FormItem><FormLabel>Monto del Ajuste (S/.)</FormLabel><FormControl><Input type="number" placeholder="Ej: 50.25" {...field} /></FormControl><FormMessage /></FormItem>)}
                       />
                    )}
                     <FormField
                       control={ajusteForm.control} name="notaAjuste"
                       render={({ field }) => (<FormItem><FormLabel>Nota / Justificación del Ajuste</FormLabel><FormControl><Textarea placeholder="Ej: Corrección por error de lectura..." {...field} /></FormControl><FormMessage /></FormItem>)}
                     />
                    <DialogFooter className="pt-4">
                        <DialogClose asChild><Button type="button" variant="outline" disabled={isProcessingAjuste}>Cancelar</Button></DialogClose>
                        <Button type="submit" disabled={isProcessingAjuste || !ajusteForm.formState.isValid}>{isProcessingAjuste && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}Confirmar Ajuste</Button>
                    </DialogFooter>
                </form>
            </Form>
        </DialogContent>
      </Dialog>
      
      {selectedReciboForHistory && (
        <HistorialPagosDialog
          isOpen={isHistorialPagosOpen}
          onOpenChange={setIsHistorialPagosOpen}
          deptoInfo={selectedReciboForHistory.deptoInfo}
          recibo={selectedReciboForHistory.recibo}
          condominioId={selectedCondominio?.id}
        />
      )}
    </ProtectedRouteClient>
  );
}
