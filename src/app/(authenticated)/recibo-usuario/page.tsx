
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
    anterior: "120 m³",
    actual: "135 m³",
    total: "15 m³",
  };

  const cargosDataEjemplo: CargoItem[] = [
    { concepto: "Servicios de administracion", monto: "80.00" },
    { concepto: "Consumo de agua (15 m³ @ S/. 3.50)", monto: "52.50" },
    { concepto: "Cuota comision bancaria", monto: "5.00" },
    { concepto: "Cuota mantenimiento preventivo", monto: "30.00" },
    { concepto: "Cuota de contingencia", monto: "15.00" },
    { concepto: "Energia electrica BCI", monto: "10.00" },
    { concepto: "Energia electrica areas comunes", monto: "40.00" },
    { concepto: "Mantenimiento ascensores", monto: "25.00" },
  ];

  const totalAPagarDataEjemplo = "S/. 257.50";

  async function getImageAsBase64(url: string): Promise<string | null> {
    if (!url) return null;
    try {
      const response = await fetch(url); // Consider `mode: 'cors'` if needed, but Firebase Storage needs CORS headers
      if (!response.ok) {
        console.error(`Failed to fetch image for Base64: ${response.status} ${response.statusText} from ${url}`);
        return null;
      }
      const blob = await response.blob();
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = (err) => {
          console.error("FileReader error for Base64:", err, "URL:", url);
          reject(null);
        };
        reader.readAsDataURL(blob);
      });
    } catch (error) {
      console.error("Error converting image to Base64:", error, "URL:", url);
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
      const margin = 30;
      const contentWidth = pageWidth - margin * 2;
      let yPosition = 0; // Will be updated by addPageIfNeeded initially
      const lineSpacing = 12;
      const sectionSpacing = 18;
      const defaultFontSize = 9;
      const smallFontSize = 8;
      const titleFontSize = 10;
      
      const rootStyles = window.getComputedStyle(document.documentElement);
      const themeColors = {
          primary: rootStyles.getPropertyValue('--primary').trim(),
          primaryForeground: rootStyles.getPropertyValue('--primary-foreground').trim(),
          accent: rootStyles.getPropertyValue('--accent').trim(),
          foreground: rootStyles.getPropertyValue('--foreground').trim(),
          mutedForeground: rootStyles.getPropertyValue('--muted-foreground').trim(),
          destructive: rootStyles.getPropertyValue('--destructive').trim(),
          border: rootStyles.getPropertyValue('--border').trim(),
      };
      
      // Helper to parse HSL string "H S% L%" or "H S L" to RGB array [R, G, B]
      const hslStringToRgbArray = (hslStr: string): [number, number, number] => {
          let h=0, s=0, l=0;
          const matchPercent = hslStr.match(/(\d+(\.\d+)?)\s*(\d+(\.\d+)?)%\s*(\d+(\.\d+)?)%/);
          const matchSpace = hslStr.match(/(\d+(\.\d+)?)\s+(\d+(\.\d+)?)\s+(\d+(\.\d+)?)/);
          if (matchPercent) {
              h = parseFloat(matchPercent[1]) / 360;
              s = parseFloat(matchPercent[3]) / 100;
              l = parseFloat(matchPercent[5]) / 100;
          } else if (matchSpace) {
              h = parseFloat(matchSpace[1]) / 360;
              s = parseFloat(matchSpace[3]) / 100;
              l = parseFloat(matchSpace[5]) / 100;
          } else {
              console.warn("Could not parse HSL string for PDF:", hslStr, "using black.");
              return [0,0,0]; // fallback to black
          }
          
          if (s === 0) return [Math.round(l * 255), Math.round(l * 255), Math.round(l * 255)];

          const hueToRgb = (p: number, q: number, t: number) => {
              if (t < 0) t += 1;
              if (t > 1) t -= 1;
              if (t < 1/6) return p + (q - p) * 6 * t;
              if (t < 1/2) return q;
              if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
              return p;
          };
          const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
          const p = 2 * l - q;
          const r = hueToRgb(p, q, h + 1/3);
          const g = hueToRgb(p, q, h);
          const b = hueToRgb(p, q, h - 1/3);
          return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
      };

      const themePrimaryRgb = hslStringToRgbArray(themeColors.primary);
      const themeAccentRgb = hslStringToRgbArray(themeColors.accent);
      const themeForegroundRgb = hslStringToRgbArray(themeColors.foreground);
      const themeMutedForegroundRgb = hslStringToRgbArray(themeColors.mutedForeground);
      const themeDestructiveRgb = hslStringToRgbArray(themeColors.destructive);
      const themeBorderRgb = hslStringToRgbArray(themeColors.border);
      const themePrimaryForegroundRgb = hslStringToRgbArray(themeColors.primaryForeground); // For text on primary bg

      const addPageIfNeeded = (currentY: number, spaceNeeded: number = 60): number => {
        if (currentY > pageHeight - margin - spaceNeeded) {
          doc.addPage();
          doc.setFontSize(smallFontSize);
          doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]);
          doc.text(`Página ${doc.getNumberOfPages()}`, pageWidth - margin, pageHeight - 15, { align: 'right' });
          return margin;
        }
        return currentY;
      };
      
      yPosition = margin; // Initial Y position for the first page

      // --- HEADER SECTION ---
      doc.setFillColor(themePrimaryRgb[0], themePrimaryRgb[1], themePrimaryRgb[2]);
      doc.rect(0, 0, pageWidth, 65, 'F');

      if (selectedCondominio.logoReciboUrl) {
        const logoBase64 = await getImageAsBase64(selectedCondominio.logoReciboUrl);
        if (logoBase64) {
          try {
            const imgProps = doc.getImageProperties(logoBase64);
            const aspectRatio = imgProps.width / imgProps.height;
            let logoHeight = 35;
            let logoWidth = logoHeight * aspectRatio;
            if (logoWidth > contentWidth * 0.3) { // Max 30% of content width
                logoWidth = contentWidth * 0.3;
                logoHeight = logoWidth / aspectRatio;
            }
            doc.addImage(logoBase64, 'PNG', margin, 15, logoWidth, logoHeight);
            yPosition = 15 + logoHeight + 5;
          } catch (e) {
            console.error("jsPDF: Error adding logo image to PDF:", e);
            doc.setFontSize(smallFontSize); doc.setTextColor(themePrimaryForegroundRgb[0], themePrimaryForegroundRgb[1], themePrimaryForegroundRgb[2]);
            doc.text("LOGO", margin + 5, 15 + 20);
            yPosition = 15 + 20 + 5;
          }
        } else {
           doc.setFontSize(smallFontSize); doc.setTextColor(themePrimaryForegroundRgb[0], themePrimaryForegroundRgb[1], themePrimaryForegroundRgb[2]);
           doc.text("LOGO", margin + 5, 15 + 20);
           yPosition = 15 + 20 + 5; // Placeholder Y if logo fails
        }
      } else {
        doc.setFontSize(smallFontSize); doc.setTextColor(themePrimaryForegroundRgb[0], themePrimaryForegroundRgb[1], themePrimaryForegroundRgb[2]);
        doc.text("LOGO", margin + 5, 15 + 20);
        yPosition = 15 + 20 + 5; // Placeholder Y if no logo URL
      }
      
      doc.setFontSize(16); doc.setFont("helvetica", "bold"); doc.setTextColor(themePrimaryForegroundRgb[0], themePrimaryForegroundRgb[1], themePrimaryForegroundRgb[2]);
      doc.text(selectedCondominio.nombre || "Nombre Condominio", margin + (selectedCondominio.logoReciboUrl ? 50 : 30), 15 + 22);
      doc.setFontSize(14); doc.setFont("helvetica", "bold");
      doc.text("RECIBO DE SERVICIOS", pageWidth - margin, 15 + 15, { align: 'right' });
      doc.setFontSize(smallFontSize); doc.setFont("helvetica", "normal");
      doc.text("Corperuone Servicios Generales S.a.C.S.", pageWidth - margin, 15 + 28, { align: 'right' });
      
      yPosition = 65 + sectionSpacing;

      // --- CLIENTE y DETALLES DEL RECIBO (Two Columns) ---
      const clientInfoYStart = yPosition;
      doc.setFontSize(titleFontSize); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]); doc.setFont("helvetica", "bold");
      doc.text("CLIENTE", margin, yPosition); yPosition += lineSpacing * 1.2;
      doc.setFontSize(defaultFontSize); doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]); doc.setFont("helvetica", "normal");
      doc.text(`Nombre: ${currentDepartamento.nombreCliente || "N/A"}`, margin, yPosition); yPosition += lineSpacing;
      const ubicacion = `Ubicación: ${currentDepartamento.etapaNombre && currentDepartamento.etapaNombre !== 'N/A' ? `Etapa ${currentDepartamento.etapaNombre}` : ''}${currentDepartamento.torreNombre && currentDepartamento.torreNombre !== 'N/A' ? ` / Torre ${currentDepartamento.torreNombre}` : ''}`;
      doc.text(ubicacion, margin, yPosition, { maxWidth: contentWidth / 2 - 10 }); yPosition += lineSpacing;
      doc.text(`Dpto: ${currentDepartamento.numeroDepto || "N/A"}`, margin, yPosition);
      const clientInfoYEnd = yPosition;

      yPosition = clientInfoYStart;
      const detailsX = pageWidth / 2 + 10;
      doc.setFontSize(titleFontSize); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]); doc.setFont("helvetica", "bold");
      doc.text("DETALLES DEL RECIBO", detailsX, yPosition); yPosition += lineSpacing * 1.2;
      doc.setFontSize(defaultFontSize); doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]); doc.setFont("helvetica", "normal");
      doc.text(`Fecha Emisión: ${calculatedReceiptDates.currentMonthEmissionDate}`, detailsX, yPosition); yPosition += lineSpacing;
      doc.setFont("helvetica", "bold"); doc.setTextColor(themeDestructiveRgb[0],themeDestructiveRgb[1],themeDestructiveRgb[2]);
      doc.text(`Vence: ${calculatedReceiptDates.currentMonthDueDate}`, detailsX, yPosition);
      doc.setFont("helvetica", "normal"); doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]); yPosition += lineSpacing;
      doc.text(`Participación: ${currentDepartamento.participacion || "N/A"}`, detailsX, yPosition);
      yPosition = Math.max(clientInfoYEnd, yPosition) + sectionSpacing * 0.8;

      // --- LECTURAS (Two Columns) ---
      yPosition = addPageIfNeeded(yPosition, 120);
      const lecturaYStart = yPosition;
      const photoBoxWidth = contentWidth / 2 - 15;
      const photoBoxHeight = 80;

      doc.setFontSize(titleFontSize); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]); doc.setFont("helvetica", "bold");
      doc.text("LECTURA ANTERIOR", margin, yPosition); yPosition += lineSpacing * 0.8;
      doc.setFontSize(smallFontSize); doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]);
      doc.text("Foto contómetro mes anterior", margin, yPosition); yPosition += lineSpacing * 0.5;
      
      const imgAnteriorBase64 = await getImageAsBase64(currentDepartamento.url_foto_lectura_anterior || "");
      if (imgAnteriorBase64) {
          try { doc.addImage(imgAnteriorBase64, 'JPEG', margin, yPosition, photoBoxWidth, photoBoxHeight); } // Or PNG
          catch(e){ doc.setFillColor(240,240,240); doc.rect(margin, yPosition, photoBoxWidth, photoBoxHeight, 'F'); doc.setTextColor(150,150,150); doc.setFontSize(defaultFontSize); doc.text("FOTO ANTERIOR", margin + photoBoxWidth/2, yPosition + photoBoxHeight/2 + 3, {align: 'center'});}
      } else {
          doc.setFillColor(240,240,240); doc.rect(margin, yPosition, photoBoxWidth, photoBoxHeight, 'F'); doc.setTextColor(150,150,150); doc.setFontSize(defaultFontSize); doc.text("FOTO ANTERIOR", margin + photoBoxWidth/2, yPosition + photoBoxHeight/2 + 3, {align: 'center'});
      }

      yPosition = lecturaYStart; // Reset for right column
      doc.setFontSize(titleFontSize); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]); doc.setFont("helvetica", "bold");
      doc.text("LECTURA ACTUAL", detailsX, yPosition); yPosition += lineSpacing * 0.8;
      doc.setFontSize(smallFontSize); doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]);
      doc.text("Foto contómetro mes Actual", detailsX, yPosition); yPosition += lineSpacing * 0.5;
      
      const imgActualBase64 = await getImageAsBase64(currentDepartamento.url_foto_lectura_actual || "");
      if (imgActualBase64) {
          try { doc.addImage(imgActualBase64, 'JPEG', detailsX, yPosition, photoBoxWidth, photoBoxHeight); }
          catch(e){ doc.setFillColor(240,240,240); doc.rect(detailsX, yPosition, photoBoxWidth, photoBoxHeight, 'F'); doc.setTextColor(150,150,150); doc.setFontSize(defaultFontSize); doc.text("FOTO ACTUAL", detailsX + photoBoxWidth/2, yPosition + photoBoxHeight/2 + 3, {align: 'center'});}
      } else {
          doc.setFillColor(240,240,240); doc.rect(detailsX, yPosition, photoBoxWidth, photoBoxHeight, 'F'); doc.setTextColor(150,150,150); doc.setFontSize(defaultFontSize); doc.text("FOTO ACTUAL", detailsX + photoBoxWidth/2, yPosition + photoBoxHeight/2 + 3, {align: 'center'});
      }
      yPosition += photoBoxHeight + sectionSpacing;

      // --- TABLAS ---
      yPosition = addPageIfNeeded(yPosition, 150); 
      const tableStartY = yPosition;
      const tableColumnWidth = contentWidth / 2 - 5;
      const commonTableStyles = { fontSize: smallFontSize, cellPadding: 3, lineColor: themeBorderRgb, lineWidth: 0.5 };
      const commonHeadStyles = { fillColor: hslStringToRgbArray(themeColors.primary + " / 0.1"), textColor: themePrimaryRgb, fontStyle: 'bold' }; // Lighter primary for head
      const commonFootStyles = { fillColor: hslStringToRgbArray(themeColors.primary + " / 0.1"), textColor: themePrimaryRgb, fontStyle: 'bold' };

      // DETALLE DE CONSUMO (AGUA)
      doc.setFontSize(titleFontSize); doc.setFont("helvetica", "bold"); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("DETALLE DE CONSUMO (AGUA)", margin, yPosition);
      (doc as any).autoTable({
        startY: yPosition + lineSpacing,
        head: [['Concepto', 'Valor']],
        body: [ ['LECT. ANTERIOR', consumoDataEjemplo.anterior], ['LECT. ACTUAL', consumoDataEjemplo.actual] ],
        foot: [['CONSUMO TOTAL', consumoDataEjemplo.total]],
        theme: 'grid', tableWidth: tableColumnWidth, margin: { left: margin }, styles: commonTableStyles, headStyles: commonHeadStyles, footStyles: commonFootStyles,
        didDrawPage: (data: any) => { yPosition = data.cursor?.y || yPosition; }
      });
      let leftTableEndY = (doc as any).lastAutoTable.finalY;

      // UNIDADES INMOBILIARIAS
      yPosition = addPageIfNeeded(leftTableEndY + sectionSpacing * 0.75, 80);
      doc.setFontSize(titleFontSize); doc.setFont("helvetica", "bold"); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("UNIDADES INMOBILIARIAS", margin, yPosition);
      (doc as any).autoTable({
        startY: yPosition + lineSpacing,
        head: [['Tipo', 'Número', 'Área (m²)']],
        body: currentDepartamento.unidades.map(u => [u.tipo, u.numero, u.area.toFixed(2)]),
        foot: [['TOTAL ÁREA PROPIEDADES:', '', totalAreaPropiedadesCliente.toFixed(2) + " m²"]],
        theme: 'grid', tableWidth: tableColumnWidth, margin: { left: margin }, styles: commonTableStyles, headStyles: commonHeadStyles, footStyles: commonFootStyles,
        columnStyles: { 2: { halign: 'right' } },
        didDrawPage: (data: any) => { yPosition = data.cursor?.y || yPosition; }
      });
      leftTableEndY = (doc as any).lastAutoTable.finalY;

      // DETALLE DE CARGOS
      yPosition = tableStartY; // Reset Y to start of table section for right column
      yPosition = addPageIfNeeded(yPosition, 150);
      doc.setFontSize(titleFontSize); doc.setFont("helvetica", "bold"); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("DETALLE DE CARGOS", detailsX, yPosition);
      (doc as any).autoTable({
        startY: yPosition + lineSpacing,
        head: [['Concepto', 'Monto (S/.)']],
        body: cargosDataEjemplo.map(c => [c.concepto, c.monto]),
        theme: 'grid', tableWidth: tableColumnWidth, margin: { left: detailsX }, styles: commonTableStyles, headStyles: {fillColor: hslStringToRgbArray(themeColors.accent + " / 0.1"), textColor: hslStringToRgbArray(themeColors.accent), fontStyle: 'bold'},
        columnStyles: { 0: { cellWidth: tableColumnWidth - 60 }, 1: { halign: 'right', cellWidth: 60 } },
        didDrawPage: (data: any) => { yPosition = data.cursor?.y || yPosition; }
      });
      const rightTableEndY = (doc as any).lastAutoTable.finalY;
      yPosition = Math.max(leftTableEndY, rightTableEndY) + sectionSpacing;

      // --- TOTAL A PAGAR BAR ---
      yPosition = addPageIfNeeded(yPosition, 40);
      doc.setFillColor(themePrimaryRgb[0], themePrimaryRgb[1], themePrimaryRgb[2]);
      doc.rect(margin, yPosition, contentWidth, 28, 'F');
      doc.setTextColor(themePrimaryForegroundRgb[0],themePrimaryForegroundRgb[1],themePrimaryForegroundRgb[2]); doc.setFontSize(12); doc.setFont("helvetica", "bold");
      doc.text("TOTAL A PAGAR", margin + 10, yPosition + 19);
      doc.text(totalAPagarDataEjemplo, pageWidth - margin - 10, yPosition + 19, { align: 'right' });
      yPosition += 28 + sectionSpacing * 0.75;

      // --- PAYMENT INFORMATION ---
      yPosition = addPageIfNeeded(yPosition, 80);
      const paymentInfoYStart = yPosition;
      doc.setFontSize(titleFontSize); doc.setFont("helvetica", "bold"); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("LUGARES DE PAGO", margin, yPosition); yPosition += lineSpacing;
      doc.setFontSize(defaultFontSize); doc.setFont("helvetica", "normal"); doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]);
      doc.text("• Administración del Condominio", margin, yPosition); yPosition += lineSpacing * 0.9;
      doc.text("• Banca por Internet (BCP, Interbank, etc.)", margin, yPosition); yPosition += lineSpacing * 0.9;
      doc.setFontSize(smallFontSize);
      doc.text("Conserva este recibo para cualquier reclamo.", margin, yPosition);
      const paymentInfoLeftEndY = yPosition;

      yPosition = paymentInfoYStart;
      const datosPagoBoxX = detailsX - 5;
      const datosPagoBoxWidth = contentWidth / 2 + 5;
      doc.setFontSize(titleFontSize); doc.setFont("helvetica", "bold"); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("DATOS PARA PAGO", datosPagoBoxX, yPosition); yPosition += lineSpacing;
      
      const datosPagoBoxStartY = yPosition - 5;
      const textLines = [
        `Titular: ${selectedCondominio.nombreTitularCuenta || "N/A"}`,
        `Banco: ${selectedCondominio.bancoRecaudacion || "N/A"}`,
        `Cuenta: ${selectedCondominio.cuentaRecaudacion || "N/A"}`,
        `CCI: ${selectedCondominio.cci || "N/A"}`
      ];
      let datosPagoBoxHeight = textLines.length * (lineSpacing * 0.9) + 10;
      doc.setFillColor(hslStringToRgbArray(themeColors.primary + " / 0.05")[0], hslStringToRgbArray(themeColors.primary + " / 0.05")[1], hslStringToRgbArray(themeColors.primary + " / 0.05")[2]);
      doc.setDrawColor(themeBorderRgb[0],themeBorderRgb[1],themeBorderRgb[2]);
      doc.roundedRect(datosPagoBoxX - 5, datosPagoBoxStartY - 8, datosPagoBoxWidth, datosPagoBoxHeight, 3, 3, 'FD');

      doc.setFontSize(defaultFontSize); doc.setFont("helvetica", "normal"); doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]);
      textLines.forEach(line => {
          doc.text(line, datosPagoBoxX, yPosition, { maxWidth: datosPagoBoxWidth - 10 });
          yPosition += lineSpacing * 0.9;
      });
      const paymentInfoRightEndY = yPosition;
      yPosition = Math.max(paymentInfoLeftEndY, paymentInfoRightEndY) + sectionSpacing;

      // --- FOOTER (applied per page through autoTable's didDrawPage or at the very end) ---
      // For a simple footer on the last page:
      yPosition = addPageIfNeeded(yPosition, 30);
      const finalYForFooter = pageHeight - margin - 15;
      if (yPosition > finalYForFooter) { // If content pushed yPosition close to bottom, ensure footer is visible
          yPosition = addPageIfNeeded(yPosition, 40); // Add new page if needed
          doc.setFontSize(smallFontSize); doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]);
          const footerText = "Corperuone Servicios Generales S.a.C.S. - Todos los derechos reservados.\nEste es un recibo de ejemplo. Los montos y conceptos son ilustrativos.";
          doc.text(footerText, pageWidth / 2, pageHeight - margin - 15, { align: 'center', baseline: 'bottom' });
          doc.text(`Página ${doc.getNumberOfPages()}`, pageWidth - margin, pageHeight - 15, { align: 'right' });

      } else { // Footer on current page
          doc.setFontSize(smallFontSize); doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]);
          const footerText = "Corperuone Servicios Generales S.a.C.S. - Todos los derechos reservados.\nEste es un recibo de ejemplo. Los montos y conceptos son ilustrativos.";
          doc.text(footerText, pageWidth / 2, finalYForFooter, { align: 'center', baseline: 'bottom' });
          doc.text(`Página ${doc.getNumberOfPages()}`, pageWidth - margin, finalYForFooter, { align: 'right' });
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

    
