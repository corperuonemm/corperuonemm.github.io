"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { Receipt, AlertTriangle, Building, Loader2, CalendarDays, Eye, CheckCircle, ChevronRight, ChevronDown, Scissors, CreditCard } from "lucide-react";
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
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery, Timestamp, doc, getDoc, collectionGroup, where, orderBy, writeBatch } from 'firebase/firestore';
import { format, isPast, parseISO, endOfMonth, addMonths, addDays, differenceInDays, startOfDay } from 'date-fns';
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


// --- Interfaces de Datos ---

interface ReceiptInfo {
  id: string;
  periodo: string;
  fechaVencimiento: Timestamp;
  fechaInicioMorosidad?: Timestamp; 
  fechaCorte?: Timestamp;
  montoTotal: number;
  estado: 'Pendiente' | 'Pagado' | 'Vencido' | 'Moroso' | 'Corte' | 'Al día';
  morasAcumuladas?: number;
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
}

interface BillingConfig {
  diaEmision?: number;
  diaVencimiento?: number;
  diaInicioMorosidad?: number;
  plazoCorteServicio?: number;
  montoMoraDiaria?: number;
}

const pagoSchema = z.object({
  montoPagado: z.coerce.number().positive("El monto debe ser mayor a cero."),
  metodoPago: z.enum(["efectivo", "banco"], { required_error: "Selecciona un método de pago." }),
  numeroOperacion: z.string().optional(),
}).refine(data => {
  if (data.metodoPago === 'banco' && (!data.numeroOperacion || data.numeroOperacion.trim() === '')) {
    return false;
  }
  return true;
}, {
  message: "El número de operación es obligatorio para pagos por banco.",
  path: ["numeroOperacion"],
});

type PagoFormValues = z.infer<typeof pagoSchema>;


export default function MisRecibosPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();

  const [groupedRecibos, setGroupedRecibos] = useState<GroupedReceipt[]>([]);
  const [isLoadingRecibos, setIsLoadingRecibos] = useState(true);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [selectedReceipts, setSelectedReceipts] = useState<Map<string, Set<string>>>(new Map());

  const [billingConfig, setBillingConfig] = useState<BillingConfig | null>(null);
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);
  
  const [isPagoDialogOpen, setIsPagoDialogOpen] = useState(false);
  const [pagoInfo, setPagoInfo] = useState<{ 
    etapaId: string; 
    torreId: string;
    deptoId: string;
    deptoCompositeId: string;
    totalSeleccionado: number; 
    recibosIds: string[] 
  } | null>(null);
  const [isProcessingPago, setIsProcessingPago] = useState(false);

  const pagoForm = useForm<PagoFormValues>({
    resolver: zodResolver(pagoSchema),
    defaultValues: {
      montoPagado: 0,
      metodoPago: undefined,
      numeroOperacion: ""
    }
  });


  useEffect(() => {
    if (!selectedCondominio?.id) {
      setBillingConfig(null);
      setIsLoadingConfig(false);
      return;
    }
    const fetchConfig = async () => {
      setIsLoadingConfig(true);
      const configDocRef = doc(db, `condominios/${selectedCondominio.id}/configuracion/facturacion`);
      try {
        const docSnap = await getDoc(configDocRef);
        if (docSnap.exists()) {
          setBillingConfig(docSnap.data() as BillingConfig);
        } else {
          setBillingConfig(null);
        }
      } catch (error) {
        console.error("Error fetching billing config:", error);
        setBillingConfig(null);
      } finally {
        setIsLoadingConfig(false);
      }
    };
    fetchConfig();
  }, [selectedCondominio]);


  const cycleDates = useMemo(() => {
    if (!billingConfig) {
      return { vencimiento: "No configurado", morosidad: "No configurado", corte: "No configurado" };
    }
    const { diaVencimiento, diaInicioMorosidad, plazoCorteServicio, diaEmision } = billingConfig;

    if (!diaVencimiento || !diaInicioMorosidad || plazoCorteServicio === undefined || !diaEmision) {
      return { vencimiento: "No configurado", morosidad: "No configurado", corte: "No configurado" };
    }

    const today = new Date();
    const referenceDate = today.getDate() < diaEmision ? addMonths(today, -1) : today;
    const currentYear = referenceDate.getFullYear();
    const currentMonth = referenceDate.getMonth();

    const calculateSafeDate = (year: number, month: number, day: number): Date => {
      let dt = new Date(year, month, day);
      if (dt.getMonth() !== month) {
        dt = endOfMonth(new Date(year, month, 1));
      }
      return dt;
    };

    const vencimientoDate = calculateSafeDate(currentYear, currentMonth, diaVencimiento);

    let morosidadMonth = currentMonth;
    let morosidadYear = currentYear;
    if (diaInicioMorosidad <= diaVencimiento) {
        const nextMorosidadMonthDate = addMonths(new Date(currentYear, currentMonth, 1), 1);
        morosidadMonth = nextMorosidadMonthDate.getMonth();
        morosidadYear = nextMorosidadMonthDate.getFullYear();
    }
    const morosidadDate = calculateSafeDate(morosidadYear, morosidadMonth, diaInicioMorosidad);
    
    const corteDate = addDays(vencimientoDate, plazoCorteServicio);

    const formatDateFns = (date?: Date) => date ? format(date, "PPP", { locale: es }) : "N/A";

    return {
      vencimiento: formatDateFns(vencimientoDate),
      morosidad: formatDateFns(morosidadDate),
      corte: formatDateFns(corteDate),
    };
  }, [billingConfig]);

  const toggleRowExpansion = (deptoId: string) => {
    setExpandedRows(prev => {
      const newSet = new Set(prev);
      if (newSet.has(deptoId)) {
        newSet.delete(deptoId);
      } else {
        newSet.add(deptoId);
      }
      return newSet;
    });
  };

  const handleSelectionChange = (deptoId: string, reciboId: string) => {
    setSelectedReceipts(prev => {
      const newMap = new Map(prev);
      const selections = new Set(newMap.get(deptoId) || []);
      if (selections.has(reciboId)) {
        selections.delete(reciboId);
      } else {
        selections.add(reciboId);
      }
      newMap.set(deptoId, selections);
      return newMap;
    });
  };

  const handleSelectAllPending = (deptoId: string, receipts: ReceiptInfo[]) => {
    const pendingReceiptIds = receipts
      .filter(r => r.estado !== 'Pagado' && r.estado !== 'Al día')
      .map(r => r.id);
    
    setSelectedReceipts(prev => {
      const newMap = new Map(prev);
      const currentSelections = newMap.get(deptoId) || new Set();
      const allPendingSelected = pendingReceiptIds.every(id => currentSelections.has(id));

      const newSelections = new Set(currentSelections);
      if (allPendingSelected) {
        pendingReceiptIds.forEach(id => newSelections.delete(id));
      } else {
        pendingReceiptIds.forEach(id => newSelections.add(id));
      }
      newMap.set(deptoId, newSelections);
      return newMap;
    });
  };

  const fetchReceipts = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setGroupedRecibos([]); setIsLoadingRecibos(false); return;
    }
    setIsLoadingRecibos(true);
    
    try {
      const recibosQuery = firestoreQuery(
        collectionGroup(db, 'recibos_historicos'),
        where('condominioIdAplicable', '==', selectedCondominio.id),
        orderBy('fechaVencimiento', 'desc')
      );
      const recibosSnapshot = await getDocs(recibosQuery);
      const receiptsByDepto: { [key: string]: GroupedReceipt } = {};
      const today = startOfDay(new Date());

      for (const reciboDoc of recibosSnapshot.docs) {
        const reciboData = reciboDoc.data();
        const deptoInfoFromSnapshot = reciboData.deptoInfoSnapshot;
        if (!deptoInfoFromSnapshot) continue;
        
        const deptoCompositeId = `${deptoInfoFromSnapshot.etapaId}-${deptoInfoFromSnapshot.torreId}-${deptoInfoFromSnapshot.id}`;
        
        const montoTotal = Number(reciboData.montoTotal || 0);
        let estado: ReceiptInfo['estado'];
        const isPaid = reciboData.estado === 'Pagado';
        
        if (montoTotal < 0.01 && !isPaid) {
          estado = 'Al día';
        } else if (isPaid) {
          estado = 'Pagado';
        } else {
          const fechaCorte = reciboData.fechaCorte?.toDate();
          const fechaMorosidad = reciboData.fechaInicioMorosidad?.toDate();
          const fechaVencimiento = reciboData.fechaVencimiento?.toDate();

          if (fechaCorte && today >= startOfDay(fechaCorte)) {
            estado = 'Corte';
          } else if (fechaMorosidad && today >= startOfDay(fechaMorosidad)) {
            estado = 'Moroso';
          } else if (fechaVencimiento && today > startOfDay(fechaVencimiento)) {
            estado = 'Vencido';
          } else {
            estado = 'Pendiente';
          }
        }
        
        let morasAcumuladas = 0;
        if ((estado === 'Vencido' || estado === 'Moroso' || estado === 'Corte') && billingConfig?.montoMoraDiaria && billingConfig.montoMoraDiaria > 0 && reciboData.fechaInicioMorosidad) {
            const fechaInicioMoraDate = reciboData.fechaInicioMorosidad.toDate();
            const startOfMoraDate = startOfDay(fechaInicioMoraDate);
            if (today >= startOfMoraDate) {
                const daysPastDue = differenceInDays(today, startOfMoraDate);
                morasAcumuladas = (daysPastDue + 1) * billingConfig.montoMoraDiaria;
            }
        }
        
        const currentReceiptInfo: ReceiptInfo = {
          id: reciboDoc.id,
          periodo: reciboData.periodo || (reciboData.fechaEmision ? format(reciboData.fechaEmision.toDate(), "MMMM yyyy", { locale: es }) : 'N/A'),
          fechaVencimiento: reciboData.fechaVencimiento,
          fechaInicioMorosidad: reciboData.fechaInicioMorosidad,
          fechaCorte: reciboData.fechaCorte,
          montoTotal: montoTotal,
          estado: estado,
          morasAcumuladas: morasAcumuladas,
        };
        
        if (!receiptsByDepto[deptoCompositeId]) {
          receiptsByDepto[deptoCompositeId] = {
            deptoInfo: {
              id: deptoCompositeId,
              etapaId: deptoInfoFromSnapshot.etapaId,
              torreId: deptoInfoFromSnapshot.torreId,
              deptoId: deptoInfoFromSnapshot.id,
              nombreCompleto: `${deptoInfoFromSnapshot.etapaNombre || 'S/E'} - ${deptoInfoFromSnapshot.torreNombre || 'S/T'} - ${deptoInfoFromSnapshot.numeroDepto || 'S/D'} (${deptoInfoFromSnapshot.nombreCliente || 'S/N'})`,
              etapaNombre: deptoInfoFromSnapshot.etapaNombre || '',
              torreNombre: deptoInfoFromSnapshot.torreNombre || '',
              numeroDepto: deptoInfoFromSnapshot.numeroDepto || '',
            },
            receipts: []
          };
        }
        receiptsByDepto[deptoCompositeId].receipts.push(currentReceiptInfo);
      }
      
      const groupedAndSortedReceipts = Object.values(receiptsByDepto).sort((a, b) => {
        const etapaComp = a.deptoInfo.etapaNombre.localeCompare(b.deptoInfo.etapaNombre);
        if (etapaComp !== 0) return etapaComp;
        const torreComp = a.deptoInfo.torreNombre.localeCompare(b.deptoInfo.torreNombre);
        if (torreComp !== 0) return torreComp;
        return a.deptoInfo.numeroDepto.localeCompare(b.deptoInfo.numeroDepto, undefined, { numeric: true, sensitivity: 'base' });
      });

      setGroupedRecibos(groupedAndSortedReceipts);
    } catch (error) {
      console.error("Error fetching receipts:", error);
      toast({ title: "Error al Cargar Recibos", description: "Ocurrió un error al obtener los recibos.", variant: "destructive" });
    } finally {
      setIsLoadingRecibos(false);
    }
  }, [selectedCondominio, toast, billingConfig]);

  useEffect(() => {
    if (!isLoadingCondominio) fetchReceipts();
  }, [isLoadingCondominio, selectedCondominio, fetchReceipts]);

  const handleOpenPagoDialog = (deptoInfo: DeptoInfo, totalAPagar: number, recibosIds: string[]) => {
    setPagoInfo({ 
      etapaId: deptoInfo.etapaId,
      torreId: deptoInfo.torreId,
      deptoId: deptoInfo.deptoId,
      deptoCompositeId: deptoInfo.id,
      totalSeleccionado: totalAPagar, 
      recibosIds 
    });
    pagoForm.reset({
      montoPagado: parseFloat(totalAPagar.toFixed(2)),
      metodoPago: undefined,
      numeroOperacion: "",
    });
    setIsPagoDialogOpen(true);
  };
  
  const handleConfirmarPago = async (values: PagoFormValues) => {
    if (!pagoInfo || !selectedCondominio?.id) {
      toast({ title: "Error", description: "No hay información de pago o condominio.", variant: "destructive" });
      return;
    }
    setIsProcessingPago(true);

    const { etapaId, torreId, deptoId } = pagoInfo;
    let montoAbonado = values.montoPagado;

    const batch = writeBatch(db);
    const fullDeptoData = groupedRecibos.find(g => g.deptoInfo.id === pagoInfo.deptoCompositeId);

    if (!fullDeptoData) {
      toast({ title: "Error", description: "Datos del departamento no encontrados.", variant: "destructive" });
      setIsProcessingPago(false);
      return;
    }

    const recibosSeleccionadosOrdenados = [...fullDeptoData.receipts]
      .filter(r => pagoInfo.recibosIds.includes(r.id))
      .sort((a, b) => a.fechaVencimiento.toMillis() - b.fechaVencimiento.toMillis());

    const updatesForUI = new Map<string, Partial<ReceiptInfo>>();

    try {
      for (const recibo of recibosSeleccionadosOrdenados) {
        if (montoAbonado < 0.01) break;

        const docRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos/${recibo.id}`);
        
        const moraOriginal = recibo.morasAcumuladas || 0;
        const capitalOriginal = recibo.montoTotal || 0;

        const pagoParaMora = Math.min(montoAbonado, moraOriginal);
        const moraRestante = moraOriginal - pagoParaMora;
        
        const montoRestanteDelAbono = montoAbonado - pagoParaMora;
        
        const pagoParaCapital = Math.min(montoRestanteDelAbono, capitalOriginal);
        const capitalRestante = capitalOriginal - pagoParaCapital;

        montoAbonado = montoRestanteDelAbono - pagoParaCapital;

        const isTotalmentePagado = capitalRestante < 0.01 && moraRestante < 0.01;
        
        const updateData: any = {
          montoTotal: capitalRestante,
          morasAcumuladas: moraRestante,
        };

        if (isTotalmentePagado) {
          updateData.estado = "Pagado";
          updateData.fechaPago = Timestamp.now();
          updateData.montoPagado = (capitalOriginal - capitalRestante) + (moraOriginal - moraRestante);
          updateData.moraPagada = pagoParaMora;
        }

        batch.update(docRef, updateData);

        updatesForUI.set(recibo.id, {
          montoTotal: capitalRestante,
          morasAcumuladas: moraRestante,
          estado: isTotalmentePagado ? "Pagado" : recibo.estado,
        });
      }

      await batch.commit();
      
      toast({
          title: "Pago Registrado",
          description: `Se aplicó un pago de S/. ${values.montoPagado.toFixed(2)}.`,
      });

      // Update local state to reflect changes instantly
      setGroupedRecibos(prevGrouped => 
          prevGrouped.map(group => {
              if (group.deptoInfo.id === pagoInfo.deptoCompositeId) {
                  const newReceipts = group.receipts.map(recibo => {
                      if (updatesForUI.has(recibo.id)) {
                          return { ...recibo, ...updatesForUI.get(recibo.id) };
                      }
                      return recibo;
                  });
                  return { ...group, receipts: newReceipts };
              }
              return group;
          })
      );
      
      setSelectedReceipts(prevSelected => {
          const newMap = new Map(prevSelected);
          newMap.delete(pagoInfo.deptoCompositeId);
          return newMap;
      });

      setIsPagoDialogOpen(false);
      pagoForm.reset();
      
    } catch (error: any) {
      console.error("Error processing payment:", error);
      toast({
          title: "Error al Procesar el Pago",
          description: error.message || "No se pudo actualizar el estado de los recibos.",
          variant: "destructive"
      });
    } finally {
      setIsProcessingPago(false);
    }
  };


  return (
    <ProtectedRouteClient>
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-2xl shadow-md">
          <div className="flex items-center gap-3"><Receipt className="h-7 w-7 text-primary" /><h1 className="text-2xl font-bold text-foreground">Mis Recibos Pendientes y Pagados</h1></div>
        </div>

        {!selectedCondominio && !isLoadingCondominio ? (
          <Card className="shadow-lg rounded-2xl"><CardContent className="pt-6"><div className="flex flex-col items-center text-center gap-4 py-8"><AlertTriangle className="h-12 w-12 text-amber-500" /><p className="text-lg font-semibold">No has seleccionado un condominio</p><p className="text-muted-foreground px-4 sm:px-8">Para ver los recibos, primero selecciona un condominio.</p></div></CardContent></Card>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Vencimiento del Mes</CardTitle>
                  <CalendarDays className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{isLoadingConfig ? <Loader2 className="h-6 w-6 animate-spin"/> : cycleDates.vencimiento}</div>
                  <p className="text-xs text-muted-foreground">Fecha límite de pago sin recargos.</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Inicio de Morosidad</CardTitle>
                  <AlertTriangle className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{isLoadingConfig ? <Loader2 className="h-6 w-6 animate-spin"/> : cycleDates.morosidad}</div>
                  <p className="text-xs text-muted-foreground">Fecha a partir de la cual se aplica mora.</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Plazo de Corte</CardTitle>
                  <Scissors className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{isLoadingConfig ? <Loader2 className="h-6 w-6 animate-spin"/> : cycleDates.corte}</div>
                  <p className="text-xs text-muted-foreground">Fecha estimada para corte de servicios.</p>
                </CardContent>
              </Card>
            </div>
          
            <Card className="shadow-lg rounded-2xl">
              <CardHeader><CardTitle>Recibos de Condominio</CardTitle><CardDescription>Historial de recibos para {selectedCondominio?.nombre || 'el condominio seleccionado'}.</CardDescription></CardHeader>
              <CardContent>
                {isLoadingRecibos || isLoadingCondominio ? (
                  <div className="flex justify-center items-center py-10"><Loader2 className="h-8 w-8 animate-spin text-primary" /><p className="ml-3 text-muted-foreground">Cargando recibos...</p></div>
                ) : groupedRecibos.length === 0 ? (
                  <p className="text-center text-muted-foreground py-10">No hay recibos registrados.</p>
                ) : (
                  <div className="overflow-x-auto"><Table>
                    <TableHeader><TableRow><TableHead>Departamento</TableHead><TableHead>Vencimiento</TableHead><TableHead className="text-right">Monto Seleccionado a Pagar</TableHead><TableHead className="text-right">Deuda acumulada</TableHead><TableHead className="text-center">Estado General</TableHead><TableHead className="text-center">Acciones</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {groupedRecibos.map((group) => {
                        const deptoSelections = selectedReceipts.get(group.deptoInfo.id) || new Set();
                        const totalSeleccionado = group.receipts.reduce((sum, recibo) => deptoSelections.has(recibo.id) ? sum + recibo.montoTotal + (recibo.morasAcumuladas || 0) : sum, 0);
                        
                        const deudaAcumulada = group.receipts.reduce((sum, recibo) => {
                          if (recibo.estado !== 'Pagado' && recibo.estado !== 'Al día') {
                            return sum + recibo.montoTotal + (recibo.morasAcumuladas || 0);
                          }
                          return sum;
                        }, 0);

                        const latestReceipt = group.receipts[0];
                        const latestDueDate = latestReceipt?.fechaVencimiento ? format(latestReceipt.fechaVencimiento.toDate(), 'dd/MM/yyyy') : 'N/A';

                        let estadoGeneral: ReceiptInfo['estado'] = 'Al día';
                        if (group.receipts.some(r => r.estado === 'Corte')) estadoGeneral = 'Corte';
                        else if (group.receipts.some(r => r.estado === 'Moroso')) estadoGeneral = 'Moroso';
                        else if (group.receipts.some(r => r.estado === 'Vencido')) estadoGeneral = 'Vencido';
                        else if (group.receipts.some(r => r.estado === 'Pendiente')) estadoGeneral = 'Pendiente';
                        else if (group.receipts.every(r => r.estado === 'Pagado' || r.estado === 'Al día')) estadoGeneral = 'Al día';


                        const isExpanded = expandedRows.has(group.deptoInfo.id);
                        const hasOlderReceipts = group.receipts.length > 0;

                        return (
                          <React.Fragment key={group.deptoInfo.id}>
                            <TableRow className={estadoGeneral === 'Corte' ? 'bg-red-800/20 hover:bg-red-800/30 text-white' : estadoGeneral === 'Moroso' ? 'bg-red-600/15 hover:bg-red-600/25' : estadoGeneral === 'Vencido' ? 'bg-destructive/10 hover:bg-destructive/15' : ''}>
                              <TableCell className="font-medium">
                                <div className="flex items-center gap-1">
                                  {hasOlderReceipts && (
                                    <Button variant="ghost" size="icon" className="h-6 w-6 rounded-full" onClick={() => toggleRowExpansion(group.deptoInfo.id)}>
                                      {isExpanded ? <ChevronDown className="h-4 w-4"/> : <ChevronRight className="h-4 w-4"/>}
                                      <span className="sr-only">Expandir</span>
                                    </Button>
                                  )}
                                  <span className={cn(!hasOlderReceipts && "pl-7")}>{group.deptoInfo.nombreCompleto}</span>
                                </div>
                              </TableCell>
                              <TableCell>{latestDueDate}</TableCell>
                              <TableCell className="text-right font-semibold">S/. {totalSeleccionado.toFixed(2)}</TableCell>
                              <TableCell className={cn("text-right font-bold", deudaAcumulada > 0 ? "text-destructive" : "text-green-600")}>{`S/. ${deudaAcumulada.toFixed(2)}`}</TableCell>
                              <TableCell className="text-center">
                                <Badge variant={estadoGeneral === 'Pagado' || estadoGeneral === 'Al día' ? 'default' : estadoGeneral === 'Corte' ? 'destructive' : estadoGeneral === 'Moroso' ? 'destructive' : estadoGeneral === 'Vencido' ? 'destructive' : 'secondary'} className={cn((estadoGeneral === 'Pagado' || estadoGeneral === 'Al día') ? 'bg-green-600' : '', (estadoGeneral === 'Moroso') && 'bg-orange-600', (estadoGeneral === 'Corte') && 'bg-red-800')}>
                                  {estadoGeneral}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-center">
                                <Button size="sm" className="h-8 text-xs" disabled={totalSeleccionado <= 0} onClick={() => handleOpenPagoDialog(group.deptoInfo, totalSeleccionado, Array.from(deptoSelections))}>
                                  <CreditCard className="mr-2 h-3 w-3" /> Pagar
                                </Button>
                              </TableCell>
                            </TableRow>
                            {isExpanded && (
                              <TableRow className="bg-muted/30 hover:bg-muted/40"><TableCell colSpan={6} className="p-0"><div className="p-3">
                                <h4 className="font-semibold text-xs mb-2 text-foreground">Historial de Recibos:</h4>
                                <div className="overflow-y-auto max-h-80 rounded-lg border">
                                <Table>
                                  <TableHeader>
                                    <TableRow>
                                      <TableHead className="h-8 w-12"><Checkbox
                                          checked={group.receipts.filter(r => r.estado !== 'Pagado' && r.estado !== 'Al día').length > 0 && group.receipts.filter(r => r.estado !== 'Pagado' && r.estado !== 'Al día').every(r => deptoSelections.has(r.id))}
                                          onCheckedChange={() => handleSelectAllPending(group.deptoInfo.id, group.receipts)}
                                          aria-label="Seleccionar todos los pendientes"
                                      /></TableHead>
                                      <TableHead className="h-8 text-xs">Periodo</TableHead>
                                      <TableHead className="h-8 text-xs">Vencimiento</TableHead>
                                      <TableHead className="h-8 text-xs text-right">Monto (S/.)</TableHead>
                                      <TableHead className="h-8 text-xs text-right">Moras (S/.)</TableHead>
                                      <TableHead className="h-8 text-xs text-center">Estado</TableHead>
                                    </TableRow>
                                  </TableHeader>
                                  <TableBody>
                                    {group.receipts.map(recibo => {
                                        const isPendiente = recibo.estado !== 'Pagado' && recibo.estado !== 'Al día';
                                        return (
                                            <TableRow key={recibo.id}>
                                                <TableCell className="py-1"><Checkbox
                                                    checked={deptoSelections.has(recibo.id)}
                                                    onCheckedChange={() => handleSelectionChange(group.deptoInfo.id, recibo.id)}
                                                    disabled={!isPendiente}
                                                /></TableCell>
                                                <TableCell className="py-1 text-xs capitalize">{recibo.periodo}</TableCell>
                                                <TableCell className="py-1 text-xs">{format(recibo.fechaVencimiento.toDate(), 'dd/MM/yyyy')}</TableCell>
                                                <TableCell className="py-1 text-xs text-right font-medium">{recibo.montoTotal.toFixed(2)}</TableCell>
                                                <TableCell className="py-1 text-xs text-right font-medium text-destructive">{recibo.morasAcumuladas?.toFixed(2) || '0.00'}</TableCell>
                                                <TableCell className="py-1 text-xs text-center">
                                                    <Badge variant={recibo.estado === 'Pagado' || recibo.estado === 'Al día' ? 'default' : recibo.estado === 'Corte' ? 'destructive' : recibo.estado === 'Moroso' ? 'destructive' : recibo.estado === 'Vencido' ? 'destructive' : 'secondary'} className={cn('text-[10px] px-1.5 py-0', (recibo.estado === 'Pagado' || recibo.estado === 'Al día') && 'bg-green-600', (recibo.estado === 'Moroso') && 'bg-orange-600', (recibo.estado === 'Corte') && 'bg-red-800')}>
                                                        {recibo.estado}
                                                    </Badge>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                  </TableBody>
                                </Table>
                                </div>
                              </div></TableCell></TableRow>
                            )}
                          </React.Fragment>
                        )
                      })}
                    </TableBody>
                  </Table></div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <Dialog open={isPagoDialogOpen} onOpenChange={setIsPagoDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar Pago</DialogTitle>
            <DialogDescription>
              Ingresa los detalles del pago para {pagoInfo?.deptoId}. Total seleccionado: <strong>S/. {pagoInfo?.totalSeleccionado.toFixed(2)}</strong>
            </DialogDescription>
          </DialogHeader>
          <Form {...pagoForm}>
            <form onSubmit={pagoForm.handleSubmit(handleConfirmarPago)} className="space-y-4 pt-4">
              <FormField
                control={pagoForm.control}
                name="montoPagado"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Monto a Pagar (S/.)</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" placeholder="0.00" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={pagoForm.control}
                name="metodoPago"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Método de Pago</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar método" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="efectivo">Efectivo</SelectItem>
                        <SelectItem value="banco">Banco (Transferencia/Depósito)</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {pagoForm.watch("metodoPago") === 'banco' && (
                <FormField
                  control={pagoForm.control}
                  name="numeroOperacion"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Número de Operación</FormLabel>
                      <FormControl>
                        <Input placeholder="Ej: 123456789" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
              <DialogFooter className="pt-4">
                <Button type="button" variant="outline" onClick={() => setIsPagoDialogOpen(false)} disabled={isProcessingPago}>Cancelar</Button>
                <Button type="submit" disabled={isProcessingPago}>
                  {isProcessingPago && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Confirmar Pago
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </ProtectedRouteClient>
  );
}
