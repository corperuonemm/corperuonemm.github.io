"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { Receipt, AlertTriangle, Building, Loader2, CalendarDays, Eye, CheckCircle, ChevronRight, ChevronDown } from "lucide-react";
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
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery, Timestamp, doc, getDoc, collectionGroup, where, orderBy } from 'firebase/firestore';
import { format, isPast, addMonths, setDate, endOfMonth, addDays, getDate as dfnsGetDate } from 'date-fns';
import { es } from 'date-fns/locale';
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { cn } from '@/lib/utils';

// --- Interfaces de Datos ---

interface ReceiptInfo {
  id: string; 
  periodo: string;
  fechaVencimiento: Timestamp;
  montoTotal: number;
  estado: 'Pendiente' | 'Pagado' | 'Vencido' | 'Al día';
}

interface DeptoInfo {
  id: string; // Composite ID: etapaId-torreId-deptoId
  nombreCompleto: string;
  etapaNombre: string;
  torreNombre: string;
  numeroDepto: string;
}

// Interfaz para la data agrupada
interface GroupedReceipt {
  deptoInfo: DeptoInfo;
  receipts: ReceiptInfo[]; // Ordenado del más reciente al más antiguo
}


interface BillingConfig {
  diaEmision?: number;
  diaVencimiento?: number;
  diaInicioMorosidad?: number;
  plazoCorteServicio?: number;
}

interface NextCycleDates {
  vencimiento?: string;
  morosidad?: string;
  corte?: string;
}

export default function MisRecibosPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();

  const [groupedRecibos, setGroupedRecibos] = useState<GroupedReceipt[]>([]);
  const [isLoadingRecibos, setIsLoadingRecibos] = useState(true);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  const [billingConfig, setBillingConfig] = useState<BillingConfig | null>(null);
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);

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

  const fetchReceipts = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setGroupedRecibos([]);
      setIsLoadingRecibos(false);
      return;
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

      recibosSnapshot.forEach(reciboDoc => {
        const reciboData = reciboDoc.data();
        const deptoInfoFromSnapshot = reciboData.deptoInfoSnapshot;

        if (!deptoInfoFromSnapshot) {
          console.warn(`Receipt document ${reciboDoc.id} is missing deptoInfoSnapshot.`);
          return;
        }

        const deptoCompositeId = `${deptoInfoFromSnapshot.etapaId}-${deptoInfoFromSnapshot.torreId}-${deptoInfoFromSnapshot.id}`;
        
        const montoTotal = Number(reciboData.montoTotal || 0);
        let estado: 'Pendiente' | 'Pagado' | 'Vencido' | 'Al día';
        const isPaid = reciboData.estado === 'Pagado';
        const isOverdue = !isPaid && reciboData.fechaVencimiento && isPast(reciboData.fechaVencimiento.toDate());
        
        if (montoTotal === 0) {
          estado = 'Al día';
        } else if (isPaid) {
          estado = 'Pagado';
        } else if (isOverdue) {
          estado = 'Vencido';
        } else {
          estado = 'Pendiente';
        }
        
        const currentReceiptInfo: ReceiptInfo = {
          id: reciboDoc.id,
          periodo: reciboData.periodo || (reciboData.fechaEmision ? format(reciboData.fechaEmision.toDate(), "MMMM yyyy", { locale: es }) : 'N/A'),
          fechaVencimiento: reciboData.fechaVencimiento,
          montoTotal: montoTotal,
          estado: estado,
        };
        
        if (!receiptsByDepto[deptoCompositeId]) {
          receiptsByDepto[deptoCompositeId] = {
            deptoInfo: {
              id: deptoCompositeId,
              nombreCompleto: `${deptoInfoFromSnapshot.etapaNombre || 'S/E'} - ${deptoInfoFromSnapshot.torreNombre || 'S/T'} - ${deptoInfoFromSnapshot.numeroDepto || 'S/D'} (${deptoInfoFromSnapshot.nombreCliente || 'S/N'})`,
              etapaNombre: deptoInfoFromSnapshot.etapaNombre || '',
              torreNombre: deptoInfoFromSnapshot.torreNombre || '',
              numeroDepto: deptoInfoFromSnapshot.numeroDepto || '',
            },
            receipts: []
          };
        }
        receiptsByDepto[deptoCompositeId].receipts.push(currentReceiptInfo);
      });
      
      // Ensure receipts within each group are sorted by date, newest first.
      // This is a safeguard, as the Firestore query should already handle this.
      for (const deptoId in receiptsByDepto) {
        receiptsByDepto[deptoId].receipts.sort((a, b) => {
          if (a.fechaVencimiento && b.fechaVencimiento) {
            return b.fechaVencimiento.toMillis() - a.fechaVencimiento.toMillis();
          }
          return 0; // Fallback if dates are missing
        });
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
      console.error("Error fetching receipts with collectionGroup:", error);
      toast({ title: "Error al Cargar Recibos", description: "No se pudieron cargar los recibos. Es posible que se necesite crear un índice en Firestore.", variant: "destructive", duration: 10000 });
    } finally {
      setIsLoadingRecibos(false);
    }
  }, [selectedCondominio, toast]);

  const fetchBillingConfig = useCallback(async () => {
    if (!selectedCondominio?.id) {
        setIsLoadingConfig(false);
        setBillingConfig(null);
        return;
    }
    setIsLoadingConfig(true);
    try {
        const configDocRef = doc(db, `condominios/${selectedCondominio.id}/configuracion/facturacion`);
        const docSnap = await getDoc(configDocRef);
        if (docSnap.exists()) {
            setBillingConfig(docSnap.data() as BillingConfig);
        } else {
            setBillingConfig(null);
        }
    } catch (error) {
        console.error("Error fetching billing config:", error);
        toast({ title: "Error", description: "No se pudo cargar la configuración de facturación.", variant: "destructive" });
    } finally {
        setIsLoadingConfig(false);
    }
  }, [selectedCondominio, toast]);

  useEffect(() => {
    if (!isLoadingCondominio) {
      fetchReceipts();
      fetchBillingConfig();
    }
  }, [isLoadingCondominio, selectedCondominio, fetchReceipts, fetchBillingConfig]);
  
  const nextCycleDates = useMemo<NextCycleDates | null>(() => {
    if (!billingConfig?.diaEmision || !billingConfig.diaVencimiento || !billingConfig.diaInicioMorosidad || billingConfig.plazoCorteServicio === undefined) {
      return null;
    }
    
    const calculateSafeDate = (year: number, month: number, day: number): Date => {
        let dt = new Date(year, month, day);
        if (dt.getMonth() !== month) { 
            dt = endOfMonth(new Date(year, month, 1));
        }
        return dt;
    };

    const referenceDate = addMonths(new Date(), 1);
    const nextMonthYear = referenceDate.getFullYear();
    const nextMonth = referenceDate.getMonth();
    
    const emisionDate = calculateSafeDate(nextMonthYear, nextMonth, billingConfig.diaEmision);

    let vencimientoMonth = nextMonth;
    let vencimientoYear = nextMonthYear;
    if (billingConfig.diaVencimiento < billingConfig.diaEmision) {
        const nextVencimientoMonthDate = addMonths(new Date(nextMonthYear, nextMonth, 1), 1);
        vencimientoMonth = nextVencimientoMonthDate.getMonth();
        vencimientoYear = nextVencimientoMonthDate.getFullYear();
    }
    const vencimientoDate = calculateSafeDate(vencimientoYear, vencimientoMonth, billingConfig.diaVencimiento);

    let morosidadMonth = vencimientoDate.getMonth();
    let morosidadYear = vencimientoDate.getFullYear();
    if (billingConfig.diaInicioMorosidad <= billingConfig.diaVencimiento) {
        const nextMorosidadMonthDate = addMonths(new Date(vencimientoYear, vencimientoMonth, 1), 1);
        morosidadMonth = nextMorosidadMonthDate.getMonth();
        morosidadYear = nextMorosidadMonthDate.getFullYear();
    }
    const morosidadDate = calculateSafeDate(morosidadYear, morosidadMonth, billingConfig.diaInicioMorosidad);
    
    const corteDate = addDays(vencimientoDate, billingConfig.plazoCorteServicio);
    const formatDateFns = (date?: Date) => date ? format(date, "PPP", { locale: es }) : "N/A";

    return {
      vencimiento: formatDateFns(vencimientoDate),
      morosidad: formatDateFns(morosidadDate),
      corte: formatDateFns(corteDate),
    };
  }, [billingConfig]);

  const handlePagar = (reciboPath: string) => {
    toast({ title: "Acción no implementada", description: `La lógica de pago para el recibo ${reciboPath} está pendiente.` });
  };
  const handleVer = (reciboId: string) => {
    toast({ title: "Acción no implementada", description: `La lógica para ver el detalle del recibo ${reciboId} está pendiente.` });
  };


  return (
    <ProtectedRouteClient>
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-2xl shadow-md">
          <div className="flex items-center gap-3">
            <Receipt className="h-7 w-7 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Mis Recibos Pendientes y Pagados</h1>
          </div>
        </div>

        {!selectedCondominio && !isLoadingCondominio ? (
          <Card className="shadow-lg rounded-2xl">
            <CardContent className="pt-6">
              <div className="flex flex-col items-center text-center gap-4 py-8">
                <AlertTriangle className="h-12 w-12 text-amber-500" />
                <p className="text-lg font-semibold">No has seleccionado un condominio</p>
                <p className="text-muted-foreground px-4 sm:px-8">Para ver los recibos, primero selecciona un condominio.</p>
                {(role === 'gerente' || role === 'supervisor') && (
                  <Link href="/condominio" passHref>
                    <Button variant="outline" className="rounded-xl"><Building className="mr-2 h-4 w-4" /> Ir a Gestión</Button>
                  </Link>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="max-w-3xl mx-auto w-full shadow-lg rounded-2xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CalendarDays className="h-6 w-6 text-primary" />
                  Cronograma de Control de Recibos (Próximo Ciclo)
                </CardTitle>
                <CardDescription>
                  Fechas estimadas para el siguiente ciclo de facturación basadas en la configuración actual.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoadingConfig ? (
                  <div className="flex justify-center items-center py-4"><Loader2 className="h-6 w-6 animate-spin" /></div>
                ) : !billingConfig || !nextCycleDates ? (
                  <p className="text-sm text-center text-muted-foreground">No hay configuración de fechas establecida. <Link href="/mi-edificio" className="underline text-primary">Configurar aquí</Link>.</p>
                ) : (
                  <ul className="grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
                    <li className="p-3 bg-muted/50 rounded-lg">
                      <p className="text-xs text-muted-foreground">Vencimiento</p>
                      <p className="font-semibold text-destructive">{nextCycleDates.vencimiento}</p>
                    </li>
                    <li className="p-3 bg-muted/50 rounded-lg">
                      <p className="text-xs text-muted-foreground">Inicio Morosidad</p>
                      <p className="font-semibold text-orange-600">{nextCycleDates.morosidad}</p>
                    </li>
                    <li className="p-3 bg-muted/50 rounded-lg">
                      <p className="text-xs text-muted-foreground">Fecha de Corte</p>
                      <p className="font-semibold text-red-700">{nextCycleDates.corte}</p>
                    </li>
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card className="shadow-lg rounded-2xl">
              <CardHeader>
                <CardTitle>Recibos de Condominio</CardTitle>
                <CardDescription>
                  Historial de recibos de condominio para {selectedCondominio?.nombre || 'el condominio seleccionado'}.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoadingRecibos || isLoadingCondominio ? (
                  <div className="flex justify-center items-center py-10">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <p className="ml-3 text-muted-foreground">Cargando recibos...</p>
                  </div>
                ) : groupedRecibos.length === 0 ? (
                  <p className="text-center text-muted-foreground py-10">No hay recibos registrados para este condominio.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Departamento</TableHead>
                          <TableHead>Periodo</TableHead>
                          <TableHead>Vencimiento</TableHead>
                          <TableHead className="text-right">Monto (S/.)</TableHead>
                          <TableHead className="text-center">Estado</TableHead>
                          <TableHead className="text-center">Acciones</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {groupedRecibos.map((group) => {
                          const latestReceipt = group.receipts[0];
                          const olderReceipts = group.receipts.slice(1);
                          const hasOlderReceipts = olderReceipts.length > 0;
                          const isExpanded = expandedRows.has(group.deptoInfo.id);

                          return (
                             <React.Fragment key={group.deptoInfo.id}>
                                <TableRow className={latestReceipt.estado === 'Vencido' ? 'bg-destructive/10 hover:bg-destructive/15' : ''}>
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
                                  <TableCell className="capitalize">{latestReceipt.periodo}</TableCell>
                                  <TableCell>{format(latestReceipt.fechaVencimiento.toDate(), 'dd/MM/yyyy')}</TableCell>
                                  <TableCell className="text-right font-semibold">S/. {latestReceipt.montoTotal.toFixed(2)}</TableCell>
                                  <TableCell className="text-center">
                                    <Badge variant={latestReceipt.estado === 'Pagado' || latestReceipt.estado === 'Al día' ? 'default' : latestReceipt.estado === 'Vencido' ? 'destructive' : 'secondary'} className={(latestReceipt.estado === 'Pagado' || latestReceipt.estado === 'Al día') ? 'bg-green-600' : ''}>
                                      {latestReceipt.estado}
                                    </Badge>
                                  </TableCell>
                                  <TableCell className="text-center">
                                    <div className="flex justify-center items-center gap-2">
                                      {latestReceipt.estado === 'Pagado' || latestReceipt.estado === 'Al día' ? (<CheckCircle className="h-5 w-5 text-green-600" title={latestReceipt.estado}/>) : (<Button size="sm" className="h-8 text-xs" onClick={() => handlePagar(latestReceipt.id)}>Pagar</Button>)}
                                      <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleVer(latestReceipt.id)}><Eye className="h-4 w-4"/></Button>
                                    </div>
                                  </TableCell>
                                </TableRow>
                                {isExpanded && hasOlderReceipts && (
                                  <TableRow className="bg-muted/30 hover:bg-muted/40">
                                    <TableCell colSpan={6} className="p-0">
                                      <div className="p-3">
                                        <h4 className="font-semibold text-xs mb-2 text-foreground">Historial de Recibos Anteriores:</h4>
                                        <Table>
                                          <TableHeader>
                                            <TableRow>
                                              <TableHead className="h-8 text-xs">Periodo</TableHead>
                                              <TableHead className="h-8 text-xs">Vencimiento</TableHead>
                                              <TableHead className="h-8 text-xs text-right">Monto (S/.)</TableHead>
                                              <TableHead className="h-8 text-xs text-center">Estado</TableHead>
                                            </TableRow>
                                          </TableHeader>
                                          <TableBody>
                                            {olderReceipts.map(recibo => (
                                              <TableRow key={recibo.id}>
                                                <TableCell className="py-1 text-xs capitalize">{recibo.periodo}</TableCell>
                                                <TableCell className="py-1 text-xs">{format(recibo.fechaVencimiento.toDate(), 'dd/MM/yyyy')}</TableCell>
                                                <TableCell className="py-1 text-xs text-right font-medium">S/. {recibo.montoTotal.toFixed(2)}</TableCell>
                                                <TableCell className="py-1 text-xs text-center">
                                                  <Badge variant={recibo.estado === 'Pagado' || recibo.estado === 'Al día' ? 'default' : recibo.estado === 'Vencido' ? 'destructive' : 'secondary'} className={cn('text-[10px] px-1.5 py-0', (recibo.estado === 'Pagado' || recibo.estado === 'Al día') && 'bg-green-600')}>
                                                    {recibo.estado}
                                                  </Badge>
                                                </TableCell>
                                              </TableRow>
                                            ))}
                                          </TableBody>
                                        </Table>
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                )}
                              </React.Fragment>
                          )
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
    </ProtectedRouteClient>
  );
}
