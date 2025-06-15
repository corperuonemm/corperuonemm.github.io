
// src/app/(authenticated)/recibo-usuario/page.tsx
"use client";
import * as React from 'react';
import Link from 'next/link';
import { ScrollText, AlertTriangle, Building, Loader2, Download, Mail, Image as ImageIcon } from "lucide-react";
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
import 'jspdf-autotable'; 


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
  monto: string; 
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
                  participacion: "1.2345%", 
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
             // setSelectedDepartamentoId(allDepts[0].id); 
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
    if (url.startsWith('gs://')) {
        console.warn("jsPDF: gs:// path provided to getImageAsBase64. Cannot fetch gs:// paths directly in browser.");
        return null;
    }
    return new Promise(async (resolve) => {
      try {
        const img = new Image();
        img.crossOrigin = "Anonymous"; 
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL('image/png')); 
          } else { resolve(null); }
        };
        img.onerror = (err) => {
          console.error("jsPDF: Error loading image for Base64 conversion:", err, "URL:", url);
          toast({ title: "Advertencia Imagen", description: `No se pudo cargar una imagen (${url.substring(url.lastIndexOf('/') + 1)}) para el PDF. Se usará un placeholder.`, variant: "default", duration: 5000 });
          resolve(null); 
        };
        img.src = url;
      } catch (error) {
        console.error(`jsPDF: Error fetching or converting image ${url} to Base64:`, error);
        resolve(null);
      }
    });
  }

  const handleDownloadPdf = async () => {
    if (!selectedCondominio || !currentDepartamento || !calculatedReceiptDates?.currentMonthEmissionDate || !calculatedReceiptDates?.currentMonthDueDate) {
      toast({ title: "Datos incompletos", description: "Selecciona condominio, departamento y asegúrate que las fechas estén configuradas.", variant: "destructive" });
      return;
    }
    setIsGeneratingPdf(true);
    toast({ title: "Generando PDF...", description: "Esto puede tardar unos momentos." });

    try {
      const doc = new jsPDF({ orientation: 'p', unit: 'pt', format: 'a4' });
      let fontsRegistered = false;

      const registerInterFonts = async (jsPdfDoc: jsPDF) => {
        const fontFiles = [
          { name: "Inter-Regular", path: "/fonts/Inter-Regular.ttf", style: "normal" },
          { name: "Inter-Bold", path: "/fonts/Inter-Bold.ttf", style: "bold" },
        ];
        let allSuccess = true;
        for (const font of fontFiles) {
          try {
            const response = await fetch(font.path);
            if (!response.ok) throw new Error(`No se pudo cargar ${font.path}: ${response.statusText}`);
            const fontBuffer = await response.arrayBuffer();
            let binary = ''; const bytes = new Uint8Array(fontBuffer); const len = bytes.byteLength;
            for (let i = 0; i < len; i++) { binary += String.fromCharCode(bytes[i]); }
            const fontBase64 = btoa(binary);
            jsPdfDoc.addFileToVFS(`${font.name}.ttf`, fontBase64);
            jsPdfDoc.addFont(`${font.name}.ttf`, "Inter", font.style);
          } catch (error: any) {
            allSuccess = false; console.error(`jsPDF: Error cargando/registrando fuente ${font.name}:`, error);
            toast({ title: `Error de Fuente (${font.name})`, description: `No se pudo cargar la fuente Inter. Se usará la fuente predeterminada. Detalle: ${error.message}`, variant: "destructive", duration: 7000, });
          }
        }
        return allSuccess;
      };
      fontsRegistered = await registerInterFonts(doc);
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal");

      const A4_WIDTH_PT = 595.28;
      const A4_HEIGHT_PT = 841.89;
      const pageMargin = 60; 
      const contentAreaWidth = A4_WIDTH_PT - 2 * pageMargin;
      
      let yPosition = pageMargin;
      let currentPage = 1;
      const totalPagesPlaceholder = '{totalPagesPlaceholder}'; 

      const rootStyles = window.getComputedStyle(document.documentElement);
      const parseHslString = (hslStr: string): { h: number; s: number; l: number } | null => {
        if (!hslStr) return null;
        const matchPercent = hslStr.match(/(\d+(\.\d+)?)\s*(\d+(\.\d+)?)\s*%\s*(\d+(\.\d+)?)%/);
        const matchSpace = hslStr.match(/(\d+(\.\d+)?)\s+(\d+(\.\d+)?)\s+(\d+(\.\d+)?)/);
        if (matchPercent) return { h: parseFloat(matchPercent[1]), s: parseFloat(matchPercent[3]), l: parseFloat(matchPercent[5]) };
        if (matchSpace) return { h: parseFloat(matchSpace[1]), s: parseFloat(matchSpace[3]), l: parseFloat(matchSpace[5]) };
        return null;
      };

      const hslToRgbArray = (h: number, s: number, l: number): [number, number, number] => {
          h /= 360; s /= 100; l /= 100;
          if (s === 0) return [Math.round(l * 255), Math.round(l * 255), Math.round(l * 255)];
          const hueToRgb = (p: number, q: number, t: number) => { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1/6) return p + (q - p) * 6 * t; if (t < 1/2) return q; if (t < 2/3) return p + (q - p) * (2/3 - t) * 6; return p; };
          const q = l < 0.5 ? l * (1 + s) : l + s - l * s; const p = 2 * l - q;
          return [Math.round(hueToRgb(p, q, h + 1/3) * 255), Math.round(hueToRgb(p, q, h) * 255), Math.round(hueToRgb(p, q, h - 1/3) * 255)];
      };
      
      const getThemeColorRgb = (cssVarName: string, defaultHsl: {h:number, s:number, l:number} = {h:0,s:0,l:0}): [number,number,number] => {
          const hsl = parseHslString(rootStyles.getPropertyValue(cssVarName).trim());
          return hsl ? hslToRgbArray(hsl.h, hsl.s, hsl.l) : hslToRgbArray(defaultHsl.h, defaultHsl.s, defaultHsl.l);
      };

      const themePrimaryRgb = getThemeColorRgb('--primary', {h: 222, s: 47, l: 11});
      const themeAccentRgb = getThemeColorRgb('--accent', {h: 210, s: 40, l: 96});
      const themeForegroundRgb = getThemeColorRgb('--foreground', {h:222, s:84, l:5});
      const themeMutedForegroundRgb = getThemeColorRgb('--muted-foreground', {h:215, s:16, l:47});
      const themeDestructiveRgb = getThemeColorRgb('--destructive', {h:0, s:84, l:60});
      const themeBorderRgb = getThemeColorRgb('--border', {h:214, s:32, l:91});
      const themePrimaryForegroundRgb = getThemeColorRgb('--primary-foreground', {h:210, s:40, l:98});
      const themeCardRgb = getThemeColorRgb('--card', {h:0, s:0, l:100});
      const themeMutedRgb = getThemeColorRgb('--muted', {h:210, s:40, l:96});
      const themeAccentForegroundRgb = getThemeColorRgb('--accent-foreground', {h:222, s:47, l:11});
      
      const primaryHsl = parseHslString(rootStyles.getPropertyValue('--primary').trim()) || {h: 222, s: 47, l: 11};
      const accentHsl = parseHslString(rootStyles.getPropertyValue('--accent').trim()) || {h: 210, s: 40, l: 96};

      const themePrimaryLighterRgb = hslToRgbArray(primaryHsl.h, primaryHsl.s, 95); 
      const themeAccentLighterRgb = hslToRgbArray(accentHsl.h, accentHsl.s, 96); 
      
      const defaultFontSize = 8; 
      const smallFontSize = 6;   
      const titleFontSize = 10;  
      const tableFontSize = 7;   
      const tableHeadFontSize = 7.5; 
      const cornerRadius = 12; 

      const lineSpacing = 11; 
      const sectionSpacing = 18; 
      const smallSectionSpacing = 8; 
      const columnGap = 18; 
      const lineBelowTitleYOffset = 2;
      
      let tableSectionStartPage = 1;
      let tablesContentStartY = 0; 

      const addPageIfNeeded = (currentContentHeight: number) => {
        if (yPosition + currentContentHeight > A4_HEIGHT_PT - pageMargin - 30) { 
          drawPageFrameAndFooter(doc, currentPage, totalPagesPlaceholder); 
          doc.addPage();
          currentPage++;
          yPosition = pageMargin; 
          return true; 
        }
        return false; 
      };
      
      const drawPageFrameAndFooter = (docInstance: jsPDF, pageNum: number, totalPages: number | string) => {
        const originalFontName = docInstance.getFont().fontName;
        const originalFontStyle = docInstance.getFont().fontStyle;
        const originalFontSize = docInstance.getFontSize();
        const originalTextColor = docInstance.getTextColor(); 

        docInstance.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]);
        docInstance.setLineWidth(0.7);
        docInstance.roundedRect(pageMargin / 2, pageMargin / 2, A4_WIDTH_PT - pageMargin, A4_HEIGHT_PT - pageMargin, cornerRadius, cornerRadius, 'S');
        
        const footerTextY = A4_HEIGHT_PT - pageMargin / 2 - 5;
        
        docInstance.setFont(fontsRegistered ? "Inter" : "helvetica", "normal");
        docInstance.setFontSize(smallFontSize); 
        docInstance.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]);
        docInstance.text(`Página ${pageNum} de ${totalPages}`, A4_WIDTH_PT - pageMargin, footerTextY, { align: 'right'});
        docInstance.text("Corperuone Servicios Generales S.a.C.S. - Todos los derechos reservados.", pageMargin, footerTextY, {align: 'left'});

        docInstance.setFont(originalFontName, originalFontStyle);
        docInstance.setFontSize(originalFontSize);
        if (typeof originalTextColor === 'string') { docInstance.setTextColor(originalTextColor); } 
        else { docInstance.setTextColor(originalTextColor[0], originalTextColor[1], originalTextColor[2]); }
      };
      
      addPageIfNeeded(65); 
      const headerRectY = yPosition;
      const headerRectHeight = 55; 
      doc.setFillColor(themePrimaryRgb[0], themePrimaryRgb[1], themePrimaryRgb[2]);
      doc.roundedRect(pageMargin, headerRectY, contentAreaWidth, headerRectHeight, cornerRadius, cornerRadius, 'F');
      
      const logoBase64 = await getImageAsBase64(selectedCondominio.logoReciboUrl || 'https://placehold.co/100x70.png?text=Logo');
      const logoWidth = 50, logoHeight = 35; 
      const logoX = pageMargin + 10; 
      const logoY = headerRectY + (headerRectHeight - logoHeight) / 2;
      if (logoBase64) {
        try { doc.addImage(logoBase64, 'PNG', logoX, logoY, logoWidth, logoHeight); } 
        catch (e) { doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(defaultFontSize); doc.setTextColor(themePrimaryForegroundRgb[0], themePrimaryForegroundRgb[1], themePrimaryForegroundRgb[2]); doc.text("LOGO", logoX + logoWidth/2, logoY + logoHeight/2 + 3, {align: 'center'}); }
      } else { doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(defaultFontSize); doc.setTextColor(themePrimaryForegroundRgb[0], themePrimaryForegroundRgb[1], themePrimaryForegroundRgb[2]); doc.text("LOGO", logoX + logoWidth/2, logoY + logoHeight/2 + 3, {align: 'center'}); }
      
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setFontSize(titleFontSize + 1); doc.setTextColor(themePrimaryForegroundRgb[0], themePrimaryForegroundRgb[1], themePrimaryForegroundRgb[2]);
      doc.text(selectedCondominio.nombre || "Nombre Condominio", logoX + logoWidth + 15, headerRectY + 25, { maxWidth: contentAreaWidth / 2 - logoWidth - 20 });
      
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setFontSize(titleFontSize); 
      doc.text("RECIBO DE SERVICIOS", A4_WIDTH_PT - pageMargin - 10, headerRectY + 20, { align: 'right' });
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(smallFontSize);
      doc.text("Corperuone Servicios Generales S.a.C.S.", A4_WIDTH_PT - pageMargin - 10, headerRectY + 32, { align: 'right' });
      yPosition = headerRectY + headerRectHeight + sectionSpacing;

      addPageIfNeeded(70);
      const clientDetailsSectionTitleY = yPosition;
      const titleTextHeight = titleFontSize; 
      const colWidth = (contentAreaWidth - columnGap) / 2;
      const clientInfoColX = pageMargin;
      const detailsColX = pageMargin + colWidth + columnGap;

      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setFontSize(titleFontSize); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("CLIENTE", clientInfoColX, clientDetailsSectionTitleY);
      doc.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]); doc.setLineWidth(0.5);
      doc.line(clientInfoColX, clientDetailsSectionTitleY + titleTextHeight * 0.3 + lineBelowTitleYOffset, clientInfoColX + colWidth, clientDetailsSectionTitleY + titleTextHeight * 0.3 + lineBelowTitleYOffset); 
      
      doc.text("DETALLES DEL RECIBO", detailsColX + colWidth, clientDetailsSectionTitleY, {align: 'right'});
      doc.line(detailsColX, clientDetailsSectionTitleY + titleTextHeight * 0.3 + lineBelowTitleYOffset, detailsColX + colWidth, clientDetailsSectionTitleY + titleTextHeight * 0.3 + lineBelowTitleYOffset);   
      
      let tempYCliente = clientDetailsSectionTitleY + titleTextHeight * 0.3 + lineBelowTitleYOffset + smallSectionSpacing;
      let tempYDetalles = clientDetailsSectionTitleY + titleTextHeight * 0.3 + lineBelowTitleYOffset + smallSectionSpacing;

      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(defaultFontSize); doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]);
      
      const clientNameText = `Nombre: ${currentDepartamento.nombreCliente || "N/A"}`;
      const clientNameLines = doc.splitTextToSize(clientNameText, colWidth);
      doc.text(clientNameLines, clientInfoColX, tempYCliente); tempYCliente += clientNameLines.length * lineSpacing;
      
      const ubicacionParts: string[] = [];
      if (currentDepartamento.etapaNombre && currentDepartamento.etapaNombre !== 'N/A') ubicacionParts.push(`Etapa - ${currentDepartamento.etapaNombre}`);
      if (currentDepartamento.torreNombre && currentDepartamento.torreNombre !== 'N/A') ubicacionParts.push(`Torre - ${currentDepartamento.torreNombre}`);
      const ubicacionText = `Ubicación: ${ubicacionParts.join(' / ') || "N/A"}`;
      const ubicacionLines = doc.splitTextToSize(ubicacionText, colWidth);
      doc.text(ubicacionLines, clientInfoColX, tempYCliente); tempYCliente += ubicacionLines.length * lineSpacing;
      
      doc.text(`Dpto: ${currentDepartamento.numeroDepto || "N/A"}`, clientInfoColX, tempYCliente); tempYCliente += lineSpacing;

      doc.text(`Fecha Emisión: ${calculatedReceiptDates.currentMonthEmissionDate}`, detailsColX + colWidth, tempYDetalles, {align: 'right'}); tempYDetalles += lineSpacing;
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setTextColor(themeDestructiveRgb[0],themeDestructiveRgb[1],themeDestructiveRgb[2]);
      doc.text(`Vence: ${calculatedReceiptDates.currentMonthDueDate}`, detailsColX + colWidth, tempYDetalles, {align: 'right'}); tempYDetalles += lineSpacing;
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]);
      doc.text(`Participación: ${currentDepartamento.participacion || "N/A"}`, detailsColX + colWidth, tempYDetalles, {align: 'right'}); tempYDetalles += lineSpacing;
      
      yPosition = Math.max(tempYCliente, tempYDetalles) + sectionSpacing;
      
      const photoBoxWidth = 200;
      const photoBoxHeight = 150; 
      const photoBoxRadius = cornerRadius; 
      const photoTitleFontSize = titleFontSize -1;

      addPageIfNeeded(photoBoxHeight + photoTitleFontSize + lineBelowTitleYOffset + smallSectionSpacing + sectionSpacing); 
      
      const photosSectionTitleY = yPosition;
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setFontSize(photoTitleFontSize); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      
      const photoCol1X = pageMargin; 
      doc.text("LECTURA ANTERIOR", photoCol1X, photosSectionTitleY);
      doc.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]); doc.setLineWidth(0.5);
      doc.line(photoCol1X, photosSectionTitleY + photoTitleFontSize + lineBelowTitleYOffset, photoCol1X + photoBoxWidth, photosSectionTitleY + photoTitleFontSize + lineBelowTitleYOffset); 
      
      const photoCol2X = pageMargin + photoBoxWidth + columnGap; 
      doc.text("LECTURA ACTUAL", photoCol2X, photosSectionTitleY);
      doc.line(photoCol2X, photosSectionTitleY + photoTitleFontSize + lineBelowTitleYOffset, photoCol2X + photoBoxWidth, photosSectionTitleY + photoTitleFontSize + lineBelowTitleYOffset); 
      
      yPosition = photosSectionTitleY + photoTitleFontSize + lineBelowTitleYOffset + smallSectionSpacing;

      doc.setFillColor(themeCardRgb[0], themeCardRgb[1], themeCardRgb[2]);
      doc.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]); doc.setLineWidth(0.5);
      
      doc.roundedRect(photoCol1X, yPosition, photoBoxWidth, photoBoxHeight, photoBoxRadius, photoBoxRadius, 'FD');
      const fotoAnteriorBase64 = await getImageAsBase64(currentDepartamento.url_foto_lectura_anterior || '');
      if (fotoAnteriorBase64) {
          try { doc.addImage(fotoAnteriorBase64, 'PNG', photoCol1X + 5, yPosition + 5, photoBoxWidth - 10, photoBoxHeight - 10, undefined, 'FAST'); }
          catch(e){ doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(defaultFontSize -1); doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]); doc.text("[FOTO ANT.]", photoCol1X + photoBoxWidth / 2, yPosition + photoBoxHeight / 2 + 3, { align: 'center', maxWidth: photoBoxWidth - 10 }); }
      } else {
          doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(defaultFontSize -1); doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]);
          doc.text(currentDepartamento.url_foto_lectura_anterior ? "[Error Foto Ant.]" : "[SIN FOTO ANT.]", photoCol1X + photoBoxWidth / 2, yPosition + photoBoxHeight / 2 + 3, { align: 'center', maxWidth: photoBoxWidth - 10 });
      }
      
      doc.roundedRect(photoCol2X, yPosition, photoBoxWidth, photoBoxHeight, photoBoxRadius, photoBoxRadius, 'FD');
      const fotoActualBase64 = await getImageAsBase64(currentDepartamento.url_foto_lectura_actual || '');
      if (fotoActualBase64) {
          try { doc.addImage(fotoActualBase64, 'PNG', photoCol2X + 5, yPosition + 5, photoBoxWidth - 10, photoBoxHeight - 10, undefined, 'FAST'); }
          catch(e){ doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(defaultFontSize -1); doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]); doc.text("[FOTO ACT.]", photoCol2X + photoBoxWidth / 2, yPosition + photoBoxHeight / 2 + 3, { align: 'center', maxWidth: photoBoxWidth - 10 });}
      } else {
          doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(defaultFontSize-1); doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]);
          doc.text(currentDepartamento.url_foto_lectura_actual ? "[Error Foto Act.]" : "[SIN FOTO ACT.]", photoCol2X + photoBoxWidth / 2, yPosition + photoBoxHeight / 2 + 3, { align: 'center', maxWidth: photoBoxWidth - 10 });
      }
      yPosition = yPosition + photoBoxHeight + sectionSpacing;
      
      addPageIfNeeded(20); 
      tableSectionStartPage = currentPage;
      const tablesSectionTitlesY = yPosition;
      const tablesTitleFontSize = titleFontSize - 1;

      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setFontSize(tablesTitleFontSize); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("DETALLE DE CONSUMO (AGUA)", clientInfoColX, tablesSectionTitlesY);
      doc.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]); doc.setLineWidth(0.5);
      doc.line(clientInfoColX, tablesSectionTitlesY + tablesTitleFontSize + lineBelowTitleYOffset, clientInfoColX + colWidth, tablesSectionTitlesY + tablesTitleFontSize + lineBelowTitleYOffset);
      
      doc.text("DETALLE DE CARGOS", detailsColX + colWidth, tablesSectionTitlesY, {align: 'right'});
      doc.line(detailsColX, tablesSectionTitlesY + tablesTitleFontSize + lineBelowTitleYOffset, detailsColX + colWidth, tablesSectionTitlesY + tablesTitleFontSize + lineBelowTitleYOffset);

      tablesContentStartY = tablesSectionTitlesY + tablesTitleFontSize + lineBelowTitleYOffset + smallSectionSpacing; 
      yPosition = tablesContentStartY; 

      const commonAutoTableOptionsLocal = {
        theme: 'grid' as const,
        styles: { font: fontsRegistered ? "Inter" : "helvetica", fontSize: tableFontSize, cellPadding: 4, lineColor: themeBorderRgb, lineWidth: 0.5, textColor: themeForegroundRgb },
        headStyles: { fillColor: themePrimaryLighterRgb, textColor: themePrimaryRgb, fontStyle: 'bold' as const, font: fontsRegistered ? "Inter" : "helvetica", fontSize: tableHeadFontSize, halign: 'center' as const, cellPadding: 4 },
        footStyles: { fillColor: themePrimaryLighterRgb, textColor: themePrimaryRgb, fontStyle: 'bold' as const, font: fontsRegistered ? "Inter" : "helvetica", fontSize: tableHeadFontSize, cellPadding: 4 },
        didDrawPage: (data: any) => { drawPageFrameAndFooter(doc, data.pageNumber, totalPagesPlaceholder); }
      };
      const tableAccentHeadStyles = { ...commonAutoTableOptionsLocal.headStyles, fillColor: themeAccentLighterRgb, textColor: themeAccentForegroundRgb };

      let consumoTableFinalY = tablesContentStartY;
      let pageEndOfConsumoTable = tableSectionStartPage;
      
      doc.setPage(tableSectionStartPage);
      yPosition = tablesContentStartY;
      if(addPageIfNeeded(100)) { yPosition = pageMargin; tablesContentStartY = pageMargin; } // Content might start on new page
      (doc as any).autoTable({
        ...commonAutoTableOptionsLocal,
        startY: yPosition, 
        head: [['Concepto', 'Valor']],
        body: [ ['LECT. ANTERIOR', consumoDataEjemplo.anterior], ['LECT. ACTUAL', consumoDataEjemplo.actual] ],
        foot: [['CONSUMO TOTAL', consumoDataEjemplo.total]],
        tableWidth: colWidth, margin: { left: clientInfoColX },
        columnStyles: { 0: { cellWidth: colWidth * 0.6, halign: 'left'}, 1: { halign: 'right' as const, cellWidth: colWidth * 0.4 }},
        footStyles: { ...commonAutoTableOptionsLocal.footStyles, halign: 'right', columnStyles: { 0: {halign: 'left'}, 1: {halign: 'right'} } },
      });
      consumoTableFinalY = (doc as any).lastAutoTable.finalY;
      pageEndOfConsumoTable = (doc as any).lastAutoTable.pageNumber;
      
      doc.setPage(pageEndOfConsumoTable); // Ensure we're on the correct page for the next item in this column
      yPosition = consumoTableFinalY; 

      // Title for Unidades
      if(addPageIfNeeded(titleFontSize -1 + lineBelowTitleYOffset + smallSectionSpacing + 50)) { 
          yPosition = pageMargin; 
      }
      const unidadesSectionTitleY = yPosition + sectionSpacing; 
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setFontSize(tablesTitleFontSize); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("UNIDADES INMOBILIARIAS", clientInfoColX, unidadesSectionTitleY);
      doc.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]); doc.setLineWidth(0.5);
      doc.line(clientInfoColX, unidadesSectionTitleY + tablesTitleFontSize + lineBelowTitleYOffset, clientInfoColX + colWidth, unidadesSectionTitleY + tablesTitleFontSize + lineBelowTitleYOffset);
      
      yPosition = unidadesSectionTitleY + tablesTitleFontSize + lineBelowTitleYOffset + smallSectionSpacing; 
      // Table for Unidades
      if(addPageIfNeeded(100)) { yPosition = pageMargin; } // Estimate for Unidades table
      (doc as any).autoTable({
        ...commonAutoTableOptionsLocal,
        startY: yPosition,
        head: [['Tipo', 'Número', 'Área (m²)']],
        body: currentDepartamento.unidades.map(u => [u.tipo, u.numero, u.area.toFixed(2)]),
        foot: [['TOTAL ÁREA:', '', totalAreaPropiedadesCliente.toFixed(2) + " m²"]],
        tableWidth: colWidth, margin: { left: clientInfoColX },
        columnStyles: { 0: {cellWidth: colWidth * 0.4, halign: 'left'}, 1: {cellWidth: colWidth * 0.3, halign: 'left'}, 2: { halign: 'right' as const, cellWidth: colWidth * 0.3 } },
        footStyles: { ...commonAutoTableOptionsLocal.footStyles, halign: 'right', columnStyles: { 0: {halign: 'left'}, 2: {halign: 'right'} } },
      });
      const finalYLeftCol = (doc as any).lastAutoTable.finalY;
      const pageEndOfLeftCol = (doc as any).lastAutoTable.pageNumber;

      // --- Right Column: DETALLE DE CARGOS ---
      doc.setPage(tableSectionStartPage); // Reset to page where titles were drawn
      yPosition = tablesContentStartY; // Reset Y to where content starts for right column

      if(addPageIfNeeded(150)) { yPosition = pageMargin; tablesContentStartY = pageMargin; } // Content might start on new page
      (doc as any).autoTable({
        ...commonAutoTableOptionsLocal,
        startY: yPosition, 
        head: [['Concepto', 'Monto (S/.)']],
        body: cargosDataEjemplo.map(c => [c.concepto, c.monto]),
        tableWidth: colWidth, margin: { left: detailsColX },
        headStyles: tableAccentHeadStyles, 
        columnStyles: { 0: { cellWidth: colWidth * 0.65 }, 1: { halign: 'right' as const, cellWidth: colWidth * 0.35 } },
      });
      const finalYRightCol = (doc as any).lastAutoTable.finalY;
      const pageEndOfRightCol = (doc as any).lastAutoTable.pageNumber;

      // Determine current page and yPosition after both columns
      if (pageEndOfLeftCol > pageEndOfRightCol) {
          currentPage = pageEndOfLeftCol;
          yPosition = finalYLeftCol;
      } else if (pageEndOfRightCol > pageEndOfLeftCol) {
          currentPage = pageEndOfRightCol;
          yPosition = finalYRightCol;
      } else { // Same page
          currentPage = pageEndOfLeftCol; 
          yPosition = Math.max(finalYLeftCol, finalYRightCol);
      }
      doc.setPage(currentPage); // Ensure active page is set correctly
      yPosition += sectionSpacing;

      addPageIfNeeded(30 + sectionSpacing);
      const totalBarHeight = 30; 
      const totalBarY = yPosition;
      doc.setFillColor(themePrimaryRgb[0], themePrimaryRgb[1], themePrimaryRgb[2]);
      doc.roundedRect(pageMargin, totalBarY, contentAreaWidth, totalBarHeight, cornerRadius, cornerRadius, 'F');
      doc.setTextColor(themePrimaryForegroundRgb[0],themePrimaryForegroundRgb[1],themePrimaryForegroundRgb[2]); 
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setFontSize(titleFontSize + 1);
      const totalBarTextY = totalBarY + totalBarHeight / 2 + (titleFontSize / 3); 
      doc.text("TOTAL A PAGAR", pageMargin + 10, totalBarTextY);
      doc.text(`S/. ${totalAPagarDataEjemplo}`, A4_WIDTH_PT - pageMargin - 10, totalBarTextY, { align: 'right' });
      yPosition = totalBarY + totalBarHeight + sectionSpacing;
      doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]);

      addPageIfNeeded(80); 
      const paymentInfoSectionTitleY = yPosition;
      const paymentTitleFontSize = titleFontSize -1;
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setFontSize(paymentTitleFontSize); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("LUGARES DE PAGO", clientInfoColX, paymentInfoSectionTitleY);
      doc.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]); doc.setLineWidth(0.5);
      doc.line(clientInfoColX, paymentInfoSectionTitleY + paymentTitleFontSize + lineBelowTitleYOffset, clientInfoColX + colWidth, paymentInfoSectionTitleY + paymentTitleFontSize + lineBelowTitleYOffset); 
      
      let tempYPagosLeft = paymentInfoSectionTitleY + paymentTitleFontSize + lineBelowTitleYOffset + smallSectionSpacing;
      
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(defaultFontSize -1); doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]);
      const lugaresPagoText = [
          "• Administración del Condominio",
          "• Banca por Internet (BCP, Interbank, etc.)",
          "Conserva este recibo para cualquier reclamo."
      ];
      lugaresPagoText.forEach((line, index) => {
          const lines = doc.splitTextToSize(line, colWidth);
          doc.text(lines, clientInfoColX, tempYPagosLeft);
          tempYPagosLeft += lines.length * (lineSpacing * (index === lugaresPagoText.length - 1 ? 0.7 : 0.9));
      });
      
      const datosPagoTitleY = paymentInfoSectionTitleY;
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setFontSize(paymentTitleFontSize); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("DATOS PARA PAGO", detailsColX + colWidth, datosPagoTitleY, {align: 'right'});
      doc.setDrawColor(themeBorderRgb[0],themeBorderRgb[1],themeBorderRgb[2]); doc.setLineWidth(0.5);
      doc.line(detailsColX, datosPagoTitleY + paymentTitleFontSize + lineBelowTitleYOffset, detailsColX + colWidth, datosPagoTitleY + paymentTitleFontSize + lineBelowTitleYOffset);   
      
      const datosPagoContentBoxStartY = datosPagoTitleY + paymentTitleFontSize + lineBelowTitleYOffset + smallSectionSpacing;
      const datosPagoLines = [
        `Titular: ${selectedCondominio.nombreTitularCuenta || "N/A"}`,
        `Banco: ${selectedCondominio.bancoRecaudacion || "N/A"}`,
        `Cuenta: ${selectedCondominio.cuentaRecaudacion || "N/A"}`,
        `CCI: ${selectedCondominio.cci || "N/A"}`
      ];
      const datosPagoBoxPadding = 8;
      let textBlockHeight = 0;
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(defaultFontSize -1);
      datosPagoLines.forEach(line => {
          const lines = doc.splitTextToSize(line, colWidth - (datosPagoBoxPadding * 2));
          textBlockHeight += lines.length * (lineSpacing * 0.9);
      });
      const datosPagoBoxHeight = textBlockHeight + (datosPagoBoxPadding * 2);
      
      doc.setFillColor(themeMutedRgb[0], themeMutedRgb[1], themeMutedRgb[2]); 
      doc.setDrawColor(themeBorderRgb[0],themeBorderRgb[1],themeBorderRgb[2]); doc.setLineWidth(0.5);
      doc.roundedRect(detailsColX, datosPagoContentBoxStartY, colWidth, datosPagoBoxHeight, cornerRadius, cornerRadius, 'FD');

      let currentTextYInBox = datosPagoContentBoxStartY + datosPagoBoxPadding + 2; 
      doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]);
      datosPagoLines.forEach(line => {
          const lines = doc.splitTextToSize(line, colWidth - (datosPagoBoxPadding * 2));
          doc.text(lines, detailsColX + datosPagoBoxPadding, currentTextYInBox);
          currentTextYInBox += lines.length * (lineSpacing * 0.9); 
      });
      const tempYPagosRight = datosPagoContentBoxStartY + datosPagoBoxHeight;
      yPosition = Math.max(tempYPagosLeft, tempYPagosRight) + sectionSpacing; 

      addPageIfNeeded(20); 
      doc.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]); doc.setLineWidth(0.5);
      const finalSeparatorY = A4_HEIGHT_PT - pageMargin / 2 - smallFontSize - 5 - smallSectionSpacing - 8; // Recalculated footer separator Y
      doc.line(pageMargin, finalSeparatorY, A4_WIDTH_PT - pageMargin, finalSeparatorY);

      drawPageFrameAndFooter(doc, currentPage, totalPagesPlaceholder);
      
      const finalTotalPages = (doc as any).internal.getNumberOfPages();
      for (let i = 1; i <= finalTotalPages; i++) {
        doc.setPage(i);
        const footerTextY = A4_HEIGHT_PT - pageMargin / 2 - 5; 
        const placeholderText = `Página ${i} de ${totalPagesPlaceholder}`;
        const actualText = `Página ${i} de ${finalTotalPages}`;
        
        const placeholderWidth = doc.getTextWidth(placeholderText);
        const actualWidth = doc.getTextWidth(actualText);
        const clearWidth = Math.max(placeholderWidth, actualWidth) + 10; 
        const clearHeight = smallFontSize + 4;
        const clearX = A4_WIDTH_PT - pageMargin - clearWidth; 
        const clearY = footerTextY - smallFontSize; 
        
        doc.setFillColor(themeCardRgb[0], themeCardRgb[1], themeCardRgb[2]); 
        doc.rect(clearX, clearY, clearWidth, clearHeight, 'F');

        doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal");
        doc.setFontSize(smallFontSize);
        doc.setTextColor(themeMutedForegroundRgb[0], themeMutedForegroundRgb[1], themeMutedForegroundRgb[2]);
        doc.text(actualText, A4_WIDTH_PT - pageMargin, footerTextY, { align: 'right' });
      }

      doc.save(`Recibo_${(currentDepartamento.nombreCliente || "Cliente").replace(/\s+/g, '_')}_${currentDepartamento.numeroDepto}.pdf`);
      toast({ title: "PDF Generado", description: "El recibo se ha descargado." });

    } catch (error: any) {
        console.error("Error al generar PDF con jsPDF:", error);
        toast({ title: "Error al Generar PDF", description: `Detalles: ${error.message || "Error desconocido."}`, variant: "destructive" });
    } finally {
        setIsGeneratingPdf(false);
    }
  };

  const handleSendEmail = () => {
    if (!selectedCondominio || !currentDepartamento?.correo || !currentDepartamento?.nombreCliente || !currentDepartamento?.numeroDepto) {
      toast({
        title: "Datos Incompletos",
        description: "No se puede enviar el correo. Falta el correo del destinatario, nombre del cliente o detalles del departamento/condominio.",
        variant: "destructive",
      });
      return;
    }
  
    const recipientEmail = currentDepartamento.correo;
    const subject = `Recibo de Servicios Corperuone - ${selectedCondominio.nombre} - Depto ${currentDepartamento.numeroDepto}`;
    const body = `Estimado(a) ${currentDepartamento.nombreCliente},\n\nSu recibo de servicios del condominio ${selectedCondominio.nombre} para el departamento ${currentDepartamento.numeroDepto} ha sido emitido por Corperuone.\n\nSe espera su puntualidad en el pago.\n\nAtentamente,\nLa Administración de Corperuone`;
  
    const mailtoLink = `mailto:${recipientEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  
    try {
      window.open(mailtoLink, '_blank');
      toast({
        title: "Cliente de Correo Abierto",
        description: "Se ha intentado abrir tu cliente de correo electrónico predeterminado.",
      });
    } catch (error) {
      console.error("Error al intentar abrir el cliente de correo:", error);
      toast({
        title: "Error al Enviar Correo",
        description: "No se pudo abrir automáticamente tu cliente de correo. Por favor, copia la dirección y envía el correo manualmente.",
        variant: "destructive",
      });
    }
  };

  const canDownloadOrEmail = !isLoadingDepartamentos && currentDepartamento && selectedCondominio && !isLoadingCondominioContext && !isLoadingBillingConfig && calculatedReceiptDates && !isGeneratingPdf;
  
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
                 <CardFooter className="pt-8 flex flex-col sm:flex-row justify-end gap-3 print:hidden">
                    <Button onClick={handleSendEmail} disabled={!canDownloadOrEmail || !currentDepartamento?.correo} className="w-full sm:w-auto text-base py-3 px-6" size="lg" variant="outline">
                      <Mail className="mr-2 h-5 w-5" />
                      Enviar por Correo
                    </Button>
                    <Button onClick={handleDownloadPdf} disabled={!canDownloadOrEmail || isGeneratingPdf} className="w-full sm:w-auto text-base py-3 px-6" size="lg">
                     {isGeneratingPdf ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Download className="mr-2 h-5 w-5" />}
                      {isGeneratingPdf ? 'Generando PDF...' : 'Descargar PDF'}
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
    
