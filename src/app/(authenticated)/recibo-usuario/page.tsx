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
import { collection, getDocs, query as firestoreQuery, doc, getDoc, Timestamp } from 'firebase/firestore';
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";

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
  total: string; // e.g., "15 m³" or "N/A"
}

export interface CargoItem {
  concepto: string;
  monto: string; // e.g., "52.50"
}

interface DocumentoMesConceptos { // For fetching precioAguaM3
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
      setPrecioAguaM3(null);
      setIsLoadingPrecioAguaM3(false);
      return;
    }

    const fetchAllData = async () => {
        setIsLoadingBillingConfig(true);
        setIsLoadingDepartamentos(true);
        setIsLoadingPrecioAguaM3(true);

        try {
            // Fetch Billing Config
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
                toast({ title: "Advertencia", description: "No se encontró configuración de facturación. Fechas pueden no ser precisas.", variant: "default" });
            }
        } catch (error) {
            console.error("Error fetching billing config:", error);
            setBillingConfig(null);
            toast({ title: "Error", description: "No se pudo cargar config. de facturación.", variant: "destructive" });
        } finally {
            setIsLoadingBillingConfig(false);
        }

        // Fetch Precio Agua m3 for current month
        const today = new Date();
        const currentYear = today.getFullYear();
        const currentMonthStr = (today.getMonth() + 1).toString().padStart(2, '0');
        const currentYearMonth = `${currentYear}-${currentMonthStr}`;
        const precioDocPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}`;
        try {
            const precioDocSnap = await getDoc(doc(db, precioDocPath));
            if (precioDocSnap.exists()) {
                const data = precioDocSnap.data() as DocumentoMesConceptos;
                if (data.precioAguaM3 !== undefined && data.precioAguaM3 !== null && !isNaN(data.precioAguaM3)) {
                    setPrecioAguaM3(data.precioAguaM3);
                } else {
                    setPrecioAguaM3(null); // Price not set or invalid
                }
            } else {
                setPrecioAguaM3(null); // Document for month not found
            }
        } catch (error) {
            console.error("Error fetching precio del agua:", error);
            setPrecioAguaM3(null);
            toast({ title: "Error al Cargar Precio del Agua", variant: "destructive" });
        } finally {
            setIsLoadingPrecioAguaM3(false);
        }

        // Fetch Departments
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
                  participacion: "1.2345% (Ej.)", // This is still hardcoded
                  lectura_actual_contometro: data.lectura_actual_contometro,
                  lectura_anterior_contometro: data.lectura_anterior_contometro,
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
      fetchAllData();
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

  const consumoDataCalculado = React.useMemo<ConsumoData>(() => {
    if (!currentDepartamento) {
      return { anterior: "Sin Lectura", actual: "Sin Lectura", total: "0 m³" };
    }

    const lecturaActualNum = currentDepartamento.lectura_actual_contometro;
    const lecturaAnteriorNum = currentDepartamento.lectura_anterior_contometro;

    const actualStr = (typeof lecturaActualNum === 'number' && !isNaN(lecturaActualNum))
      ? `${String(Number(lecturaActualNum.toFixed(3)))} m³`
      : "Sin Lectura";

    const anteriorStr = (typeof lecturaAnteriorNum === 'number' && !isNaN(lecturaAnteriorNum))
      ? `${String(Number(lecturaAnteriorNum.toFixed(3)))} m³`
      : "Sin Lectura";

    let totalStr = "0 m³";
    if (typeof lecturaActualNum === 'number' && typeof lecturaAnteriorNum === 'number' && !isNaN(lecturaActualNum) && !isNaN(lecturaAnteriorNum)) {
      const consumo = lecturaActualNum - lecturaAnteriorNum;
      if (consumo >= 0) {
        totalStr = `${String(Number(consumo.toFixed(3)))} m³`;
      } else {
        totalStr = "Inválido"; 
      }
    } else if (actualStr !== "Sin Lectura" && anteriorStr === "Sin Lectura") {
      totalStr = "N/A"; 
    } else if (actualStr === "Sin Lectura" && anteriorStr !== "Sin Lectura") {
      totalStr = "N/A";
    }
    return { anterior: anteriorStr, actual: actualStr, total: totalStr };
  }, [currentDepartamento]);

  const cargosDataDinamicos = React.useMemo<CargoItem[]>(() => {
    let totalConsumoNumerico = 0;
    if (consumoDataCalculado.total !== "N/A" && consumoDataCalculado.total !== "Inválido" && consumoDataCalculado.total !== "0 m³") {
        const match = consumoDataCalculado.total.match(/(\d+\.?\d*)/);
        if (match) totalConsumoNumerico = parseFloat(match[0]);
    }
    
    const precioM3Actual = precioAguaM3 !== null && precioAguaM3 > 0 ? precioAguaM3 : 0;
    const montoConsumoAgua = totalConsumoNumerico * precioM3Actual;

    const conceptoAgua = `Consumo de agua (${String(Number(totalConsumoNumerico.toFixed(3)))} m³ @ S/. ${precioM3Actual.toFixed(2)} por m³)`;

    const otrosCargosBase: CargoItem[] = [
        { concepto: "Servicios de administracion", monto: "80.00" },
        // Placeholder for water charge, will be inserted
        { concepto: "Cuota comision bancaria", monto: "5.00" },
        { concepto: "Cuota mantenimiento preventivo", monto: "30.00" },
        { concepto: "Cuota de contingencia", monto: "15.00" },
        { concepto: "Energia electrica BCI", monto: "10.00" },
        { concepto: "Energia electrica areas comunes", monto: "40.00" },
        { concepto: "Mantenimiento ascensores", monto: "25.00" },
    ];

    const cargoAguaItem: CargoItem = {
        concepto: conceptoAgua,
        monto: montoConsumoAgua.toFixed(2),
    };
    
    // Insert water charge as the second item
    const finalCargos = [...otrosCargosBase];
    finalCargos.splice(1, 0, cargoAguaItem);

    return finalCargos;
  }, [consumoDataCalculado, precioAguaM3]);

  const totalAPagarDataDinamico = React.useMemo<string>(() => {
    return cargosDataDinamicos.reduce((sum, cargo) => sum + parseFloat(cargo.monto), 0).toFixed(2);
  }, [cargosDataDinamicos]);


async function getImageAsBase64(url: string): Promise<string | null> {
    if (!url) return null;

    try {
        const response = await fetch(`/api/image-proxy?url=${encodeURIComponent(url)}`);

        if (!response.ok) {
            const errorData = await response.json();
            let detail = `Proxy status: ${response.status}.`;
            if (errorData.error) detail += ` Proxy error: ${errorData.error}.`;
            if (errorData.detail) detail += ` Detail: ${errorData.detail}.`;
            throw new Error(errorData.error || `Failed to fetch image via proxy with status ${response.status}. ${detail}`);
        }

        const data = await response.json();
        return data.dataUrl;

    } catch (error: any) {
        console.error(`jsPDF: Error fetching image via proxy for url ${url}:`, error.message, "Raw error object:", error);
        toast({
            title: "Advertencia Imagen",
            description: `No se pudo cargar una imagen del recibo (${url.substring(url.lastIndexOf('/') + 1)}) para el PDF. Se usará un placeholder. Error: ${error.message || 'Desconocido'}`,
            variant: "default",
            duration: 7000
        });
        return null;
    }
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

      const A4_WIDTH_PT = doc.internal.pageSize.getWidth();
      const A4_HEIGHT_PT = doc.internal.pageSize.getHeight();

      let pageMargin = 55;

      let defaultFontSize = 10;
      let smallFontSize = 8;
      let titleFontSize = 12;
      let sectionTitleFontSize = titleFontSize - 1;
      let photoTitleFontSize = titleFontSize - 2;
      let tablesTitleFontSize = titleFontSize - 2;
      let paymentTitleFontSize = titleFontSize - 2;
      let tableFontSize = 8.5;
      let tableHeadFontSize = 9;
      let cellPadding = 4.5;

      let lineSpacing = 12.5;
      let sectionSpacing = 7;
      let smallSectionSpacing = 12;
      let lineBelowTitleYOffset = 3;

      let yPosition = 0;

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

      const themePrimaryRgb = getThemeColorRgb('--primary');
      const themeAccentRgb = getThemeColorRgb('--accent');
      const themeForegroundRgb = getThemeColorRgb('--foreground');
      const themeMutedForegroundRgb = getThemeColorRgb('--muted-foreground');
      const themeDestructiveRgb = getThemeColorRgb('--destructive');
      const themeBorderRgb = getThemeColorRgb('--border');
      const themePrimaryForegroundRgb = getThemeColorRgb('--primary-foreground');
      const themeCardRgb = getThemeColorRgb('--card');
      const themeAccentForegroundRgb = getThemeColorRgb('--accent-foreground');

      const primaryHsl = parseHslString(rootStyles.getPropertyValue('--primary').trim()) || {h: 222, s: 47, l: 11};
      const accentHsl = parseHslString(rootStyles.getPropertyValue('--accent').trim()) || {h: 210, s: 40, l: 96};

      const themePrimaryLighterRgb = hslToRgbArray(primaryHsl.h, primaryHsl.s, 92);
      const themeAccentLighterRgb = hslToRgbArray(accentHsl.h, accentHsl.s, 95);

      const cornerRadius = 8;

      let contentAreaWidth = A4_WIDTH_PT - (2 * pageMargin);
      let columnGap = 10;
      let photoBoxWidth = (contentAreaWidth - columnGap) / 2;
      let colWidth = photoBoxWidth;
      let photoBoxHeight = 180;

      const drawPageFrameAndFooter = (docInstance: jsPDF) => {
        const originalFontName = docInstance.getFont().fontName;
        const originalFontStyle = docInstance.getFont().fontStyle;
        const originalFontSize = docInstance.getFontSize();
        const originalTextColor = docInstance.getTextColor();

        docInstance.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]);
        docInstance.setLineWidth(0.7);
        docInstance.roundedRect(pageMargin / 2, pageMargin / 2, A4_WIDTH_PT - pageMargin, A4_HEIGHT_PT - pageMargin, cornerRadius, cornerRadius, 'S');

        const copyrightText = "Corperuone Servicios Generales S.a.C.S. - Todos los derechos reservados.";
        const footerTextY = A4_HEIGHT_PT - (pageMargin / 2) - smallFontSize - 5;
        const finalSeparatorY = footerTextY - smallSectionSpacing - 3;

        docInstance.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]); docInstance.setLineWidth(0.5);
        docInstance.line(pageMargin, finalSeparatorY, A4_WIDTH_PT - pageMargin, finalSeparatorY);

        docInstance.setFont(fontsRegistered ? "Inter" : "helvetica", "normal");
        docInstance.setFontSize(smallFontSize - 1.5);
        docInstance.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]);
        docInstance.text(copyrightText, A4_WIDTH_PT / 2, footerTextY, {align: 'center'});

        docInstance.setFont(originalFontName, originalFontStyle);
        docInstance.setFontSize(originalFontSize);
        if (typeof originalTextColor === 'string') { docInstance.setTextColor(originalTextColor); }
        else { docInstance.setTextColor(originalTextColor[0], originalTextColor[1], originalTextColor[2]); }
      };

      drawPageFrameAndFooter(doc);
      yPosition = pageMargin;


      const headerRectY = yPosition;
      const headerRectHeight = 45;
      doc.setFillColor(themePrimaryRgb[0], themePrimaryRgb[1], themePrimaryRgb[2]);
      doc.roundedRect(pageMargin, headerRectY, contentAreaWidth, headerRectHeight, cornerRadius, cornerRadius, 'F');

      const logoBase64 = await getImageAsBase64(selectedCondominio.logoReciboUrl || 'https://placehold.co/80x50.png?text=Logo');
      const logoWidth = 45; 
      const logoHeight = 40; 
      const logoX = pageMargin + 8;
      const logoY = headerRectY + (headerRectHeight - logoHeight) / 2;
      if (logoBase64) {
        try { doc.addImage(logoBase64, 'PNG', logoX, logoY, logoWidth, logoHeight); }
        catch (e) { doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(defaultFontSize - 2); doc.setTextColor(themePrimaryForegroundRgb[0], themePrimaryForegroundRgb[1], themePrimaryForegroundRgb[2]); doc.text("LOGO", logoX + logoWidth/2, logoY + logoHeight/2 + 3, {align: 'center'}); }
      } else { doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(defaultFontSize - 2); doc.setTextColor(themePrimaryForegroundRgb[0], themePrimaryForegroundRgb[1], themePrimaryForegroundRgb[2]); doc.text("LOGO", logoX + logoWidth/2, logoY + logoHeight/2 + 3, {align: 'center'}); }

      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setFontSize(titleFontSize); doc.setTextColor(themePrimaryForegroundRgb[0], themePrimaryForegroundRgb[1], themePrimaryForegroundRgb[2]);
      doc.text(selectedCondominio.nombre || "Nombre Condominio", logoX + logoWidth + 10, headerRectY + (headerRectHeight/2), { maxWidth: contentAreaWidth / 2 - logoWidth - 15, baseline: 'middle' });

      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setFontSize(titleFontSize - 0.5);
      doc.text("RECIBO DE SERVICIOS", A4_WIDTH_PT - pageMargin - 8, headerRectY + (headerRectHeight/2) - (smallFontSize/2) - 2 , { align: 'right', baseline: 'middle' });
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(smallFontSize);
      doc.text("Corperuone S.G. S.a.C.S.", A4_WIDTH_PT - pageMargin - 8, headerRectY + (headerRectHeight/2) + (smallFontSize/2) + 2, { align: 'right', baseline: 'middle' });

      yPosition = headerRectY + headerRectHeight + sectionSpacing + 15;

      const clientInfoColX = pageMargin;
      const detailsColX = pageMargin + colWidth + columnGap;
      const clientDetailsSectionTitleY = yPosition;
      const titleTextHeight = sectionTitleFontSize;

      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setFontSize(sectionTitleFontSize); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("CLIENTE", clientInfoColX, clientDetailsSectionTitleY);
      doc.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]); doc.setLineWidth(0.5);
      doc.line(clientInfoColX, clientDetailsSectionTitleY + titleTextHeight * 0.3 + lineBelowTitleYOffset, clientInfoColX + colWidth, clientDetailsSectionTitleY + titleTextHeight * 0.3 + lineBelowTitleYOffset);

      doc.text("DETALLES DEL RECIBO", detailsColX + colWidth, clientDetailsSectionTitleY, {align: 'right'});
      doc.line(detailsColX, clientDetailsSectionTitleY + titleTextHeight * 0.3 + lineBelowTitleYOffset, detailsColX + colWidth, clientDetailsSectionTitleY + titleTextHeight * 0.3 + lineBelowTitleYOffset);

      let currentYLeftCol = clientDetailsSectionTitleY + titleTextHeight * 0.3 + lineBelowTitleYOffset + smallSectionSpacing;
      let currentYRightCol = clientDetailsSectionTitleY + titleTextHeight * 0.3 + lineBelowTitleYOffset + smallSectionSpacing;

      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(defaultFontSize); doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]);

      const clientNameText = `Nombre: ${currentDepartamento.nombreCliente || "N/A"}`;
      const clientNameLines = doc.splitTextToSize(clientNameText, colWidth);
      doc.text(clientNameLines, clientInfoColX, currentYLeftCol); currentYLeftCol += clientNameLines.length * lineSpacing;

      const ubicacionParts: string[] = [];
      if (currentDepartamento.etapaNombre && currentDepartamento.etapaNombre !== 'N/A') ubicacionParts.push(`Etapa - ${currentDepartamento.etapaNombre}`);
      if (currentDepartamento.torreNombre && currentDepartamento.torreNombre !== 'N/A') ubicacionParts.push(`Torre - ${currentDepartamento.torreNombre}`);
      const ubicacionText = `Ubicación: ${ubicacionParts.join(' / ') || "N/A"}`;
      const ubicacionLines = doc.splitTextToSize(ubicacionText, colWidth);
      doc.text(ubicacionLines, clientInfoColX, currentYLeftCol); currentYLeftCol += ubicacionLines.length * lineSpacing;

      doc.text(`Dpto: ${currentDepartamento.numeroDepto || "N/A"}`, clientInfoColX, currentYLeftCol); currentYLeftCol += lineSpacing;

      doc.text(`Fecha Emisión: ${calculatedReceiptDates.currentMonthEmissionDate}`, detailsColX + colWidth, currentYRightCol, {align: 'right'}); currentYRightCol += lineSpacing;
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setTextColor(themeDestructiveRgb[0],themeDestructiveRgb[1],themeDestructiveRgb[2]);
      doc.text(`Vence: ${calculatedReceiptDates.currentMonthDueDate}`, detailsColX + colWidth, currentYRightCol, {align: 'right'}); currentYRightCol += lineSpacing;
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]);
      doc.text(`Participación: ${currentDepartamento.participacion || "N/A"}`, detailsColX + colWidth, currentYRightCol, {align: 'right'}); currentYRightCol += lineSpacing;

      yPosition = Math.max(currentYLeftCol, currentYRightCol) + sectionSpacing + 10 + 10;

      const photosSectionTitlesY = yPosition;
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setFontSize(photoTitleFontSize); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);

      const photoCol1X = pageMargin;
      doc.text("LECTURA ANTERIOR", photoCol1X, photosSectionTitlesY);
      doc.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]); doc.setLineWidth(0.5);
      doc.line(photoCol1X, photosSectionTitlesY + photoTitleFontSize * 0.3 + lineBelowTitleYOffset, photoCol1X + photoBoxWidth, photosSectionTitlesY + photoTitleFontSize * 0.3 + lineBelowTitleYOffset);

      const photoCol2X = pageMargin + photoBoxWidth + columnGap;
      doc.text("LECTURA ACTUAL", photoCol2X + photoBoxWidth, photosSectionTitlesY, {align: 'right'});
      doc.line(photoCol2X, photosSectionTitlesY + photoTitleFontSize * 0.3 + lineBelowTitleYOffset, photoCol2X + photoBoxWidth, photosSectionTitlesY + photoTitleFontSize * 0.3 + lineBelowTitleYOffset);

      let photosContentStartY = photosSectionTitlesY + photoTitleFontSize * 0.3 + lineBelowTitleYOffset + smallSectionSpacing;

      doc.setFillColor(themeCardRgb[0], themeCardRgb[1], themeCardRgb[2]);
      doc.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]); doc.setLineWidth(0.5);

      doc.roundedRect(photoCol1X, photosContentStartY, photoBoxWidth, photoBoxHeight, cornerRadius, cornerRadius, 'FD');
      const fotoAnteriorBase64 = await getImageAsBase64(currentDepartamento.url_foto_lectura_anterior || '');
      if (fotoAnteriorBase64) {
          try { doc.addImage(fotoAnteriorBase64, 'PNG', photoCol1X + 4, photosContentStartY + 4, photoBoxWidth - 8, photoBoxHeight - 8, undefined, 'FAST'); }
          catch(e){ doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(defaultFontSize - 3); doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]); doc.text("[FOTO ANT.]", photoCol1X + photoBoxWidth / 2, photosContentStartY + photoBoxHeight / 2 + 3, { align: 'center', maxWidth: photoBoxWidth - 8 }); }
      } else {
          doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(defaultFontSize - 3); doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]);
          doc.text(currentDepartamento.url_foto_lectura_anterior ? "[Error Foto Ant.]" : "[SIN FOTO ANT.]", photoCol1X + photoBoxWidth / 2, photosContentStartY + photoBoxHeight / 2 + 3, { align: 'center', maxWidth: photoBoxWidth - 8 });
      }

      doc.roundedRect(photoCol2X, photosContentStartY, photoBoxWidth, photoBoxHeight, cornerRadius, cornerRadius, 'FD');
      const fotoActualBase64 = await getImageAsBase64(currentDepartamento.url_foto_lectura_actual || '');
      if (fotoActualBase64) {
          try { doc.addImage(fotoActualBase64, 'PNG', photoCol2X + 4, photosContentStartY + 4, photoBoxWidth - 8, photoBoxHeight - 8, undefined, 'FAST'); }
          catch(e){ doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(defaultFontSize - 3); doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]); doc.text("[FOTO ACT.]", photoCol2X + photoBoxWidth / 2, photosContentStartY + photoBoxHeight / 2 + 3, { align: 'center', maxWidth: photoBoxWidth - 8 });}
      } else {
          doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(defaultFontSize - 3); doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]);
          doc.text(currentDepartamento.url_foto_lectura_actual ? "[Error Foto Act.]" : "[SIN FOTO ACT.]", photoCol2X + photoBoxWidth / 2, photosContentStartY + photoBoxHeight / 2 + 3, { align: 'center', maxWidth: photoBoxWidth - 8 });
      }
      yPosition = photosContentStartY + photoBoxHeight + sectionSpacing + 10;

      let tableSectionStartPageY = yPosition;
      const tablesSectionTitlesY = yPosition;
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setFontSize(tablesTitleFontSize); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("DETALLE DE CONSUMO (AGUA)", clientInfoColX, tablesSectionTitlesY);
      doc.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]); doc.setLineWidth(0.5);
      doc.line(clientInfoColX, tablesSectionTitlesY + tablesTitleFontSize * 0.3 + lineBelowTitleYOffset, clientInfoColX + colWidth, tablesSectionTitlesY + tablesTitleFontSize * 0.3 + lineBelowTitleYOffset);

      doc.text("DETALLE DE CARGOS", detailsColX + colWidth, tablesSectionTitlesY, {align: 'right'});
      doc.line(detailsColX, tablesSectionTitlesY + tablesTitleFontSize * 0.3 + lineBelowTitleYOffset, detailsColX + colWidth, tablesSectionTitlesY + tablesTitleFontSize * 0.3 + lineBelowTitleYOffset);

      let currentTablesContentStartY = tablesSectionTitlesY + tablesTitleFontSize * 0.3 + lineBelowTitleYOffset + smallSectionSpacing;

      const commonAutoTableOptionsLocal = {
        theme: 'grid' as const,
        styles: { font: fontsRegistered ? "Inter" : "helvetica", fontSize: tableFontSize, cellPadding: cellPadding, lineColor: themeBorderRgb, lineWidth: 0.5, textColor: themeForegroundRgb },
        headStyles: { fillColor: themePrimaryLighterRgb, textColor: themePrimaryRgb, fontStyle: 'bold' as const, font: fontsRegistered ? "Inter" : "helvetica", fontSize: tableHeadFontSize, halign: 'center' as const, cellPadding: cellPadding },
        footStyles: { fillColor: themePrimaryLighterRgb, textColor: themePrimaryRgb, fontStyle: 'bold' as const, font: fontsRegistered ? "Inter" : "helvetica", fontSize: tableHeadFontSize, cellPadding: cellPadding },
        didDrawPage: (data: any) => { drawPageFrameAndFooter(doc); }
      };
      const tableAccentHeadStyles = { ...commonAutoTableOptionsLocal.headStyles, fillColor: themeAccentLighterRgb, textColor: themeAccentForegroundRgb };

      let yPosLeftTableContent = currentTablesContentStartY;
      autoTable(doc, {
        ...commonAutoTableOptionsLocal,
        startY: yPosLeftTableContent,
        head: [['Concepto', 'Valor']],
        body: [ ['LECT. ANTERIOR', consumoDataCalculado.anterior], ['LECT. ACTUAL', consumoDataCalculado.actual] ],
        foot: [['CONSUMO TOTAL', consumoDataCalculado.total]],
        tableWidth: colWidth, margin: { left: clientInfoColX },
        columnStyles: { 0: { cellWidth: colWidth * 0.6, halign: 'left' as const }, 1: { halign: 'right' as const, cellWidth: colWidth * 0.4 }},
        headStyles: {...commonAutoTableOptionsLocal.headStyles, columnStyles: {0:{halign:'left' as const},1:{halign:'right' as const}}},
        footStyles: { ...commonAutoTableOptionsLocal.footStyles, columnStyles: {0:{halign:'left' as const},1:{halign:'right' as const}} },
      });
      const consumoTableFinalY = (doc as any).lastAutoTable.finalY;
      yPosLeftTableContent = consumoTableFinalY + sectionSpacing + 10 + 10; 

      const unidadesSectionTitleY = yPosLeftTableContent;
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setFontSize(tablesTitleFontSize); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("UNIDADES INMOBILIARIAS", clientInfoColX, unidadesSectionTitleY);
      doc.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]); doc.setLineWidth(0.5);
      doc.line(clientInfoColX, unidadesSectionTitleY + tablesTitleFontSize * 0.3 + lineBelowTitleYOffset, clientInfoColX + colWidth, unidadesSectionTitleY + tablesTitleFontSize * 0.3 + lineBelowTitleYOffset);
      yPosLeftTableContent = unidadesSectionTitleY + tablesTitleFontSize * 0.3 + lineBelowTitleYOffset + smallSectionSpacing;

      autoTable(doc, {
        ...commonAutoTableOptionsLocal,
        startY: yPosLeftTableContent,
        head: [['Tipo', 'Número', 'Área (m²)']],
        body: currentDepartamento.unidades.map(u => [u.tipo, u.numero, u.area.toFixed(2)]),
        foot: [['TOTAL ÁREA:', '', totalAreaPropiedadesCliente.toFixed(2) + " m²"]],
        tableWidth: colWidth, margin: { left: clientInfoColX },
        columnStyles: { 0: {cellWidth: colWidth * 0.4, halign: 'left' as const}, 1: {cellWidth: colWidth * 0.3, halign: 'left' as const}, 2: { halign: 'right' as const, cellWidth: colWidth * 0.3 } },
        headStyles: {...commonAutoTableOptionsLocal.headStyles, columnStyles: {0:{halign:'left' as const},1:{halign:'left' as const},2:{halign:'right' as const}}},
        footStyles: { ...commonAutoTableOptionsLocal.footStyles, columnStyles: {0:{halign:'left' as const},1:{halign:'left' as const},2:{halign:'right' as const}} },
      });
      const finalYLeftCol = (doc as any).lastAutoTable.finalY;

      let yPosRightTableContent = currentTablesContentStartY;
      autoTable(doc, {
        ...commonAutoTableOptionsLocal,
        startY: yPosRightTableContent,
        head: [['Concepto', 'Monto (S/.)']],
        body: cargosDataDinamicos.map(c => [c.concepto, c.monto]), // Use dynamic charges
        tableWidth: colWidth, margin: { left: detailsColX },
        headStyles: tableAccentHeadStyles,
        columnStyles: { 0: { cellWidth: colWidth * 0.65, halign: 'left' as const }, 1: { halign: 'right' as const, cellWidth: colWidth * 0.35 } },
      });
      const finalYRightCol = (doc as any).lastAutoTable.finalY;

      yPosition = Math.max(finalYLeftCol, finalYRightCol) + sectionSpacing;

      let totalBarHeight = 30;
      const totalBarY = yPosition;
      doc.setFillColor(themePrimaryRgb[0], themePrimaryRgb[1], themePrimaryRgb[2]);
      doc.roundedRect(pageMargin, totalBarY, contentAreaWidth, totalBarHeight, cornerRadius, cornerRadius, 'F');
      doc.setTextColor(themePrimaryForegroundRgb[0],themePrimaryForegroundRgb[1],themePrimaryForegroundRgb[2]);
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold");
      const totalAPagarFontSize = titleFontSize -1;
      doc.setFontSize(totalAPagarFontSize);
      const totalBarTextY = totalBarY + totalBarHeight / 2;
      doc.text("TOTAL A PAGAR", pageMargin + 8, totalBarTextY, { baseline: 'middle' });
      doc.text(`S/. ${totalAPagarDataDinamico}`, A4_WIDTH_PT - pageMargin - 8, totalBarTextY, { align: 'right', baseline: 'middle' }); // Use dynamic total

      yPosition = totalBarY + totalBarHeight + sectionSpacing + 10;
      doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]);

      const paymentInfoSectionTitleY = yPosition;
      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold"); doc.setFontSize(paymentTitleFontSize); doc.setTextColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]);
      doc.text("LUGARES DE PAGO", clientInfoColX, paymentInfoSectionTitleY);
      doc.setDrawColor(themeBorderRgb[0], themeBorderRgb[1], themeBorderRgb[2]); doc.setLineWidth(0.5);
      doc.line(clientInfoColX, paymentInfoSectionTitleY + paymentTitleFontSize * 0.3 + lineBelowTitleYOffset, clientInfoColX + colWidth, paymentInfoSectionTitleY + paymentTitleFontSize * 0.3 + lineBelowTitleYOffset);

      let currentYPagosLeft = paymentInfoSectionTitleY + paymentTitleFontSize * 0.3 + lineBelowTitleYOffset + sectionSpacing + 10;

      doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal"); doc.setFontSize(smallFontSize); doc.setTextColor(themeMutedForegroundRgb[0],themeMutedForegroundRgb[1],themeMutedForegroundRgb[2]);
      const lugaresPagoText = [
          "• Administración del Condominio",
          "• Banca por Internet (BCP, Interbank, etc.)",
          "Conserva este recibo para cualquier reclamo."
      ];
      lugaresPagoText.forEach((line) => {
          const lines = doc.splitTextToSize(line, colWidth);
          doc.text(lines, clientInfoColX, currentYPagosLeft);
          currentYPagosLeft += lines.length * (lineSpacing * 0.85);
      });

      const datosPagoBoxStartY = paymentInfoSectionTitleY;
      const datosPagoLines = [
        { text: "DATOS PARA PAGO", isTitle: true },
        { text: `Titular: ${selectedCondominio.nombreTitularCuenta || "Kossli Soft S.A.C."}`, isTitle: false },
        { text: `Banco: ${selectedCondominio.bancoRecaudacion || "Interbank"}`, isTitle: false },
        { text: `Cuenta: ${selectedCondominio.cuentaRecaudacion || "45574558125339"}`, isTitle: false },
        { text: `CCI: ${selectedCondominio.cci || "00024154211524856546847"}`, isTitle: false }
      ];

      const datosPagoBoxPadding = 8;
      let datosPagoBoxHeight = datosPagoBoxPadding * 2;

      datosPagoLines.forEach(line => {
        const fontSize = line.isTitle ? paymentTitleFontSize : smallFontSize;
        doc.setFontSize(fontSize);
        const linesSplitted = doc.splitTextToSize(line.text, colWidth - (datosPagoBoxPadding * 2));
        datosPagoBoxHeight += linesSplitted.length * (line.isTitle ? (lineSpacing * 0.9) : (lineSpacing * 0.85));
        if(line.isTitle) datosPagoBoxHeight += (sectionSpacing - 5 + 2);
      });

      doc.setFillColor(themePrimaryLighterRgb[0], themePrimaryLighterRgb[1], themePrimaryLighterRgb[2]);
      doc.setDrawColor(themePrimaryRgb[0],themePrimaryRgb[1],themePrimaryRgb[2]); doc.setLineWidth(0.7);
      doc.roundedRect(detailsColX, datosPagoBoxStartY, colWidth, datosPagoBoxHeight, cornerRadius, cornerRadius, 'FD');

      let currentTextYInBox = datosPagoBoxStartY + datosPagoBoxPadding;

      datosPagoLines.forEach((line, index) => {
        if (line.isTitle) {
          doc.setFont(fontsRegistered ? "Inter" : "helvetica", "bold");
          doc.setFontSize(paymentTitleFontSize);
          doc.setTextColor(themePrimaryRgb[0], themePrimaryRgb[1], themePrimaryRgb[2]);
          currentTextYInBox += (sectionSpacing - 5 + 2);
        } else {
          doc.setFont(fontsRegistered ? "Inter" : "helvetica", "normal");
          doc.setFontSize(smallFontSize);
          doc.setTextColor(themeForegroundRgb[0],themeForegroundRgb[1],themeForegroundRgb[2]);
          if(index > 0 && !datosPagoLines[index-1].isTitle) currentTextYInBox += 2;
        }

        const linesSplitted = doc.splitTextToSize(line.text, colWidth - (datosPagoBoxPadding * 2));
        doc.text(linesSplitted, detailsColX + colWidth / 2, currentTextYInBox, { align: 'center', baseline: 'top' });

        const textBlockHeight = linesSplitted.length * (line.isTitle ? (lineSpacing * 0.9) : (lineSpacing * 0.85));
        currentTextYInBox += textBlockHeight;
        if(line.isTitle) currentTextYInBox += (sectionSpacing - 5);
      });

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

  const canDownloadOrEmail = !isLoadingDepartamentos && currentDepartamento && selectedCondominio && !isLoadingCondominioContext && !isLoadingBillingConfig && calculatedReceiptDates && !isLoadingPrecioAguaM3 && !isGeneratingPdf;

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

              {(isLoadingDepartamentos || isLoadingBillingConfig || isLoadingPrecioAguaM3) && selectedCondominio ? (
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
                    consumoData={consumoDataCalculado} 
                    cargosData={cargosDataDinamicos}
                    totalAPagarData={totalAPagarDataDinamico}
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

