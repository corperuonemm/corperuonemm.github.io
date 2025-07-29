
      
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { Receipt, AlertTriangle, Building, Loader2, CalendarDays, Eye, CheckCircle, ChevronRight, ChevronDown, Scissors, CreditCard, GitCommit, MinusCircle, PlusCircle, ShieldCheck, Search, SlidersHorizontal, ArrowDownWideNarrow, ArrowUpWideNarrow, ArrowDownAZ, Gift, ListFilter, RefreshCw } from "lucide-react";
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
import { collection, getDocs, query as firestoreQuery, Timestamp, doc, getDoc, collectionGroup, where, orderBy, writeBatch, addDoc } from 'firebase/firestore';
import { format, isPast, parseISO, endOfMonth, addMonths, addDays, differenceInDays, startOfDay, set, getDate as dfnsGetDate, subMonths } from 'date-fns';
import { es } from 'date-fns/locale';
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { cn } from '@/lib/utils';
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Separator } from '@/components/ui/separator';

// --- Type Definitions ---
interface ReceiptInfo {
  id: string;
  periodo: string;
  fechaVencimiento: Timestamp;
  fechaInicioMorosidad?: Timestamp; 
  fechaCorte?: Timestamp;
  montoTotal: number;
  estado: 'Pendiente' | 'Pagado' | 'Vencido' | 'Moroso' | 'Corte' | 'Al día' | 'Refinanciado' | 'aFavor';
  morasAcumuladas?: number;
  esFavor: boolean;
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
}

interface GroupedReceipt {
  deptoInfo: DeptoInfo;
  receipts: ReceiptInfo[];
  deudaTotalNeta: number; // Add this for sorting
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
type SortOption = 'default' | 'deuda-desc' | 'deuda-asc' | 'alfabetico' | 'saldo-favor';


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


export default function MisRecibosPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();

  // States for data and UI control
  const [groupedRecibos, setGroupedRecibos] = useState<GroupedReceipt[]>([]);
  const [isLoadingRecibos, setIsLoadingRecibos] = useState(true);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [selectedReceipts, setSelectedReceipts] = useState<Map<string, Set<string>>>(new Map());
  const [billingConfig, setBillingConfig] = useState<BillingConfig | null>(null);
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);

  // States for dialogs
  const [isPagoDialogOpen, setIsPagoDialogOpen] = useState(false);
  const [pagoInfo, setPagoInfo] = useState<{ deptoInfo: DeptoInfo, totalDeudaSeleccionada: number, recibosDeuda: ReceiptInfo[], saldosAFavorDisponibles: ReceiptInfo[] } | null>(null);
  const [selectedSaldosFavor, setSelectedSaldosFavor] = useState<Set<string>>(new Set());
  const [isProcessingPago, setIsProcessingPago] = useState(false);
  const [isFraccionamientoDialogOpen, setIsFraccionamientoDialogOpen] = useState(false);
  const [fraccionamientoInfo, setFraccionamientoInfo] = useState<{ deptoInfo: DeptoInfo, totalDeuda: number, recibosIds: string[] } | null>(null);
  const [isProcessingFraccionamiento, setIsProcessingFraccionamiento] = useState(false);

  // States for filtering and sorting
  const [searchTerm, setSearchTerm] = useState("");
  const [etapas, setEtapas] = useState<EtapaInfo[]>([]);
  const [torres, setTorres] = useState<TorreInfo[]>([]);
  const [selectedEtapa, setSelectedEtapa] = useState<string>("all");
  const [selectedTorre, setSelectedTorre] = useState<string>("all");
  const [sortOption, setSortOption] = useState<SortOption>('default');


  const pagoForm = useForm<PagoFormValues>({ resolver: zodResolver(pagoSchema), defaultValues: { montoPagado: 0, metodoPago: undefined, numeroOperacion: "" } });
  const fraccionamientoForm = useForm<FraccionamientoFormValues>({ resolver: zodResolver(fraccionamientoSchema), defaultValues: { numeroCuotas: 3, fechaPrimeraCuota: addMonths(new Date(), 1) } });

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
    if (!selectedCondominio?.id) { setGroupedRecibos([]); setIsLoadingRecibos(false); return; }
    setIsLoadingRecibos(true);
    try {
      const recibosQuery = firestoreQuery(collectionGroup(db, 'recibos_historicos'), where('condominioIdAplicable', '==', selectedCondominio.id), orderBy('fechaVencimiento', 'desc'));
      const recibosSnapshot = await getDocs(recibosQuery);
      const receiptsByDepto: { [key: string]: GroupedReceipt } = {};
      const today = startOfDay(new Date());

      for (const reciboDoc of recibosSnapshot.docs) {
        const reciboData = reciboDoc.data();
        const deptoInfoFromSnapshot = reciboData.deptoInfoSnapshot;
        if (!deptoInfoFromSnapshot) continue;
        const deptoCompositeId = `${deptoInfoFromSnapshot.etapaId}-${deptoInfoFromSnapshot.torreId}-${deptoInfoFromSnapshot.id}`;
        
        const montoTotal = Number(reciboData.montoTotal || 0);
        const estado: ReceiptInfo['estado'] = (() => {
            if (reciboData.estado === 'aFavor') return 'aFavor';
            if (reciboData.estado === 'Pagado') return 'Pagado';
            if (reciboData.estado === 'Refinanciado') return 'Refinanciado';
            if (montoTotal < 0.01) return 'Al día';
            const fechaCorte = reciboData.fechaCorte?.toDate(); const fechaMorosidad = reciboData.fechaInicioMorosidad?.toDate(); const fechaVencimiento = reciboData.fechaVencimiento?.toDate(); if (fechaCorte && today >= startOfDay(fechaCorte)) return 'Corte'; if (fechaMorosidad && today >= startOfDay(fechaMorosidad)) return 'Moroso'; if (fechaVencimiento && today > startOfDay(fechaVencimiento)) return 'Vencido'; return 'Pendiente';
        })();
        
        let morasAcumuladas = 0;
        if ((estado === 'Vencido' || estado === 'Moroso' || estado === 'Corte') && billingConfig?.montoMoraDiaria && billingConfig.montoMoraDiaria > 0 && reciboData.fechaInicioMorosidad) {
            const fechaInicioMoraDate = reciboData.fechaInicioMorosidad.toDate(); const startOfMoraDate = startOfDay(fechaInicioMoraDate); if (today >= startOfMoraDate) { const daysPastDue = differenceInDays(today, startOfMoraDate); morasAcumuladas = (daysPastDue + 1) * billingConfig.montoMoraDiaria; }
        }
        
        const currentReceiptInfo: ReceiptInfo = { id: reciboDoc.id, periodo: reciboData.periodo || (reciboData.fechaEmision ? format(reciboData.fechaEmision.toDate(), "MMMM yyyy", { locale: es }) : 'N/A'), fechaVencimiento: reciboData.fechaVencimiento, fechaInicioMorosidad: reciboData.fechaInicioMorosidad, fechaCorte: reciboData.fechaCorte, montoTotal: montoTotal, estado: estado, morasAcumuladas: morasAcumuladas, esFavor: estado === 'aFavor' };
        
        if (!receiptsByDepto[deptoCompositeId]) { receiptsByDepto[deptoCompositeId] = { deptoInfo: { id: deptoCompositeId, etapaId: deptoInfoFromSnapshot.etapaId, torreId: deptoInfoFromSnapshot.torreId, deptoId: deptoInfoFromSnapshot.id, nombreCompleto: `${deptoInfoFromSnapshot.etapaNombre || 'S/E'} - ${deptoInfoFromSnapshot.torreNombre || 'S/T'} - ${deptoInfoFromSnapshot.numeroDepto || 'S/D'} (${deptoInfoFromSnapshot.nombreCliente || 'S/N'})`, etapaNombre: deptoInfoFromSnapshot.etapaNombre || '', torreNombre: deptoInfoFromSnapshot.torreNombre || '', numeroDepto: deptoInfoFromSnapshot.numeroDepto || '' }, receipts: [], deudaTotalNeta: 0 }; }
        receiptsByDepto[deptoCompositeId].receipts.push(currentReceiptInfo);
      }
      
      Object.values(receiptsByDepto).forEach(group => {
        const deudaAcumulada = group.receipts.reduce((sum, recibo) => (recibo.estado !== 'Pagado' && recibo.estado !== 'Al día' && recibo.estado !== 'Refinanciado' && !recibo.esFavor) ? sum + recibo.montoTotal + (recibo.morasAcumuladas || 0) : sum, 0);
        const favorAcumulado = group.receipts.reduce((sum, recibo) => (recibo.esFavor && recibo.estado !== 'Pagado') ? sum + recibo.montoTotal : sum, 0);
        group.deudaTotalNeta = deudaAcumulada - favorAcumulado;
      });

      setGroupedRecibos(Object.values(receiptsByDepto));
    } catch (error) { console.error("Error fetching receipts:", error); toast({ title: "Error al Cargar Recibos", variant: "destructive" }); } 
    finally { setIsLoadingRecibos(false); }
  }, [selectedCondominio, toast, billingConfig]);

  useEffect(() => { if (!isLoadingCondominio && !isLoadingConfig) fetchReceipts(); }, [isLoadingCondominio, isLoadingConfig, selectedCondominio, fetchReceipts]);
  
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
    // Sorting
    switch (sortOption) {
        case 'deuda-asc': result.sort((a, b) => a.deudaTotalNeta - b.deudaTotalNeta); break;
        case 'alfabetico': result.sort((a, b) => a.deptoInfo.nombreCompleto.localeCompare(b.deptoInfo.nombreCompleto)); break;
        case 'saldo-favor': result.sort((a, b) => (a.deudaTotalNeta < 0 ? -1 : 1) - (b.deudaTotalNeta < 0 ? -1 : 1) || b.deudaTotalNeta - a.deudaTotalNeta); break;
        case 'deuda-desc': result.sort((a, b) => b.deudaTotalNeta - a.deudaTotalNeta); break;
        case 'default':
        default: break; 
    }
    return result;
  }, [groupedRecibos, searchTerm, selectedEtapa, selectedTorre, sortOption]);
  
  const handleResetFilters = () => {
    setSearchTerm("");
    setSelectedEtapa("all");
    setSelectedTorre("all");
    setSortOption("default");
  };


  const handleOpenPagoDialog = (deptoInfo: DeptoInfo, recibosDeuda: ReceiptInfo[], saldosAFavorDisponibles: ReceiptInfo[], totalDeudaSeleccionada: number) => { 
    setPagoInfo({ deptoInfo, totalDeudaSeleccionada, recibosDeuda, saldosAFavorDisponibles });
    setSelectedSaldosFavor(new Set());
    pagoForm.reset({ montoPagado: parseFloat(totalDeudaSeleccionada.toFixed(2)), metodoPago: undefined, numeroOperacion: "" });
    setIsPagoDialogOpen(true);
  };
  
  const handleConfirmarPago = async (values: PagoFormValues) => {
    if (!pagoInfo || !selectedCondominio?.id) { toast({ title: "Error", description: "No hay información de pago o condominio.", variant: "destructive" }); return; }
    setIsProcessingPago(true);
    const { etapaId, torreId, deptoId } = pagoInfo.deptoInfo;
    
    let montoAbonado = values.montoPagado || 0;
    let saldosAplicadosTotal = saldoFavorSeleccionadoTotal;

    const batch = writeBatch(db);
    const recibosDeudaOrdenados = [...pagoInfo.recibosDeuda].sort((a, b) => a.fechaVencimiento.toMillis() - b.fechaVencimiento.toMillis());

    try {
        // Step 1: Apply credit from "saldos a favor"
        let deudaOriginalTotal = pagoInfo.totalDeudaSeleccionada;
        let deudaRestanteTrasSaldos = deudaOriginalTotal;

        for (const saldoId of selectedSaldosFavor) {
            const saldo = pagoInfo.saldosAFavorDisponibles.find(s => s.id === saldoId)!;
            const montoAUsarDeEsteSaldo = Math.min(saldo.montoTotal, deudaRestanteTrasSaldos);
            deudaRestanteTrasSaldos -= montoAUsarDeEsteSaldo;
            const nuevoMontoSaldo = saldo.montoTotal - montoAUsarDeEsteSaldo;
            
            const saldoDocRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos/${saldo.id}`);
            batch.update(saldoDocRef, { montoTotal: nuevoMontoSaldo, estado: nuevoMontoSaldo < 0.01 ? "Pagado" : "aFavor" });
        }
        
        let pagoAplicadoASaldos = Math.min(deudaOriginalTotal, saldosAplicadosTotal);
        
        for (const reciboDeuda of recibosDeudaOrdenados) {
            if (pagoAplicadoASaldos <= 0) break;
            const deudaTotalRecibo = reciboDeuda.montoTotal + (reciboDeuda.morasAcumuladas || 0);
            const pagoConSaldo = Math.min(pagoAplicadoASaldos, deudaTotalRecibo);

            const [nuevoMonto, nuevasMoras] = aplicarPagoParcial(deudaTotalRecibo, pagoConSaldo, reciboDeuda.montoTotal, reciboDeuda.morasAcumuladas || 0);
            
            const docRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos/${reciboDeuda.id}`);
            batch.update(docRef, { montoTotal: nuevoMonto, morasAcumuladas: nuevasMoras, estado: nuevoMonto < 0.01 && nuevasMoras < 0.01 ? "Pagado" : reciboDeuda.estado });
            pagoAplicadoASaldos -= pagoConSaldo;
        }

        // Step 2: Apply cash/bank payment
        if (montoAbonado > 0.01) {
             for (const reciboDeuda of recibosDeudaOrdenados) {
                const docRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos/${reciboDeuda.id}`);
                const docSnap = await getDoc(docRef); 
                const dataActual = docSnap.data() || { montoTotal: reciboDeuda.montoTotal, morasAcumuladas: reciboDeuda.morasAcumuladas, estado: reciboDeuda.estado };
                const deudaRestante = dataActual.montoTotal + (dataActual.morasAcumuladas || 0);
                if (deudaRestante < 0.01) continue;
                const pagoDeEfectivo = Math.min(montoAbonado, deudaRestante);
                const [nuevoMonto, nuevasMoras] = aplicarPagoParcial(deudaRestante, pagoDeEfectivo, dataActual.montoTotal, dataActual.morasAcumuladas || 0);
                const updateData: any = { montoTotal: nuevoMonto, morasAcumuladas: nuevasMoras };
                if (nuevoMonto < 0.01 && nuevasMoras < 0.01) { updateData.estado = "Pagado"; updateData.fechaPago = Timestamp.now(); }
                batch.update(docRef, updateData);
                montoAbonado -= pagoDeEfectivo;
                if (montoAbonado < 0.01) break;
            }
        }

        // Step 3: Handle overpayment
        if (montoAbonado > 0.01) {
            const proximoPeriodoDate = addMonths(new Date(), 1);
            const proximoPeriodoId = format(proximoPeriodoDate, 'yyyy-MM') + '-AF';
            const reciboAFavorRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos`, proximoPeriodoId);
            batch.set(reciboAFavorRef, {
                condominioIdAplicable: selectedCondominio.id,
                deptoInfoSnapshot: { id: deptoId, etapaId, torreId, numeroDepto: pagoInfo.deptoInfo.numeroDepto, nombreCliente: pagoInfo.deptoInfo.nombreCompleto, etapaNombre: pagoInfo.deptoInfo.etapaNombre, torreNombre: pagoInfo.deptoInfo.torreNombre },
                estado: "aFavor", fechaGeneracion: Timestamp.now(), fechaVencimiento: Timestamp.fromDate(endOfMonth(proximoPeriodoDate)),
                montoTotal: montoAbonado, periodo: `Saldo a favor generado en ${format(new Date(), 'MMMM yyyy', { locale: es })}`,
            });
            toast({ title: "Saldo a Favor Registrado", description: `Se registró un saldo a favor de S/. ${montoAbonado.toFixed(2)}.` });
        }

        await batch.commit();
        toast({ title: "Pago Registrado Exitosamente" });
        fetchReceipts();
        setSelectedReceipts(prev => { const newMap = new Map(prev); newMap.delete(pagoInfo.deptoInfo.id); return newMap; });
        setIsPagoDialogOpen(false); pagoForm.reset();
    } catch (error: any) { console.error("Error processing payment:", error); toast({ title: "Error al Procesar el Pago", variant: "destructive" }); }
    finally { setIsProcessingPago(false); }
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
          deptoInfoSnapshot: { id: deptoInfo.deptoId, etapaId: deptoInfo.etapaId, torreId: deptoInfo.torreId, numeroDepto: deptoInfo.numeroDepto, nombreCliente: deptoInfo.nombreCompleto, etapaNombre: deptoInfo.deptoInfo.etapaNombre, torreNombre: deptoInfo.deptoInfo.torreNombre },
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
  
  const puedeFraccionar = role === 'gerente' || role === 'supervisor' || role === 'administrador';

  const toggleRowExpansion = (deptoId: string) => setExpandedRows(prev => { const newSet = new Set(prev); if (newSet.has(deptoId)) { newSet.delete(deptoId); } else { newSet.add(deptoId); } return newSet; });
  const handleSelectionChange = (deptoId: string, reciboId: string) => setSelectedReceipts(prev => { const newMap = new Map(prev); const selections = new Set(newMap.get(deptoId) || []); if (selections.has(reciboId)) { selections.delete(reciboId); } else { selections.add(reciboId); } newMap.set(deptoId, selections); return newMap; });
  const handleSelectAllPending = (deptoId: string, receipts: ReceiptInfo[]) => {
    const pendingReceiptIds = receipts.filter(r => r.estado !== 'Pagado' && r.estado !== 'Al día' && r.estado !== 'Refinanciado' && !r.esFavor).map(r => r.id);
    setSelectedReceipts(prev => {
      const newMap = new Map(prev); const currentSelections = newMap.get(deptoId) || new Set(); const allPendingSelected = pendingReceiptIds.every(id => currentSelections.has(id));
      const newSelections = new Set(currentSelections);
      if (allPendingSelected) { pendingReceiptIds.forEach(id => newSelections.delete(id)); } else { pendingReceiptIds.forEach(id => newSelections.add(id)); }
      newMap.set(deptoId, newSelections); return newMap;
    });
  };

  return (
    <ProtectedRouteClient>
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-2xl shadow-md"><div className="flex items-center gap-3"><Receipt className="h-7 w-7 text-primary" /><h1 className="text-2xl font-bold text-foreground">Mis Recibos Pendientes y Pagados</h1></div></div>
        {!selectedCondominio && !isLoadingCondominio ? (
          <Card className="shadow-lg rounded-2xl"><CardContent className="pt-6"><div className="flex flex-col items-center text-center gap-4 py-8"><AlertTriangle className="h-12 w-12 text-amber-500" /><p className="text-lg font-semibold">No has seleccionado un condominio</p><p className="text-muted-foreground px-4 sm:px-8">Para ver los recibos, primero selecciona un condominio.</p></div></CardContent></Card>
        ) : (
          <>
            <Card className="shadow-lg rounded-2xl">
              <CardHeader><CardTitle>Filtros y Búsqueda</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4 items-end">
                  <div className="space-y-1 md:col-span-2 lg:col-span-1"><Label htmlFor="search-depto">Buscar</Label><div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground"/><Input id="search-depto" placeholder="Nombre o N° de Depto..." className="pl-9" value={searchTerm} onChange={e => setSearchTerm(e.target.value)}/></div></div>
                  <div className="space-y-1"><Label htmlFor="filter-etapa">Filtrar por Etapa</Label><Select value={selectedEtapa} onValueChange={setSelectedEtapa}><SelectTrigger id="filter-etapa"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">Todas las Etapas</SelectItem>{etapas.map(e => <SelectItem key={e.id} value={e.id}>{e.nombre}</SelectItem>)}</SelectContent></Select></div>
                  <div className="space-y-1"><Label htmlFor="filter-torre">Filtrar por Torre</Label><Select value={selectedTorre} onValueChange={setSelectedTorre} disabled={selectedEtapa === 'all'}><SelectTrigger id="filter-torre"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">Todas las Torres</SelectItem>{torres.map(t => <SelectItem key={t.id} value={t.id}>{t.nombre}</SelectItem>)}</SelectContent></Select></div>
                  <div className="space-y-1"><Label htmlFor="sort-by">Ordenar por</Label><Select value={sortOption} onValueChange={(v) => setSortOption(v as SortOption)}><SelectTrigger id="sort-by"><SelectValue/></SelectTrigger><SelectContent>
                      <SelectItem value="default"><div className="flex items-center gap-2"><ListFilter className="h-4 w-4"/>Sin Filtro (por defecto)</div></SelectItem>
                      <SelectItem value="deuda-desc"><div className="flex items-center gap-2"><ArrowDownWideNarrow className="h-4 w-4"/>Deuda (Mayor a Menor)</div></SelectItem>
                      <SelectItem value="deuda-asc"><div className="flex items-center gap-2"><ArrowUpWideNarrow className="h-4 w-4"/>Deuda (Menor a Mayor)</div></SelectItem>
                      <SelectItem value="alfabetico"><div className="flex items-center gap-2"><ArrowDownAZ className="h-4 w-4"/>Alfabético</div></SelectItem>
                      <SelectItem value="saldo-favor"><div className="flex items-center gap-2"><Gift className="h-4 w-4"/>Con Saldo a Favor</div></SelectItem>
                  </SelectContent></Select></div>
                  <div className="space-y-1"><Button onClick={handleResetFilters} variant="outline" className="w-full"><RefreshCw className="mr-2 h-4 w-4"/>Restablecer</Button></div>
              </CardContent>
            </Card>

            <Card className="shadow-lg rounded-2xl"><CardHeader><CardTitle>Recibos de Condominio</CardTitle><CardDescription>Historial de recibos para {selectedCondominio?.nombre || 'el condominio seleccionado'}.</CardDescription></CardHeader>
              <CardContent>{isLoadingRecibos || isLoadingCondominio ? ( <div className="flex justify-center items-center py-10"><Loader2 className="h-8 w-8 animate-spin text-primary" /><p className="ml-3 text-muted-foreground">Cargando recibos...</p></div>) : filteredAndSortedRecibos.length === 0 ? (<p className="text-center text-muted-foreground py-10">No hay recibos que coincidan con los filtros.</p>) : (
                <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Departamento</TableHead><TableHead>Vencimiento</TableHead><TableHead className="text-right">Monto Seleccionado</TableHead><TableHead className="text-right">Deuda / Saldo Neto</TableHead><TableHead className="text-center">Estado</TableHead><TableHead className="text-center">Acciones</TableHead></TableRow></TableHeader>
                    <TableBody>{filteredAndSortedRecibos.map((group) => {
                        const deptoSelections = selectedReceipts.get(group.deptoInfo.id) || new Set();
                        
                        const totalSeleccionado = group.receipts.reduce((sum, recibo) => {
                          if (deptoSelections.has(recibo.id)) { const valor = recibo.montoTotal + (recibo.morasAcumuladas || 0); return recibo.esFavor ? sum - valor : sum + valor; } return sum;
                        }, 0);

                        const latestReceipt = group.receipts[0]; const latestDueDate = latestReceipt?.fechaVencimiento ? format(latestReceipt.fechaVencimiento.toDate(), 'dd/MM/yyyy') : 'N/A';
                        let estadoGeneral: ReceiptInfo['estado'] = 'Al día';
                        if (group.receipts.some(r => r.estado === 'Corte')) estadoGeneral = 'Corte'; else if (group.receipts.some(r => r.estado === 'Moroso')) estadoGeneral = 'Moroso'; else if (group.receipts.some(r => r.estado === 'Vencido')) estadoGeneral = 'Vencido'; else if (group.receipts.some(r => r.estado === 'Pendiente')) estadoGeneral = 'Pendiente'; else if (group.receipts.every(r => r.estado === 'Pagado' || r.estado === 'Al día' || r.estado === 'Refinanciado')) estadoGeneral = 'Al día';
                        if (group.deudaTotalNeta < 0) estadoGeneral = 'aFavor';

                        const isExpanded = expandedRows.has(group.deptoInfo.id); const hasOlderReceipts = group.receipts.length > 0;
                        const puedePagar = totalSeleccionado > 0.009;
                        const puedeFraccionarTotal = puedeFraccionar && totalSeleccionado > 0.009;

                        return (<React.Fragment key={group.deptoInfo.id}>
                            <TableRow className={estadoGeneral === 'Corte' ? 'bg-red-800/20 hover:bg-red-800/30 text-white' : estadoGeneral === 'Moroso' ? 'bg-red-600/15 hover:bg-red-600/25' : estadoGeneral === 'Vencido' ? 'bg-destructive/10 hover:bg-destructive/15' : ''}>
                              <TableCell className="font-medium"><div className="flex items-center gap-1">{hasOlderReceipts && (<Button variant="ghost" size="icon" className="h-6 w-6 rounded-full" onClick={() => toggleRowExpansion(group.deptoInfo.id)}>{isExpanded ? <ChevronDown className="h-4 w-4"/> : <ChevronRight className="h-4 w-4"/>}<span className="sr-only">Expandir</span></Button>)}<span className={cn(!hasOlderReceipts && "pl-7")}>{group.deptoInfo.nombreCompleto}</span></div></TableCell>
                              <TableCell>{latestDueDate}</TableCell><TableCell className="text-right font-semibold">S/. {totalSeleccionado.toFixed(2)}</TableCell><TableCell className={cn("text-right font-bold", group.deudaTotalNeta > 0 ? "text-destructive" : "text-green-600")}>{`S/. ${group.deudaTotalNeta.toFixed(2)}`}</TableCell>
                              <TableCell className="text-center"><Badge variant={estadoGeneral === 'Pagado' || estadoGeneral === 'Al día' ? 'default' : estadoGeneral === 'aFavor' ? 'secondary' : 'destructive'} className={cn((estadoGeneral === 'Pagado' || estadoGeneral === 'Al día') && 'bg-green-600', (estadoGeneral === 'aFavor') && 'bg-teal-500', (estadoGeneral === 'Moroso') && 'bg-orange-600', (estadoGeneral === 'Corte') && 'bg-red-800')}>{estadoGeneral}</Badge></TableCell>
                              <TableCell className="text-center"><div className="flex gap-1 justify-center">{puedeFraccionarTotal && (<Button size="sm" variant="secondary" className="h-8 text-xs" onClick={() => handleOpenFraccionamientoDialog(group.deptoInfo, totalSeleccionado, Array.from(deptoSelections))}><GitCommit className="mr-1 h-3 w-3" /> Fraccionar</Button>)}<Button size="sm" className="h-8 text-xs" disabled={!puedePagar} onClick={() => handleOpenPagoDialog(group.deptoInfo, group.receipts.filter(r => deptoSelections.has(r.id) && !r.esFavor), group.receipts.filter(r => r.esFavor), totalSeleccionado)}><CreditCard className="mr-1 h-3 w-3" /> Pagar</Button></div></TableCell>
                            </TableRow>
                            {isExpanded && (<TableRow className="bg-muted/30 hover:bg-muted/40"><TableCell colSpan={6} className="p-0"><div className="p-3"><h4 className="font-semibold text-xs mb-2 text-foreground">Historial de Recibos:</h4><div className="overflow-y-auto max-h-80 rounded-lg border"><Table><TableHeader><TableRow>
                                <TableHead className="h-8 w-12"><Checkbox checked={group.receipts.filter(r => r.estado !== 'Pagado' && r.estado !== 'Al día' && r.estado !== 'Refinanciado' && !r.esFavor).length > 0 && group.receipts.filter(r => r.estado !== 'Pagado' && r.estado !== 'Al día' && r.estado !== 'Refinanciado' && !r.esFavor).every(r => deptoSelections.has(r.id))} onCheckedChange={() => handleSelectAllPending(group.deptoInfo.id, group.receipts)} aria-label="Seleccionar todos los pendientes"/></TableHead>
                                <TableHead className="h-8 text-xs">Periodo</TableHead><TableHead className="h-8 text-xs">Vencimiento</TableHead><TableHead className="h-8 text-xs text-right">Monto (S/.)</TableHead><TableHead className="h-8 text-xs text-right">Moras (S/.)</TableHead><TableHead className="h-8 text-xs text-center">Estado</TableHead>
                            </TableRow></TableHeader><TableBody>{group.receipts.map(recibo => {
                                const isSelectable = recibo.estado !== 'Pagado' && recibo.estado !== 'Al día' && recibo.estado !== 'Refinanciado' && !recibo.esFavor;
                                return (<TableRow key={recibo.id} className={cn(recibo.estado === 'Refinanciado' && 'bg-gray-200/50 dark:bg-gray-700/50', recibo.esFavor && 'bg-green-100/50 dark:bg-green-900/40')}>
                                    <TableCell className="py-1"><Checkbox checked={deptoSelections.has(recibo.id)} onCheckedChange={() => handleSelectionChange(group.deptoInfo.id, recibo.id)} disabled={!isSelectable}/></TableCell>
                                    <TableCell className="py-1 text-xs capitalize">{recibo.periodo}</TableCell><TableCell className="py-1 text-xs">{format(recibo.fechaVencimiento.toDate(), 'dd/MM/yyyy')}</TableCell>
                                    <TableCell className={cn("py-1 text-xs text-right font-medium", recibo.esFavor ? "text-green-600" : "text-destructive")}>
                                      {recibo.esFavor ? `-S/. ${recibo.montoTotal.toFixed(2)}` : `S/. ${recibo.montoTotal.toFixed(2)}`}
                                    </TableCell>
                                    <TableCell className="py-1 text-xs text-right font-medium text-destructive">{recibo.morasAcumuladas?.toFixed(2) || '0.00'}</TableCell>
                                    <TableCell className="py-1 text-xs text-center"><Badge variant={recibo.estado === 'Pagado' || recibo.estado === 'Al día' ? 'default' : recibo.estado === 'aFavor' ? 'secondary' : 'destructive'} className={cn('text-[10px] px-1.5 py-0', (recibo.estado === 'Pagado' || recibo.estado === 'Al día') && 'bg-green-600', (recibo.estado === 'aFavor') && 'bg-teal-500', (recibo.estado === 'Moroso') && 'bg-orange-600', (recibo.estado === 'Corte') && 'bg-red-800', recibo.estado === 'Refinanciado' && 'bg-gray-500 text-white')}>{recibo.estado}</Badge></TableCell>
                                </TableRow>);
                            })}</TableBody></Table></div></div></TableCell></TableRow>)}
                        </React.Fragment>)})}
                    </TableBody>
                </Table></div>)}
              </CardContent></Card>
          </>)}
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
    </ProtectedRouteClient>
  );
}
      
    

    


