
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { Receipt, AlertTriangle, Building, Loader2, CreditCard, CheckCircle, Banknote, CalendarClock, ChevronDown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { db } from '@/lib/firebase';
import { doc, getDoc, updateDoc, collection, getDocs, query, where, orderBy, Timestamp } from 'firebase/firestore';
import { format, addMonths, setDate, isPast, endOfMonth, addDays, getDate as dfnsGetDate } from 'date-fns';
import { es } from 'date-fns/locale';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";

// Interfaces
interface ReciboHistorico {
  id: string; // YYYY-MM
  periodo: string;
  montoTotal: number;
  fechaVencimiento: Timestamp;
  estado: 'Pendiente' | 'Pagado' | 'Vencido';
  fechaGeneracion: Timestamp;
}

interface DepartamentoInfo {
  id: string;
  etapaId: string;
  torreId: string;
  nombreCompleto: string;
  propietarioNombre: string;
  numeroDepto: string;
}

interface DepartamentoConDeuda {
  deptoInfo: DepartamentoInfo;
  deudaTotal: number;
  recibosHistoricos: ReciboHistorico[];
  isLoadingRecibos: boolean;
}

export default function MisRecibosPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();

  const [departamentosConDeuda, setDepartamentosConDeuda] = useState<DepartamentoConDeuda[]>([]);
  const [isLoadingDepartamentos, setIsLoadingDepartamentos] = useState(true);
  
  const [isPagoDialogOpen, setIsPagoDialogOpen] = useState(false);
  const [reciboAPagar, setReciboAPagar] = useState<{ depto: DepartamentoConDeuda, recibo: ReciboHistorico } | null>(null);
  const [referenciaPago, setReferenciaPago] = useState("");
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  const [billingConfig, setBillingConfig] = useState<BillingConfig | null>(null);
  const [isLoadingBillingConfig, setIsLoadingBillingConfig] = useState(true);
  const [isMonthClosed, setIsMonthClosed] = useState(false);
  const [isLoadingClosureStatus, setIsLoadingClosureStatus] = useState(true);
  
  const [expandedDeptos, setExpandedDeptos] = useState<Set<string>>(new Set());

  const fetchBillingAndClosureStatus = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setIsLoadingBillingConfig(false); setBillingConfig(null);
      setIsMonthClosed(false); setIsLoadingClosureStatus(false);
      return;
    }
    setIsLoadingBillingConfig(true); setIsLoadingClosureStatus(true);
    
    try {
      const path = `condominios/${selectedCondominio.id}/configuracion/facturacion`;
      const docRef = doc(db, path);
      const docSnap = await getDoc(docRef);
      setBillingConfig(docSnap.exists() ? (docSnap.data() as BillingConfig) : null);
    } catch (error) { setBillingConfig(null); } 
    finally { setIsLoadingBillingConfig(false); }

    const yearMonth = format(new Date(), 'yyyy-MM');
    const cierreDocRef = doc(db, `condominios/${selectedCondominio.id}/cierres_mes/${yearMonth}`);
    try {
      const cierreDocSnap = await getDoc(cierreDocRef);
      const data = cierreDocSnap.data();
      setIsMonthClosed(cierreDocSnap.exists() && data?.cerrado === true);
    } catch (error) { setIsMonthClosed(false); } 
    finally { setIsLoadingClosureStatus(false); }
  }, [selectedCondominio?.id]);

  useEffect(() => {
    if (selectedCondominio) fetchBillingAndClosureStatus();
  }, [selectedCondominio, fetchBillingAndClosureStatus]);
  
  const calculateSafeDate = (year: number, month: number, day: number): Date => {
    const date = new Date(year, month, day);
    if (date.getMonth() !== month) return new Date(year, month + 1, 0);
    return date;
  };

  const nextCycleDates = useMemo(() => {
    if (!billingConfig?.diaVencimiento || !billingConfig.diaInicioMorosidad || billingConfig.plazoCorteServicio === undefined) return null;

    const referenceDate = new Date();
    const currentYear = referenceDate.getFullYear();
    const currentMonth = referenceDate.getMonth();
    
    let vencimientoMonth = currentMonth; let vencimientoYear = currentYear;
    if (isMonthClosed) {
      const nextMonthDate = addMonths(new Date(currentYear, currentMonth, 1), 1);
      vencimientoMonth = nextMonthDate.getMonth();
      vencimientoYear = nextMonthDate.getFullYear();
    }
    const vencimientoDate = calculateSafeDate(vencimientoYear, vencimientoMonth, billingConfig.diaVencimiento);

    let morosidadMonth = vencimientoDate.getMonth(); let morosidadYear = vencimientoDate.getFullYear();
    if (billingConfig.diaInicioMorosidad <= billingConfig.diaVencimiento) {
      const nextMonthDate = addMonths(new Date(vencimientoYear, vencimientoMonth, 1), 1);
      morosidadMonth = nextMonthDate.getMonth();
      morosidadYear = nextMonthDate.getFullYear();
    }
    const morosidadDate = calculateSafeDate(morosidadYear, morosidadMonth, billingConfig.diaInicioMorosidad);
    
    const corteDate = addDays(vencimientoDate, billingConfig.plazoCorteServicio);

    const formatDateFns = (date?: Date) => date ? format(date, "PPP", { locale: es }) : "N/A";

    return { vencimiento: formatDateFns(vencimientoDate), morosidad: formatDateFns(morosidadDate), corte: formatDateFns(corteDate) };
  }, [billingConfig, isMonthClosed]);

  const fetchDepartamentosBase = useCallback(async () => {
    if (!selectedCondominio?.id) {
        setDepartamentosConDeuda([]); setIsLoadingDepartamentos(false); return;
    }
    setIsLoadingDepartamentos(true);
    const allDepts: DepartamentoConDeuda[] = [];
    try {
      const etapasSnap = await getDocs(collection(db, "condominios", selectedCondominio.id, "etapas"));
      for (const etapaDoc of etapasSnap.docs) {
        const etapaData = etapaDoc.data();
        const torresSnap = await getDocs(collection(db, etapaDoc.ref.path, "torres"));
        for (const torreDoc of torresSnap.docs) {
          const torreData = torreDoc.data();
          const deptosSnap = await getDocs(collection(db, torreDoc.ref.path, "departamentos"));
          deptosSnap.forEach(deptoDoc => {
            const data = deptoDoc.data() as FirestoreDepartamentoData;
            allDepts.push({
              deptoInfo: { id: deptoDoc.id, etapaId: etapaDoc.id, torreId: torreDoc.id, propietarioNombre: data.propietarioNombre, numeroDepto: data.numero, nombreCompleto: `${etapaData.nombre || 'S/E'} - ${torreData.nombre || 'S/T'} - Depto ${data.numero} (${data.propietarioNombre})` },
              deudaTotal: 0, recibosHistoricos: [], isLoadingRecibos: false,
            });
          });
        }
      }
      allDepts.sort((a,b) => a.deptoInfo.nombreCompleto.localeCompare(b.deptoInfo.nombreCompleto));
      setDepartamentosConDeuda(allDepts);
    } catch (error) { toast({ title: "Error al Cargar Deptos", variant: "destructive" });
    } finally { setIsLoadingDepartamentos(false); }
  }, [selectedCondominio?.id, toast]);
  
  useEffect(() => {
    if (selectedCondominio) fetchDepartamentosBase();
    else { setIsLoadingDepartamentos(false); setDepartamentosConDeuda([]); }
  }, [selectedCondominio, fetchDepartamentosBase]);

  const fetchRecibosForDepto = useCallback(async (compositeId: string) => {
    if (!selectedCondominio?.id) return;
    
    const deptoTarget = departamentosConDeuda.find(d => `${d.deptoInfo.etapaId}-${d.deptoInfo.torreId}-${d.deptoInfo.id}` === compositeId);
    if (!deptoTarget) return;

    setDepartamentosConDeuda(prev => prev.map(d => `${d.deptoInfo.etapaId}-${d.deptoInfo.torreId}-${d.deptoInfo.id}` === compositeId ? { ...d, isLoadingRecibos: true } : d));
    
    try {
        const { etapaId, torreId, id: deptoId } = deptoTarget.deptoInfo;
        const recibosPath = `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos`;
        const q = query(collection(db, recibosPath), orderBy("fechaGeneracion", "desc"));
        const snapshot = await getDocs(q);
        
        const recibos: ReciboHistorico[] = [];
        let totalDebt = 0;
        snapshot.forEach(docSnap => {
            const data = docSnap.data();
            const recibo = { id: docSnap.id, ...data } as ReciboHistorico;
            recibos.push(recibo);
            if (recibo.estado === 'Pendiente' || recibo.estado === 'Vencido') {
              totalDebt += Number(recibo.montoTotal || 0);
            }
        });

        setDepartamentosConDeuda(prev => prev.map(d => `${d.deptoInfo.etapaId}-${d.deptoInfo.torreId}-${d.deptoInfo.id}` === compositeId ? { ...d, recibosHistoricos: recibos, deudaTotal: totalDebt, isLoadingRecibos: false } : d));
    } catch (error) {
        toast({ title: "Error", description: `No se pudieron cargar los recibos.`, variant: "destructive" });
        setDepartamentosConDeuda(prev => prev.map(d => `${d.deptoInfo.etapaId}-${d.deptoInfo.torreId}-${d.deptoInfo.id}` === compositeId ? { ...d, isLoadingRecibos: false } : d));
    }
  }, [selectedCondominio?.id, toast, departamentosConDeuda]);

  const handleAccordionChange = (value: string[]) => {
    const newExpanded = new Set(value);
    const newlyOpened = value.find(id => !expandedDeptos.has(id));
    if (newlyOpened) fetchRecibosForDepto(newlyOpened);
    setExpandedDeptos(newExpanded);
  };

  const handleOpenPagoDialog = (depto: DepartamentoConDeuda, recibo: ReciboHistorico) => {
    setReciboAPagar({ depto, recibo });
    setReferenciaPago("");
    setIsPagoDialogOpen(true);
  };

  const handleConfirmarPago = async () => {
    if (!reciboAPagar || !selectedCondominio?.id) return;
    setIsProcessingPayment(true);
    const { depto, recibo } = reciboAPagar;
    const { etapaId, torreId, id: deptoId } = depto.deptoInfo;
    const compositeId = `${etapaId}-${torreId}-${deptoId}`;

    try {
      const reciboDocRef = doc(db, `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos`, recibo.id);
      await updateDoc(reciboDocRef, { estado: 'Pagado', pagoRegistradoEn: Timestamp.now(), referenciaPago: referenciaPago || "N/A" });
      
      setDepartamentosConDeuda(prev => prev.map(d => {
        const dCompositeId = `${d.deptoInfo.etapaId}-${d.deptoInfo.torreId}-${d.deptoInfo.id}`;
        if (dCompositeId === compositeId) {
            const updatedRecibos = d.recibosHistoricos.map(r => 
              r.id === recibo.id ? { ...r, estado: 'Pagado' } : r
            );
            const nuevaDeuda = d.deudaTotal - Number(recibo.montoTotal || 0);
            return { ...d, recibosHistoricos: updatedRecibos, deudaTotal: nuevaDeuda };
        }
        return d;
      }));

      toast({ title: "Pago Registrado", description: `El recibo de ${recibo.periodo} ha sido marcado como pagado.` });
      setIsPagoDialogOpen(false);
    } catch (error) { toast({ title: "Error", description: "No se pudo registrar el pago.", variant: "destructive"});
    } finally { setIsProcessingPayment(false); }
  };

  if (isLoadingCondominio) {
    return (<div className="flex justify-center items-center h-64"><Loader2 className="h-12 w-12 animate-spin text-primary" /></div>);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-secondary p-4 rounded-2xl shadow-md"><div className="flex items-center gap-3"><Receipt className="h-7 w-7 text-primary" /><h1 className="text-2xl font-bold text-foreground">Pago de Recibos</h1></div></div>

      {!selectedCondominio ? (
        <Card className="max-w-4xl mx-auto w-full shadow-lg rounded-2xl"><CardContent className="pt-6"><div className="flex flex-col items-center text-center gap-4 py-8"><AlertTriangle className="h-12 w-12 text-amber-500" /><p className="text-lg font-semibold">No has seleccionado un condominio</p><p className="text-muted-foreground px-4 sm:px-8">Para ver los recibos, primero debes seleccionar un condominio activo.</p>{(role === 'gerente' || role === 'supervisor') && (<Link href="/condominio" passHref><Button variant="outline" className="rounded-xl"><Building className="mr-2 h-4 w-4" /> Ir a Gestión</Button></Link>)}</div></CardContent></Card>
      ) : (
        <>
          <Card className="shadow-lg rounded-2xl w-full">
            <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><CalendarClock className="h-5 w-5 text-primary" />Cronograma de Control de Recibos</CardTitle></CardHeader>
            <CardContent>{isLoadingBillingConfig || isLoadingClosureStatus ? (<div className="flex justify-center py-4"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>) : nextCycleDates ? (<ul className="space-y-2 text-sm"><li className="flex justify-between items-center"><span className="text-muted-foreground">Vencimiento del Recibo:</span><span className="font-semibold text-destructive">{nextCycleDates.vencimiento}</span></li><li className="flex justify-between items-center"><span className="text-muted-foreground">Inicio de Morosidad:</span><span className="font-semibold text-orange-600">{nextCycleDates.morosidad}</span></li><li className="flex justify-between items-center"><span className="text-muted-foreground">Fecha de Corte de Servicio (aprox.):</span><span className="font-semibold text-red-700">{nextCycleDates.corte}</span></li></ul>) : (<p className="text-muted-foreground text-center text-sm py-4">El cronograma no está configurado para este condominio.</p>)}</CardContent>
          </Card>

          <Card className="shadow-lg rounded-2xl w-full">
            <CardHeader><CardTitle>Recibos Pendientes por Departamento</CardTitle><CardDescription>Aquí puedes ver el detalle de deudas de cada departamento en {selectedCondominio.nombre}.</CardDescription></CardHeader>
            <CardContent>
              {isLoadingDepartamentos ? (<div className="flex justify-center py-10"><Loader2 className="h-10 w-10 animate-spin text-primary" /><p className="ml-4 text-muted-foreground">Cargando departamentos...</p></div>) : departamentosConDeuda.length === 0 ? (<p className="text-muted-foreground text-center py-6">No hay departamentos registrados.</p>) : (
                <Accordion type="multiple" className="w-full" onValueChange={handleAccordionChange}>
                  {departamentosConDeuda.map(depto => {
                    const compositeId = `${depto.deptoInfo.etapaId}-${depto.deptoInfo.torreId}-${depto.deptoInfo.id}`;
                    return (
                      <AccordionItem value={compositeId} key={compositeId}>
                        <AccordionTrigger className="hover:no-underline hover:bg-muted/50 px-4 py-2 rounded-lg text-sm">
                          <div className="flex justify-between w-full items-center"><span className="text-left font-medium">{depto.deptoInfo.nombreCompleto}</span><span className="font-semibold text-destructive text-right">Deuda: S/. {depto.deudaTotal.toFixed(2)}</span></div>
                        </AccordionTrigger>
                        <AccordionContent className="p-2 sm:p-4 bg-background border-t">
                          {depto.isLoadingRecibos ? (<div className="flex justify-center py-4"><Loader2 className="h-6 w-6 animate-spin" /></div>) : depto.recibosHistoricos.length === 0 ? (<p className="text-sm text-muted-foreground text-center py-4">Este departamento no tiene historial de recibos.</p>) : (
                            <Table>
                              <TableHeader><TableRow><TableHead>Periodo</TableHead><TableHead>Estado</TableHead><TableHead className="text-right">Monto (S/.)</TableHead><TableHead>Vencimiento</TableHead><TableHead className="text-center">Acciones</TableHead></TableRow></TableHeader>
                              <TableBody>
                                {depto.recibosHistoricos.map(recibo => (
                                  <TableRow key={recibo.id} className={recibo.estado === 'Pagado' ? 'bg-green-50/50 dark:bg-green-900/20' : ''}>
                                    <TableCell className="font-medium">{recibo.periodo}</TableCell>
                                    <TableCell>
                                      <span className={cn('px-2 py-0.5 text-xs rounded-full font-medium', 
                                        recibo.estado === 'Pendiente' ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300' : 
                                        recibo.estado === 'Vencido' ? 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300' : 
                                        'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300'
                                      )}>
                                        {recibo.estado}
                                      </span>
                                    </TableCell>
                                    <TableCell className="text-right font-mono">{recibo.montoTotal.toFixed(2)}</TableCell>
                                    <TableCell>{format(recibo.fechaVencimiento.toDate(), 'PPP', {locale: es})}</TableCell>
                                    <TableCell className="text-center">
                                      <Button 
                                        size="sm" 
                                        className="h-8 text-xs rounded-lg" 
                                        onClick={() => handleOpenPagoDialog(depto, recibo)} 
                                        disabled={recibo.estado === 'Pagado' || isProcessingPayment}>
                                        <CreditCard className="mr-1.5 h-3.5 w-3.5"/>
                                        {recibo.estado === 'Pagado' ? 'Pagado' : 'Pagar'}
                                      </Button>
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          )}
                        </AccordionContent>
                      </AccordionItem>
                    );
                  })}
                </Accordion>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {reciboAPagar && (
        <AlertDialog open={isPagoDialogOpen} onOpenChange={setIsPagoDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle className="flex items-center gap-2"><Banknote className="h-6 w-6 text-primary" />Confirmar Pago de Recibo</AlertDialogTitle><AlertDialogDescription>Estás a punto de marcar como pagado el recibo de <span className="font-semibold">{reciboAPagar.recibo.periodo}</span> para <span className="font-semibold">{reciboAPagar.depto.deptoInfo.nombreCompleto}</span> por <span className="font-semibold">S/. {reciboAPagar.recibo.montoTotal.toFixed(2)}</span>.</AlertDialogDescription></AlertDialogHeader>
            <div className="py-2 space-y-3"><Label htmlFor="payment-reference">Referencia de Pago (Opcional)</Label><Input id="payment-reference" placeholder="Ej: YAPE-123, PLIN-456, BCP-789" value={referenciaPago} onChange={(e) => setReferenciaPago(e.target.value)} disabled={isProcessingPayment} className="rounded-lg"/><p className="text-xs text-muted-foreground">Esta acción actualiza el estado del recibo a "Pagado" en la base de datos.</p></div>
            <AlertDialogFooter><AlertDialogCancel onClick={() => setIsPagoDialogOpen(false)} disabled={isProcessingPayment} className="rounded-lg">Cancelar</AlertDialogCancel><AlertDialogAction onClick={handleConfirmarPago} disabled={isProcessingPayment} className="rounded-lg bg-primary hover:bg-primary/90">{isProcessingPayment ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}{isProcessingPayment ? "Procesando..." : "Confirmar Pago"}</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
