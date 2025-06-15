
// src/app/(authenticated)/recibo-usuario/page.tsx
"use client";
import * as React from 'react';
import Link from 'next/link';
import { ScrollText, AlertTriangle, Building, Loader2, Download } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { collection, getDocs, query, doc, getDoc, Timestamp } from 'firebase/firestore';
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";

import ReciboPreview from '@/components/recibo/ReciboPreview';
import jsPDF from 'jspdf';
import 'jspdf-autotable'; // Import for side effects, extends jsPDF.API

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
  etapaNombre?: string;
  torreNombre?: string;
  correo?: string; 
  celular?: string;
  url_foto_lectura_actual?: string;
  url_foto_lectura_anterior?: string; 
  participacion?: string; 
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
}

export interface CargoItem { 
  concepto: string;
  monto: string; // Kept as string for display consistency from example
}


export default function ReciboUsuarioPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio: isLoadingCondominioContext } = useCondominio();
  const { toast } = useToast();

  const [registeredDepartamentos, setRegisteredDepartamentos] = React.useState<DepartamentoInfoPDF[]>([]);
  const [isLoadingDepartamentos, setIsLoadingDepartamentos] = React.useState(true);
  const [selectedDepartamentoId, setSelectedDepartamentoId] = React.useState<string | undefined>();
  const [isGenerating, setIsGenerating] = React.useState(false);

  const [billingConfig, setBillingConfig] = React.useState<BillingConfig | null>(null);
  const [isLoadingBillingConfig, setIsLoadingBillingConfig] = React.useState(true);
  const [calculatedReceiptDates, setCalculatedReceiptDates] = React.useState<CalculatedReceiptDates | null>(null);


  const calculateSafeDate = (year: number, month: number, day: number): Date => {
    const date = new Date(year, month, day);
    if (date.getMonth() !== month) { 
        return new Date(year, month + 1, 0); 
    }
    return date;
  };

  React.useEffect(() => {
    if (!selectedCondominio || !selectedCondominio.id) {
      setIsLoadingDepartamentos(false);
      setRegisteredDepartamentos([]);
      setSelectedDepartamentoId(undefined); 
      setBillingConfig(null);
      setCalculatedReceiptDates(null);
      setIsLoadingBillingConfig(false);
      return;
    }
    
    const fetchBillingConfigAndDeps = async () => {
        setIsLoadingBillingConfig(true);
        setIsLoadingDepartamentos(true);

        try {
            const configDocRef = doc(db, `condominios/${selectedCondominio.id}/configuracion/facturacion`);
            const configSnap = await getDoc(configDocRef);
            if (configSnap.exists()) {
                const data = configSnap.data() as BillingConfigFromDB;
                setBillingConfig({
                    diaEmision: data.diaEmision,
                    diaVencimiento: data.diaVencimiento,
                });
            } else {
                setBillingConfig(null); 
                toast({ title: "Advertencia", description: "No se encontró configuración de facturación para este condominio. Las fechas pueden no ser precisas.", variant: "default" });
            }
        } catch (error) {
            console.error("Error fetching billing config:", error);
            setBillingConfig(null);
            toast({ title: "Error", description: "No se pudo cargar la config. de facturación.", variant: "destructive" });
        } finally {
            setIsLoadingBillingConfig(false);
        }
        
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
              deptosSnapshot.forEach((deptoDoc) => {
                const data = deptoDoc.data() as FirestoreDepartamentoData;
                allDepts.push({
                  id: deptoDoc.id, 
                  nombreCliente: data.propietarioNombre,
                  numeroDepto: data.numero, 
                  unidades: (data.unidadesAdicionales || []).map(u => ({ tipo: u.tipo, numero: u.numero, area: u.metrosCuadrados })),
                  etapaNombre: etapaData.nombre?.replace(/^Etapa\s+/i, '').trim() || 'N/A',
                  torreNombre: torreData.nombre?.replace(/^Torre\s+/i, '').trim() || 'N/A',
                  correo: data.correo,
                  celular: data.celular,
                  url_foto_lectura_actual: data.url_foto_lectura_actual,
                  url_foto_lectura_anterior: data.url_foto_lectura_anterior,
                  participacion: "1.2345%", // Example data, replace with actual if available
                });
              });
            }
          }
          allDepts.sort((a,b) => {
            const etapaCompare = (a.etapaNombre || '').localeCompare(b.etapaNombre || '');
            if (etapaCompare !== 0) return etapaCompare;
            const torreCompare = (a.torreNombre || '').localeCompare(b.torreNombre || '');
            if (torreCompare !== 0) return torreCompare;
            return a.numeroDepto.localeCompare(b.numeroDepto);
          });
          setRegisteredDepartamentos(allDepts);
          if (allDepts.length > 0 && !allDepts.find(d => d.id === selectedDepartamentoId)) {
             // setSelectedDepartamentoId(allDepts[0].id); // Optionally select first
          } else if (allDepts.length === 0) {
             setSelectedDepartamentoId(undefined);
          }
        } catch (error) {
          console.error("Error fetching departamentos:", error);
          toast({ title: "Error al Cargar Departamentos", variant: "destructive" });
          setRegisteredDepartamentos([]);
          setSelectedDepartamentoId(undefined);
        } finally {
          setIsLoadingDepartamentos(false);
        }
      };
      fetchBillingConfigAndDeps();
  }, [selectedCondominio, toast, selectedDepartamentoId]); 

  React.useEffect(() => {
    if (billingConfig && billingConfig.diaEmision && billingConfig.diaVencimiento) {
        const today = new Date();
        const currentYear = today.getFullYear();
        const currentMonth = today.getMonth(); 

        const emissionDate = calculateSafeDate(currentYear, currentMonth, billingConfig.diaEmision);
        const dueDate = calculateSafeDate(currentYear, currentMonth, billingConfig.diaVencimiento);
        
        const formatOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' };

        setCalculatedReceiptDates({
            currentMonthEmissionDate: new Intl.DateTimeFormat('es-ES', formatOptions).format(emissionDate),
            currentMonthDueDate: new Intl.DateTimeFormat('es-ES', formatOptions).format(dueDate),
        });
    } else {
        setCalculatedReceiptDates(null); 
    }
  }, [billingConfig]);


  const currentDepartamento = React.useMemo(() => 
    registeredDepartamentos.find(d => d.id === selectedDepartamentoId),
    [selectedDepartamentoId, registeredDepartamentos]
  );
  
  const totalAreaPropiedadesCliente = React.useMemo(() => {
    if (!currentDepartamento?.unidades) return 0;
    return currentDepartamento.unidades.reduce((sum, unidad) => sum + (Number(unidad.area) || 0), 0);
  }, [currentDepartamento]);

  const consumoDataEjemplo: ConsumoData = {
    anterior: currentDepartamento?.url_foto_lectura_anterior ? "Ver Foto Adjunta" : "120.000 m³",
    actual: currentDepartamento?.url_foto_lectura_actual ? "Ver Foto Adjunta" : "135.000 m³",
    total: "15.000 m³",
  };

  const cargosDataEjemplo: CargoItem[] = [
    { concepto: "Servicios de administracion", monto: "80.00" },
    { concepto: "Consumo de agua (15.000 m³ @ S/. 3.50)", monto: "52.50" },
    { concepto: "Cuota comision bancaria", monto: "5.00" },
    { concepto: "Cuota mantenimiento preventivo", monto: "30.00" },
    { concepto: "Cuota de contingencia", monto: "15.00" },
    { concepto: "Energia electrica BCI", monto: "10.00" },
    { concepto: "Energia electrica areas comunes", monto: "40.00" },
    { concepto: "Mantenimiento ascensores", monto: "25.00" },
  ];

  const totalAPagarDataEjemplo = cargosDataEjemplo.reduce((sum, cargo) => sum + parseFloat(cargo.monto), 0).toFixed(2);

  async function getImageAsBase64(url: string): Promise<string | null> {
    if (!url) return null;
    // Simple check for data URIs which are already base64
    if (url.startsWith('data:image')) return url;

    try {
      const response = await fetch(url);
      if (!response.ok) {
        console.warn(`jsPDF: Failed to fetch image for Base64: ${response.status} ${response.statusText} from ${url}`);
        return null;
      }
      const blob = await response.blob();
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = (err) => {
          console.error("jsPDF: FileReader error for Base64:", err, "URL:", url);
          reject(err);
        };
        reader.readAsDataURL(blob);
      });
    } catch (error) {
      console.error("jsPDF: Error converting image to Base64:", error, "URL:", url);
      // Do not throw error here, let it return null so PDF generation can continue with placeholder
      return null;
    }
  }


  const handleDownloadPdf = async () => {
    if (!selectedCondominio || !currentDepartamento || !calculatedReceiptDates) {
      toast({ title: "Datos incompletos", description: "Selecciona condominio, departamento y asegúrate que las fechas de facturación estén configuradas.", variant: "destructive" });
      return;
    }
    if (!calculatedReceiptDates.currentMonthEmissionDate || !calculatedReceiptDates.currentMonthDueDate) {
      toast({ title: "Fechas no disponibles", description: "Las fechas de emisión o vencimiento no están calculadas. Revisa la configuración.", variant: "destructive" });
      return;
    }

    setIsGenerating(true);
    toast({ title: "Generando PDF...", description: "Esto puede tardar unos momentos." });

    try {
      const doc = new jsPDF({ orientation: 'p', unit: 'pt', format: 'a4' });
      const pageHeight = doc.internal.pageSize.height;
      const pageWidth = doc.internal.pageSize.width;
      
      const pageMargin = 30; // Increased margin slightly
      const contentAreaWidth = pageWidth - 2 * pageMargin;
      
      let yPosition = pageMargin;
      let currentPage = 1;
      const totalPages = 1; // Will be updated if content overflows

      const rootStyles = window.getComputedStyle(document.documentElement);
      const hslStringToRgbArray = (hslStr: string): [number, number, number] => {
          if (!hslStr) return [0, 0, 0]; // Default to black if hslStr is undefined or empty
          let h=0, s=0, l=0;
          const matchPercent = hslStr.match(/(\d+(\.\d+)?)\s*(\d+(\.\d+)?)%\s*(\d+(\.\d+)?)%/);
          const matchSpace = hslStr.match(/(\d+(\.\d+)?)\s+(\d+(\.\d+)?)\s+(\d+(\.\d+)?)/); // space separated
          if (matchPercent) { h = parseFloat(matchPercent[1]) / 360; s = parseFloat(matchPercent[3]) / 100; l = parseFloat(matchPercent[5]) / 100; } 
          else if (matchSpace) { h = parseFloat(matchSpace[1]) / 360; s = parseFloat(matchSpace[3]) / 100; l = parseFloat(matchSpace[5]) / 100; } 
          else { console.warn("Could not parse HSL string:", hslStr); return [0,0,0]; }
          if (s === 0) return [Math.round(l * 255), Math.round(l * 255), Math.round(l * 255)];
          const hueToRgb = (p: number, q: number, t: number) => { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1/6) return p + (q - p) * 6 * t; if (t < 1/2) return q; if (t < 2/3) return p + (q - p) * (2/3 - t) * 6; return p; };
          const q = l < 0.5 ? l * (1 + s) : l + s - l * s; const p = 2 * l - q;
          return [Math.round(hueToRgb(p, q, h + 1/3) * 255), Math.round(hueToRgb(p, q, h) * 255), Math.round(hueToRgb(p, q, h - 1/3) * 255)];
      };

      const themePrimaryRgb = hslStringToRgbArray(rootStyles.getPropertyValue('--primary').trim());
      const themeAccentRgb = hslStringToRgbArray(rootStyles.getPropertyValue('--accent').trim());
      const themeForegroundRgb = hslStringToRgbArray(rootStyles.getPropertyValue('--foreground').trim());
      const themeMutedForegroundRgb = hslStringToRgbArray(rootStyles.getPropertyValue('--muted-foreground').trim());
      const themeDestructiveRgb = hslStringToRgbArray(rootStyles.getPropertyValue('--destructive').trim());
      const themeBorderRgb = hslStringToRgbArray(rootStyles.getPropertyValue('--border').trim());
      const themePrimaryForegroundRgb = hslStringToRgbArray(rootStyles.getPropertyValue('--primary-foreground').trim());
      const themeCardRgb = hslStringToRgbArray(rootStyles.getPropertyValue('--card').trim());
      const themeAccentForegroundRgb = hslStringToRgbArray(rootStyles.getPropertyValue('--accent-foreground').trim());
      
      const defaultFontSize = 10; // Increased
      const smallFontSize = 8;   // Increased
      const titleFontSize = 12;  // Increased
      const tableFontSize = 9;   // Increased
      const tableHeadFontSize = 9; // Increased

      const lineSpacing = 12; // Increased
      const sectionSpacing = 18; // Increased
      const smallSectionSpacing = 10; // Increased
      const columnGap = 20;

      const drawPageFrameAndFooter = (docInstance: jsPDF, pageNum: number, totalNumPages: number) => {
        docInstance.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]);
        docInstance.setLineWidth(0.5);
        docInstance.rect(pageMargin / 2, pageMargin / 2, pageWidth - pageMargin, pageHeight - pageMargin); // Frame for the page content

        docInstance.setFontSize(smallFontSize -1); 
        docInstance.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]);
        const footerText = "Corperuone Servicios Generales S.a.C.S. - Todos los derechos reservados.";
        docInstance.text(footerText, pageMargin, pageHeight - pageMargin / 2 + 5, { align: 'left' });
        docInstance.text(`Página ${pageNum} de ${totalNumPages}`, pageWidth - pageMargin, pageHeight - pageMargin / 2 + 5, { align: 'right'});
      };
      
      const addPageIfNeeded = (estimatedHeight: number) => {
        if (yPosition + estimatedHeight > pageHeight - pageMargin - 10) { // 10 for bottom margin buffer
          drawPageFrameAndFooter(doc, currentPage, totalPages); // Update totalPages later if needed, for now assume 1 or calculate upfront
          doc.addPage();
          currentPage++;
          yPosition = pageMargin;
          // If drawing a header on each page is needed, call it here
          // drawPageFrameAndFooter(doc, currentPage, totalPages); // Draw frame on new page
        }
      };
      
      drawPageFrameAndFooter(doc, currentPage, totalPages); // Draw frame on the first page

      // --- HEADER SECTION ---
      addPageIfNeeded(60);
      const headerRectY = yPosition;
      const headerRectHeight = 55; // Slightly increased
      doc.setFillColor(themePrimaryRgb[0], themePrimaryRgb[1], themePrimaryRgb[2]);
      doc.rect(pageMargin, headerRectY, contentAreaWidth, headerRectHeight, 'F');
      
      const logoX = pageMargin + 10; 
      const logoBase64 = await getImageAsBase64(selectedCondominio.logoReciboUrl || '');
      let logoWidth = 50, logoHeight = 35; // Default/placeholder
      const logoY = headerRectY + (headerRectHeight - logoHeight) / 2;

      if (logoBase64) {
          try {
              const imgProps = doc.getImageProperties(logoBase64);
              const aspectRatio = imgProps.width / imgProps.height;
              logoHeight = 35; 
              logoWidth = logoHeight * aspectRatio;
              if (logoWidth > contentAreaWidth * 0.25) { logoWidth = contentAreaWidth * 0.25; logoHeight = logoWidth / aspectRatio; }
              doc.addImage(logoBase64, imgProps.fileType?.toUpperCase() || 'JPEG', logoX, logoY, logoWidth, logoHeight);
          } catch (e) {
              doc.setFontSize(defaultFontSize); doc.setTextColor(themePrimaryForegroundRgb[0], themePrimaryForegroundRgb[1], themePrimaryForegroundRgb[2]);
              doc.text("LOGO", logoX + logoWidth/2, logoY + logoHeight/2 + 4, {align: 'center'});
          }
      } else {
          doc.setFontSize(defaultFontSize); doc.setTextColor(themePrimaryForegroundRgb[0], themePrimaryForegroundRgb[1], themePrimaryForegroundRgb[2]);
          doc.text("LOGO", logoX + logoWidth/2, logoY + logoHeight/2 + 4, {align: 'center'});
      }
      
      doc.setFontSize(titleFontSize + 2); doc.setFont("helvetica", "bold"); doc.setTextColor(themePrimaryForegroundRgb[0], themePrimaryForegroundRgb[1], themePrimaryForegroundRgb[2]);
      doc.text(selectedCondominio.nombre || "Nombre Condominio", logoX + logoWidth + 15, headerRectY + 25, { maxWidth: contentAreaWidth / 2 - logoWidth - 20 });
      
      doc.setFontSize(titleFontSize); doc.setFont("helvetica", "bold"); 
      doc.text("RECIBO DE SERVICIOS", pageWidth - pageMargin - 10, headerRectY + 20, { align: 'right' });
      doc.setFontSize(smallFontSize); doc.setFont("helvetica", "normal");
      doc.text("Corperuone Servicios Generales S.a.C.S.", pageWidth - pageMargin - 10, headerRectY + 35, { align: 'right' });
      yPosition = headerRectY + headerRectHeight + sectionSpacing;

      // --- Line Separator ---
      addPageIfNeeded(10);
      doc.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]);
      doc.setLineWidth(0.7);
      doc.line(pageMargin, yPosition, pageWidth - pageMargin, yPosition);
      yPosition += smallSectionSpacing;

      // --- CLIENTE y DETALLES DEL RECIBO (Two Columns) ---
      addPageIfNeeded(60); // Estimate height for this section
      const clientInfoColX = pageMargin + 5;
      const detailsColX = pageMargin + contentAreaWidth / 2 + columnGap / 2;
      const colWidth = contentAreaWidth / 2 - columnGap / 2 - 5;
      let tempYCliente = yPosition;
      let tempYDetalles = yPosition;

      doc.setFontSize(titleFontSize); doc.setFont("helvetica", "bold"); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("CLIENTE", clientInfoColX, tempYCliente); tempYCliente += lineSpacing * 1.2;
      doc.setFontSize(defaultFontSize); doc.setFont("helvetica", "normal"); doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]);
      doc.text(`Nombre: ${currentDepartamento.nombreCliente || "N/A"}`, clientInfoColX, tempYCliente, { maxWidth: colWidth }); tempYCliente += lineSpacing;
      const ubicacionParts: string[] = [];
      if (currentDepartamento.etapaNombre && currentDepartamento.etapaNombre !== 'N/A') ubicacionParts.push(`Etapa ${currentDepartamento.etapaNombre}`);
      if (currentDepartamento.torreNombre && currentDepartamento.torreNombre !== 'N/A') ubicacionParts.push(`Torre ${currentDepartamento.torreNombre}`);
      doc.text(`Ubicación: ${ubicacionParts.join(' / ') || "N/A"}`, clientInfoColX, tempYCliente, { maxWidth: colWidth }); tempYCliente += lineSpacing;
      doc.text(`Dpto: ${currentDepartamento.numeroDepto || "N/A"}`, clientInfoColX, tempYCliente, { maxWidth: colWidth }); tempYCliente += lineSpacing;

      doc.setFontSize(titleFontSize); doc.setFont("helvetica", "bold"); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("DETALLES DEL RECIBO", detailsColX, tempYDetalles, {align: 'left'}); tempYDetalles += lineSpacing * 1.2;
      doc.setFontSize(defaultFontSize); doc.setFont("helvetica", "normal"); doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]);
      doc.text(`Fecha Emisión: ${calculatedReceiptDates.currentMonthEmissionDate}`, detailsColX, tempYDetalles, { maxWidth: colWidth }); tempYDetalles += lineSpacing;
      doc.setFont("helvetica", "bold"); doc.setTextColor(themeDestructiveRgb[0],themeDestructiveRgb[1],themeDestructiveRgb[2]);
      doc.text(`Vence: ${calculatedReceiptDates.currentMonthDueDate}`, detailsColX, tempYDetalles, { maxWidth: colWidth }); tempYDetalles += lineSpacing;
      doc.setFont("helvetica", "normal"); doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]);
      doc.text(`Participación: ${currentDepartamento.participacion || "N/A"}`, detailsColX, tempYDetalles, { maxWidth: colWidth }); tempYDetalles += lineSpacing;
      yPosition = Math.max(tempYCliente, tempYDetalles) + sectionSpacing;

      // --- LECTURAS (Placeholders for images) ---
      addPageIfNeeded(70); // Estimate height for this section
      const photoBoxHeight = 50; 
      const photoBoxWidth = colWidth - 5; 

      doc.setFontSize(titleFontSize); doc.setFont("helvetica", "bold"); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("LECTURA ANTERIOR", clientInfoColX, yPosition);
      doc.text("LECTURA ACTUAL", detailsColX, yPosition);
      yPosition += lineSpacing;
      doc.setFontSize(smallFontSize); doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]);
      doc.text("Foto contómetro mes anterior", clientInfoColX, yPosition, {maxWidth: photoBoxWidth});
      doc.text("Foto contómetro mes Actual", detailsColX, yPosition, {maxWidth: photoBoxWidth});
      yPosition += lineSpacing * 0.8;

      doc.setFillColor(themeCardRgb[0], themeCardRgb[1], themeCardRgb[2]);
      doc.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]);
      doc.setLineWidth(0.5);
      doc.roundedRect(clientInfoColX, yPosition, photoBoxWidth, photoBoxHeight, 3, 3, 'FD');
      doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]); doc.setFontSize(defaultFontSize);
      doc.text(currentDepartamento.url_foto_lectura_anterior ? "[FOTO ADJUNTA]" : "[SIN FOTO]", clientInfoColX + photoBoxWidth/2, yPosition + photoBoxHeight/2 + 4, {align: 'center'});
      
      doc.roundedRect(detailsColX, yPosition, photoBoxWidth, photoBoxHeight, 3, 3, 'FD');
      doc.text(currentDepartamento.url_foto_lectura_actual ? "[FOTO ADJUNTA]" : "[SIN FOTO]", detailsColX + photoBoxWidth/2, yPosition + photoBoxHeight/2 + 4, {align: 'center'});
      yPosition += photoBoxHeight + sectionSpacing;
      doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]);

      // --- Line Separator ---
      addPageIfNeeded(10);
      doc.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]);
      doc.setLineWidth(0.7);
      doc.line(pageMargin, yPosition, pageWidth - pageMargin, yPosition);
      yPosition += smallSectionSpacing;

      // --- TABLES SECTION (TWO COLUMNS) ---
      const tableSectionStartY = yPosition;
      let leftColTableY = tableSectionStartY;
      let rightColTableY = tableSectionStartY;
      const tableStyles = { fontSize: tableFontSize, cellPadding: 3, lineColor: themeBorderRgb, lineWidth: 0.5, textColor: themeForegroundRgb };
      const tableHeadStyles = { fillColor: themePrimaryRgb, textColor: themePrimaryForegroundRgb, fontStyle: 'bold', fontSize: tableHeadFontSize, halign: 'center' as const };
      const tableAccentHeadStyles = { fillColor: themeAccentRgb, textColor: themeAccentForegroundRgb, fontStyle: 'bold', fontSize: tableHeadFontSize, halign: 'center' as const };
      const tableFootStyles = { fillColor: themePrimaryRgb, textColor: themePrimaryForegroundRgb, fontStyle: 'bold', fontSize: tableHeadFontSize, cellPadding: 3 };

      // Left Column: Consumo y Unidades
      addPageIfNeeded(30); // Estimate height for Consumo title
      doc.setFontSize(titleFontSize); doc.setFont("helvetica", "bold"); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("DETALLE DE CONSUMO (AGUA)", clientInfoColX, leftColTableY);
      leftColTableY += lineSpacing * 1.2;
      (doc as any).autoTable({
        startY: leftColTableY,
        head: [['Concepto', 'Valor']],
        body: [ ['LECT. ANTERIOR', consumoDataEjemplo.anterior], ['LECT. ACTUAL', consumoDataEjemplo.actual] ],
        foot: [['CONSUMO TOTAL', consumoDataEjemplo.total]],
        theme: 'grid', tableWidth: colWidth, margin: { left: clientInfoColX },
        styles: tableStyles, headStyles: tableHeadStyles, footStyles: tableFootStyles,
        columnStyles: { 1: { halign: 'right' as const }},
        didDrawPage: (data: any) => { drawPageFrameAndFooter(doc, data.pageNumber, totalPages); yPosition = pageMargin; } // Redraw frame/footer on new page
      });
      leftColTableY = (doc as any).lastAutoTable.finalY + sectionSpacing;

      addPageIfNeeded(30); // Estimate height for Unidades title
      doc.setFontSize(titleFontSize); doc.setFont("helvetica", "bold"); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("UNIDADES INMOBILIARIAS", clientInfoColX, leftColTableY);
      leftColTableY += lineSpacing * 1.2;
      (doc as any).autoTable({
        startY: leftColTableY,
        head: [['Tipo', 'Número', 'Área (m²)']],
        body: currentDepartamento.unidades.map(u => [u.tipo, u.numero, u.area.toFixed(2)]),
        foot: [['TOTAL ÁREA:', '', totalAreaPropiedadesCliente.toFixed(2) + " m²"]],
        theme: 'grid', tableWidth: colWidth, margin: { left: clientInfoColX },
        styles: tableStyles, headStyles: tableHeadStyles, footStyles: tableFootStyles,
        columnStyles: { 0: {cellWidth: colWidth * 0.4}, 1: {cellWidth: colWidth * 0.3}, 2: { halign: 'right' as const, cellWidth: colWidth * 0.3 } },
        didDrawPage: (data: any) => { drawPageFrameAndFooter(doc, data.pageNumber, totalPages); yPosition = pageMargin; }
      });
      leftColTableY = (doc as any).lastAutoTable.finalY;

      // Right Column: Detalle de Cargos
      addPageIfNeeded(30); // Estimate height for Cargos title
      rightColTableY = tableSectionStartY; 
      doc.setFontSize(titleFontSize); doc.setFont("helvetica", "bold"); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("DETALLE DE CARGOS", detailsColX, rightColTableY);
      rightColTableY += lineSpacing * 1.2;
      (doc as any).autoTable({
        startY: rightColTableY,
        head: [['Concepto', 'Monto (S/.)']],
        body: cargosDataEjemplo.map(c => [c.concepto, c.monto]),
        theme: 'grid', tableWidth: colWidth, margin: { left: detailsColX },
        styles: tableStyles, headStyles: tableAccentHeadStyles, 
        columnStyles: { 0: { cellWidth: colWidth * 0.65 }, 1: { halign: 'right' as const, cellWidth: colWidth * 0.35 } },
        didDrawPage: (data: any) => { drawPageFrameAndFooter(doc, data.pageNumber, totalPages); yPosition = pageMargin; }
      });
      rightColTableY = (doc as any).lastAutoTable.finalY;
      
      yPosition = Math.max(leftColTableY, rightColTableY) + sectionSpacing;

      // --- Line Separator before TOTAL ---
      addPageIfNeeded(10);
      doc.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]);
      doc.setLineWidth(0.7);
      doc.line(pageMargin, yPosition, pageWidth - pageMargin, yPosition);
      yPosition += smallSectionSpacing;

      // --- TOTAL A PAGAR BAR ---
      addPageIfNeeded(30);
      const totalBarHeight = 28; 
      doc.setFillColor(themePrimaryRgb[0], themePrimaryRgb[1], themePrimaryRgb[2]);
      doc.rect(pageMargin, yPosition, contentAreaWidth, totalBarHeight, 'F');
      doc.setTextColor(themePrimaryForegroundRgb[0],themePrimaryForegroundRgb[1],themePrimaryForegroundRgb[2]); doc.setFontSize(titleFontSize + 1); doc.setFont("helvetica", "bold");
      const totalBarTextY = yPosition + totalBarHeight / 2 + (titleFontSize / 3) + 1; 
      doc.text("TOTAL A PAGAR", pageMargin + 10, totalBarTextY);
      doc.text(`S/. ${totalAPagarDataEjemplo}`, pageWidth - pageMargin - 10, totalBarTextY, { align: 'right' });
      yPosition += totalBarHeight + sectionSpacing;
      doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]);

      // --- PAYMENT INFORMATION ---
      addPageIfNeeded(70);
      const paymentInfoYStart = yPosition;
      let tempYPagosLeft = paymentInfoYStart;
      let tempYPagosRight = paymentInfoYStart;

      doc.setFontSize(titleFontSize); doc.setFont("helvetica", "bold"); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("LUGARES DE PAGO", clientInfoColX, tempYPagosLeft); tempYPagosLeft += lineSpacing * 1.2;
      doc.setFontSize(defaultFontSize - 1); doc.setFont("helvetica", "normal"); doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]);
      doc.text("• Administración del Condominio", clientInfoColX, tempYPagosLeft, {maxWidth: colWidth}); tempYPagosLeft += lineSpacing;
      doc.text("• Banca por Internet (BCP, Interbank, etc.)", clientInfoColX, tempYPagosLeft, {maxWidth: colWidth}); tempYPagosLeft += lineSpacing;
      doc.setFontSize(smallFontSize -1);
      doc.text("Conserva este recibo para cualquier reclamo.", clientInfoColX, tempYPagosLeft, {maxWidth: colWidth});
      
      doc.setFontSize(titleFontSize); doc.setFont("helvetica", "bold"); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("DATOS PARA PAGO", detailsColX, tempYPagosRight); tempYPagosRight += lineSpacing * 1.2;
      
      const datosPagoBoxY = tempYPagosRight - 5; 
      const datosPagoLines = [
        `Titular: ${selectedCondominio.nombreTitularCuenta || "N/A"}`,
        `Banco: ${selectedCondominio.bancoRecaudacion || "N/A"}`,
        `Cuenta: ${selectedCondominio.cuentaRecaudacion || "N/A"}`,
        `CCI: ${selectedCondominio.cci || "N/A"}`
      ];
      const datosPagoBoxHeight = datosPagoLines.length * lineSpacing + 12; 
      doc.setFillColor(themeCardRgb[0], themeCardRgb[1], themeCardRgb[2]);
      doc.setDrawColor(themeBorderRgb[0],themeBorderRgb[1],themeBorderRgb[2]);
      doc.setLineWidth(0.5);
      doc.roundedRect(detailsColX - 5, datosPagoBoxY - 7, colWidth + 5, datosPagoBoxHeight, 4, 4, 'FD');

      doc.setFontSize(defaultFontSize -1); doc.setFont("helvetica", "normal"); doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]);
      datosPagoLines.forEach(line => {
          doc.text(line, detailsColX, tempYPagosRight, { maxWidth: colWidth - 4 });
          tempYPagosRight += lineSpacing; 
      });
      yPosition = Math.max(tempYPagosLeft, tempYPagosRight + 5) + sectionSpacing; // Ensure space after pago box

      // Final frame and footer for the last page
      if (currentPage > 1) { // If new pages were added, the footer on previous ones was drawn by autoTable/addPageIfNeeded
        drawPageFrameAndFooter(doc, currentPage, currentPage); // Update total pages if known or just use current
      } else { // If only one page, draw footer
        // yPosition might be high, draw footer at bottom
      }
      // Update total pages in footers if it changed. This is tricky without knowing total pages beforehand.
      // For simplicity, if doc.getNumberOfPages is available and reliable:
      const totalGeneratedPages = (doc as any).internal.getNumberOfPages();
      for (let i = 1; i <= totalGeneratedPages; i++) {
        doc.setPage(i);
        drawPageFrameAndFooter(doc, i, totalGeneratedPages);
      }


      doc.save(`Recibo_${(currentDepartamento.nombreCliente || "Cliente").replace(/\s+/g, '_')}_${currentDepartamento.numeroDepto}.pdf`);
      toast({ title: "PDF Generado", description: "El recibo se ha descargado." });

    } catch (error: any) {
        console.error("Error al generar PDF con jsPDF:", error);
        toast({ title: "Error al Generar PDF", description: `Detalles: ${error.message || "Error desconocido."}`, variant: "destructive" });
    } finally {
        setIsGenerating(false);
    }
  };

  const canDownload = !isLoadingDepartamentos && currentDepartamento && selectedCondominio && !isLoadingCondominioContext && !isLoadingBillingConfig && calculatedReceiptDates && !isGenerating;
  
  const condominioParaPreview: CondominioInfoPDF | null = selectedCondominio ? {
    nombre: selectedCondominio.nombre,
    nombreTitularCuenta: selectedCondominio.nombreTitularCuenta,
    bancoRecaudacion: selectedCondominio.bancoRecaudacion,
    cuentaRecaudacion: selectedCondominio.cuentaRecaudacion,
    cci: selectedCondominio.cci,
    direccion: selectedCondominio.direccion,
    logoReciboUrl: selectedCondominio.logoReciboUrl,
  } : null;


  return (
    <div className="flex flex-col gap-6">
      <div className="bg-secondary p-4 rounded-lg shadow-md print:hidden">
        <div className="flex items-center gap-3">
          <ScrollText className="h-7 w-7 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">Recibo Usuario</h1>
        </div>
      </div>

      <Card className="mx-auto w-full shadow-lg max-w-4xl print:shadow-none print:border-none print:max-w-full">
        <CardHeader className="print:hidden">
            <CardTitle>Visualización y Descarga de Recibo</CardTitle>
            <CardDescription>
                Selecciona un departamento para ver sus detalles y luego generar el recibo en formato PDF.
            </CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          {isLoadingCondominioContext ? (
            <div className="flex flex-col items-center justify-center h-40 print:hidden">
                <Loader2 className="h-8 w-8 animate-spin text-primary mb-3" />
                <p className="text-muted-foreground">Cargando datos del condominio...</p>
            </div>
          ) : !selectedCondominio ? (
            <div className="flex flex-col items-center text-center gap-4 py-8 print:hidden">
              <AlertTriangle className="h-12 w-12 text-amber-500" />
              <p className="text-lg font-semibold">No has seleccionado un condominio</p>
              {role === 'manager' && (
                <Link href="/condominio" passHref>
                  <Button variant="outline"><Building className="mr-2 h-4 w-4" /> Ir a Gestión de Condominios</Button>
                </Link>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 items-center gap-2 mb-6 print:hidden">
                <Select
                  onValueChange={setSelectedDepartamentoId}
                  value={selectedDepartamentoId}
                  disabled={isLoadingDepartamentos || registeredDepartamentos.length === 0}
                >
                  <SelectTrigger className="flex-1 min-w-[200px] text-sm">
                    <SelectValue 
                        placeholder={
                            isLoadingDepartamentos 
                            ? "Cargando departamentos..." 
                            : registeredDepartamentos.length === 0 
                            ? "No hay deptos registrados" 
                            : "Seleccionar Departamento"
                        } 
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {registeredDepartamentos.length === 0 && !isLoadingDepartamentos && (
                        <div className="p-2 text-sm text-muted-foreground text-center">No hay departamentos para este condominio.</div>
                    )}
                    {registeredDepartamentos.map((depto) => (
                      <SelectItem key={depto.id} value={depto.id} className="text-sm">
                        {`Etapa ${depto.etapaNombre || 'N/A'} - Torre ${depto.torreNombre || 'N/A'} - Depto ${depto.numeroDepto} (${depto.nombreCliente})`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {(isLoadingDepartamentos || isLoadingBillingConfig) && selectedCondominio ? (
                <div className="flex justify-center items-center py-8 print:hidden">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <p className="ml-3 text-muted-foreground">Cargando detalles...</p>
                </div>
              ) : currentDepartamento && selectedCondominio ? (
                 <ReciboPreview
                    id="recibo-para-pdf-preview" 
                    selectedCondominio={condominioParaPreview}
                    currentDepartamento={currentDepartamento}
                    calculatedReceiptDates={calculatedReceiptDates}
                    isLoadingBillingConfig={isLoadingBillingConfig}
                    totalAreaPropiedadesCliente={totalAreaPropiedadesCliente}
                    consumoData={consumoDataEjemplo}
                    cargosData={cargosDataEjemplo}
                    totalAPagarData={totalAPagarDataEjemplo}
                    verificacionImagenUrl={currentDepartamento?.url_foto_lectura_actual}
                    verificacionImagenUrlAnterior={currentDepartamento?.url_foto_lectura_anterior} 
                 />
              ) : (
                <p className="text-center text-muted-foreground py-6 print:hidden">
                  {selectedCondominio && registeredDepartamentos.length > 0 ? 'Selecciona un departamento para ver su recibo.' : 
                   selectedCondominio && registeredDepartamentos.length === 0 && !isLoadingBillingConfig && !isLoadingDepartamentos ? 'No hay departamentos registrados para este condominio.' :
                   'Selecciona un condominio primero.'
                  }
                </p>
              )}
              {currentDepartamento && selectedCondominio && (
                 <CardFooter className="pt-8 flex justify-end print:hidden">
                    <Button onClick={handleDownloadPdf} disabled={!canDownload} className="w-full sm:w-auto text-base py-3 px-6" size="lg">
                     {isGenerating ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Download className="mr-2 h-5 w-5" />}
                      {isGenerating ? 'Generando PDF...' : 'Descargar PDF'}
                    </Button>
                </CardFooter>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
    
