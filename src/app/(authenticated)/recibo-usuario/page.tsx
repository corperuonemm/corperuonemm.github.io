
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { ScrollText, AlertTriangle, Building, Loader2, FileDown, Download } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { collection, getDocs, query, doc, getDoc, Timestamp, orderBy, where } from 'firebase/firestore';
import { generateReciboPDF, type ThemeColorsPDF } from '@/lib/pdfGenerator';
import ReciboPreview from '@/components/recibo/ReciboPreview';
import { format, endOfMonth, setDate as fnsSetDate, addMonths, isPast, getDate as dfnsGetDate, startOfMonth } from 'date-fns';
import { es } from 'date-fns/locale';

import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import type { ConceptoHistorialItem } from '@/app/(authenticated)/facturacion-individual/page';
import type { CondominioInfoPDF, DepartamentoInfoPDF, CalculatedReceiptDates, ConsumoData, CargoItem } from '@/app/(authenticated)/recibo-usuario/page';


export type { CondominioInfoPDF, DepartamentoInfoPDF, CalculatedReceiptDates, ConsumoData, CargoItem };

interface BillingConfig {
    diaEmision?: number;
    diaVencimiento?: number;
}

export default function ReciboUsuarioPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio: isLoadingCondominioContext } = useCondominio();
  const { toast } = useToast();

  const [registeredDepartamentos, setRegisteredDepartamentos] = useState<DepartamentoInfoPDF[]>([]);
  const [isLoadingDepartamentos, setIsLoadingDepartamentos] = useState(false);
  const [selectedDepartamentoId, setSelectedDepartamentoId] = useState<string | undefined>();
  const [currentDepartamento, setCurrentDepartamento] = useState<DepartamentoInfoPDF | undefined>();
  
  const [calculatedReceiptData, setCalculatedReceiptData] = useState<{ consumo: ConsumoData; cargos: CargoItem[]; totalAPagar: string; } | null>(null);
  const [isLoadingCalculations, setIsLoadingCalculations] = useState(false);

  const [billingConfig, setBillingConfig] = useState<BillingConfig | null>(null);
  const [isLoadingBillingConfig, setIsLoadingBillingConfig] = useState(false);
  
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [precioAguaM3, setPrecioAguaM3] = useState<number | null>(null);


  const fetchDepartamentos = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setRegisteredDepartamentos([]); setIsLoadingDepartamentos(false);
      return;
    }
    setIsLoadingDepartamentos(true);
    const allDepts: DepartamentoInfoPDF[] = [];
    try {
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
                if (totalMetrosDepto > 0) participacionDepto = (totalMetrosDepto / selectedCondominio.metrajeCondominio) * 100;
            }
            allDepts.push({
              id: deptoDocSnap.id, etapaId: etapaDoc.id, torreId: torreDoc.id,
              nombreCliente: data.propietarioNombre, numeroDepto: data.numero,
              unidades: (data.unidadesAdicionales || []).map(u => ({ tipo: u.tipo, numero: u.numero, area: u.metrosCuadrados })),
              etapaNombre: etapaData.nombre || 'N/A', torreNombre: torreData.nombre || 'N/A',
              correo: data.correo, celular: data.celular,
              lectura_actual_contometro: data.lectura_actual_contometro, lectura_anterior_contometro: data.lectura_anterior_contometro,
              url_foto_lectura_actual: data.url_foto_lectura_actual, url_foto_lectura_anterior: data.url_foto_lectura_anterior,
              participacion: selectedCondominio.porcentaje ? String(Number(participacionDepto.toFixed(4))) : "0.00",
              etapaNombreTitularCuenta: etapaData.nombreTitularCuenta, etapaBancoRecaudacion: etapaData.bancoRecaudacionEtapa, etapaCuentaRecaudacion: etapaData.cuentaRecaudacionEtapa, etapaCci: etapaData.cciEtapa,
              torreNombreTitularCuenta: torreData.nombreTitularCuenta, torreBancoRecaudacion: torreData.bancoRecaudacionTorre, torreCuentaRecaudacion: torreData.cuentaRecaudacionTorre, torreCci: torreData.cciTorre,
            });
          });
        }
      }
      allDepts.sort((a,b) => (a.etapaNombre + a.torreNombre + a.numeroDepto).localeCompare(b.etapaNombre + b.torreNombre + b.numeroDepto));
      setRegisteredDepartamentos(allDepts);
    } catch (error) { toast({ title: "Error al Cargar Departamentos", variant: "destructive" }); }
    finally { setIsLoadingDepartamentos(false); }
  }, [selectedCondominio, toast]);

  useEffect(() => { fetchDepartamentos(); }, [fetchDepartamentos]);

  useEffect(() => {
    if (!selectedCondominio?.id) { setBillingConfig(null); setCalculatedReceiptData(null); setIsLoadingBillingConfig(false); return; }
    const fetchConfig = async () => {
      setIsLoadingBillingConfig(true);
      const configDocRef = doc(db, `condominios/${selectedCondominio.id}/configuracion/facturacion`);
      try {
        const docSnap = await getDoc(configDocRef);
        setBillingConfig(docSnap.exists() ? (docSnap.data() as BillingConfig) : null);
      } catch (error) { toast({ title: "Error al cargar configuración", variant: "destructive" }); }
      finally { setIsLoadingBillingConfig(false); }
    };
    fetchConfig();
  }, [selectedCondominio, toast]);

  const calculatedReceiptDates = useMemo<CalculatedReceiptDates | null>(() => {
    if (!billingConfig?.diaEmision || !billingConfig.diaVencimiento) return null;
    const calculateSafeDate = (year: number, month: number, day: number): Date => new Date(year, month + (day < dfnsGetDate(new Date(year, month, 1)) ? 1 : 0), day);
    const today = new Date(); const currentYear = today.getFullYear(); const currentMonth = today.getMonth();
    const emissionDate = calculateSafeDate(currentYear, currentMonth, billingConfig.diaEmision);
    const dueDate = calculateSafeDate(currentYear, currentMonth, billingConfig.diaVencimiento);
    const formatOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' };
    return {
      currentMonthEmissionDate: new Intl.DateTimeFormat('es-ES', formatOptions).format(emissionDate),
      currentMonthDueDate: new Intl.DateTimeFormat('es-ES', formatOptions).format(dueDate),
    };
  }, [billingConfig]);

  const calculateReceiptForDepartment = useCallback(async (depto: DepartamentoInfoPDF) => {
    if (!selectedCondominio?.id || !billingConfig) {
      setIsLoadingCalculations(false);
      return;
    }
    setIsLoadingCalculations(true);
    setCalculatedReceiptData(null);
    try {
      let precioM3: number | null = null;
      const suministrosAguaQuery = query(collection(db, `condominios/${selectedCondominio.id}/Agua`), orderBy("datosReciboAguaUpdatedAt", "desc"));
      const suministrosSnapshot = await getDocs(suministrosAguaQuery);
      if (!suministrosSnapshot.empty) {
        const ultimoSuministro = suministrosSnapshot.docs[0].data();
        if (ultimoSuministro.precioAguaM3Calculado) precioM3 = ultimoSuministro.precioAguaM3Calculado;
      }
      setPrecioAguaM3(precioM3);

      const consumoAguaM3 = (depto.lectura_actual_contometro && depto.lectura_anterior_contometro) ? Math.max(0, depto.lectura_actual_contometro - depto.lectura_anterior_contometro) : 0;
      const costoAguaSoles = precioM3 !== null ? consumoAguaM3 * precioM3 : 0;

      const cargos: CargoItem[] = [];
      if (costoAguaSoles > 0 && precioM3 !== null) {
        cargos.push({ concepto: `Consumo agua (${consumoAguaM3.toFixed(3)} m³ @ S/. ${precioM3.toFixed(3)}/m³)`, monto: costoAguaSoles.toFixed(2) });
      }

      const conceptosCollRef = collection(db, `condominios/${selectedCondominio.id}/conceptos_gasto`);
      const today = new Date(); const start = startOfMonth(today); const end = endOfMonth(today);
      const qConceptos = query(conceptosCollRef, where("fechaCreacion", ">=", start), where("fechaCreacion", "<=", end), orderBy("fechaCreacion", "desc"));
      const conceptosSnap = await getDocs(qConceptos);

      conceptosSnap.docs.forEach(docSnap => {
        const concepto = docSnap.data() as ConceptoHistorialItem;
        let aplica = false;
        if (concepto.aplicableA === 'condominio') aplica = true;
        else if (concepto.aplicableA === 'etapa' && concepto.etapasSeleccionadasIds?.includes(depto.etapaId || '')) aplica = true;
        else if (concepto.aplicableA === 'torre' && concepto.etapaUnicaFiltroTorresId === depto.etapaId && concepto.torresSeleccionadasIds?.includes(depto.torreId || '')) aplica = true;

        if (aplica && typeof concepto.montoGasto === 'number') {
          let montoConceptoParaDepto = 0;
          if (concepto.tipoCalculoMonto === 'porcentaje' && depto.participacion) {
            const participacionNum = parseFloat(depto.participacion);
            if (!isNaN(participacionNum)) {
              montoConceptoParaDepto = (participacionNum / 100) * concepto.montoGasto;
            }
          } else if (concepto.tipoCalculoMonto === 'division' && typeof concepto.montoPorDepartamentoCalculado === 'number') {
            montoConceptoParaDepto = concepto.montoPorDepartamentoCalculado;
          }
          
          let nombreConceptoDisplay = concepto.conceptoGeneral;
          if (concepto.tipoConcepto === 'suministro_energia' && concepto.numeroSuministro) {
              nombreConceptoDisplay += ` (Suministro: ${concepto.numeroSuministro})`;
          }

          cargos.push({ concepto: nombreConceptoDisplay, monto: montoConceptoParaDepto.toFixed(2) });
        }
      });
      
      let deudaAnteriorTotal = 0;
      if (depto.etapaId && depto.torreId && depto.id) {
          const today = new Date();
          const emissionDay = billingConfig?.diaEmision || 1;
          let refDate = today;
          if (today.getDate() < emissionDay) {
              refDate = addMonths(today, -1);
          }
          const currentPeriodString = format(refDate, "MMMM yyyy", { locale: es });

          const historicalReceiptsRef = collection(db, `condominios/${selectedCondominio.id}/etapas/${depto.etapaId}/torres/${depto.torreId}/departamentos/${depto.id}/recibos_historicos`);
          const qHistorical = query(historicalReceiptsRef, where('estado', 'in', ['Pendiente', 'Vencido']));
          const historicalSnapshot = await getDocs(qHistorical);

          historicalSnapshot.forEach(doc => {
              const reciboData = doc.data();
              const reciboPeriodo = reciboData.periodo?.toLowerCase() || '';
              if (reciboPeriodo && reciboPeriodo !== currentPeriodString.toLowerCase()) {
                  deudaAnteriorTotal += (Number(reciboData.montoTotal) || 0) + (Number(reciboData.morasAcumuladas) || 0);
              }
          });
      }

      if (deudaAnteriorTotal > 0) {
        cargos.push({ concepto: 'Deuda Anterior', monto: deudaAnteriorTotal.toFixed(2) });
      }

      const totalAPagar = cargos.reduce((sum, cargo) => sum + parseFloat(cargo.monto), 0);

      setCalculatedReceiptData({
        consumo: { anterior: `${depto.lectura_anterior_contometro?.toFixed(3) || 'N/A'} m³`, actual: `${depto.lectura_actual_contometro?.toFixed(3) || 'N/A'} m³`, total: `${consumoAguaM3.toFixed(3)} m³`, totalNumerico: consumoAguaM3 },
        cargos: cargos,
        totalAPagar: totalAPagar.toFixed(2),
      });
    } catch (error) { 
      console.error("Error al Calcular Recibo:", error);
      toast({ title: "Error al Calcular Recibo", variant: "destructive" }); 
    }
    finally { setIsLoadingCalculations(false); }
  }, [selectedCondominio, toast, billingConfig]);

  useEffect(() => {
    const depto = registeredDepartamentos.find(d => `${d.etapaId}-${d.torreId}-${d.id}` === selectedDepartamentoId);
    setCurrentDepartamento(depto);
    if (depto && billingConfig) {
      calculateReceiptForDepartment(depto);
    } else {
      setCalculatedReceiptData(null);
    }
  }, [selectedDepartamentoId, registeredDepartamentos, calculateReceiptForDepartment, billingConfig]);
  
  const handleDownloadPdf = async () => {
    setIsGeneratingPdf(true);
    if (!currentDepartamento || !calculatedReceiptData) {
      toast({ title: "Error", description: "No hay datos de recibo para generar el PDF.", variant: "destructive" });
      setIsGeneratingPdf(false);
      return;
    }
    const computedStyle = getComputedStyle(document.documentElement);
    const themeColors: ThemeColorsPDF = {
      primary: [222.2, 47.4, 11.2], primaryForeground: [210, 40, 98],
      secondaryRgb: [210, 40, 96.1], secondaryForeground: [222.2, 47.4, 11.2],
      mutedRgb: [210, 40, 96.1], mutedForeground: [215.4, 16.3, 46.9],
      accent: [210, 40, 96.1], accentForeground: [222.2, 47.4, 11.2],
      foregroundRgb: [222.2, 84, 4.9], borderRgb: [214.3, 31.8, 91.4]
    };
    try {
      const pdfDoc = await generateReciboPDF({
        condominio: selectedCondominio, departamento: currentDepartamento,
        receiptDates: calculatedReceiptDates, totalArea: currentDepartamento.unidades.reduce((s, u) => s + u.area, 0),
        consumo: calculatedReceiptData.consumo, cargos: calculatedReceiptData.cargos,
        totalAPagar: calculatedReceiptData.totalAPagar, themeColors
      });
      if (!pdfDoc) throw new Error("Fallo en la generación del PDF.");
      const fileName = `Recibo_${selectedCondominio?.nombre.replace(/\s+/g, '_')}_${currentDepartamento.id}.pdf`;
      pdfDoc.save(fileName);
      toast({ title: "PDF descargado", description: `Se ha descargado ${fileName}` });
    } catch (error) { toast({ title: "Error al generar PDF", variant: "destructive" }); }
    finally { setIsGeneratingPdf(false); }
  };


  return (
    <div className="flex flex-col gap-6">
      <div className="bg-secondary p-4 rounded-2xl shadow-md print:hidden">
        <div className="flex items-center gap-3"><ScrollText className="h-7 w-7 text-primary" /><h1 className="text-2xl font-bold text-foreground">Recibo de Usuario</h1></div>
      </div>
      <Card className="mx-auto w-full shadow-lg max-w-4xl print:shadow-none print:border-none print:max-w-full">
        <CardHeader className="print:hidden">
          <CardTitle>Visualización y Descarga de Recibo</CardTitle>
          <CardDescription>Selecciona un departamento para ver sus detalles y generar el recibo en formato PDF.</CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          {isLoadingCondominioContext ? (
            <div className="flex flex-col items-center justify-center h-40"><Loader2 className="h-8 w-8 animate-spin text-primary mb-3" /><p className="text-muted-foreground">Cargando...</p></div>
          ) : !selectedCondominio ? (
            <div className="flex flex-col items-center text-center gap-4 py-8"><AlertTriangle className="h-12 w-12 text-amber-500" /><p className="text-lg font-semibold">No hay condominio seleccionado</p>{role === 'gerente' && (<Link href="/condominio" passHref><Button variant="outline"><Building className="mr-2 h-4 w-4" /> Ir a Gestión</Button></Link>)}</div>
          ) : (
            <>
              <div className="grid grid-cols-1 items-center gap-2 mb-6 print:hidden">
                <Select onValueChange={setSelectedDepartamentoId} value={selectedDepartamentoId} disabled={isLoadingDepartamentos || registeredDepartamentos.length === 0}>
                  <SelectTrigger className="flex-1 min-w-[200px] text-sm"><SelectValue placeholder={isLoadingDepartamentos ? "Cargando..." : (registeredDepartamentos.length === 0 ? "No hay deptos." : "Seleccionar Departamento")} /></SelectTrigger>
                  <SelectContent>
                    {registeredDepartamentos.map((depto) => {
                      const compositeId = `${depto.etapaId}-${depto.torreId}-${depto.id}`;
                      return (<SelectItem key={compositeId} value={compositeId} className="text-sm">{`${depto.etapaNombre} / ${depto.torreNombre} / ${depto.numeroDepto} (${depto.nombreCliente})`}</SelectItem>);
                    })}
                  </SelectContent>
                </Select>
              </div>

              {(isLoadingDepartamentos || isLoadingCalculations) && selectedDepartamentoId ? (
                <div className="flex justify-center items-center py-8 print:hidden"><Loader2 className="h-8 w-8 animate-spin text-primary" /><p className="ml-3 text-muted-foreground">Cargando detalles del recibo...</p></div>
              ) : currentDepartamento && calculatedReceiptData ? (
                <>
                  <ReciboPreview
                    id="recibo-preview"
                    selectedCondominio={selectedCondominio}
                    currentDepartamento={currentDepartamento}
                    calculatedReceiptDates={calculatedReceiptDates}
                    isLoadingBillingConfig={isLoadingBillingConfig}
                    totalAreaPropiedadesCliente={currentDepartamento.unidades.reduce((s, u) => s + u.area, 0)}
                    consumoData={calculatedReceiptData.consumo}
                    cargosData={calculatedReceiptData.cargos}
                    totalAPagarData={calculatedReceiptData.totalAPagar}
                    verificacionImagenUrl={currentDepartamento.url_foto_lectura_actual}
                    verificacionImagenUrlAnterior={currentDepartamento.url_foto_lectura_anterior}
                    precioAguaM3={precioAguaM3}
                  />
                  <CardFooter className="pt-8 flex justify-end print:hidden">
                    <Button onClick={handleDownloadPdf} disabled={isGeneratingPdf} className="w-full sm:w-auto text-base py-3 px-6" size="lg">
                      {isGeneratingPdf ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Download className="mr-2 h-5 w-5" />}
                      {isGeneratingPdf ? 'Generando PDF...' : 'Descargar Recibo en PDF'}
                    </Button>
                  </CardFooter>
                </>
              ) : (
                <p className="text-center text-muted-foreground py-6 print:hidden">{selectedDepartamentoId ? 'Cargando datos...' : 'Selecciona un departamento para ver su recibo.'}</p>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

