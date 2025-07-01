
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { Receipt, AlertTriangle, Building, Loader2, Eye, CheckCircle } from "lucide-react";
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
import { collection, getDocs, query as firestoreQuery, Timestamp } from 'firebase/firestore';
import { format, isPast } from 'date-fns';
import { es } from 'date-fns/locale';
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";

interface ReceiptItem {
  id: string; 
  deptoInfo: {
    id: string;
    nombreCompleto: string;
  };
  reciboInfo: {
    id: string; 
    periodo: string;
    fechaVencimiento: Timestamp;
    montoTotal: number;
    estado: 'Pendiente' | 'Pagado' | 'Vencido';
  };
}

export default function MisRecibosPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();

  const [recibos, setRecibos] = useState<ReceiptItem[]>([]);
  const [isLoadingRecibos, setIsLoadingRecibos] = useState(true);

  const fetchReceipts = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setRecibos([]);
      setIsLoadingRecibos(false);
      return;
    }
    setIsLoadingRecibos(true);
    const allReceipts: ReceiptItem[] = [];

    try {
      const etapasSnapshot = await getDocs(collection(db, "condominios", selectedCondominio.id, "etapas"));
      for (const etapaDoc of etapasSnapshot.docs) {
        const torresSnapshot = await getDocs(collection(db, "condominios", selectedCondominio.id, "etapas", etapaDoc.id, "torres"));
        for (const torreDoc of torresSnapshot.docs) {
          const deptosSnapshot = await getDocs(collection(db, "condominios", selectedCondominio.id, "etapas", etapaDoc.id, "torres", torreDoc.id, "departamentos"));
          for (const deptoDoc of deptosSnapshot.docs) {
            const deptoData = deptoDoc.data();
            const recibosHistoricosSnapshot = await getDocs(collection(deptoDoc.ref, "recibos_historicos"));
            
            recibosHistoricosSnapshot.forEach(reciboDoc => {
              const reciboData = reciboDoc.data();
              const isPaid = reciboData.estado === 'Pagado';
              const isOverdue = !isPaid && reciboData.fechaVencimiento && isPast(reciboData.fechaVencimiento.toDate());
              
              allReceipts.push({
                id: `${deptoDoc.id}-${reciboDoc.id}`,
                deptoInfo: {
                  id: deptoDoc.id,
                  nombreCompleto: `${deptoData.numero} (${deptoData.propietarioNombre})`,
                },
                reciboInfo: {
                  id: reciboDoc.id,
                  periodo: reciboData.periodo || format(reciboData.fechaEmision.toDate(), "MMMM yyyy", { locale: es }),
                  fechaVencimiento: reciboData.fechaVencimiento,
                  montoTotal: Number(reciboData.montoTotal || 0),
                  estado: isPaid ? 'Pagado' : isOverdue ? 'Vencido' : 'Pendiente',
                },
              });
            });
          }
        }
      }
      
      allReceipts.sort((a, b) => b.reciboInfo.fechaVencimiento.toMillis() - a.reciboInfo.fechaVencimiento.toMillis());
      
      setRecibos(allReceipts);
    } catch (error) {
      console.error("Error fetching receipts:", error);
      toast({ title: "Error", description: "No se pudieron cargar los recibos.", variant: "destructive" });
    } finally {
      setIsLoadingRecibos(false);
    }
  }, [selectedCondominio, toast]);

  useEffect(() => {
    if (!isLoadingCondominio) {
      fetchReceipts();
    }
  }, [isLoadingCondominio, selectedCondominio, fetchReceipts]);

  const handlePagar = (reciboId: string) => {
    toast({ title: "Acción no implementada", description: `La lógica de pago para el recibo ${reciboId} está pendiente.` });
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
          <Card className="shadow-lg rounded-2xl">
            <CardHeader>
              <CardDescription>
                Aquí puedes ver el historial de recibos de condominio para {selectedCondominio?.nombre || 'el condominio seleccionado'} y realizar los pagos pendientes.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoadingRecibos || isLoadingCondominio ? (
                <div className="flex justify-center items-center py-10">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  <p className="ml-3 text-muted-foreground">Cargando recibos...</p>
                </div>
              ) : recibos.length === 0 ? (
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
                      {recibos.map(({ id, deptoInfo, reciboInfo }) => (
                        <TableRow key={id} className={reciboInfo.estado === 'Vencido' ? 'bg-destructive/10' : ''}>
                          <TableCell className="font-medium">{deptoInfo.nombreCompleto}</TableCell>
                          <TableCell className="capitalize">{reciboInfo.periodo}</TableCell>
                          <TableCell>{format(reciboInfo.fechaVencimiento.toDate(), 'dd/MM/yyyy')}</TableCell>
                          <TableCell className="text-right font-semibold">S/. {reciboInfo.montoTotal.toFixed(2)}</TableCell>
                          <TableCell className="text-center">
                            <Badge
                              variant={
                                reciboInfo.estado === 'Pagado' ? 'default' :
                                reciboInfo.estado === 'Vencido' ? 'destructive' :
                                'secondary'
                              }
                              className={
                                reciboInfo.estado === 'Pagado' ? 'bg-green-600' : ''
                              }
                            >
                              {reciboInfo.estado}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="flex justify-center items-center gap-2">
                              {reciboInfo.estado === 'Pagado' ? (
                                <CheckCircle className="h-5 w-5 text-green-600" title="Pagado"/>
                              ) : (
                                <Button size="sm" className="h-8 text-xs" onClick={() => handlePagar(id)}>Pagar</Button>
                              )}
                              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleVer(id)}><Eye className="h-4 w-4"/></Button>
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
      </div>
    </ProtectedRouteClient>
  );
}
