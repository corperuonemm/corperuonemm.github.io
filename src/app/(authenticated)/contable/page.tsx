
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { BookCopy, AlertTriangle, Building, Loader2, TrendingUp, TrendingDown, Scale, DollarSign, FileText, Users as UsersIcon, Store as StoreIcon, BarChart3, Layers, Building2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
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
import { collection, getDocs, query, Timestamp, orderBy, doc, getDoc, where } from 'firebase/firestore';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import { es } from 'date-fns/locale';
import type { ConceptoHistorialItem } from '@/hooks/useFacturacionIndividualLogic';
import type { EtapaData as FirestoreEtapaData } from '@/app/(authenticated)/condominio/[nombre]/etapas/page';
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";


interface AlquilerSUMMock {
  id: string;
  tipoZona: string;
  tipoZonaPersonalizado?: string;
  departamentoId: string;
  departamentoNombre: string;
  fecha: string; // YYYY-MM-DD
  montoAlquiler: number;
  montoGarantia?: number;
  notas?: string;
  createdAt: number;
}

interface DeudaEtapa {
  id: string;
  nombre: string;
  // No actual debt calculation here
}

export default function ContablePage() {
  const MOCK_ALQUILERES_SUM: AlquilerSUMMock[] = useMemo(() => [
    { id: 'sum1_contable', tipoZona: "Zona SUM", departamentoId: 'mockDepto1', departamentoNombre: 'Depto A-101 (Familia Pérez)', fecha: format(new Date(), 'yyyy-MM-dd'), montoAlquiler: 120.00, montoGarantia: 50, notas: 'Fiesta de cumpleaños', createdAt: Date.now() - 200000},
    { id: 'parrilla1_contable', tipoZona: "Zona Parrillas", departamentoId: 'mockDepto2', departamentoNombre: 'Depto B-202 (Sra. Gonzales)', fecha: format(new Date(Date.now() + 86400000 * 1), 'yyyy-MM-dd'), montoAlquiler: 80.00, createdAt: Date.now() - 100000},
    { id: 'otro1_contable', tipoZona: "Otro (Especificar)", tipoZonaPersonalizado: "Sala de Cine", departamentoId: 'mockDepto3', departamentoNombre: 'Depto C-303 (Sr. Rodriguez)', fecha: format(new Date(Date.now() + 86400000 * 3), 'yyyy-MM-dd'), montoAlquiler: 50.00, createdAt: Date.now()},
  ], []);

  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();

  const [conceptosGastoMes, setConceptosGastoMes] = useState<ConceptoHistorialItem[]>([]);
  const [reservasMes, setReservasMes] = useState<AlquilerSUMMock[]>([]);
  const [isLoadingDatosContables, setIsLoadingDatosContables] = useState(true);
  const [currentMonthDisplay, setCurrentMonthDisplay] = useState<string>(format(new Date(), "MMMM yyyy", { locale: es }));

  const [etapasExistentes, setEtapasExistentes] = useState<Pick<DeudaEtapa, 'id' | 'nombre'>[]>([]);
  const [isLoadingEtapasParaDeuda, setIsLoadingEtapasParaDeuda] = useState(true);

  const fetchDatosContablesYEtapas = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setConceptosGastoMes([]);
      setReservasMes([]);
      setEtapasExistentes([]);
      setIsLoadingDatosContables(false);
      setIsLoadingEtapasParaDeuda(false);
      return;
    }
    setIsLoadingDatosContables(true);
    setIsLoadingEtapasParaDeuda(true);

    const today = new Date();
    setCurrentMonthDisplay(format(today, "MMMM yyyy", { locale: es }));

    try {
      // Fetch Conceptos de Gasto
      const startOfCurrentMonth = startOfMonth(today);
      const endOfCurrentMonth = endOfMonth(today);
      const conceptosPath = `condominios/${selectedCondominio.id}/conceptos_gasto`;
      const conceptosCollectionRef = collection(db, conceptosPath);
      const qConceptos = query(conceptosCollectionRef, 
        where("fechaCreacion", ">=", startOfCurrentMonth),
        where("fechaCreacion", "<=", endOfCurrentMonth),
        orderBy("fechaCreacion", "desc")
      );
      const conceptosSnapshot = await getDocs(qConceptos);
      const fetchedConceptos: ConceptoHistorialItem[] = conceptosSnapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<ConceptoHistorialItem, 'id'>)
      }));
      setConceptosGastoMes(fetchedConceptos);

      // Fetch Reservas (using mock)
      const start = startOfMonth(today);
      const end = endOfMonth(today);
      const filteredReservasMock = MOCK_ALQUILERES_SUM.filter(reserva => {
          const reservaDate = new Date(reserva.fecha + "T00:00:00"); // Ensure date is parsed correctly
          return reservaDate >= start && reservaDate <= end;
      });
      setReservasMes(filteredReservasMock);

      // Fetch Etapas (names only, no debt calculation)
      const etapasRef = collection(db, "condominios", selectedCondominio.id, "etapas");
      const etapasSnapshot = await getDocs(query(etapasRef, orderBy("nombre", "asc")));
      const fetchedEtapasInfo: Pick<DeudaEtapa, 'id' | 'nombre'>[] = [];
      etapasSnapshot.forEach(docSnap => {
        const etapaData = docSnap.data() as FirestoreEtapaData;
        fetchedEtapasInfo.push({
          id: docSnap.id,
          nombre: etapaData.nombre,
        });
      });
      setEtapasExistentes(fetchedEtapasInfo);

    } catch (error) {
      console.error("Error fetching contable data or etapas:", error);
      toast({ title: "Error al Cargar Datos", description: "No se pudieron obtener los datos contables o de etapas.", variant: "destructive" });
      setConceptosGastoMes([]);
      setReservasMes([]);
      setEtapasExistentes([]);
    } finally {
      setIsLoadingDatosContables(false);
      setIsLoadingEtapasParaDeuda(false);
    }
  }, [selectedCondominio, toast, MOCK_ALQUILERES_SUM]);

  useEffect(() => {
    if (selectedCondominio?.id) {
      fetchDatosContablesYEtapas();
    } else {
      setIsLoadingDatosContables(false);
      setConceptosGastoMes([]);
      setReservasMes([]);
      setIsLoadingEtapasParaDeuda(false);
      setEtapasExistentes([]);
    }
  }, [selectedCondominio, fetchDatosContablesYEtapas]);

  const totalEgresosConceptos = useMemo(() => {
    return conceptosGastoMes.reduce((sum, concepto) => sum + (concepto.montoGasto || 0), 0);
  }, [conceptosGastoMes]);

  const totalIngresosReservas = useMemo(() => {
    return reservasMes.reduce((sum, reserva) => sum + reserva.montoAlquiler, 0);
  }, [reservasMes]);

  const totalIngresosLocales = 0; // Placeholder

  const saldoMes = useMemo(() => {
    return (totalIngresosReservas + totalIngresosLocales) - totalEgresosConceptos;
  }, [totalIngresosReservas, totalIngresosLocales, totalEgresosConceptos]);


  if (isLoadingCondominio) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando información del condominio...</p>
      </div>
    );
  }

  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor']}>
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-2xl shadow-md">
          <div className="flex items-center gap-3">
            <BookCopy className="h-7 w-7 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">
              Módulo Contable y Estado Económico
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
                  Para ver esta sección, primero selecciona un condominio activo.
                  {role === 'gerente' && " Puedes crear uno nuevo si aún no existe."}
                </p>
                {role === 'gerente' && (
                  <Link href="/condominio" passHref>
                    <Button variant="outline" className="rounded-xl">
                      <Building className="mr-2 h-4 w-4" /> Ir a Gestión de Condominios
                    </Button>
                  </Link>
                )}
              </div>
            </CardContent>
          </Card>
        ) : isLoadingDatosContables ? (
          <div className="flex flex-col items-center justify-center h-64">
            <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
            <p className="text-muted-foreground">Cargando datos contables para {selectedCondominio.nombre}...</p>
          </div>
        ) : (
          <>
            <Card className="shadow-lg rounded-2xl w-full">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-6 w-6 text-primary"/>
                  Estado Económico: {selectedCondominio.nombre} - <span className="capitalize">{currentMonthDisplay}</span>
                </CardTitle>
                <CardDescription>
                  Resumen de ingresos y egresos registrados para el mes actual. Aquí se consolidan los montos totales de los conceptos de gasto de "Facturación Individual", ingresos de "Alquiler de Locales" (futuro) y de "Reservas" (simulado).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="mb-6">
                  <h3 className="text-lg font-semibold mb-2 text-center text-primary/90">Resumen Financiero del Mes</h3>
                  <div className="border rounded-xl overflow-hidden shadow">
                    <Table>
                      <TableBody>
                        <TableRow className="hover:bg-muted/30">
                          <TableCell className="font-medium">Total Ingresos (Reservas - Simulado)</TableCell>
                          <TableCell className="text-right text-green-600">S/. {totalIngresosReservas.toFixed(2)}</TableCell>
                        </TableRow>
                        <TableRow className="hover:bg-muted/30">
                          <TableCell className="font-medium">Total Ingresos (Locales Comerciales)</TableCell>
                          <TableCell className="text-right text-green-600">S/. {totalIngresosLocales.toFixed(2)}</TableCell>
                        </TableRow>
                        <TableRow className="bg-green-100 dark:bg-green-800/30 hover:bg-green-100/80 dark:hover:bg-green-800/40">
                          <TableCell className="font-semibold text-green-700 dark:text-green-300">Ingresos Totales Consolidados</TableCell>
                          <TableCell className="text-right font-semibold text-green-700 dark:text-green-300">S/. {(totalIngresosReservas + totalIngresosLocales).toFixed(2)}</TableCell>
                        </TableRow>
                        <TableRow className="hover:bg-muted/30">
                          <TableCell className="font-medium">Total Egresos (Conceptos de Gasto)</TableCell>
                          <TableCell className="text-right text-red-600 dark:text-red-400">S/. {totalEgresosConceptos.toFixed(2)}</TableCell>
                        </TableRow>
                        <TableRow className="bg-primary/10 hover:bg-primary/20 border-t-2 border-primary/30">
                          <TableCell className="font-bold text-lg text-primary">Saldo del Mes (Estimado)</TableCell>
                          <TableCell className={`text-right font-bold text-lg ${saldoMes >= 0 ? 'text-primary' : 'text-destructive'}`}>
                            S/. {saldoMes.toFixed(2)}
                          </TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </div>
                </div>
                <Separator className="my-6" />

                <div className="grid md:grid-cols-2 gap-6">
                  <section className="space-y-3">
                    <h2 className="text-xl font-semibold text-destructive flex items-center gap-2">
                      <TrendingDown className="h-5 w-5"/> Detalle de Egresos
                    </h2>
                    <Card className="rounded-xl shadow-sm">
                      <CardHeader className="pb-3 pt-4 px-4">
                        <CardTitle className="text-base flex items-center gap-1.5">
                          <FileText className="h-4 w-4 text-muted-foreground"/>Conceptos de Gasto Registrados
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="px-4 pb-4">
                        {conceptosGastoMes.length > 0 ? (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="text-xs">Concepto</TableHead>
                                <TableHead className="text-right text-xs">Monto Total (S/.)</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {conceptosGastoMes.map(concepto => (
                                <TableRow key={concepto.id}>
                                  <TableCell className="text-xs max-w-[200px] truncate" title={concepto.conceptoGeneral}>{concepto.conceptoGeneral}</TableCell>
                                  <TableCell className="text-right text-xs">{(concepto.montoGasto || 0).toFixed(2)}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        ) : (
                          <p className="text-xs text-muted-foreground text-center py-3">No hay conceptos de gasto registrados para este mes.</p>
                        )}
                        <p className="text-right font-bold mt-3 text-sm">Total Egresos (Conceptos): S/. {totalEgresosConceptos.toFixed(2)}</p>
                      </CardContent>
                    </Card>
                  </section>

                  <section className="space-y-3">
                    <h2 className="text-xl font-semibold text-green-600 flex items-center gap-2">
                      <TrendingUp className="h-5 w-5"/> Detalle de Ingresos
                    </h2>
                    <div className="space-y-4">
                      <Card className="rounded-xl shadow-sm">
                        <CardHeader className="pb-3 pt-4 px-4">
                          <CardTitle className="text-base flex items-center gap-1.5">
                            <StoreIcon className="h-4 w-4 text-muted-foreground"/>Alquiler de Locales Comerciales
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="px-4 pb-4">
                          <p className="text-xs text-muted-foreground text-center py-3">(Funcionalidad en desarrollo)</p>
                          <p className="text-right font-bold mt-2 text-sm">Total Ingresos (Locales): S/. {totalIngresosLocales.toFixed(2)}</p>
                        </CardContent>
                      </Card>
                      <Card className="rounded-xl shadow-sm">
                        <CardHeader className="pb-3 pt-4 px-4">
                          <CardTitle className="text-base flex items-center gap-1.5">
                            <UsersIcon className="h-4 w-4 text-muted-foreground"/>Reservas de Áreas Comunes (Simulado)
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="px-4 pb-4">
                          {reservasMes.length > 0 ? (
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead className="text-xs">Zona Reservada</TableHead>
                                  <TableHead className="text-right text-xs">Monto (S/.)</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {reservasMes.map(reserva => (
                                  <TableRow key={reserva.id}>
                                    <TableCell className="text-xs max-w-[200px] truncate" title={reserva.tipoZona === "Otro (Especificar)" ? reserva.tipoZonaPersonalizado : reserva.tipoZona}>
                                      {reserva.tipoZona === "Otro (Especificar)" ? reserva.tipoZonaPersonalizado : reserva.tipoZona}
                                    </TableCell>
                                    <TableCell className="text-right text-xs">{reserva.montoAlquiler.toFixed(2)}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          ) : (
                            <p className="text-xs text-muted-foreground text-center py-3">No hay ingresos por reservas (simulados) para este mes.</p>
                          )}
                          <p className="text-right font-bold mt-3 text-sm">Total Ingresos (Reservas): S/. {totalIngresosReservas.toFixed(2)}</p>
                        </CardContent>
                      </Card>
                    </div>
                  </section>
                </div>
                 <p className="text-xs text-muted-foreground text-center mt-6">
                    Este estado económico es una estimación basada en los datos registrados y no incluye detalles de pagos de recibos individuales por parte de los residentes. Los ingresos por reservas son simulados.
                </p>
              </CardContent>
              <CardFooter>
                <p className="text-xs text-muted-foreground text-center w-full">
                    Próximamente: Selección de periodo (mes/año) y gráficos detallados.
                </p>
              </CardFooter>
            </Card>
            
            <Card className="shadow-lg rounded-2xl w-full mt-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Layers className="h-6 w-6 text-primary" />
                  Deudas Consolidadas por Etapa - {selectedCondominio.nombre}
                </CardTitle>
                <CardDescription>
                  Resumen de las deudas pendientes de los residentes, agrupadas por cada etapa del condominio {selectedCondominio.nombre}.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoadingEtapasParaDeuda ? (
                  <div className="flex justify-center items-center py-6">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <p className="ml-3 text-muted-foreground">Cargando etapas...</p>
                  </div>
                ) : etapasExistentes.length === 0 ? (
                  <p className="text-sm text-center text-muted-foreground py-6">No hay etapas definidas para este condominio.</p>
                ) : (
                  <p className="text-sm text-center text-muted-foreground py-6">
                    El cálculo de deudas reales por etapa está en desarrollo. Se listarán las etapas ({etapasExistentes.map(e => e.nombre).join(', ')}), y sus respectivas deudas se mostrarán una vez implementada la funcionalidad.
                  </p>
                )}
              </CardContent>
               <CardFooter>
                   <p className="text-xs text-muted-foreground text-center w-full">
                      La funcionalidad para calcular y mostrar la deuda real por etapa está en desarrollo.
                   </p>
              </CardFooter>
            </Card>

            <Card className="shadow-lg rounded-2xl w-full mt-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-6 w-6 text-primary" />
                  Deudas Consolidadas por Torre - {selectedCondominio.nombre}
                </CardTitle>
                <CardDescription>
                  Resumen de las deudas pendientes de los residentes, agrupadas por cada torre dentro de las etapas del condominio {selectedCondominio.nombre}.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-center text-muted-foreground py-6">Aquí se mostrará el detalle contable de las deudas por torre. (Funcionalidad en desarrollo)</p>
              </CardContent>
               <CardFooter>
                   <p className="text-xs text-muted-foreground text-center w-full">
                      La funcionalidad para calcular y mostrar la deuda real por torre está en desarrollo.
                   </p>
              </CardFooter>
            </Card>
          </>
        )}
      </div>
    </ProtectedRouteClient>
  );
}


