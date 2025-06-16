
// src/app/(authenticated)/recibo-usuario/page.tsx
"use client";
import * as React from 'react';
import Link from 'next/link';
import { ScrollText, AlertTriangle, Building, Loader2, Download, Mail } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery, doc, getDoc, Timestamp, orderBy } from 'firebase/firestore';
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import type { ConceptoHistorialItem as ConceptoGastoData } from '@/hooks/useFacturacionIndividualLogic';


import ReciboPreview from '@/components/recibo/ReciboPreview';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';


// Definición de interfaces para mantener la claridad del código
export interface UnidadInmobiliariaPDF {
  tipo: string;
  numero: string;
  area: number;
}
export interface DepartamentoInfoPDF {
  id: string;
  nombreCliente: string;
  numeroDepto: string;
  unidades: UnidadInmobiliariaPDF[];
  etapaId?: string; 
  torreId?: string; 
  etapaNombre?: string;
  torreNombre?: string;
  correo?: string;
  celular?: string;
  url_foto_lectura_actual?: string;
  url_foto_lectura_anterior?: string;
  participacion?: string; 
  lectura_actual_contometro?: number | null;
  lectura_anterior_contometro?: number | null;
}
export interface CondominioInfoPDF {
  nombre: string;
  nombreTitularCuenta?: string;
  bancoRecaudacion?: string;
  cuentaRecaudacion?: string;
  cci?: string;
  direccion?: string;
  logoReciboUrl?: string;
}

interface BillingConfigFromDB {
    diaEmision?: number;
    diaVencimiento?: number;
    updatedAt?: Timestamp;
}

interface BillingConfig {
    diaEmision?: number;
    diaVencimiento?: number;
}

export interface CalculatedReceiptDates {
    currentMonthEmissionDate?: string;
    currentMonthDueDate?: string;
}

export interface ConsumoData {
  anterior: string;
  actual: string;
  total: string; 
  totalNumerico: number; 
}

export interface CargoItem {
  concepto: string;
  monto: string; 
}

interface DocumentoMesConceptos { 
  precioAguaM3?: number | null;
  precioAguaUpdatedAt?: Timestamp;
}


export default function ReciboUsuarioPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio: isLoadingCondominioContext } = useCondominio();
  const { toast } = useToast();

  const [registeredDepartamentos, setRegisteredDepartamentos] = React.useState<DepartamentoInfoPDF[]>([]);
  const [isLoadingDepartamentos, setIsLoadingDepartamentos] = React.useState(true);
  const [selectedDepartamentoId, setSelectedDepartamentoId] = React.useState<string | undefined>();
  const [isGeneratingPdf, setIsGeneratingPdf] = React.useState(false);

  const [billingConfig, setBillingConfig] = React.useState<BillingConfig | null>(null);
  const [isLoadingBillingConfig, setIsLoadingBillingConfig] = React.useState(true);
  const [calculatedReceiptDates, setCalculatedReceiptDates] = React.useState<CalculatedReceiptDates | null>(null);

  const [precioAguaM3, setPrecioAguaM3] = React.useState<number | null>(null);
  const [isLoadingPrecioAguaM3, setIsLoadingPrecioAguaM3] = React.useState(true);
  
  const [conceptosDelMes, setConceptosDelMes] = React.useState<ConceptoGastoData[]>([]);
  const [isLoadingConceptos, setIsLoadingConceptos] = React.useState(true);


  const calculateSafeDate = (year: number, month: number, day: number): Date => {
    const date = new Date(year, month, day);
    if (date.getMonth() !== month) {
        return new Date(year, month + 1, 0);
    }
    return date;
  };

  React.useEffect(() => {
    if (!selectedCondominio || !selectedCondominio.id) {
      setIsLoadingDepartamentos(false); setRegisteredDepartamentos([]); setSelectedDepartamentoId(undefined);
      setBillingConfig(null); setCalculatedReceiptDates(null); setIsLoadingBillingConfig(false);
      setPrecioAguaM3(null); setIsLoadingPrecioAguaM3(false);
      setConceptosDelMes([]); setIsLoadingConceptos(false);
      return;
    }

    const fetchAllData = async () => {
        setIsLoadingBillingConfig(true); setIsLoadingDepartamentos(true); setIsLoadingPrecioAguaM3(true); setIsLoadingConceptos(true);

        try {
            const configDocRef = doc(db, `condominios/${selectedCondominio.id}/configuracion/facturacion`);
            const configSnap = await getDoc(configDocRef);
            if (configSnap.exists()) {
                const data = configSnap.data() as BillingConfigFromDB;
                setBillingConfig({ diaEmision: data.diaEmision, diaVencimiento: data.diaVencimiento });
            } else {
                setBillingConfig(null);
                toast({ title: "Advertencia", description: "No se encontró config. de facturación.", variant: "default" });
            }
        } catch (error) { console.error("Error fetching billing config:", error); setBillingConfig(null); toast({ title: "Error", description: "No se pudo cargar config. de facturación.", variant: "destructive" });
        } finally { setIsLoadingBillingConfig(false); }

        const today = new Date(); const currentYear = today.getFullYear(); const currentMonthStr = (today.getMonth() + 1).toString().padStart(2, '0');
        const currentYearMonth = `${currentYear}-${currentMonthStr}`;
        const precioDocPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}`;
        try {
            const precioDocSnap = await getDoc(doc(db, precioDocPath));
            if (precioDocSnap.exists()) {
                const data = precioDocSnap.data() as DocumentoMesConceptos;
                setPrecioAguaM3((data.precioAguaM3 !== undefined && data.precioAguaM3 !== null && !isNaN(data.precioAguaM3)) ? data.precioAguaM3 : null);
            } else { setPrecioAguaM3(null); }
        } catch (error) { console.error("Error fetching precio del agua:", error); setPrecioAguaM3(null); toast({ title: "Error al Cargar Precio del Agua", variant: "destructive" });
        } finally { setIsLoadingPrecioAguaM3(false); }
        
        const conceptosItemsPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}/items`;
        const conceptosCollRef = collection(db, conceptosItemsPath);
        const qConceptos = firestoreQuery(conceptosCollRef, orderBy("fechaCreacion", "asc"));
        try {
            const conceptosSnap = await getDocs(qConceptos);
            const fetchedConceptos: ConceptoGastoData[] = conceptosSnap.docs.map(d => ({ id: d.id, ...d.data() } as ConceptoGastoData));
            setConceptosDelMes(fetchedConceptos);
        } catch (error) {
            console.error("Error fetching conceptos del mes:", error);
            setConceptosDelMes([]);
            toast({ title: "Error al Cargar Conceptos de Gasto", variant: "destructive" });
        } finally { setIsLoadingConceptos(false); }

        const allDepts: DepartamentoInfoPDF[] = [];
        try {
          const etapasCollectionRef = collection(db, "condominios", selectedCondominio.id!, "etapas");
          const etapasSnapshot = await getDocs(etapasCollectionRef);
          for (const etapaDoc of etapasSnapshot.docs) {
            const etapaData = etapaDoc.data();
            const torresCollectionRef = collection(db, "condominios", selectedCondominio.id!, "etapas", etapaDoc.id, "torres");
            const torresSnapshot = await getDocs(torresCollectionRef);
            for (const torreDoc of torresSnapshot.docs) {
              const torreData = torreDoc.data();
              const deptosCollectionRef = collection(db, "condominios", selectedCondominio.id!, "etapas", etapaDoc.id, "torres", torreDoc.id, "departamentos");
              const deptosSnapshot = await getDocs(deptosCollectionRef);
              deptosSnapshot.forEach((deptoDocSnap) => {
                const data = deptoDocSnap.data() as FirestoreDepartamentoData;
                let participacionString = "0.00"; 
                if (selectedCondominio?.porcentaje && selectedCondominio?.metrajeCondominio && selectedCondominio.metrajeCondominio > 0 && data.unidadesAdicionales) {
                    const totalMetrosDept = data.unidadesAdicionales.reduce((sum, u) => sum + (Number(u.metrosCuadrados) || 0), 0);
                    if (totalMetrosDept > 0) {
                        const percentage = (totalMetrosDept / selectedCondominio.metrajeCondominio) * 100;
                        participacionString = String(Number(percentage.toFixed(4))); 
                    }
                }

                allDepts.push({
                  id: deptoDocSnap.id, etapaId: etapaDoc.id, torreId: torreDoc.id,
                  nombreCliente: data.propietarioNombre, numeroDepto: data.numero,
                  unidades: (data.unidadesAdicionales || []).map(u => ({ tipo: u.tipo, numero: u.numero, area: u.metrosCuadrados })),
                  etapaNombre: etapaData.nombre?.replace(/^Etapa\s+/i, '').trim() || 'N/A',
                  torreNombre: torreData.nombre?.replace(/^Torre\s+/i, '').trim() || 'N/A',
                  correo: data.correo, celular: data.celular,
                  url_foto_lectura_actual: data.url_foto_lectura_actual, url_foto_lectura_anterior: data.url_foto_lectura_anterior,
                  participacion: participacionString,
                  lectura_actual_contometro: data.lectura_actual_contometro, lectura_anterior_contometro: data.lectura_anterior_contometro,
                });
              });
            }
          }
          allDepts.sort((a,b) => { 
            const etapaComp = (a.etapaNombre || '').localeCompare(b.etapaNombre || ''); if (etapaComp !== 0) return etapaComp;
            const torreComp = (a.torreNombre || '').localeCompare(b.torreNombre || ''); if (torreComp !== 0) return torreComp;
            return (a.numeroDepto || '').localeCompare(b.numeroDepto || '');
          });
          setRegisteredDepartamentos(allDepts);
          if (allDepts.length > 0 && !allDepts.find(d => d.id === selectedDepartamentoId)) { /* setSelectedDepartamentoId(allDepts[0].id); */ } 
          else if (allDepts.length === 0) { setSelectedDepartamentoId(undefined); }
        } catch (error) { console.error("Error fetching departamentos:", error); toast({ title: "Error al Cargar Departamentos", variant: "destructive" }); setRegisteredDepartamentos([]); setSelectedDepartamentoId(undefined);
        } finally { setIsLoadingDepartamentos(false); }
      };
      fetchAllData();
  }, [selectedCondominio, toast, selectedDepartamentoId]);

  React.useEffect(() => {
    if (billingConfig && billingConfig.diaEmision && billingConfig.diaVencimiento) {
        const today = new Date(); const currentYear = today.getFullYear(); const currentMonth = today.getMonth();
        const emissionDate = calculateSafeDate(currentYear, currentMonth, billingConfig.diaEmision);
        const dueDate = calculateSafeDate(currentYear, currentMonth, billingConfig.diaVencimiento);
        const formatOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' };
        setCalculatedReceiptDates({
            currentMonthEmissionDate: new Intl.DateTimeFormat('es-ES', formatOptions).format(emissionDate),
            currentMonthDueDate: new Intl.DateTimeFormat('es-ES', formatOptions).format(dueDate),
        });
    } else { setCalculatedReceiptDates(null); }
  }, [billingConfig]);


  const currentDepartamento = React.useMemo(() =>
    registeredDepartamentos.find(d => d.id === selectedDepartamentoId),
    [selectedDepartamentoId, registeredDepartamentos]
  );

  const totalAreaPropiedadesCliente = React.useMemo(() => {
    if (!currentDepartamento?.unidades) return 0;
    return currentDepartamento.unidades.reduce((sum, unidad) => sum + (Number(unidad.area) || 0), 0);
  }, [currentDepartamento]);

  const consumoDataCalculado = React.useMemo<ConsumoData>(() => {
    if (!currentDepartamento) return { anterior: "Sin Lectura", actual: "Sin Lectura", total: "0 m³", totalNumerico: 0 };
    const lecturaActualNum = currentDepartamento.lectura_actual_contometro; const lecturaAnteriorNum = currentDepartamento.lectura_anterior_contometro;
    
    const formatReading = (val?: number | null) => (typeof val === 'number' && !isNaN(val)) ? `${String(Number(val.toFixed(3)))} m³` : "Sin Lectura";
    const actualStr = formatReading(lecturaActualNum);
    const anteriorStr = formatReading(lecturaAnteriorNum);

    let totalStr = "0 m³"; let totalNum = 0;
    if (typeof lecturaActualNum === 'number' && typeof lecturaAnteriorNum === 'number' && !isNaN(lecturaActualNum) && !isNaN(lecturaAnteriorNum)) {
      const consumo = lecturaActualNum - lecturaAnteriorNum;
      if (consumo >= 0) { totalNum = consumo; totalStr = `${String(Number(consumo.toFixed(3)))} m³`; } 
      else { totalStr = "Inválido"; }
    } else if (actualStr !== "Sin Lectura" && anteriorStr === "Sin Lectura") { totalStr = "N/A"; } 
      else if (actualStr === "Sin Lectura" && anteriorStr !== "Sin Lectura") { totalStr = "N/A"; }
    return { anterior: anteriorStr, actual: actualStr, total: totalStr, totalNumerico: totalNum };
  }, [currentDepartamento]);

  const cargosDataDinamicos = React.useMemo<CargoItem[]>(() => {
    const cargos: CargoItem[] = [];
    if (!currentDepartamento || !selectedCondominio) return cargos;

    // 1. Cargo por Consumo de Agua
    const precioM3Actual = (precioAguaM3 !== null && precioAguaM3 > 0) ? precioAguaM3 : 0;
    const consumoTotalNumericoStr = String(Number(consumoDataCalculado.totalNumerico.toFixed(3)));
    const montoConsumoAgua = consumoDataCalculado.totalNumerico * precioM3Actual;
    const conceptoAgua = `Consumo de agua (${consumoTotalNumericoStr} m³ @ S/. ${precioM3Actual.toFixed(2)} por m³)`;
    cargos.push({ concepto: conceptoAgua, monto: montoConsumoAgua.toFixed(2) });

    // 2. Otros Conceptos de Gasto
    conceptosDelMes.forEach(concepto => {
      let aplica = false;
      if (concepto.aplicableA === 'condominio') { aplica = true; }
      else if (concepto.aplicableA === 'etapa' && concepto.etapaSeleccionadaId === currentDepartamento.etapaId) { aplica = true; }
      else if (concepto.aplicableA === 'torre' && concepto.torreSeleccionadaId === currentDepartamento.torreId && concepto.etapaSeleccionadaId === currentDepartamento.etapaId) { aplica = true; }

      if (aplica) {
        let montoCalculadoConcepto = 0;
        if (concepto.tipoCalculoMonto === 'porcentaje' && typeof concepto.montoGasto === 'number' && !isNaN(concepto.montoGasto)) {
          const participacionNum = parseFloat(currentDepartamento.participacion || "0");
          if (!isNaN(participacionNum) && participacionNum > 0) {
            montoCalculadoConcepto = (participacionNum / 100) * concepto.montoGasto;
          }
        } else { // 'division' or tipoCalculoMonto is undefined/empty
           montoCalculadoConcepto = (typeof concepto.montoPorDepartamentoCalculado === 'number' && !isNaN(concepto.montoPorDepartamentoCalculado)) 
             ? concepto.montoPorDepartamentoCalculado 
             : 0; // Default to 0 if montoPorDepartamentoCalculado is not a valid number
        }
        
        let nombreConceptoDisplay = concepto.conceptoGeneral;
        if (concepto.tipoConcepto === 'suministro' && concepto.numeroSuministro) {
          nombreConceptoDisplay += ` (Suministro: ${concepto.numeroSuministro})`;
        }
        // For 'cuota' and 'otros', nombreConceptoDisplay remains concepto.conceptoGeneral as per new requirement

        cargos.push({ concepto: nombreConceptoDisplay, monto: montoCalculadoConcepto.toFixed(2) });
      }
    });
    return cargos;
  }, [currentDepartamento, selectedCondominio, conceptosDelMes, precioAguaM3, consumoDataCalculado.totalNumerico]);

  const totalAPagarDataDinamico = React.useMemo<string>(() => {
    return cargosDataDinamicos.reduce((sum, cargo) => sum + parseFloat(cargo.monto), 0).toFixed(2);
  }, [cargosDataDinamicos]);


async function getImageAsBase64(url: string): Promise<string | null> {
    if (!url) return null;
    try {
        const response = await fetch(`/api/image-proxy?url=${encodeURIComponent(url)}`);
        if (!response.ok) { throw new Error(`Proxy status: ${response.status}`); }
        const data = await response.json(); return data.dataUrl;
    } catch (error: any) { console.error(`jsPDF: Error fetching image via proxy for url ${url}:`, error.message);
        toast({ title: "Advertencia Imagen", description: `No se pudo cargar una imagen para el PDF. Error: ${error.message}`, variant: "default", duration: 7000 });
        return null;
    }
}

  const handleDownloadPdf = async () => {
    if (!selectedCondominio || !currentDepartamento || !calculatedReceiptDates?.currentMonthEmissionDate || !calculatedReceiptDates?.currentMonthDueDate) {
      toast({ title: "Datos incompletos", description: "No se pueden generar el PDF sin todos los datos necesarios.", variant: "destructive" }); return;
    }
    setIsGeneratingPdf(true); toast({ title: "Generando PDF..." });

    try {
      const doc = new jsPDF({ orientation: 'p', unit: 'pt', format: 'a4' });
      const pageHeight = doc.internal.pageSize.getHeight();
      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 30; let currentY = margin;

      const logoBase64 = selectedCondominio.logoReciboUrl ? await getImageAsBase64(selectedCondominio.logoReciboUrl) : null;
      if (logoBase64) {
          const imgProps = doc.getImageProperties(logoBase64);
          const aspectRatio = imgProps.width / imgProps.height;
          const logoHeight = 40; const logoWidth = logoHeight * aspectRatio;
          doc.addImage(logoBase64, 'PNG', margin, currentY, logoWidth, logoHeight);
      } else {
          doc.setFontSize(10).text("LOGO", margin, currentY + 20);
      }

      doc.setFontSize(14).setFont(undefined, 'bold').text(selectedCondominio.nombre || "Condominio", margin + (logoBase64 ? 60 : 40), currentY + 15);
      doc.setFontSize(8).setFont(undefined, 'normal').text("Corperuone Servicios Generales S.a.C.S.", margin + (logoBase64 ? 60 : 40), currentY + 28);
      doc.setFontSize(14).setFont(undefined, 'bold').text("RECIBO DE SERVICIOS", pageWidth - margin, currentY + 20, { align: 'right' });
      currentY += 50;
      doc.setDrawColor(200).line(margin, currentY, pageWidth - margin, currentY); currentY += 15;

      doc.setFontSize(10).setFont(undefined, 'bold').text("Cliente:", margin, currentY);
      doc.setFontSize(10).setFont(undefined, 'normal').text(currentDepartamento.nombreCliente || "N/A", margin + 50, currentY);
      doc.setFontSize(10).setFont(undefined, 'bold').text("Detalles del Recibo:", pageWidth / 2, currentY); currentY += 12;
      
      let ubicacionString = "";
      if (currentDepartamento.etapaNombre && currentDepartamento.etapaNombre !== 'N/A') ubicacionString += `Etapa - ${currentDepartamento.etapaNombre} `;
      if (currentDepartamento.torreNombre && currentDepartamento.torreNombre !== 'N/A') ubicacionString += `Torre - ${currentDepartamento.torreNombre} `;
      ubicacionString += `Dpto - ${currentDepartamento.numeroDepto || "N/A"}`;
      doc.setFontSize(10).setFont(undefined, 'normal').text(ubicacionString, margin + 50, currentY);

      doc.setFontSize(10).setFont(undefined, 'normal').text(`Fecha Emisión: ${calculatedReceiptDates.currentMonthEmissionDate}`, pageWidth / 2 + 80, currentY, {align: 'right'}); currentY += 12;
      
      doc.setFontSize(10).setFont(undefined, 'normal').text(`Vence: ${calculatedReceiptDates.currentMonthDueDate}`, pageWidth / 2 + 80, currentY, {align: 'right'}); currentY += 12;
      
      doc.setFontSize(10).setFont(undefined, 'normal').text(`Participación: ${currentDepartamento.participacion ? parseFloat(currentDepartamento.participacion).toFixed(4) + '%' : "N/A"}`, pageWidth / 2 + 80, currentY, {align: 'right'}); currentY += 15;


      const verificacionImageWidth = (pageWidth - 2 * margin - 10) / 2;
      const verificacionImageHeight = verificacionImageWidth * (3/4);
      let imageYPosition = currentY;

      doc.setFontSize(10).setFont(undefined, 'bold').text("Lectura Anterior", margin, imageYPosition); imageYPosition += 12;
      doc.setFontSize(8).setFont(undefined, 'normal').text("Foto contómetro mes anterior", margin, imageYPosition); imageYPosition += 10;
      if (currentDepartamento.url_foto_lectura_anterior) {
        const imgAnteriorBase64 = await getImageAsBase64(currentDepartamento.url_foto_lectura_anterior);
        if (imgAnteriorBase64) doc.addImage(imgAnteriorBase64, 'JPEG', margin, imageYPosition, verificacionImageWidth, verificacionImageHeight); else doc.text("No disponible", margin, imageYPosition + verificacionImageHeight / 2);
      } else { doc.setFillColor(230,230,230).rect(margin, imageYPosition, verificacionImageWidth, verificacionImageHeight, 'F'); doc.setTextColor(150,150,150).text("FOTO ANTERIOR", margin + verificacionImageWidth/2, imageYPosition + verificacionImageHeight/2, {align: 'center', baseline: 'middle'}); doc.setTextColor(0,0,0); }

      let imageYPositionActual = currentY;
      doc.setFontSize(10).setFont(undefined, 'bold').text("Lectura Actual", margin + verificacionImageWidth + 10, imageYPositionActual); imageYPositionActual += 12;
      doc.setFontSize(8).setFont(undefined, 'normal').text("Foto contómetro mes actual", margin + verificacionImageWidth + 10, imageYPositionActual); imageYPositionActual += 10;
      if (currentDepartamento.url_foto_lectura_actual) {
        const imgActualBase64 = await getImageAsBase64(currentDepartamento.url_foto_lectura_actual);
        if (imgActualBase64) doc.addImage(imgActualBase64, 'JPEG', margin + verificacionImageWidth + 10, imageYPositionActual, verificacionImageWidth, verificacionImageHeight); else doc.text("No disponible", margin + verificacionImageWidth + 10, imageYPositionActual + verificacionImageHeight / 2);
      } else { doc.setFillColor(230,230,230).rect(margin + verificacionImageWidth + 10, imageYPositionActual, verificacionImageWidth, verificacionImageHeight, 'F'); doc.setTextColor(150,150,150).text("FOTO ACTUAL", margin + verificacionImageWidth + 10 + verificacionImageWidth/2, imageYPositionActual + verificacionImageHeight/2, {align: 'center', baseline: 'middle'}); doc.setTextColor(0,0,0); }
      currentY = Math.max(imageYPosition, imageYPositionActual) + verificacionImageHeight + 15;

      const tableStartY = currentY;
      autoTable(doc, {
        startY: tableStartY,
        head: [['Detalle de Consumo (Agua)', 'Valor']],
        body: [['LECT. ANTERIOR', consumoDataCalculado.anterior], ['LECT. ACTUAL', consumoDataCalculado.actual], ['CONSUMO TOTAL', consumoDataCalculado.total]],
        theme: 'grid', headStyles: { fillColor: [220, 220, 255], textColor: [0,0,0], fontStyle: 'bold' },
        footStyles: { fillColor: [220, 220, 255], textColor: [0,0,0], fontStyle: 'bold' },
        columnStyles: { 1: { halign: 'right' } },
        tableWidth: (pageWidth - 2 * margin - 10) / 2,
        margin: { left: margin, right: pageWidth / 2 + 5 }
      });

      autoTable(doc, {
        startY: tableStartY,
        head: [['Detalle de Cargos', 'Monto (S/.)']],
        body: cargosDataDinamicos.map(cargo => [cargo.concepto, cargo.monto]),
        theme: 'grid', headStyles: { fillColor: [220, 255, 220], textColor: [0,0,0], fontStyle: 'bold' },
        columnStyles: { 1: { halign: 'right' } },
        tableWidth: (pageWidth - 2 * margin - 10) / 2,
        margin: { left: pageWidth / 2 + 5, right: margin }
      });
      currentY = (doc as any).lastAutoTable.finalY + 15;

      doc.setFillColor(50, 50, 150).rect(margin, currentY, pageWidth - 2 * margin, 30, 'F');
      doc.setFontSize(12).setFont(undefined, 'bold').setTextColor(255,255,255).text("TOTAL A PAGAR", margin + 10, currentY + 20);
      doc.setFontSize(12).setFont(undefined, 'bold').setTextColor(255,255,255).text(`S/. ${totalAPagarDataDinamico}`, pageWidth - margin - 10, currentY + 20, { align: 'right' });
      currentY += 45;

      // Sección de Pagos
      doc.setFontSize(10).setFont(undefined, 'bold').text("Lugares de Pago:", margin, currentY); currentY += 12;
      doc.setFontSize(9).setFont(undefined, 'normal').text("- Administración del Condominio", margin, currentY); currentY += 10;
      doc.setFontSize(9).setFont(undefined, 'normal').text("- Banca por Internet (BCP, Interbank, etc.)", margin, currentY); currentY += 15;

      doc.setFillColor(240,240,240).rect(pageWidth / 2 + 5, currentY - 40, (pageWidth - 2*margin - 10) / 2, 55, 'F');
      doc.setFontSize(9).setFont(undefined, 'bold').text("Datos para Pago:", pageWidth / 2 + 15, currentY - 30);
      doc.setFontSize(8).setFont(undefined, 'normal').text(`Titular: ${selectedCondominio.nombreTitularCuenta || "N/A"}`, pageWidth / 2 + 15, currentY - 18);
      doc.setFontSize(8).setFont(undefined, 'normal').text(`Banco: ${selectedCondominio.bancoRecaudacion || "N/A"}`, pageWidth / 2 + 15, currentY - 8);
      doc.setFontSize(8).setFont(undefined, 'normal').text(`Cuenta: ${selectedCondominio.cuentaRecaudacion || "N/A"}`, pageWidth / 2 + 15, currentY + 2);
      doc.setFontSize(8).setFont(undefined, 'normal').text(`CCI: ${selectedCondominio.cci || "N/A"}`, pageWidth / 2 + 15, currentY + 12);
      currentY += 25;
      
      doc.setFontSize(7).setTextColor(150).text("Corperuone Servicios Generales S.a.C.S. - Todos los derechos reservados.", pageWidth / 2, pageHeight - margin + 10, { align: 'center' });

      doc.save(`Recibo_${(currentDepartamento.nombreCliente || "Cliente").replace(/\s+/g, '_')}_${currentDepartamento.numeroDepto}.pdf`);
      toast({ title: "PDF Generado" });
    } catch (error: any) { console.error("Error al generar PDF:", error); toast({ title: "Error al Generar PDF", description: error.message || "Ocurrió un error inesperado.", variant: "destructive" });
    } finally { setIsGeneratingPdf(false); }
  };


  const handleSendEmail = () => { 
      if (!currentDepartamento?.correo) {
          toast({ title: "Correo no disponible", description: "Este departamento no tiene un correo electrónico registrado.", variant: "destructive"});
          return;
      }
      const subject = `Recibo de Servicios - Condominio ${selectedCondominio?.nombre || ''} - Depto ${currentDepartamento.numeroDepto}`;
      const body = `Estimado(a) ${currentDepartamento.nombreCliente || 'Residente'},\n\nAdjunto encontrará su recibo de servicios para el departamento ${currentDepartamento.numeroDepto}.\n\nSaludos,\nLa Administración\nCondominio ${selectedCondominio?.nombre || ''}`;
      const mailtoLink = `mailto:${currentDepartamento.correo}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      window.location.href = mailtoLink;
      toast({ title: "Cliente de Correo Abierto", description: "Prepara el correo y adjunta el PDF descargado."});
  };
  const canDownloadOrEmail = !isLoadingDepartamentos && currentDepartamento && selectedCondominio && !isLoadingCondominioContext && !isLoadingBillingConfig && calculatedReceiptDates && !isLoadingPrecioAguaM3 && !isLoadingConceptos && !isGeneratingPdf;
  
  const condominioParaPreview: CondominioInfoPDF | null = selectedCondominio ? { 
      nombre: selectedCondominio.nombre,
      direccion: selectedCondominio.direccion,
      nombreTitularCuenta: selectedCondominio.nombreTitularCuenta,
      bancoRecaudacion: selectedCondominio.bancoRecaudacion,
      cuentaRecaudacion: selectedCondominio.cuentaRecaudacion,
      cci: selectedCondominio.cci,
      logoReciboUrl: selectedCondominio.logoReciboUrl,
   } : null;


  return (
    <div className="flex flex-col gap-6">
      <div className="bg-secondary p-4 rounded-lg shadow-md print:hidden">
        <div className="flex items-center gap-3"> <ScrollText className="h-7 w-7 text-primary" /> <h1 className="text-2xl font-bold text-foreground">Recibo Usuario</h1> </div>
      </div>
      <Card className="mx-auto w-full shadow-lg max-w-4xl print:shadow-none print:border-none print:max-w-full">
        <CardHeader className="print:hidden"> <CardTitle>Visualización y Descarga de Recibo</CardTitle> <CardDescription> Selecciona un departamento para ver sus detalles y luego generar el recibo en formato PDF. </CardDescription> </CardHeader>
        <CardContent className="pt-6">
          {isLoadingCondominioContext ? ( <div className="flex flex-col items-center justify-center h-40 print:hidden"> <Loader2 className="h-8 w-8 animate-spin text-primary mb-3" /> <p className="text-muted-foreground">Cargando datos del condominio...</p> </div>
          ) : !selectedCondominio ? ( <div className="flex flex-col items-center text-center gap-4 py-8 print:hidden"> <AlertTriangle className="h-12 w-12 text-amber-500" /> <p className="text-lg font-semibold">No has seleccionado un condominio</p> {role === 'manager' && ( <Link href="/condominio" passHref> <Button variant="outline"><Building className="mr-2 h-4 w-4" /> Ir a Gestión de Condominios</Button> </Link> )} </div>
          ) : (
            <>
              <div className="grid grid-cols-1 items-center gap-2 mb-6 print:hidden">
                <Select onValueChange={setSelectedDepartamentoId} value={selectedDepartamentoId} disabled={isLoadingDepartamentos || registeredDepartamentos.length === 0}>
                  <SelectTrigger className="flex-1 min-w-[200px] text-sm">
                    <SelectValue placeholder={ isLoadingDepartamentos ? "Cargando departamentos..." : registeredDepartamentos.length === 0 ? "No hay deptos registrados" : "Seleccionar Departamento" } />
                  </SelectTrigger>
                  <SelectContent>
                    {registeredDepartamentos.length === 0 && !isLoadingDepartamentos && ( <div className="p-2 text-sm text-muted-foreground text-center">No hay departamentos para este condominio.</div> )}
                    {registeredDepartamentos.map((depto) => ( <SelectItem key={depto.id} value={depto.id} className="text-sm"> {`Etapa ${depto.etapaNombre || 'N/A'} - Torre ${depto.torreNombre || 'N/A'} - Depto ${depto.numeroDepto} (${depto.nombreCliente})`} </SelectItem> ))}
                  </SelectContent>
                </Select>
              </div>
              {(isLoadingDepartamentos || isLoadingBillingConfig || isLoadingPrecioAguaM3 || isLoadingConceptos) && selectedCondominio ? (
                <div className="flex justify-center items-center py-8 print:hidden"> <Loader2 className="h-8 w-8 animate-spin text-primary" /> <p className="ml-3 text-muted-foreground">Cargando detalles...</p> </div>
              ) : currentDepartamento && selectedCondominio ? (
                 <ReciboPreview id="recibo-para-pdf-preview" selectedCondominio={condominioParaPreview} currentDepartamento={currentDepartamento} calculatedReceiptDates={calculatedReceiptDates} isLoadingBillingConfig={isLoadingBillingConfig} totalAreaPropiedadesCliente={totalAreaPropiedadesCliente} consumoData={consumoDataCalculado} cargosData={cargosDataDinamicos} totalAPagarData={totalAPagarDataDinamico} verificacionImagenUrl={currentDepartamento?.url_foto_lectura_actual} verificacionImagenUrlAnterior={currentDepartamento?.url_foto_lectura_anterior} />
              ) : ( <p className="text-center text-muted-foreground py-6 print:hidden"> {selectedCondominio && registeredDepartamentos.length > 0 ? 'Selecciona un departamento para ver su recibo.' : selectedCondominio && registeredDepartamentos.length === 0 && !isLoadingBillingConfig && !isLoadingDepartamentos ? 'No hay departamentos registrados.' : 'Selecciona un condominio.' } </p> )}
              {currentDepartamento && selectedCondominio && (
                 <CardFooter className="pt-8 flex flex-col sm:flex-row justify-end gap-3 print:hidden">
                    <Button onClick={handleSendEmail} disabled={!canDownloadOrEmail || !currentDepartamento?.correo} className="w-full sm:w-auto text-base py-3 px-6" size="lg" variant="outline"> <Mail className="mr-2 h-5 w-5" /> Enviar por Correo </Button>
                    <Button onClick={handleDownloadPdf} disabled={!canDownloadOrEmail || isGeneratingPdf} className="w-full sm:w-auto text-base py-3 px-6" size="lg"> {isGeneratingPdf ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Download className="mr-2 h-5 w-5" />} {isGeneratingPdf ? 'Generando PDF...' : 'Descargar PDF'} </Button>
                </CardFooter>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
    

