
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
        const margin = 30;
        let currentY = margin;
        const columnGap = 20;
        const mainColumnWidth = (pageWidth - 2 * margin - columnGap) / 2;

        // --- COLORES ---
        const headerBgColor = [75, 55, 40]; // Dark Brownish
        const sectionTitleBgColor = [50, 50, 50]; // Dark Gray
        const totalBarBgColor = [75, 55, 40]; // Dark Brownish (same as header)
        const paymentBoxBgColor = [65, 65, 65]; // Medium Dark Gray
        const textOnDarkColor = [255, 255, 255]; // White
        const textOnLightColor = [30, 30, 30]; // Dark Gray / Near Black
        const lineColor = [100, 100, 100]; // Medium Gray for lines
        const placeholderBgColor = [230, 230, 230];
        const placeholderTextColor = [150, 150, 150];

        // --- FUENTES (pt) ---
        const fontSizeTitle = 16;
        const fontSizeCondoName = 14;
        const fontSizeSubtitle = 8;
        const fontSizeSectionTitle = 10;
        const fontSizeRegular = 9;
        const fontSizeSmall = 8;
        const fontSizeTable = 8;
        const fontSizeTotal = 12;
        const fontSizeFooter = 7;

        // --- CABECERA ---
        doc.setFillColor(headerBgColor[0], headerBgColor[1], headerBgColor[2]);
        doc.rect(0, 0, pageWidth, 60, 'F'); // Full width header background

        const logoBase64 = selectedCondominio.logoReciboUrl ? await getImageAsBase64(selectedCondominio.logoReciboUrl) : null;
        const logoBoxSize = 40;
        const logoX = margin;
        const logoY = margin / 2 + (60 - logoBoxSize) / 2;
        if (logoBase64) {
            const imgProps = doc.getImageProperties(logoBase64);
            const aspectRatio = imgProps.width / imgProps.height;
            let logoWidth = logoBoxSize, logoHeight = logoBoxSize;
            if (aspectRatio > 1) logoHeight = logoBoxSize / aspectRatio; else logoWidth = logoBoxSize * aspectRatio;
            const logoRenderX = logoX + (logoBoxSize - logoWidth) / 2;
            const logoRenderY = logoY + (logoBoxSize - logoHeight) / 2;
            doc.addImage(logoBase64, 'PNG', logoRenderX, logoRenderY, logoWidth, logoHeight);
        } else {
            doc.setFillColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
            doc.setFontSize(fontSizeSubtitle).setFont(undefined, 'bold').text("Peru", logoX + logoBoxSize/2 - doc.getTextWidth("Peru")/2 , logoY + logoBoxSize/2 - 5, {align: 'center'});
            doc.setFontSize(fontSizeSubtitle).setFont(undefined, 'bold').text("One", logoX + logoBoxSize/2 - doc.getTextWidth("One")/2 , logoY + logoBoxSize/2 + 5, {align: 'center'});
        }

        doc.setTextColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
        doc.setFontSize(fontSizeCondoName).setFont(undefined, 'bold').text(selectedCondominio.nombre || "Condominio", logoX + logoBoxSize + 10, logoY + 18);
        doc.setFontSize(fontSizeSubtitle).setFont(undefined, 'normal').text("Corperuone Servicios Generales S.a.C.S.", logoX + logoBoxSize + 10, logoY + 30);

        doc.setFontSize(fontSizeTitle).setFont(undefined, 'bold').text("RECIBO DE SERVICIOS", pageWidth - margin, logoY + 25, { align: 'right' });
        currentY = 60 + 10; // After header + small gap

        // --- INFO CLIENTE Y DETALLES RECIBO (2 columnas) ---
        const clientDetailsStartY = currentY;
        // Columna Izquierda: Cliente
        doc.setFillColor(sectionTitleBgColor[0], sectionTitleBgColor[1], sectionTitleBgColor[2]);
        doc.rect(margin, currentY, mainColumnWidth, 15, 'F');
        doc.setTextColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
        doc.setFontSize(fontSizeSectionTitle).setFont(undefined, 'bold').text("CLIENTE", margin + 5, currentY + 10.5);
        currentY += 15 + 5; // Title bar height + gap
        doc.setTextColor(textOnLightColor[0], textOnLightColor[1], textOnLightColor[2]);
        doc.setFontSize(fontSizeRegular).setFont(undefined, 'normal');
        doc.text(`Nombre: ${currentDepartamento.nombreCliente || "N/A"}`, margin, currentY); currentY += 12;
        let ubicacionString = "";
        if (currentDepartamento.etapaNombre && currentDepartamento.etapaNombre !== 'N/A') ubicacionString += `Etapa - ${currentDepartamento.etapaNombre} `;
        if (currentDepartamento.torreNombre && currentDepartamento.torreNombre !== 'N/A') ubicacionString += `/ Torre - ${currentDepartamento.torreNombre} `;
        doc.text(`Ubicación: ${ubicacionString || "N/A"}`, margin, currentY); currentY += 12;
        doc.text(`Dpto: ${currentDepartamento.numeroDepto || "N/A"}`, margin, currentY);
        
        const leftColumnEndY = currentY;
        currentY = clientDetailsStartY; // Reset Y for right column

        // Columna Derecha: Detalles del Recibo
        doc.setFillColor(sectionTitleBgColor[0], sectionTitleBgColor[1], sectionTitleBgColor[2]);
        doc.rect(margin + mainColumnWidth + columnGap, currentY, mainColumnWidth, 15, 'F');
        doc.setTextColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
        doc.setFontSize(fontSizeSectionTitle).setFont(undefined, 'bold').text("DETALLES DEL RECIBO", margin + mainColumnWidth + columnGap + 5, currentY + 10.5);
        currentY += 15 + 5;
        doc.setTextColor(textOnLightColor[0], textOnLightColor[1], textOnLightColor[2]);
        doc.setFontSize(fontSizeRegular).setFont(undefined, 'normal');
        doc.text(`Fecha Emisión: ${calculatedReceiptDates.currentMonthEmissionDate || "N/A"}`, margin + mainColumnWidth + columnGap, currentY); currentY += 12;
        doc.text(`Vence: ${calculatedReceiptDates.currentMonthDueDate || "N/A"}`, margin + mainColumnWidth + columnGap, currentY); currentY += 12;
        let participacionNum = "0.00";
        if (currentDepartamento.participacion) {
            const num = parseFloat(currentDepartamento.participacion);
            if (!isNaN(num)) participacionNum = num.toFixed(2);
        }
        doc.text(`Participación: ${participacionNum}`, margin + mainColumnWidth + columnGap, currentY);
        currentY = Math.max(leftColumnEndY, currentY) + 20; // Ensure Y is below the taller of the two previous columns

        // --- LECTURAS (2 columnas) ---
        const imagePlaceholderWidth = mainColumnWidth;
        const imagePlaceholderHeight = imagePlaceholderWidth * (3 / 4);

        // Lectura Anterior
        doc.setFillColor(sectionTitleBgColor[0], sectionTitleBgColor[1], sectionTitleBgColor[2]);
        doc.rect(margin, currentY, imagePlaceholderWidth, 15, 'F');
        doc.setTextColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
        doc.setFontSize(fontSizeSectionTitle).setFont(undefined, 'bold').text("LECTURA ANTERIOR", margin + 5, currentY + 10.5);
        currentY += 15 + 3;
        doc.setTextColor(textOnLightColor[0], textOnLightColor[1], textOnLightColor[2]);
        doc.setFontSize(fontSizeSmall).setFont(undefined, 'normal').text("Foto contómetro mes anterior", margin, currentY);
        currentY += 10;
        if (currentDepartamento.url_foto_lectura_anterior) {
            const imgAnteriorBase64 = await getImageAsBase64(currentDepartamento.url_foto_lectura_anterior);
            if (imgAnteriorBase64) doc.addImage(imgAnteriorBase64, 'JPEG', margin, currentY, imagePlaceholderWidth, imagePlaceholderHeight);
            else {
                doc.setFillColor(placeholderBgColor[0], placeholderBgColor[1], placeholderBgColor[2]).rect(margin, currentY, imagePlaceholderWidth, imagePlaceholderHeight, 'F');
                doc.setTextColor(placeholderTextColor[0], placeholderTextColor[1], placeholderTextColor[2]).text("FOTO ANTERIOR NO DISPONIBLE", margin + imagePlaceholderWidth/2, currentY + imagePlaceholderHeight/2, {align: 'center', baseline: 'middle'});
            }
        } else {
            doc.setFillColor(placeholderBgColor[0], placeholderBgColor[1], placeholderBgColor[2]).rect(margin, currentY, imagePlaceholderWidth, imagePlaceholderHeight, 'F');
            doc.setTextColor(placeholderTextColor[0], placeholderTextColor[1], placeholderTextColor[2]).text("FOTO ANTERIOR NO PROVISTA", margin + imagePlaceholderWidth/2, currentY + imagePlaceholderHeight/2, {align: 'center', baseline: 'middle'});
        }
        const lectAntEndY = currentY + imagePlaceholderHeight;
        
        currentY -= (10 + 15 + 3); // Reset Y to align with "LECTURA ANTERIOR" title bar for the right column

        // Lectura Actual
        doc.setFillColor(sectionTitleBgColor[0], sectionTitleBgColor[1], sectionTitleBgColor[2]);
        doc.rect(margin + mainColumnWidth + columnGap, currentY, imagePlaceholderWidth, 15, 'F');
        doc.setTextColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
        doc.setFontSize(fontSizeSectionTitle).setFont(undefined, 'bold').text("LECTURA ACTUAL", margin + mainColumnWidth + columnGap + 5, currentY + 10.5);
        currentY += 15 + 3;
        doc.setTextColor(textOnLightColor[0], textOnLightColor[1], textOnLightColor[2]);
        doc.setFontSize(fontSizeSmall).setFont(undefined, 'normal').text("Foto contómetro mes Actual", margin + mainColumnWidth + columnGap, currentY);
        currentY += 10;
        if (currentDepartamento.url_foto_lectura_actual) {
            const imgActualBase64 = await getImageAsBase64(currentDepartamento.url_foto_lectura_actual);
            if (imgActualBase64) doc.addImage(imgActualBase64, 'JPEG', margin + mainColumnWidth + columnGap, currentY, imagePlaceholderWidth, imagePlaceholderHeight);
            else {
                doc.setFillColor(placeholderBgColor[0], placeholderBgColor[1], placeholderBgColor[2]).rect(margin + mainColumnWidth + columnGap, currentY, imagePlaceholderWidth, imagePlaceholderHeight, 'F');
                doc.setTextColor(placeholderTextColor[0], placeholderTextColor[1], placeholderTextColor[2]).text("FOTO ACTUAL NO DISPONIBLE", margin + mainColumnWidth + columnGap + imagePlaceholderWidth/2, currentY + imagePlaceholderHeight/2, {align: 'center', baseline: 'middle'});
            }
        } else {
            doc.setFillColor(placeholderBgColor[0], placeholderBgColor[1], placeholderBgColor[2]).rect(margin + mainColumnWidth + columnGap, currentY, imagePlaceholderWidth, imagePlaceholderHeight, 'F');
            doc.setTextColor(placeholderTextColor[0], placeholderTextColor[1], placeholderTextColor[2]).text("FOTO ACTUAL NO PROVISTA", margin + mainColumnWidth + columnGap + imagePlaceholderWidth/2, currentY + imagePlaceholderHeight/2, {align: 'center', baseline: 'middle'});
        }
        const lectActEndY = currentY + imagePlaceholderHeight;
        currentY = Math.max(lectAntEndY, lectActEndY) + 20;

        // --- DETALLE CONSUMO Y DETALLE CARGOS (Tablas) ---
        const consumoTableY = currentY;
        // Tabla Consumo
        autoTable(doc, {
            startY: currentY,
            head: [['DETALLE DE CONSUMO (AGUA)', 'Valor']],
            body: [
                ['LECT. ANTERIOR', consumoDataCalculado.anterior],
                ['LECT. ACTUAL', consumoDataCalculado.actual],
                ['CONSUMO TOTAL', consumoDataCalculado.total],
            ],
            theme: 'grid',
            tableWidth: mainColumnWidth,
            margin: { left: margin, right: pageWidth - margin - mainColumnWidth },
            styles: { fontSize: fontSizeTable, cellPadding: 3, textColor: textOnLightColor, halign: 'left', lineColor: lineColor, lineWidth: 0.5 },
            headStyles: { fillColor: sectionTitleBgColor, textColor: textOnDarkColor, fontStyle: 'bold', halign: 'left' },
            columnStyles: { 1: { halign: 'right' } },
            didDrawPage: (data) => { currentY = data.cursor?.y || currentY; }
        });
        const consumoTableEndY = (doc as any).lastAutoTable.finalY;

        // Tabla Cargos
        currentY = consumoTableY; // Reset Y to align with start of consumo table
        autoTable(doc, {
            startY: currentY,
            head: [['DETALLE DE CARGOS', 'Monto (S/.)']],
            body: cargosDataDinamicos.map(cargo => [cargo.concepto, cargo.monto]),
            theme: 'grid',
            tableWidth: mainColumnWidth,
            margin: { left: margin + mainColumnWidth + columnGap, right: margin },
            styles: { fontSize: fontSizeTable, cellPadding: 3, textColor: textOnLightColor, halign: 'left', lineColor: lineColor, lineWidth: 0.5 },
            headStyles: { fillColor: sectionTitleBgColor, textColor: textOnDarkColor, fontStyle: 'bold', halign: 'left' },
            columnStyles: { 1: { halign: 'right' } },
            didDrawPage: (data) => { currentY = data.cursor?.y || currentY; }
        });
        const cargosTableEndY = (doc as any).lastAutoTable.finalY;
        currentY = Math.max(consumoTableEndY, cargosTableEndY); // Use the Y of the taller table

        // --- UNIDADES INMOBILIARIAS (Tabla debajo de consumo) ---
        currentY = consumoTableEndY + 10; // Gap after consumo table
        const unidadesData = currentDepartamento.unidades.map(u => [u.tipo.charAt(0).toUpperCase() + u.tipo.slice(1), u.numero, u.area.toFixed(2)]);
        unidadesData.push([{content: 'TOTAL ÁREA PROPIEDADES:', styles: {fontStyle: 'bold'}}, '', {content: totalAreaPropiedadesCliente.toFixed(2) + ' m²', styles: {halign: 'right', fontStyle: 'bold'}}]);
        unidadesData.push([{content: 'PORCENTAJE DE PARTICIPACIÓN:', styles: {fontStyle: 'bold'}}, '', {content: `${currentDepartamento.participacion || "0.0000"}%`, styles: {halign: 'right', fontStyle: 'bold'}}]);

        autoTable(doc, {
            startY: currentY,
            head: [['UNIDADES INMOBILIARIAS', 'Número', 'Área (m²)']],
            body: unidadesData,
            theme: 'grid',
            tableWidth: mainColumnWidth,
            margin: { left: margin, right: pageWidth - margin - mainColumnWidth },
            styles: { fontSize: fontSizeTable, cellPadding: 3, textColor: textOnLightColor, halign: 'left', lineColor: lineColor, lineWidth: 0.5 },
            headStyles: { fillColor: sectionTitleBgColor, textColor: textOnDarkColor, fontStyle: 'bold', halign: 'left' },
            columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' } },
            didParseCell: function (data) { // To make specific rows bold in body for totals
                if ((data.row.index === currentDepartamento.unidades.length || data.row.index === currentDepartamento.unidades.length + 1) && data.cell.raw) {
                     if(typeof data.cell.raw === 'object' && data.cell.raw !== null && 'styles' in data.cell.raw){
                        // Already handled by cell content styles
                     } else {
                        data.cell.styles.fontStyle = 'bold';
                     }
                }
            },
            didDrawPage: (data) => { currentY = data.cursor?.y || currentY; }
        });
        currentY = Math.max(currentY, cargosTableEndY) + 20; // Ensure Y is below the taller of the two previous right-most elements.

        // --- BARRA TOTAL A PAGAR ---
        doc.setFillColor(totalBarBgColor[0], totalBarBgColor[1], totalBarBgColor[2]);
        doc.rect(margin, currentY, pageWidth - 2 * margin, 25, 'F');
        doc.setTextColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
        doc.setFontSize(fontSizeTotal).setFont(undefined, 'bold').text("TOTAL A PAGAR", margin + 10, currentY + 17);
        doc.text(`S/. ${totalAPagarDataDinamico}`, pageWidth - margin - 10, currentY + 17, { align: 'right' });
        currentY += 25 + 15;

        // --- LUGARES DE PAGO Y DATOS PARA PAGO ---
        const paymentInfoStartY = currentY;
        // Columna Izquierda: Lugares de Pago
        doc.setFillColor(sectionTitleBgColor[0], sectionTitleBgColor[1], sectionTitleBgColor[2]);
        doc.rect(margin, currentY, mainColumnWidth, 15, 'F');
        doc.setTextColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
        doc.setFontSize(fontSizeSectionTitle).setFont(undefined, 'bold').text("LUGARES DE PAGO", margin + 5, currentY + 10.5);
        currentY += 15 + 5;
        doc.setTextColor(textOnLightColor[0], textOnLightColor[1], textOnLightColor[2]);
        doc.setFontSize(fontSizeSmall).setFont(undefined, 'normal');
        doc.text("- Administración del Condominio", margin + 5, currentY); currentY += 10;
        doc.text("- Banca por Internet (BCP, Interbank, etc.)", margin + 5, currentY); currentY += 12;
        doc.text("Conserva este recibo para cualquier reclamo.", margin + 5, currentY);
        const paymentPlacesEndY = currentY;

        // Columna Derecha: Datos para Pago
        currentY = paymentInfoStartY; // Reset Y for right column
        doc.setFillColor(paymentBoxBgColor[0], paymentBoxBgColor[1], paymentBoxBgColor[2]);
        const datosPagoBoxX = margin + mainColumnWidth + columnGap;
        const datosPagoBoxY = currentY;
        const datosPagoBoxHeight = 60; 
        doc.rect(datosPagoBoxX, datosPagoBoxY, mainColumnWidth, datosPagoBoxHeight, 'F');
        doc.setTextColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
        doc.setFontSize(fontSizeSectionTitle).setFont(undefined, 'bold').text("DATOS PARA PAGO", datosPagoBoxX + 5, datosPagoBoxY + 12);
        currentY = datosPagoBoxY + 12 + 5;
        doc.setFontSize(fontSizeSmall).setFont(undefined, 'normal');
        doc.text(`Titular: ${selectedCondominio.nombreTitularCuenta || "N/A"}`, datosPagoBoxX + 5, currentY); currentY += 9;
        doc.text(`Banco: ${selectedCondominio.bancoRecaudacion || "N/A"}`, datosPagoBoxX + 5, currentY); currentY += 9;
        doc.text(`Cuenta: ${selectedCondominio.cuentaRecaudacion || "N/A"}`, datosPagoBoxX + 5, currentY); currentY += 9;
        doc.text(`CCI: ${selectedCondominio.cci || "N/A"}`, datosPagoBoxX + 5, currentY);
        currentY = Math.max(paymentPlacesEndY, datosPagoBoxY + datosPagoBoxHeight) + 20;

        // --- FOOTER ---
        doc.setTextColor(lineColor[0], lineColor[1], lineColor[2]);
        doc.setFontSize(fontSizeFooter).setFont(undefined, 'normal');
        const footerText1 = "Corperuone Servicios Generales S.a.C.S. - Todos los derechos reservados.";
        const footerText2 = "Este es un recibo de ejemplo. Los montos y conceptos son ilustrativos.";
        doc.text(footerText1, pageWidth / 2, pageHeight - margin + 10, { align: 'center' });
        doc.text(footerText2, pageWidth / 2, pageHeight - margin + 10 + fontSizeFooter + 2, { align: 'center' });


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
    

