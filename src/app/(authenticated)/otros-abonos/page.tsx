
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Printer, AlertTriangle, Building, Loader2 } from "lucide-react";
import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db, storage } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery, doc, getDoc, Timestamp, orderBy, where, setDoc, updateDoc, writeBatch, type DocumentReference, deleteDoc } from 'firebase/firestore';
import { format, startOfMonth, endOfMonth, setDate, addMonths, isPast, getDate as dfnsGetDate } from 'date-fns';
import { es } from 'date-fns/locale';
import { ref as storageRefFirebase, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';

// Component Imports
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import ResumenCierre from '@/components/otros-abonos/ResumenCierre';
import ProcesoFacturacion from '@/components/otros-abonos/ProcesoFacturacion';
import TablaCierreMes from '@/components/otros-abonos/TablaCierreMes';
import DialogoVerRecibo from '@/components/otros-abonos/DialogoVerRecibo';

// Type Imports
import type { ConceptoHistorialItem as ConceptoGastoData } from '@/app/(authenticated)/facturacion-individual/page';
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import type { EtapaData as FirestoreEtapaData } from '@/app/(authenticated)/condominio/[nombre]/etapas/page';
import type { TorreData as FirestoreTorreData } from '@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page';
import { generateReciboPDF, type ThemeColorsPDF } from '@/lib/pdfGenerator';
import type { DepartamentoInfoPDF, CondominioInfoPDF, CalculatedReceiptDates, ConsumoData, CargoItem } from '@/app/(authenticated)/recibo-usuario/page';

interface CalculoReciboItem {
  deptoInfo: DepartamentoInfoPDF;
  consumoAguaM3: number;
  costoAguaSoles: number;
  totalOtrosConceptosSoles: number;
  montoTotalReciboSoles: number;
  estadoEmision: 'Pendiente' | 'Generado' | 'Enviado' | 'Error';
  conceptosAplicados: { nombre: string; monto: number }[];
}

interface BillingConfig {
  diaEmision?: number;
  diaVencimiento?: number;
  diaInicioMorosidad?: number;
}

export default function EmisionRecibosGeneralesPage() {
  const { role, user } = useAuth();
  const { selectedCondominio, isLoadingCondominio: isLoadingCtxCondominio } = useCondominio();
  const { toast } = useToast();

  const [cierreMesData, setCierreMesData] = useState<CalculoReciboItem[]>([]);
  const [isLoadingCierre, setIsLoadingCierre] = useState(false);
  const [precioAguaMesActual, setPrecioAguaMesActual] = useState<number | null>(null);
  const [billingConfig, setBillingConfig] = useState<BillingConfig | null>(null);
  
  const [reciboParaVisualizar, setReciboParaVisualizar] = useState<CalculoReciboItem | null>(null);
  const [isVerReciboDialogOpen, setIsVerReciboDialogOpen] = useState(false);

  const [isGeneratingAll, setIsGeneratingAll] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [generationTotal, setGenerationTotal] = useState(0);
  
  const [isNotifyingAll, setIsNotifyingAll] = useState(false);
  const [notificationProgress, setNotificationProgress] = useState(0);
  const [notificationTotal, setNotificationTotal] = useState(0);

  const [isClosingMonth, setIsClosingMonth] = useState(false);
  const [isMonthClosed, setIsMonthClosed] = useState(false);
  const [monthClosedAt, setMonthClosedAt] = useState<string | null>(null);

  const [billingPeriod, setBillingPeriod] = useState<{
    yearMonth: string;
    displayMonth: string;
    referenceDate: Date;
  } | null>(null);

  const [generalLogoUrl, setGeneralLogoUrl] = useState<string | null>(null);

  useEffect(() => {
    const fetchLogo = async () => {
      try {
        const configDocRef = doc(db, "config", "reciboSettings");
        const docSnap = await getDoc(configDocRef);
        if (docSnap.exists() && docSnap.data().logoReciboUrl) {
          setGeneralLogoUrl(docSnap.data().logoReciboUrl);
        }
      } catch (error) {
        console.error("Error fetching general logo URL:", error);
      }
    };
    fetchLogo();
  }, []);

  useEffect(() => {
    const fetchConfig = async () => {
      if (!selectedCondominio?.id) {
        setBillingConfig(null);
        return;
      }
      const configDocRef = doc(db, `condominios/${selectedCondominio.id}/configuracion/facturacion`);
      try {
        const docSnap = await getDoc(configDocRef);
        setBillingConfig(docSnap.exists() ? (docSnap.data() as BillingConfig) : null);
      } catch (error) {
        setBillingConfig(null);
        console.error("Error fetching billing config:", error);
      }
    };
    fetchConfig();
  }, [selectedCondominio]);

  useEffect(() => {
    const fetchConfigAndSetPeriod = async () => {
      let currentBillingConfig: BillingConfig | null = null;
      if (selectedCondominio?.id) {
        const configDocRef = doc(db, `condominios/${selectedCondominio.id}/configuracion/facturacion`);
        try {
          const docSnap = await getDoc(configDocRef);
          if (docSnap.exists()) {
            currentBillingConfig = docSnap.data() as BillingConfig;
            setBillingConfig(currentBillingConfig);
          }
        } catch (error) { console.error("Error fetching config for period:", error); }
      }

      const today = new Date();
      const emissionDay = currentBillingConfig?.diaEmision || 1;
      let refDate = today;

      if (today.getDate() < emissionDay) {
          refDate = addMonths(today, -1);
      }
      
      const formattedDisplayMonth = format(refDate, "MMMM yyyy", { locale: es });

      setBillingPeriod({
          yearMonth: format(refDate, 'yyyy-MM'),
          displayMonth: formattedDisplayMonth.charAt(0).toUpperCase() + formattedDisplayMonth.slice(1),
          referenceDate: refDate,
      });
    };

    if (selectedCondominio) {
      fetchConfigAndSetPeriod();
    }
  }, [selectedCondominio]);


  useEffect(() => {
    if (!selectedCondominio?.id || !billingPeriod) {
      setIsMonthClosed(false);
      setMonthClosedAt(null);
      return;
    }
    const checkCierre = async () => {
      const cierreDocRef = doc(db, `condominios/${selectedCondominio.id}/cierres_mes/${billingPeriod.yearMonth}`);
      try {
        const cierreDocSnap = await getDoc(cierreDocRef);
        const data = cierreDocSnap.data();
        if (cierreDocSnap.exists() && data?.cerrado === true) {
          setIsMonthClosed(true);
          if (data.cerradoEn instanceof Timestamp) {
            setMonthClosedAt(format(data.cerradoEn.toDate(), 'PPP p', { locale: es }));
          }
        } else {
          setIsMonthClosed(false);
          setMonthClosedAt(null);
        }
      } catch (error) {
        console.error("Error checking for month closure:", error);
        setIsMonthClosed(false);
        setMonthClosedAt(null);
      }
    };
    checkCierre();
  }, [selectedCondominio, billingPeriod]);

  const calculateSafeDate = (year: number, month: number, day: number): Date => {
    const date = new Date(year, month, day);
    if (date.getMonth() !== month) {
        return new Date(year, month + 1, 0);
    }
    return date;
  };

  const calculatedReceiptDates = useMemo<CalculatedReceiptDates | null>(() => {
    if (!billingConfig?.diaEmision || !billingConfig.diaVencimiento || !billingPeriod) return null;
    const refDate = billingPeriod.referenceDate;
    const currentYear = refDate.getFullYear();
    const currentMonth = refDate.getMonth();
    const emissionDate = calculateSafeDate(currentYear, currentMonth, billingConfig.diaEmision);
    const dueDate = calculateSafeDate(currentYear, currentMonth, billingConfig.diaVencimiento);
    const formatOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' };
    return {
        currentMonthEmissionDate: new Intl.DateTimeFormat('es-ES', formatOptions).format(emissionDate),
        currentMonthDueDate: new Intl.DateTimeFormat('es-ES', formatOptions).format(dueDate),
    };
  }, [billingConfig, billingPeriod]);

  const resumenGeneral = useMemo(() => {
    const numeroRecibos = cierreMesData.length;
    const totalFacturado = cierreMesData.reduce((sum, item) => sum + item.montoTotalReciboSoles, 0);
    const recibosPendientes = cierreMesData.filter(item => item.estadoEmision === 'Pendiente').length;
    const recibosGenerados = cierreMesData.filter(item => item.estadoEmision === 'Generado').length;
    const correosEnviados = cierreMesData.filter(item => item.estadoEmision === 'Enviado').length;
    const emailsParaEnviar = cierreMesData.filter(item => item.estadoEmision === 'Generado' && !!item.deptoInfo.correo).length;
    
    return { 
      numeroRecibos, 
      totalFacturado: totalFacturado.toFixed(2), 
      recibosPendientes, 
      recibosGenerados,
      correosEnviados,
      emailsParaEnviar
    };
  }, [cierreMesData]);
  
  const fetchDatosParaCierre = useCallback(async () => {
    if (!selectedCondominio?.id || !billingPeriod) {
      setCierreMesData([]); setPrecioAguaMesActual(null); 
      return;
    }
    setIsLoadingCierre(true);

    try {
      let precioM3: number | null = null;
      const suministrosAguaQuery = firestoreQuery( collection(db, `condominios/${selectedCondominio.id}/Agua`), orderBy("datosReciboAguaUpdatedAt", "desc") );
      const suministrosSnapshot = await getDocs(suministrosAguaQuery);
      if (!suministrosSnapshot.empty) {
        const ultimoSuministro = suministrosSnapshot.docs[0].data();
        if (ultimoSuministro.precioAguaM3Calculado) precioM3 = ultimoSuministro.precioAguaM3Calculado;
      }
      setPrecioAguaMesActual(precioM3);

      const conceptosCollRef = collection(db, `condominios/${selectedCondominio.id}/conceptos_gasto`);
      const startOfBillingMonth = startOfMonth(billingPeriod.referenceDate);
      const endOfBillingMonth = endOfMonth(billingPeriod.referenceDate);
      const qConceptos = firestoreQuery(conceptosCollRef, where("fechaCreacion", ">=", startOfBillingMonth), where("fechaCreacion", "<=", endOfBillingMonth), orderBy("fechaCreacion", "desc"));
      const conceptosSnap = await getDocs(qConceptos);
      const fetchedConceptos: ConceptoGastoData[] = conceptosSnap.docs.map(d => ({ id: d.id, ...d.data() } as ConceptoGastoData));

      const recibosGuardadosPath = `condominios/${selectedCondominio.id}/recibos/${billingPeriod.yearMonth}/departamentos`;
      const recibosGuardadosRef = collection(db, recibosGuardadosPath);
      const recibosGuardadosSnap = await getDocs(recibosGuardadosRef);
      const recibosGuardadosData: Record<string, { pdfStoragePath?: string; estadoNotificacion: 'Generado' | 'Enviado' }> = {};
      recibosGuardadosSnap.forEach(docSnap => {
        recibosGuardadosData[docSnap.id] = docSnap.data() as { pdfStoragePath?: string; estadoNotificacion: 'Generado' | 'Enviado' };
      });

      const allDeptsData: DepartamentoInfoPDF[] = [];
      const etapasSnapshot = await getDocs(collection(db, "condominios", selectedCondominio.id, "etapas"));
      for (const etapaDoc of etapasSnapshot.docs) {
        const etapaData = etapaDoc.data() as FirestoreEtapaData;
        const torresSnapshot = await getDocs(collection(db, "condominios", selectedCondominio.id, "etapas", etapaDoc.id, "torres"));
        for (const torreDoc of torresSnapshot.docs) {
          const torreData = torreDoc.data() as FirestoreTorreData;
          const deptosSnapshot = await getDocs(collection(db, "condominios", selectedCondominio.id, "etapas", etapaDoc.id, "torres", torreDoc.id, "departamentos"));
          deptosSnapshot.forEach((deptoDocSnap) => {
            const data = deptoDocSnap.data() as FirestoreDepartamentoData;
            let participacionDepto = 0;
            if (selectedCondominio.porcentaje && selectedCondominio.metrajeCondominio && selectedCondominio.metrajeCondominio > 0 && data.unidadesAdicionales) {
                const totalMetrosDepto = data.unidadesAdicionales.reduce((sum, u) => sum + (Number(u.metrosCuadrados) || 0), 0);
                if (totalMetrosDepto > 0) participacionDepto = (totalMetrosDepto / selectedCondominio.metrajeCondominio) * 100;
            }
            allDeptsData.push({
              id: deptoDocSnap.id, etapaId: etapaDoc.id, torreId: torreDoc.id,
              nombreCliente: data.propietarioNombre, numeroDepto: data.numero,
              unidades: (data.unidadesAdicionales || []).map(u => ({ tipo: u.tipo, numero: u.numero, area: u.metrosCuadrados })),
              etapaNombre: etapaData.nombre || 'N/A', torreNombre: torreDoc.data().nombre || 'N/A',
              correo: data.correo, celular: data.celular,
              url_foto_lectura_actual: data.url_foto_lectura_actual || null, url_foto_lectura_anterior: data.url_foto_lectura_anterior || null,
              participacion: selectedCondominio.porcentaje ? String(Number(participacionDepto.toFixed(4))) : "0.00",
              lectura_actual_contometro: data.lectura_actual_contometro, lectura_anterior_contometro: data.lectura_anterior_contometro,
              etapaNombreTitularCuenta: etapaData.nombreTitularCuentaEtapa || null,
              etapaBancoRecaudacion: etapaData.bancoRecaudacionEtapa || null,
              etapaCuentaRecaudacion: etapaData.cuentaRecaudacionEtapa || null,
              etapaCci: etapaData.cciEtapa || null,
              torreNombreTitularCuenta: torreData.nombreTitularCuentaTorre || null,
              torreBancoRecaudacion: torreData.bancoRecaudacionTorre || null,
              torreCuentaRecaudacion: torreData.cuentaRecaudacionTorre || null,
              torreCci: torreData.cciTorre || null,
            });
          });
        }
      }
      allDeptsData.sort((a,b) => (a.etapaNombre + a.torreNombre + a.numeroDepto).localeCompare(b.etapaNombre + b.torreNombre + b.numeroDepto));
      
      const calculosRecibos: CalculoReciboItem[] = allDeptsData.map(depto => {
        let consumoAguaM3 = 0;
        if (typeof depto.lectura_actual_contometro === 'number' && typeof depto.lectura_anterior_contometro === 'number') {
          consumoAguaM3 = Math.max(0, depto.lectura_actual_contometro - depto.lectura_anterior_contometro);
        }
        const costoAguaSoles = precioM3 !== null ? consumoAguaM3 * precioM3 : 0;
        
        const conceptosAplicadosAlDepto: { nombre: string; monto: number }[] = [];
        
        if (costoAguaSoles > 0 && precioM3 !== null) {
          conceptosAplicadosAlDepto.push({
            nombre: `Consumo de agua (${consumoAguaM3.toFixed(3)} m³ @ S/. ${precioM3.toFixed(3)}/m³)`,
            monto: costoAguaSoles,
          });
        }
        
        let totalOtrosConceptosSoles = 0;
        fetchedConceptos.forEach(concepto => {
          let aplica = false;
          if (concepto.aplicableA === 'condominio') aplica = true;
          else if (concepto.aplicableA === 'etapa' && concepto.etapasSeleccionadasIds?.includes(depto.etapaId || '')) aplica = true;
          else if (concepto.aplicableA === 'torre' && concepto.etapaUnicaFiltroTorresId === depto.etapaId && concepto.torresSeleccionadasIds?.includes(depto.torreId || '')) aplica = true;
          
          if (aplica) {
            let montoConceptoParaDepto = 0;
            if (concepto.tipoCalculoMonto === 'porcentaje' && depto.participacion && concepto.montoGasto) {
              const participacionNum = parseFloat(depto.participacion);
              if (!isNaN(participacionNum)) montoConceptoParaDepto = (participacionNum / 100) * concepto.montoGasto;
            } else if (concepto.tipoCalculoMonto === 'division' && concepto.montoPorDepartamentoCalculado) {
              montoConceptoParaDepto = concepto.montoPorDepartamentoCalculado;
            }
            
            let nombreConceptoDisplay = concepto.conceptoGeneral;
            if (concepto.tipoConcepto === 'suministro_energia' && concepto.numeroSuministro) {
                nombreConceptoDisplay += ` (Suministro: ${concepto.numeroSuministro})`;
            }

            conceptosAplicadosAlDepto.push({ nombre: nombreConceptoDisplay, monto: montoConceptoParaDepto });
            totalOtrosConceptosSoles += montoConceptoParaDepto;
          }
        });
        const montoTotalReciboSoles = costoAguaSoles + totalOtrosConceptosSoles;
        
        const compositeId = `${depto.etapaId}-${depto.torreId}-${depto.id}`;
        const reciboGuardado = recibosGuardadosData[compositeId];
        const estadoEmision = reciboGuardado ? reciboGuardado.estadoNotificacion : 'Pendiente';

        return { deptoInfo: depto, consumoAguaM3, costoAguaSoles, totalOtrosConceptosSoles, montoTotalReciboSoles, estadoEmision, conceptosAplicados: conceptosAplicadosAlDepto };
      });
      
      setCierreMesData(calculosRecibos);

    } catch (error) {
      console.error("Error procesando datos para cierre de mes:", error);
      toast({ title: "Error al Procesar Cierre", variant: "destructive" });
    } finally {
      setIsLoadingCierre(false);
    }
  }, [selectedCondominio, toast, billingPeriod]);

  useEffect(() => {
    if (selectedCondominio && !isLoadingCtxCondominio && billingPeriod) {
      fetchDatosParaCierre();
    }
  }, [fetchDatosParaCierre, selectedCondominio, isLoadingCtxCondominio]);

  const hslToRgb = (hslStr: string): [number, number, number] => {
    if (!hslStr || typeof hslStr !== 'string') return [0, 0, 0];
    const parts = hslStr.match(/(\d+(\.?\d+)?)/g);
    if (!parts || parts.length < 3) return [0, 0, 0];
    const h = parseFloat(parts[0]), s = parseFloat(parts[1]) / 100, l = parseFloat(parts[2]) / 100;
    if (isNaN(h) || isNaN(s) || isNaN(l)) return [0, 0, 0];
    let c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, r = 0, g = 0, b = 0;
    if (0 <= h && h < 60) { r = c; g = x; b = 0; } else if (60 <= h && h < 120) { r = x; g = c; b = 0; } else if (120 <= h && h < 180) { r = 0; g = c; b = x; } else if (180 <= h && h < 240) { r = 0; g = x; b = c; } else if (240 <= h && h < 300) { r = x; g = 0; b = c; } else if (300 <= h && h < 360) { r = c; g = 0; b = x; }
    r = Math.round((r + m) * 255); g = Math.round((g + m) * 255); b = Math.round((b + m) * 255);
    return [r, g, b];
  };

  const handleGenerateAndUploadPdf = async (item: CalculoReciboItem): Promise<{success: boolean, filePath?: string}> => {
    const { deptoInfo, consumoAguaM3, conceptosAplicados, montoTotalReciboSoles } = item;
    
    if (!selectedCondominio || !selectedCondominio.id || !deptoInfo || !calculatedReceiptDates || !deptoInfo.etapaId || !deptoInfo.torreId || !deptoInfo.id || !billingPeriod) {
        toast({ title: "Error de Datos", description: "Faltan IDs o período de facturación para generar la ruta.", variant: "destructive"});
        return {success: false};
    }

    const compositeId = `${deptoInfo.etapaId}-${deptoInfo.torreId}-${deptoInfo.id}`;

    try {
      const computedStyle = getComputedStyle(document.documentElement);
      const themeColors: ThemeColorsPDF = {
        primary: hslToRgb(computedStyle.getPropertyValue('--primary').trim()), primaryForeground: hslToRgb(computedStyle.getPropertyValue('--primary-foreground').trim()),
        secondaryRgb: hslToRgb(computedStyle.getPropertyValue('--secondary').trim()), secondaryForeground: hslToRgb(computedStyle.getPropertyValue('--secondary-foreground').trim()),
        mutedRgb: hslToRgb(computedStyle.getPropertyValue('--muted').trim()), mutedForeground: hslToRgb(computedStyle.getPropertyValue('--muted-foreground').trim()),
        accent: hslToRgb(computedStyle.getPropertyValue('--accent').trim()), accentForeground: hslToRgb(computedStyle.getPropertyValue('--accent-foreground').trim()),
        foregroundRgb: hslToRgb(computedStyle.getPropertyValue('--foreground').trim()), borderRgb: hslToRgb(computedStyle.getPropertyValue('--border').trim()),
      };

      const condominioDataForPDF: CondominioInfoPDF = { ...selectedCondominio, logoReciboUrl: generalLogoUrl };
      const consumoDataForPDF: ConsumoData = {
          anterior: `${deptoInfo.lectura_anterior_contometro?.toFixed(3) || 'N/A'} m³`, actual: `${deptoInfo.lectura_actual_contometro?.toFixed(3) || 'N/A'} m³`,
          total: `${consumoAguaM3.toFixed(3)} m³`, totalNumerico: consumoAguaM3
      };
      
      const cargosDataForPDF: CargoItem[] = conceptosAplicados.map(c => ({ concepto: c.nombre, monto: c.monto.toFixed(2) }));
      const totalAPagarDataForPDF = montoTotalReciboSoles.toFixed(2);
      
      const pdfDoc = await generateReciboPDF({
        condominio: condominioDataForPDF, departamento: deptoInfo,
        receiptDates: calculatedReceiptDates, totalArea: deptoInfo.unidades.reduce((s, u) => s + u.area, 0),
        consumo: consumoDataForPDF, cargos: cargosDataForPDF,
        totalAPagar: totalAPagarDataForPDF, themeColors,
      });
      if (!pdfDoc) throw new Error("La generación de PDF falló.");
      
      const pdfBlob = pdfDoc.output('blob');
      
      const cleanPart = (str: string) => str.replace(/[^a-zA-Z0-9_-]/g, '_');
      const fileName = `Recibo_${cleanPart(deptoInfo.etapaNombre || 'Etapa')}_${cleanPart(deptoInfo.torreNombre || 'Torre')}_${deptoInfo.id}_${billingPeriod.yearMonth}.pdf`;
      const filePath = `condominios/${selectedCondominio.id}/Recibos/${billingPeriod.yearMonth}/${fileName}`;
      
      if (!user) { console.error("[PDF DEBUG] User not authenticated!"); return {success: false}; }

      const fileRef = storageRefFirebase(storage, filePath);
      
      await uploadBytesResumable(fileRef, pdfBlob);
      
      const reciboDocRef = doc(db, `condominios/${selectedCondominio.id}/recibos/${billingPeriod.yearMonth}/departamentos`, compositeId);
      const reciboData = {
        pdfStoragePath: filePath, 
        estadoNotificacion: 'Generado', 
        generatedAt: Timestamp.now(),
        notifiedAt: null,
        deptoInfo: { id: deptoInfo.id, etapaId: deptoInfo.etapaId, torreId: deptoInfo.torreId, nombre: deptoInfo.nombreCliente, correo: deptoInfo.correo },
        montoTotal: montoTotalReciboSoles,
      };
      await setDoc(reciboDocRef, reciboData, { merge: true });
      
      setCierreMesData(prev => prev.map(d => `${d.deptoInfo.etapaId}-${d.deptoInfo.torreId}-${d.deptoInfo.id}` === compositeId ? { ...d, estadoEmision: 'Generado' } : d));
      
      return {success: true, filePath: filePath};
    } catch (error: any) {
      console.error(`[PDF DEBUG] Error in handleGenerateAndUploadPdf for ${item.deptoInfo.id}:`, error); 
      toast({ title: `Error al Generar PDF para ${item.deptoInfo.id}`, description: `Revisa la consola para ver detalles.`, variant: "destructive" });
      return {success: false};
    }
  };

  const handleGenerateAllPdfs = async () => {
    const itemsToGenerate = cierreMesData.filter(item => item.estadoEmision === 'Pendiente');
    if (itemsToGenerate.length === 0) {
        toast({ title: "Nada que generar", description: "Todos los recibos ya tienen un PDF generado.", variant: "default" });
        return;
    }

    setIsGeneratingAll(true);
    setGenerationTotal(itemsToGenerate.length);
    setGenerationProgress(0);
    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < itemsToGenerate.length; i++) {
        const item = itemsToGenerate[i];
        setGenerationProgress(i + 1);
        const result = await handleGenerateAndUploadPdf(item);
        if (result.success) {
            successCount++;
        } else {
            failCount++;
        }
    }

    setIsGeneratingAll(false);
    toast({
        title: "Proceso de Generación de PDF Terminado",
        description: `Se generaron ${successCount} PDF(s). Fallaron ${failCount}.`,
        variant: failCount > 0 ? "destructive" : "default",
        duration: 7000,
    });
  };

  const handleNotifyAllByEmail = async () => {
    const itemsToNotify = cierreMesData.filter(item => item.estadoEmision === 'Generado' && !!item.deptoInfo.correo);
    
    if (itemsToNotify.length === 0) {
      toast({ title: "Nada que hacer", description: "No hay recibos generados con correos válidos para notificar.", variant: "default" });
      return;
    }
    if (!billingPeriod) {
      toast({ title: "Error", description: "No se pudo determinar el período de facturación.", variant: "destructive" });
      return;
    }
    
    setIsNotifyingAll(true); setNotificationProgress(0); setNotificationTotal(itemsToNotify.length);
    let successCount = 0; let failCount = 0;

    for (let i = 0; i < itemsToNotify.length; i++) {
      const item = itemsToNotify[i];
      const compositeId = `${item.deptoInfo.etapaId}-${item.deptoInfo.torreId}-${item.deptoInfo.id}`;
      try {
        const reciboDocRef = doc(db, `condominios/${selectedCondominio!.id}/recibos/${billingPeriod.yearMonth}/departamentos`, compositeId);
        const reciboSnap = await getDoc(reciboDocRef);

        let pdfDownloadUrl: string | null = null;
        let pdfStoragePath: string | null = null;
        
        if (reciboSnap.exists() && reciboSnap.data().pdfStoragePath) {
            pdfStoragePath = reciboSnap.data().pdfStoragePath;
            const fileRef = storageRefFirebase(storage, pdfStoragePath);
            pdfDownloadUrl = await getDownloadURL(fileRef);
        } else {
          console.error(`PDF no encontrado para ${item.deptoInfo.correo}, saltando notificación masiva.`);
          failCount++;
          setNotificationProgress(i + 1);
          continue; 
        }

        const nombreArchivo = pdfStoragePath ? pdfStoragePath.split('/').pop() : `recibo_${item.deptoInfo.id}.pdf`;

        const emailBodyData = {
          nombreCondominio: selectedCondominio?.nombre || "Su Condominio",
          nombreCliente: item.deptoInfo.nombreCliente,
          numeroDepto: item.deptoInfo.numeroDepto,
          montoTotal: item.montoTotalReciboSoles,
          conceptos: item.conceptosAplicados,
        };

        const response = await fetch('/api/sendBrevoEmail', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            emailDestino: item.deptoInfo.correo, 
            nombreDestino: item.deptoInfo.nombreCliente, 
            pdfUrl: pdfDownloadUrl,
            nombreArchivo,
            emailData: emailBodyData
          }),
        });

        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || 'Error desconocido');
        
        await setDoc(reciboDocRef, { estadoNotificacion: 'Enviado', notifiedAt: Timestamp.now() }, { merge: true });

        setCierreMesData(prev => prev.map(d => `${d.deptoInfo.etapaId}-${d.deptoInfo.torreId}-${d.deptoInfo.id}` === compositeId ? { ...d, estadoEmision: 'Enviado' } : d));
        
        successCount++;
      } catch (error: any) {
        console.error(`Fallo al notificar (masivo) a ${item.deptoInfo.correo}: ${error.message}`);
        failCount++;
      }
      setNotificationProgress(i + 1);
    }
    
    setIsNotifyingAll(false);
    toast({
      title: "Proceso de Notificación Terminado",
      description: `Se enviaron ${successCount} correos. Fallaron ${failCount}.`,
      variant: failCount > 0 ? "destructive" : "default", duration: 7000,
    });
  };

  const handleOpenVerReciboDialog = (item: CalculoReciboItem) => {
    setReciboParaVisualizar(item);
    setIsVerReciboDialogOpen(true);
  };
  
  const condominioParaPreview: CondominioInfoPDF | null = selectedCondominio ? {
      ...selectedCondominio,
      logoReciboUrl: generalLogoUrl,
   } : null;

  const confirmCierreMes = async () => {
    if (!selectedCondominio?.id || !user?.email || !billingPeriod) {
      toast({ title: "Error", description: "Faltan datos de condominio, usuario o período de facturación.", variant: "destructive" });
      return;
    }
    setIsClosingMonth(true);
    toast({ title: "Iniciando Cierre de Mes...", description: "Este proceso puede tardar varios minutos. No cierres la ventana.", duration: 10000 });
  
    try {
      const batches: any[] = [writeBatch(db)];
      let currentBatchIndex = 0;
      let operationsInCurrentBatch = 0;
  
      const nextBatch = () => {
        if (operationsInCurrentBatch >= 490) {
          currentBatchIndex++;
          batches.push(writeBatch(db));
          operationsInCurrentBatch = 0;
        }
      };
      
      let emissionDate: Date | null = null;
      let dueDate: Date | null = null;
      let morosidadDate: Date | null = null;

      if (billingConfig?.diaEmision && billingConfig.diaVencimiento && billingConfig.diaInicioMorosidad && billingPeriod) {
          const refDate = billingPeriod.referenceDate;
          
          emissionDate = calculateSafeDate(refDate.getFullYear(), refDate.getMonth(), billingConfig.diaEmision);
          
          let vencimientoTempDate = calculateSafeDate(refDate.getFullYear(), refDate.getMonth(), billingConfig.diaVencimiento);
          if (vencimientoTempDate < emissionDate) {
            vencimientoTempDate = addMonths(vencimientoTempDate, 1);
          }
          dueDate = vencimientoTempDate;
          
          let morosidadTempDate = calculateSafeDate(dueDate.getFullYear(), dueDate.getMonth(), billingConfig.diaInicioMorosidad);
          if (morosidadTempDate <= dueDate) {
            morosidadTempDate = addMonths(morosidadTempDate, 1);
          }
          morosidadDate = morosidadTempDate;
      }

      for (const item of cierreMesData) {
        const { deptoInfo, ...receiptDetails } = item;
        if (!deptoInfo.etapaId || !deptoInfo.torreId || !deptoInfo.id) continue;

        nextBatch();
        
        const historicalReceiptRef = doc(db, 
            `condominios/${selectedCondominio.id}/etapas/${deptoInfo.etapaId}/torres/${deptoInfo.torreId}/departamentos/${deptoInfo.id}/recibos_historicos`, billingPeriod.yearMonth
        );
        
        const dataToSave = {
            condominioIdAplicable: selectedCondominio.id,
            fechaGeneracion: Timestamp.now(),
            cerradoPor: user?.email,
            estado: 'Pendiente',
            periodo: billingPeriod.displayMonth,
            fechaEmision: emissionDate ? Timestamp.fromDate(emissionDate) : Timestamp.now(),
            fechaVencimiento: dueDate ? Timestamp.fromDate(dueDate) : Timestamp.now(),
            fechaInicioMorosidad: morosidadDate ? Timestamp.fromDate(morosidadDate) : null,
            montoTotal: receiptDetails.montoTotalReciboSoles,
            consumoAguaM3: receiptDetails.consumoAguaM3,
            costoAguaSoles: receiptDetails.costoAguaSoles,
            conceptosAplicados: receiptDetails.conceptosAplicados,
            deptoInfoSnapshot: deptoInfo,
            condominioInfoSnapshot: { nombre: selectedCondominio.nombre, direccion: selectedCondominio.direccion },
            precioAguaM3: precioAguaMesActual,
        };
        
        batches[currentBatchIndex].set(historicalReceiptRef, dataToSave);
        operationsInCurrentBatch++;
      }

      const temporaryRecibosPath = `condominios/${selectedCondominio.id}/recibos/${billingPeriod.yearMonth}/departamentos`;
      const tempRecibosSnapshot = await getDocs(collection(db, temporaryRecibosPath));
      for (const docToDelete of tempRecibosSnapshot.docs) {
          nextBatch();
          batches[currentBatchIndex].delete(docToDelete.ref);
          operationsInCurrentBatch++;
      }
      
      const allDeptsForUpdate: { ref: DocumentReference, data: FirestoreDepartamentoData }[] = [];
      const etapasSnapshot = await getDocs(collection(db, `condominios/${selectedCondominio.id}/etapas`));
      for (const etapaDoc of etapasSnapshot.docs) {
        const torresSnapshot = await getDocs(collection(db, `condominios/${selectedCondominio.id}/etapas/${etapaDoc.id}/torres`));
        for (const torreDoc of torresSnapshot.docs) {
          const deptosSnapshot = await getDocs(collection(db, `condominios/${selectedCondominio.id}/etapas/${etapaDoc.id}/torres/${torreDoc.id}/departamentos`));
          deptosSnapshot.forEach(deptoDoc => {
            allDeptsForUpdate.push({ ref: deptoDoc.ref, data: deptoDoc.data() as FirestoreDepartamentoData });
          });
        }
      }
  
      for (const { ref, data } of allDeptsForUpdate) {
        nextBatch();
        if (data.url_foto_lectura_anterior) {
          try {
            const oldPhotoRef = storageRefFirebase(storage, data.url_foto_lectura_anterior);
            deleteObject(oldPhotoRef).catch(storageError => {
                 if (storageError.code !== 'storage/object-not-found') console.error(`Failed to delete old photo ${data.url_foto_lectura_anterior}:`, storageError);
            });
          } catch (storageError: any) {
            if (storageError.code !== 'storage/object-not-found') console.error(`Failed to delete old photo ${data.url_foto_lectura_anterior}:`, storageError);
          }
        }
        
        const updateData = {
          lectura_anterior_contometro: data.lectura_actual_contometro ?? null,
          fecha_lectura_anterior: data.fecha_lectura_actual ?? null,
          url_foto_lectura_anterior: data.url_foto_lectura_actual ?? null,
          fecha_foto_lectura_anterior: data.fecha_foto_lectura_actual ?? null,
          lectura_actual_contometro: null,
          fecha_lectura_actual: null,
          url_foto_lectura_actual: null,
          fecha_foto_lectura_actual: null,
        };
        batches[currentBatchIndex].update(ref, updateData);
        operationsInCurrentBatch++;
      }
  
      const conceptosPath = `condominios/${selectedCondominio.id}/conceptos_gasto`;
      const qConceptos = firestoreQuery(collection(db, conceptosPath), where("frecuencia", "==", "eliminar_al_facturar"));
      const conceptosSnapshot = await getDocs(qConceptos);
      conceptosSnapshot.forEach(docSnap => {
          nextBatch();
          batches[currentBatchIndex].delete(docSnap.ref);
          operationsInCurrentBatch++;
      });
  
      const suministrosPath = `condominios/${selectedCondominio.id}/Agua`;
      const suministrosSnapshot = await getDocs(collection(db, suministrosPath));
      suministrosSnapshot.forEach(docSnap => {
          nextBatch();
          const suministroData = docSnap.data() as SuministroAguaDataFirestore;
          const updatedSuministro: Partial<SuministroAguaDataFirestore> = {
              lecturaMedidorGeneralAnterior: suministroData.lecturaMedidorGeneralActual,
              fechaLecturaMedidorGeneralAnterior: Timestamp.now(),
              lecturaMedidorGeneralActual: null,
              montoTotalReciboAgua: null,
              precioAguaM3Calculado: null,
              consumoMedidorGeneral: null,
              estadoSuministro: 'Pendiente',
              saldoAFavor: null,
              lecturasEtapas: (suministroData.lecturasEtapas || []).map(l => ({ ...l, lecturaAnterior: l.lecturaActual, lecturaActual: null, fechaLecturaAnterior: Timestamp.now() })),
              lecturasAreasComunes: (suministroData.lecturasAreasComunes || []).map(l => ({ ...l, lecturaAnterior: l.lecturaActual, lecturaActual: null, fechaLecturaAnterior: Timestamp.now() })),
              lecturasGaritas: (suministroData.lecturasGaritas || []).map(l => ({ ...l, lecturaAnterior: l.lecturaActual, lecturaActual: null, fechaLecturaAnterior: Timestamp.now() })),
          };
          batches[currentBatchIndex].update(docSnap.ref, updatedSuministro);
          operationsInCurrentBatch++;
      });
      
      const cierreDocRef = doc(db, `condominios/${selectedCondominio.id}/cierres_mes/${billingPeriod.yearMonth}`);
      batches[currentBatchIndex].set(cierreDocRef, { cerrado: true, cerradoEn: Timestamp.now(), cerradoPor: user.email });
      operationsInCurrentBatch++;
  
      for (const batch of batches) {
        await batch.commit();
      }
      
      toast({ title: "¡Mes Cerrado Exitosamente!", description: "Se han procesado todos los pasos para preparar el siguiente ciclo." });
      fetchDatosParaCierre();
      setIsMonthClosed(true);
    } catch (error: any) {
      console.error("Error closing month:", error);
      toast({ title: "Error Crítico al Cerrar el Mes", description: error.message || "No se pudo completar el proceso. Revise la consola.", variant: "destructive" });
    } finally {
      setIsClosingMonth(false);
    }
  };

  const confirmCierreMesPrueba = async () => {
    if (!selectedCondominio?.id || !user?.email || !billingPeriod) {
      toast({ title: "Error", description: "Datos del período de facturación no disponibles. Inténtalo de nuevo.", variant: "destructive" });
      return;
    }
    if (cierreMesData.length === 0) {
      toast({ title: "Sin Datos", description: "No hay datos de recibos calculados para generar pruebas.", variant: "default" });
      return;
    }
    setIsClosingMonth(true);
    const nextMonthRefDate = addMonths(billingPeriod.referenceDate, 1);
    const periodoACerrar = {
      yearMonth: format(nextMonthRefDate, 'yyyy-MM'),
      displayMonth: (format(nextMonthRefDate, "MMMM yyyy", { locale: es })).charAt(0).toUpperCase() + (format(nextMonthRefDate, "MMMM yyyy", { locale: es })).slice(1),
    };
    toast({ title: `Generando Recibos de Prueba para ${periodoACerrar.displayMonth}`, description: "Este es un proceso de solo escritura, no modificará los datos actuales.", duration: 8000 });
    try {
      const batch = writeBatch(db);
      
      let emissionDate: Date | null = null;
      let dueDate: Date | null = null;
      let morosidadDate: Date | null = null;

      if (billingConfig?.diaEmision && billingConfig.diaVencimiento && billingConfig.diaInicioMorosidad) {
        const refDate = nextMonthRefDate;
        
        emissionDate = calculateSafeDate(refDate.getFullYear(), refDate.getMonth(), billingConfig.diaEmision);

        let vencimientoTempDate = calculateSafeDate(refDate.getFullYear(), refDate.getMonth(), billingConfig.diaVencimiento);
        if (vencimientoTempDate < emissionDate) {
          vencimientoTempDate = addMonths(vencimientoTempDate, 1);
        }
        dueDate = vencimientoTempDate;
        
        let morosidadTempDate = calculateSafeDate(dueDate.getFullYear(), dueDate.getMonth(), billingConfig.diaInicioMorosidad);
        if (morosidadTempDate <= dueDate) {
          morosidadTempDate = addMonths(morosidadTempDate, 1);
        }
        morosidadDate = morosidadTempDate;
      }

      for (const item of cierreMesData) {
        if (!item.deptoInfo.etapaId || !item.deptoInfo.torreId || !item.deptoInfo.id) continue;
        const historicalReceiptRef = doc(db, 
            `condominios/${selectedCondominio.id}/etapas/${item.deptoInfo.etapaId}/torres/${item.deptoInfo.torreId}/departamentos/${item.deptoInfo.id}/recibos_historicos`, 
            periodoACerrar.yearMonth
        );
        const dataToSave = {
            condominioIdAplicable: selectedCondominio.id,
            fechaGeneracion: Timestamp.now(),
            cerradoPor: user?.email,
            estado: 'Pendiente',
            periodo: periodoACerrar.displayMonth,
            fechaEmision: emissionDate ? Timestamp.fromDate(emissionDate) : Timestamp.now(),
            fechaVencimiento: dueDate ? Timestamp.fromDate(dueDate) : Timestamp.now(),
            fechaInicioMorosidad: morosidadDate ? Timestamp.fromDate(morosidadDate) : null,
            montoTotal: item.montoTotalReciboSoles,
            consumoAguaM3: item.consumoAguaM3,
            costoAguaSoles: item.costoAguaSoles,
            conceptosAplicados: item.conceptosAplicados,
            deptoInfoSnapshot: item.deptoInfo,
            condominioInfoSnapshot: { nombre: selectedCondominio.nombre, direccion: selectedCondominio.direccion },
            precioAguaM3: precioAguaMesActual,
        };
        batch.set(historicalReceiptRef, dataToSave);
      }
      await batch.commit();
      toast({ title: "Recibos de Prueba Generados", description: `Se crearon ${cierreMesData.length} recibos históricos para ${periodoACerrar.displayMonth}. Revisa la página de 'Pago de Recibos'.` });
    } catch (error: any) {
      console.error("Error generating test receipts:", error);
      toast({ title: "Error al Generar Pruebas", description: error.message || "No se pudieron crear los recibos de prueba.", variant: "destructive" });
    } finally {
      setIsClosingMonth(false);
    }
  };

  const nextCycleStartDate = useMemo(() => {
    if (!billingPeriod) return null;
    const nextMonth = addMonths(billingPeriod.referenceDate, 1);
    const emissionDay = billingConfig?.diaEmision || 1;
    const firstDayOfNextCycle = calculateSafeDate(nextMonth.getFullYear(), nextMonth.getMonth(), emissionDay);
    return format(firstDayOfNextCycle, "PPP", { locale: es });
  }, [billingPeriod, billingConfig]);

  if (isLoadingCtxCondominio) {
    return (
      <div className="flex flex-col items-center justify-center h-64"><Loader2 className="h-12 w-12 animate-spin text-primary mb-4" /><p className="text-muted-foreground">Cargando...</p></div>
    );
  }

  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor', 'administrador']}>
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-2xl shadow-md"><div className="flex items-center gap-3"><Printer className="h-7 w-7 text-primary" /><h1 className="text-2xl font-bold text-foreground">Emisión de Recibos Generales</h1></div></div>
        {!selectedCondominio ? (
          <div className="flex flex-col items-center text-center gap-4 py-8"><AlertTriangle className="h-12 w-12 text-amber-500" /><p className="text-lg font-semibold">No has seleccionado un condominio</p><p className="text-muted-foreground px-4 sm:px-8">Selecciona un condominio para ver esta sección.</p>{role === 'gerente' && (<Link href="/condominio" passHref><Button variant="outline"><Building className="mr-2 h-4 w-4" /> Ir a Gestión</Button></Link>)}</div>
        ) : (
          <>
            <ResumenCierre resumen={resumenGeneral} isLoading={isLoadingCierre} condominioNombre={selectedCondominio.nombre} />
            <ProcesoFacturacion
              resumen={resumenGeneral}
              isMonthClosed={isMonthClosed}
              monthClosedAt={monthClosedAt}
              isLoading={isLoadingCierre}
              isGeneratingAll={isGeneratingAll}
              generationProgress={generationProgress}
              generationTotal={generationTotal}
              isNotifyingAll={isNotifyingAll}
              notificationProgress={notificationProgress}
              notificationTotal={notificationTotal}
              handleGenerateAllPdfs={handleGenerateAllPdfs}
              handleNotifyAllByEmail={handleNotifyAllByEmail}
              confirmCierreMes={confirmCierreMes}
              confirmCierreMesPrueba={confirmCierreMesPrueba}
              isClosingMonth={isClosingMonth}
              displayMonth={billingPeriod?.displayMonth}
              nextCycleStartDate={nextCycleStartDate}
            />
            <TablaCierreMes
              cierreMesData={cierreMesData}
              isLoading={isLoadingCierre}
              onVerRecibo={handleOpenVerReciboDialog}
            />
          </>
        )}
      </div>
      <DialogoVerRecibo
        isOpen={isVerReciboDialogOpen}
        onOpenChange={setIsVerReciboDialogOpen}
        recibo={reciboParaVisualizar}
        condominio={condominioParaPreview}
        calculatedReceiptDates={calculatedReceiptDates}
        isLoading={isLoadingCierre}
        precioAguaM3={precioAguaMesActual}
      />
    </ProtectedRouteClient>
  );
}
