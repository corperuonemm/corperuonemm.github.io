
"use client";
import React, { useState, useEffect, useMemo } from 'react';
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

  useEffect(() => {
    if (selectedCondominio) {
      setIsLoadingRecibos(true);
      // Simular carga de datos
      setTimeout(() => {
        // Filtrar recibos por el rol del usuario (ejemplo simplificado)
        // En una app real, esto vendría del backend basado en el usuario logueado.
        if (role === 'manager' || role === 'admin') {
          setRecibos(MOCK_RECIBOS); // El manager/admin ve todos los recibos
        } else {
          // Simular que el usuario es "Familia Pérez" del Depto. A-101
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
    // Simular proceso de pago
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
    if (role === 'manager' || role === 'admin') {
      return recibos;
    }
    // Asumimos que un usuario no-manager/admin solo ve sus propios recibos.
    // Esta lógica necesitará ajustarse cuando haya una identificación real del departamento del usuario.
    // Por ahora, si no es manager/admin, se muestra un ejemplo filtrado si no, todos.
    // Esta es una simplificación para la UI.
    const userIdDeptoSimulado = "A-101"; // Simular que este es el depto del usuario actual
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
                {role === 'manager' && " Puedes crear uno nuevo si aún no existe."}
              </p>
              {role === 'manager' && (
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
                No tienes recibos registrados para {role === 'manager' || role === 'admin' ? `el condominio ${selectedCondominio.nombre}` : 'tu departamento en este condominio'}.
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

