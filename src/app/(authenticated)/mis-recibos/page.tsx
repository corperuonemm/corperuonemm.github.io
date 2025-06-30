
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { Receipt, AlertTriangle, Building, Loader2, CreditCard, CheckCircle, XCircle, Eye, Banknote, CalendarClock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { db } from '@/lib/firebase';
import { doc, getDoc, type Timestamp } from 'firebase/firestore';
import { format, addMonths, setDate, isPast, endOfMonth, addDays, getDate as dfnsGetDate } from 'date-fns';
import { es } from 'date-fns/locale';

interface ReciboPago {
  id: string;
  departamentoId: string;
  departamentoNombre: string; // Ej: "A-101 (Juan Pérez)"
  periodo: string; // Ej: "Julio 2024"
  fechaEmision: string;
  fechaVencimiento: string;
  monto: number;
  estado: 'Pendiente' | 'Pagado' | 'Vencido';
}

// --- Nuevas Interfaces ---
interface BillingConfig {
  diaEmision?: number;
  diaVencimiento?: number;
  diaInicioMorosidad?: number;
  plazoCorteServicio?: number;
}

interface FirestoreBillingConfig extends BillingConfig {
  updatedAt: Timestamp;
}

interface NextCycleDates {
  vencimiento?: string;
  morosidad?: string;
  corte?: string;
}

// Datos de ejemplo
const MOCK_RECIBOS: ReciboPago[] = [
  { id: 'rec1', departamentoId: 'A-101', departamentoNombre: 'Depto. A-101 (Familia Pérez)', periodo: 'Julio 2024', fechaEmision: '01/07/2024', fechaVencimiento: '15/07/2024', monto: 185.50, estado: 'Pendiente' },
  { id: 'rec2', departamentoId: 'B-203', departamentoNombre: 'Depto. B-203 (Sra. Gonzales)', periodo: 'Julio 2024', fechaEmision: '01/07/2024', fechaVencimiento: '15/07/2024', monto: 220.00, estado: 'Pendiente' },
  { id: 'rec3', departamentoId: 'A-101', departamentoNombre: 'Depto. A-101 (Familia Pérez)', periodo: 'Junio 2024', fechaEmision: '01/06/2024', fechaVencimiento: '15/06/2024', monto: 175.00, estado: 'Pagado' },
  { id: 'rec4', departamentoId: 'C-305', departamentoNombre: 'Depto. C-305 (Sr. Rodríguez)', periodo: 'Mayo 2024', fechaEmision: '01/05/2024', fechaVencimiento: '15/05/2024', monto: 190.75, estado: 'Vencido' },
];

export default function MisRecibosPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();

  const [recibos, setRecibos] = useState<ReciboPago[]>([]);
  const [isLoadingRecibos, setIsLoadingRecibos] = useState(true);
  const [isPagoDialogOpen, setIsPagoDialogOpen] = useState(false);
  const [reciboAPagar, setReciboAPagar] = useState<ReciboPago | null>(null);
  const [referenciaPago, setReferenciaPago] = useState("");
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  // --- Nuevo State y Lógica ---
  const [billingConfig, setBillingConfig] = useState<BillingConfig | null>(null);
  const [isLoadingBillingConfig, setIsLoadingBillingConfig] = useState(true);
  const [nextCycleDates, setNextCycleDates] = useState<NextCycleDates | null>(null);
  const [isMonthClosed, setIsMonthClosed] = useState(false);
  const yearMonth = useMemo(() => format(new Date(), 'yyyy-MM'), []);

  useEffect(() => {
    if (!selectedCondominio?.id) {
      setIsMonthClosed(false);
      return;
    }
    const checkCierre = async () => {
      const cierreDocRef = doc(db, `condominios/${selectedCondominio.id}/cierres_mes/${yearMonth}`);
      try {
        const cierreDocSnap = await getDoc(cierreDocRef);
        const data = cierreDocSnap.data();
        if (cierreDocSnap.exists() && data?.cerrado === true) {
          setIsMonthClosed(true);
        } else {
          setIsMonthClosed(false);
        }
      } catch (error) {
        console.error("Error checking for month closure:", error);
        setIsMonthClosed(false);
      }
    };
    checkCierre();
  }, [selectedCondominio, yearMonth]);


  const fetchBillingConfig = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setIsLoadingBillingConfig(false);
      setBillingConfig(null);
      return;
    }
    setIsLoadingBillingConfig(true);
    try {
      const path = `condominios/${selectedCondominio.id}/configuracion/facturacion`;
      const docRef = doc(db, path);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        setBillingConfig(docSnap.data() as BillingConfig);
      } else {
        setBillingConfig(null);
      }
    } catch (error) {
      console.error("Error fetching billing config:", error);
      setBillingConfig(null);
    } finally {
      setIsLoadingBillingConfig(false);
    }
  }, [selectedCondominio?.id]);

  useEffect(() => {
    if (selectedCondominio) {
      fetchBillingConfig();
    }
  }, [selectedCondominio, fetchBillingConfig]);
  
  const calculateSafeDate = (year: number, month: number, day: number): Date => {
    const date = new Date(year, month, day);
    if (date.getMonth() !== month) {
        return new Date(year, month + 1, 0);
    }
    return date;
  };

  useEffect(() => {
    if (!billingConfig) {
      setNextCycleDates(null);
      return;
    }
    const { diaEmision, diaVencimiento, diaInicioMorosidad, plazoCorteServicio } = billingConfig;

    if (!diaEmision || !diaVencimiento || !diaInicioMorosidad || plazoCorteServicio === undefined) {
      setNextCycleDates(null);
      return;
    }

    const baseDate = isMonthClosed ? addMonths(new Date(), 1) : new Date();
    const currentYear = baseDate.getFullYear();
    const currentMonth = baseDate.getMonth();
    
    let vencimientoMonth = currentMonth;
    let vencimientoYear = currentYear;
    if (diaVencimiento < diaEmision) {
      const nextMonthDate = addMonths(new Date(currentYear, currentMonth, 1), 1);
      vencimientoMonth = nextMonthDate.getMonth();
      vencimientoYear = nextMonthDate.getFullYear();
    }
    const vencimientoDate = calculateSafeDate(vencimientoYear, vencimientoMonth, diaVencimiento);

    let morosidadMonth = vencimientoDate.getMonth();
    let morosidadYear = vencimientoDate.getFullYear();
    if (diaInicioMorosidad <= diaVencimiento) {
      const nextMonthDate = addMonths(new Date(vencimientoYear, vencimientoMonth, 1), 1);
      morosidadMonth = nextMonthDate.getMonth();
      morosidadYear = nextMonthDate.getFullYear();
    }
    const morosidadDate = calculateSafeDate(morosidadYear, morosidadMonth, diaInicioMorosidad);
    
    const corteDate = addDays(vencimientoDate, plazoCorteServicio);

    const formatDateFns = (date?: Date) => date ? format(date, "PPP", { locale: es }) : "N/A";

    setNextCycleDates({
      vencimiento: formatDateFns(vencimientoDate),
      morosidad: formatDateFns(morosidadDate),
      corte: formatDateFns(corteDate),
    });
  }, [billingConfig, isMonthClosed]);

  // --- Fin Nuevo State y Lógica ---

  useEffect(() => {
    if (selectedCondominio) {
      setIsLoadingRecibos(true);
      // Simular carga de datos
      setTimeout(() => {
        if (role === 'gerente' || role === 'administrador' || role === 'supervisor') {
          setRecibos(MOCK_RECIBOS);
        } else {
          setRecibos(MOCK_RECIBOS.filter(r => r.departamentoId === 'A-101'));
        }
        setIsLoadingRecibos(false);
      }, 1000);
    } else {
      setRecibos([]);
      setIsLoadingRecibos(false);
    }
  }, [selectedCondominio, role]);

  const handleOpenPagoDialog = (recibo: ReciboPago) => {
    if (recibo.estado === 'Pendiente' || recibo.estado === 'Vencido') {
      setReciboAPagar(recibo);
      setReferenciaPago("");
      setIsPagoDialogOpen(true);
    }
  };

  const handleConfirmarPago = () => {
    if (!reciboAPagar) return;
    setIsProcessingPayment(true);
    setTimeout(() => {
      setRecibos(prevRecibos =>
        prevRecibos.map(r =>
          r.id === reciboAPagar.id ? { ...r, estado: 'Pagado' } : r
        )
      );
      toast({
        title: "Pago Exitoso (Simulado)",
        description: `El recibo de ${reciboAPagar.periodo} para ${reciboAPagar.departamentoNombre} ha sido marcado como pagado. Referencia: ${referenciaPago || 'N/A'}.`,
        variant: "default" 
      });
      setIsPagoDialogOpen(false);
      setReciboAPagar(null);
      setIsProcessingPayment(false);
    }, 1500);
  };

  const getEstadoClass = (estado: ReciboPago['estado']) => {
    switch (estado) {
      case 'Pagado': return 'bg-green-100 text-green-700 dark:bg-green-800/30 dark:text-green-400';
      case 'Pendiente': return 'bg-amber-100 text-amber-700 dark:bg-amber-800/30 dark:text-amber-400';
      case 'Vencido': return 'bg-red-100 text-red-700 dark:bg-red-800/30 dark:text-red-400';
      default: return 'bg-muted text-muted-foreground';
    }
  };
  
  const recibosFiltrados = useMemo(() => {
    if (role === 'gerente' || role === 'administrador' || role === 'supervisor') {
      return recibos;
    }
    const userIdDeptoSimulado = "A-101";
    return recibos.filter(r => r.departamentoId === userIdDeptoSimulado);
  }, [recibos, role]);

  if (isLoadingCondominio) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando información del condominio...</p>
      </div>
    );
  }

  return (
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
        <Card className="max-w-4xl mx-auto w-full shadow-lg rounded-2xl">
          <CardContent className="pt-6">
            <div className="flex flex-col items-center text-center gap-4 py-8">
              <AlertTriangle className="h-12 w-12 text-amber-500" />
              <p className="text-lg font-semibold">No has seleccionado un condominio</p>
              <p className="text-muted-foreground text-justify px-4 sm:px-8">
                Para ver los recibos, primero debes seleccionar un condominio activo.
                {(role === 'gerente' || role === 'supervisor') && " Puedes crear uno nuevo si aún no existe."}
              </p>
              {(role === 'gerente' || role === 'supervisor') && (
                <Link href="/condominio" passHref>
                  <Button variant="outline" className="rounded-xl">
                    <Building className="mr-2 h-4 w-4" /> Ir a Gestión de Condominios
                  </Button>
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className="shadow-lg rounded-2xl w-full">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                  <CalendarClock className="h-5 w-5 text-primary" />
                  Fechas del Ciclo de Facturación {isMonthClosed ? "Siguiente" : "Actual"}
              </CardTitle>
              <CardDescription>
                  Las siguientes fechas son estimadas y se basan en la configuración del condominio.
              </CardDescription>
            </CardHeader>
            <CardContent>
                {isLoadingBillingConfig ? (
                    <div className="flex justify-center items-center py-4">
                        <Loader2 className="h-6 w-6 animate-spin text-primary" />
                    </div>
                ) : nextCycleDates ? (
                    <ul className="space-y-2 text-sm">
                        <li className="flex justify-between items-center">
                            <span className="text-muted-foreground">Vencimiento del Recibo:</span>
                            <span className="font-semibold text-destructive">{nextCycleDates.vencimiento}</span>
                        </li>
                        <li className="flex justify-between items-center">
                            <span className="text-muted-foreground">Inicio de Morosidad:</span>
                            <span className="font-semibold text-orange-600">{nextCycleDates.morosidad}</span>
                        </li>
                        <li className="flex justify-between items-center">
                            <span className="text-muted-foreground">Fecha de Corte de Servicio (aprox.):</span>
                            <span className="font-semibold text-red-700">{nextCycleDates.corte}</span>
                        </li>
                    </ul>
                ) : (
                    <p className="text-muted-foreground text-center text-sm py-4">
                        Las fechas de facturación no están configuradas para este condominio.
                    </p>
                )}
            </CardContent>
          </Card>

          <Card className="shadow-lg rounded-2xl w-full">
            <CardHeader>
              <CardTitle>Mis Recibos Pendientes y Pagados</CardTitle>
              <CardDescription>
                Aquí puedes ver el historial de tus recibos de condominio para {selectedCondominio.nombre} y realizar los pagos pendientes.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoadingRecibos ? (
                <div className="flex justify-center items-center py-10">
                  <Loader2 className="h-10 w-10 animate-spin text-primary" />
                  <p className="ml-4 text-muted-foreground">Cargando recibos...</p>
                </div>
              ) : recibosFiltrados.length === 0 ? (
                <p className="text-muted-foreground text-center py-6">
                  No tienes recibos registrados para {(role === 'gerente' || role === 'administrador' || role === 'supervisor') ? `el condominio ${selectedCondominio.nombre}` : 'tu departamento en este condominio'}.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="min-w-[200px]">Departamento</TableHead>
                        <TableHead>Periodo</TableHead>
                        <TableHead className="text-center">Vencimiento</TableHead>
                        <TableHead className="text-right">Monto (S/.)</TableHead>
                        <TableHead className="text-center">Estado</TableHead>
                        <TableHead className="text-center">Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recibosFiltrados.map((recibo) => (
                        <TableRow key={recibo.id} className={cn(recibo.estado === 'Vencido' && 'bg-red-50 dark:bg-red-900/20')}>
                          <TableCell className="font-medium">{recibo.departamentoNombre}</TableCell>
                          <TableCell>{recibo.periodo}</TableCell>
                          <TableCell className="text-center">{recibo.fechaVencimiento}</TableCell>
                          <TableCell className="text-right font-mono">{recibo.monto.toFixed(2)}</TableCell>
                          <TableCell className="text-center">
                            <span className={`px-2.5 py-1 text-xs font-semibold rounded-full ${getEstadoClass(recibo.estado)}`}>
                              {recibo.estado}
                            </span>
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="flex items-center justify-center gap-2">
                              {(recibo.estado === 'Pendiente' || recibo.estado === 'Vencido') && (
                                <Button
                                  variant="default"
                                  size="sm"
                                  onClick={() => handleOpenPagoDialog(recibo)}
                                  className="h-8 text-xs rounded-lg bg-primary hover:bg-primary/90"
                                >
                                  <CreditCard className="mr-1.5 h-3.5 w-3.5" /> Pagar
                                </Button>
                              )}
                              {recibo.estado === 'Pagado' && (
                                 <CheckCircle className="h-5 w-5 text-green-600" />
                              )}
                               <Link href={`/recibo-usuario?deptoId=${encodeURIComponent(recibo.departamentoId)}&reciboId=${recibo.id}`} passHref>
                                  <Button variant="outline" size="sm" className="h-8 text-xs rounded-lg">
                                    <Eye className="mr-1.5 h-3.5 w-3.5" /> Ver
                                  </Button>
                                </Link>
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
        </>
      )}

      {reciboAPagar && (
        <AlertDialog open={isPagoDialogOpen} onOpenChange={setIsPagoDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <Banknote className="h-6 w-6 text-primary" />
                Confirmar Pago de Recibo
              </AlertDialogTitle>
              <AlertDialogDescription>
                Estás a punto de marcar como pagado el recibo de <span className="font-semibold">{reciboAPagar.periodo}</span> para
                <span className="font-semibold"> {reciboAPagar.departamentoNombre}</span> por un monto de 
                <span className="font-semibold"> S/. {reciboAPagar.monto.toFixed(2)}</span>.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="py-2 space-y-3">
              <Label htmlFor="payment-reference">Referencia de Pago (Opcional)</Label>
              <Input
                id="payment-reference"
                placeholder="Ej: YAPE-123, PLIN-456, BCP-789"
                value={referenciaPago}
                onChange={(e) => setReferenciaPago(e.target.value)}
                disabled={isProcessingPayment}
                className="rounded-lg"
              />
               <p className="text-xs text-muted-foreground">
                Este es un proceso simulado. No se realizará ningún cargo real.
              </p>
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => setIsPagoDialogOpen(false)} disabled={isProcessingPayment} className="rounded-lg">Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleConfirmarPago}
                disabled={isProcessingPayment}
                className="rounded-lg bg-primary hover:bg-primary/90"
              >
                {isProcessingPayment ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                {isProcessingPayment ? "Procesando..." : "Confirmar Pago"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
