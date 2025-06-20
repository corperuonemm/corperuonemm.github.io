
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { Printer, AlertTriangle, Building, Loader2, Eye, Send, TrendingUp, Users, FilePieChart } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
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
import { collection, getDocs, query as firestoreQuery, doc, getDoc, Timestamp, orderBy } from 'firebase/firestore'; // Imported orderBy
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";

import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import type { ConceptoHistorialItem as ConceptoGastoData } from '@/hooks/useFacturacionIndividualLogic';

interface DepartamentoCierre {
  id: string;
  nombreCompleto: string;
  propietario: string;
  etapaId: string;
  torreId: string;
  participacion?: number; // Porcentaje, ej: 1.23 para 1.23%
  lecturaActualAgua?: number | null;
  lecturaAnteriorAgua?: number | null;
}

interface CalculoReciboItem {
  deptoInfo: DepartamentoCierre;
  consumoAguaM3: number;
  costoAguaSoles: number;
  totalOtrosConceptosSoles: number;
  montoTotalReciboSoles: number;
  estadoEmision: 'Pendiente' | 'Emitido' | 'Error';
  conceptosAplicados: { nombre: string; monto: number }[];
}

interface DocumentoMesConceptos {
  precioAguaM3?: number | null;
  // ... otros campos si los hubiera ...
}

export default function EmisionRecibosGeneralesPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio: isLoadingCtxCondominio } = useCondominio();
  const { toast } = useToast();

  const [cierreMesData, setCierreMesData] = useState<CalculoReciboItem[]>([]);
  const [isLoadingCierre, setIsLoadingCierre] = useState(false);
  const [precioAguaMesActual, setPrecioAguaMesActual] = useState<number | null>(null);
  const [conceptosGastoMesActual, setConceptosGastoMesActual] = useState<ConceptoGastoData[]>([]);

  const fetchDatosParaCierre = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setCierreMesData([]);
      setPrecioAguaMesActual(null);
      setConceptosGastoMesActual([]);
      return;
    }
    setIsLoadingCierre(true);

    const today = new Date();
    const year = today.getFullYear();
    const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;

    try {
      // 1. Obtener Precio del Agua
      const precioDocPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}`;
      const precioDocSnap = await getDoc(doc(db, precioDocPath));
      let precioM3 = null;
      if (precioDocSnap.exists()) {
        const data = precioDocSnap.data() as DocumentoMesConceptos;
        precioM3 = (data.precioAguaM3 !== undefined && data.precioAguaM3 !== null && !isNaN(data.precioAguaM3)) ? data.precioAguaM3 : null;
      }
      setPrecioAguaMesActual(precioM3);

      // 2. Obtener Conceptos de Gasto del Mes
      const conceptosItemsPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}/items`;
      const conceptosCollRef = collection(db, conceptosItemsPath);
      const qConceptos = firestoreQuery(conceptosCollRef, orderBy("fechaCreacion", "asc")); // Corrected query
      const conceptosSnap = await getDocs(qConceptos);
      const fetchedConceptos: ConceptoGastoData[] = conceptosSnap.docs.map(d => ({ id: d.id, ...d.data() } as ConceptoGastoData));
      setConceptosGastoMesActual(fetchedConceptos);

      // 3. Obtener todos los Departamentos
      const allDeptsData: DepartamentoCierre[] = [];
      const etapasCollectionRef = collection(db, "condominios", selectedCondominio.id, "etapas");
      const etapasSnapshot = await getDocs(etapasCollectionRef);

      for (const etapaDoc of etapasSnapshot.docs) {
        const etapaData = etapaDoc.data();
        const torresCollectionRef = collection(db, "condominios", selectedCondominio.id, "etapas", etapaDoc.id, "torres");
        const torresSnapshot = await getDocs(torresCollectionRef);

        for (const torreDoc of torresSnapshot.docs) {
          const torreData = torreDoc.data();
          const deptosCollectionRef = collection(db, "condominios", selectedCondominio.id, "etapas", etapaDoc.id, "torres", torreDoc.id, "departamentos");
          const deptosSnapshot = await getDocs(deptosCollectionRef);

          deptosSnapshot.forEach((deptoDocSnap) => {
            const data = deptoDocSnap.data() as FirestoreDepartamentoData;
            let participacionDepto = 0;
            if (selectedCondominio.porcentaje && selectedCondominio.metrajeCondominio && selectedCondominio.metrajeCondominio > 0 && data.unidadesAdicionales) {
                const totalMetrosDepto = data.unidadesAdicionales.reduce((sum, u) => sum + (Number(u.metrosCuadrados) || 0), 0);
                if (totalMetrosDepto > 0) {
                    participacionDepto = (totalMetrosDepto / selectedCondominio.metrajeCondominio) * 100;
                }
            }
            allDeptsData.push({
              id: deptoDocSnap.id,
              nombreCompleto: `Etapa ${etapaData.nombre?.replace(/^Etapa\s+/i, '').trim() || 'N/A'} - Torre ${torreData.nombre?.replace(/^Torre\s+/i, '').trim() || 'N/A'} - Depto ${data.numero}`,
              propietario: data.propietarioNombre,
              etapaId: etapaDoc.id,
              torreId: torreDoc.id,
              participacion: selectedCondominio.porcentaje ? participacionDepto : undefined,
              lecturaActualAgua: data.lectura_actual_contometro,
              lecturaAnteriorAgua: data.lectura_anterior_contometro,
            });
          });
        }
      }
      allDeptsData.sort((a,b) => a.nombreCompleto.localeCompare(b.nombreCompleto));


      // 4. Calcular datos para la tabla de cierre
      const calculosRecibos: CalculoReciboItem[] = allDeptsData.map(depto => {
        let consumoAguaM3 = 0;
        if (typeof depto.lecturaActualAgua === 'number' && typeof depto.lecturaAnteriorAgua === 'number') {
          consumoAguaM3 = Math.max(0, depto.lecturaActualAgua - depto.lecturaAnteriorAgua);
        }
        const costoAguaSoles = precioM3 !== null ? consumoAguaM3 * precioM3 : 0;

        const conceptosAplicadosAlDepto: { nombre: string; monto: number }[] = [];
        let totalOtrosConceptosSoles = 0;

        fetchedConceptos.forEach(concepto => {
          let aplica = false;
          if (concepto.aplicableA === 'condominio') aplica = true;
          // Check for etapasMultiplesIds in concepto for 'etapa' applicability
          else if (concepto.aplicableA === 'etapa' && concepto.etapasSeleccionadasIds?.includes(depto.etapaId)) aplica = true;
          // Check for torresMultiplesIds and etapaUnicaFiltroTorresId for 'torre' applicability
          else if (concepto.aplicableA === 'torre' && concepto.etapaUnicaFiltroTorresId === depto.etapaId && concepto.torresSeleccionadasIds?.includes(depto.torreId)) aplica = true;

          if (aplica) {
            let montoConceptoParaDepto = 0;
            if (concepto.tipoCalculoMonto === 'porcentaje' && depto.participacion && concepto.montoGasto) {
              montoConceptoParaDepto = (depto.participacion / 100) * concepto.montoGasto;
            } else if (concepto.tipoCalculoMonto === 'division' && concepto.montoPorDepartamentoCalculado) {
              montoConceptoParaDepto = concepto.montoPorDepartamentoCalculado;
            }
            conceptosAplicadosAlDepto.push({ nombre: concepto.conceptoGeneral, monto: montoConceptoParaDepto});
            totalOtrosConceptosSoles += montoConceptoParaDepto;
          }
        });
        
        const montoTotalReciboSoles = costoAguaSoles + totalOtrosConceptosSoles;

        return {
          deptoInfo: depto,
          consumoAguaM3,
          costoAguaSoles: parseFloat(costoAguaSoles.toFixed(2)),
          totalOtrosConceptosSoles: parseFloat(totalOtrosConceptosSoles.toFixed(2)),
          montoTotalReciboSoles: parseFloat(montoTotalReciboSoles.toFixed(2)),
          estadoEmision: 'Pendiente',
          conceptosAplicados: conceptosAplicadosAlDepto,
        };
      });
      setCierreMesData(calculosRecibos);

    } catch (error) {
      console.error("Error procesando datos para cierre de mes:", error);
      toast({ title: "Error al Procesar Cierre", description: "No se pudieron calcular los datos para el cierre de mes.", variant: "destructive" });
      setCierreMesData([]);
    } finally {
      setIsLoadingCierre(false);
    }
  }, [selectedCondominio, toast]);

  useEffect(() => {
    fetchDatosParaCierre();
  }, [fetchDatosParaCierre]);

  const resumenGeneral = useMemo(() => {
    const numeroRecibos = cierreMesData.length;
    const totalFacturado = cierreMesData.reduce((sum, item) => sum + item.montoTotalReciboSoles, 0);
    return {
      numeroRecibos,
      totalFacturado: totalFacturado.toFixed(2),
    };
  }, [cierreMesData]);


  if (isLoadingCtxCondominio) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando información del condominio...</p>
      </div>
    );
  }

  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor', 'administrador']}>
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-2xl shadow-md">
          <div className="flex items-center gap-3">
            <Printer className="h-7 w-7 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">
              Emisión de Recibos Generales (Cierre de Mes)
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
                  Para ver la información de esta sección, primero debes seleccionar un condominio activo.
                  {role === 'gerente' && " Puedes crear uno nuevo si aún no existe."}
                </p>
                {role === 'gerente' && (
                  <Link href="/condominio" passHref>
                    <Button variant="outline">
                      <Building className="mr-2 h-4 w-4" /> Ir a Gestión de Condominios
                    </Button>
                  </Link>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="shadow-lg rounded-2xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <TrendingUp className="h-6 w-6 text-primary"/>
                    Resumen del Cierre Mensual - {selectedCondominio.nombre}
                </CardTitle>
                <CardDescription>
                    Un vistazo general de los montos calculados para la facturación de este mes.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid md:grid-cols-2 gap-4 text-sm">
                  <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg border">
                      <Users className="h-7 w-7 text-primary"/>
                      <div>
                          <p className="text-muted-foreground">N° de Recibos a Emitir:</p>
                          <p className="font-semibold text-lg">{isLoadingCierre ? <Loader2 className="h-5 w-5 animate-spin"/> : resumenGeneral.numeroRecibos}</p>
                      </div>
                  </div>
                  <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg border">
                      <FilePieChart className="h-7 w-7 text-primary"/>
                      <div>
                          <p className="text-muted-foreground">Monto Total a Facturar (Estimado):</p>
                          <p className="font-semibold text-lg">S/. {isLoadingCierre ? <Loader2 className="h-5 w-5 animate-spin"/> : resumenGeneral.totalFacturado}</p>
                      </div>
                  </div>
              </CardContent>
            </Card>

            <Card className="shadow-lg rounded-2xl">
              <CardHeader>
                <CardTitle>Tabla de Cierre de Mes</CardTitle>
                <CardDescription>
                  Detalle de los montos calculados para cada departamento. El estado de emisión se actualizará al procesar.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoadingCierre ? (
                  <div className="flex justify-center items-center py-10">
                    <Loader2 className="h-10 w-10 animate-spin text-primary" />
                    <p className="ml-4 text-muted-foreground">Calculando datos para el cierre de mes...</p>
                  </div>
                ) : cierreMesData.length === 0 ? (
                   <p className="text-muted-foreground text-center py-6">No hay departamentos o datos para procesar el cierre de mes.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="min-w-[250px]">Departamento (Propietario)</TableHead>
                          <TableHead className="text-right">Consumo Agua (m³)</TableHead>
                          <TableHead className="text-right">Costo Agua (S/.)</TableHead>
                          <TableHead className="text-right">Otros Conceptos (S/.)</TableHead>
                          <TableHead className="text-right font-semibold">Total Recibo (S/.)</TableHead>
                          <TableHead className="text-center">Estado Emisión</TableHead>
                          <TableHead className="text-center">Acciones</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {cierreMesData.map((item) => (
                          <TableRow key={item.deptoInfo.id}>
                            <TableCell>
                              <div className="font-medium">{item.deptoInfo.nombreCompleto}</div>
                              <div className="text-xs text-muted-foreground">{item.deptoInfo.propietario}</div>
                            </TableCell>
                            <TableCell className="text-right">{item.consumoAguaM3.toFixed(3)}</TableCell>
                            <TableCell className="text-right">{item.costoAguaSoles.toFixed(2)}</TableCell>
                            <TableCell className="text-right">{item.totalOtrosConceptosSoles.toFixed(2)}</TableCell>
                            <TableCell className="text-right font-semibold text-primary">{item.montoTotalReciboSoles.toFixed(2)}</TableCell>
                            <TableCell className="text-center">
                              <span className={`px-2 py-0.5 text-xs rounded-full ${
                                item.estadoEmision === 'Pendiente' ? 'bg-amber-100 text-amber-700' : 
                                item.estadoEmision === 'Emitido' ? 'bg-green-100 text-green-700' :
                                'bg-red-100 text-red-700'
                              }`}>
                                {item.estadoEmision}
                              </span>
                            </TableCell>
                            <TableCell className="text-center">
                               <Link href={`/recibo-usuario?deptoId=${encodeURIComponent(item.deptoInfo.id)}`} passHref>
                                  <Button variant="outline" size="sm" className="h-8 text-xs" title="Ver detalle del recibo">
                                    <Eye className="mr-1.5 h-3.5 w-3.5" /> Ver Detalle
                                  </Button>
                                </Link>
                              {/* Futuro: Botón para emitir recibo individual si es necesario */}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
              <CardFooter className="border-t pt-6">
                  <Button 
                      className="w-full sm:w-auto" 
                      disabled={isLoadingCierre || cierreMesData.length === 0}
                      onClick={() => toast({title: "Funcionalidad en Desarrollo", description: "La emisión masiva de recibos se implementará pronto."})}
                  >
                      <Send className="mr-2 h-4 w-4"/>
                      Generar y Enviar Todos los Recibos
                  </Button>
              </CardFooter>
            </Card>
          </>
        )}
      </div>
    </ProtectedRouteClient>
  );
}

