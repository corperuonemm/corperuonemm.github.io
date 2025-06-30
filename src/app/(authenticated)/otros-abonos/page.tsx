
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { Printer, AlertTriangle, Building, Loader2, Eye, Send, TrendingUp, Users, FilePieChart, FileDown, Mail, CheckCircle, ShieldAlert } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db, storage } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery, doc, getDoc, Timestamp, orderBy, where, setDoc, updateDoc, writeBatch, type DocumentReference } from 'firebase/firestore';
import { format, addMonths, setDate, isPast, endOfMonth, getDate as dfnsGetDate, startOfMonth } from 'date-fns';
import { es } from 'date-fns/locale';
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { Separator } from "@/components/ui/separator"; 
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { ref as storageRefFirebase, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import { generateReciboPDF, type ThemeColorsPDF } from '@/lib/pdfGenerator';
import type {
  DepartamentoInfoPDF,
  CondominioInfoPDF,
  CalculatedReceiptDates,
  ConsumoData,
  CargoItem,
} from '@/app/(authenticated)/recibo-usuario/page';

import type { ConceptoHistorialItem as ConceptoGastoData } from '@/hooks/useFacturacionIndividualLogic';
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import ReciboPreview from '@/components/recibo/ReciboPreview';
import type { EtapaData as FirestoreEtapaData } from "@/app/(authenticated)/condominio/[nombre]/etapas/page";
import type { TorreData as FirestoreTorreData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page";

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
}


export default function EmisionRecibosGeneralesPage() {
  const { role, user } = useAuth();
  const { selectedCondominio, isLoadingCondominio: isLoadingCtxCondominio } = useCondominio();
  const { toast } = useToast();

  const [cierreMesData, setCierreMesData] = useState<CalculoReciboItem[]>([]);
  const [isLoadingCierre, setIsLoadingCierre] = useState(false);
  const [precioAguaMesActual, setPrecioAguaMesActual] = useState<number | null>(null);
  const [conceptosGastoMesActual, setConceptosGastoMesActual] = useState<ConceptoGastoData[]>([]);
  const [billingConfig, setBillingConfig] = useState<BillingConfig | null>(null);
  const [fullDepartmentsData, setFullDepartmentsData] = useState<DepartamentoInfoPDF[]>([]);
  
  const [reciboParaVisualizar, setReciboParaVisualizar] = useState<CalculoReciboItem | null>(null);
  const [isVerReciboDialogOpen, setIsVerReciboDialogOpen] = useState(false);

  // State for global actions
  const [isGeneratingAll, setIsGeneratingAll] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [generationTotal, setGenerationTotal] = useState(0);
  const [isNotifyingAll, setIsNotifyingAll] = useState(false);
  const [notificationProgress, setNotificationProgress] = useState(0);
  const [notificationTotal, setNotificationTotal] = useState(0);

  // State for Cierre Mes
  const [isCierreDialogOpen, setIsCierreDialogOpen] = useState(false);
  const [isClosingMonth, setIsClosingMonth] = useState(false);
  const [isMonthClosed, setIsMonthClosed] = useState(false);
  const [monthClosedAt, setMonthClosedAt] = useState<string | null>(null);
  const yearMonth = useMemo(() => format(new Date(), 'yyyy-MM'), []);

  useEffect(() => {
    if (!selectedCondominio?.id) {
      setIsMonthClosed(false);
      setMonthClosedAt(null);
      return;
    }
    const checkCierre = async () => {
      const cierreDocRef = doc(db, `condominios/${selectedCondominio.id}/cierres_mes/${yearMonth}`);
      try {
        const cierreDocSnap = await getDoc(cierreDocRef);
        if (cierreDocSnap.exists()) {
          setIsMonthClosed(true);
          const data = cierreDocSnap.data();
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
  }, [selectedCondominio, yearMonth]);


  const calculateSafeDate = (year: number, month: number, day: number): Date => {
    const date = new Date(year, month, day);
    if (date.getMonth() !== month) {
        return new Date(year, month + 1, 0);
    }
    return date;
  };

  const calculatedReceiptDates = useMemo<CalculatedReceiptDates | null>(() => {
    if (!billingConfig?.diaEmision || !billingConfig.diaVencimiento) return null;
    const today = new Date(); const currentYear = today.getFullYear(); const currentMonth = today.getMonth();
    const emissionDate = calculateSafeDate(currentYear, currentMonth, billingConfig.diaEmision);
    const dueDate = calculateSafeDate(currentYear, currentMonth, billingConfig.diaVencimiento);
    const formatOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' };
    return {
        currentMonthEmissionDate: new Intl.DateTimeFormat('es-ES', formatOptions).format(emissionDate),
        currentMonthDueDate: new Intl.DateTimeFormat('es-ES', formatOptions).format(dueDate),
    };
  }, [billingConfig]);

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
    if (!selectedCondominio?.id) {
      setCierreMesData([]); setPrecioAguaMesActual(null); setConceptosGastoMesActual([]);
      setBillingConfig(null); setFullDepartmentsData([]); return;
    }
    setIsLoadingCierre(true);

    try {
      const configDocRef = doc(db, `condominios/${selectedCondominio.id}/configuracion/facturacion`);
      const configSnap = await getDoc(configDocRef);
      if (configSnap.exists()) setBillingConfig(configSnap.data() as BillingConfig);

      let precioM3: number | null = null;
      const suministrosAguaQuery = firestoreQuery( collection(db, `condominios/${selectedCondominio.id}/Agua`), orderBy("datosReciboAguaUpdatedAt", "desc") );
      const suministrosSnapshot = await getDocs(suministrosAguaQuery);
      if (!suministrosSnapshot.empty) {
        const ultimoSuministro = suministrosSnapshot.docs[0].data();
        if (ultimoSuministro.precioAguaM3Calculado) precioM3 = ultimoSuministro.precioAguaM3Calculado;
      }
      setPrecioAguaMesActual(precioM3);

      const conceptosCollRef = collection(db, `condominios/${selectedCondominio.id}/conceptos_gasto`);
      const today = new Date(); const startOfCurrentMonth = startOfMonth(today); const endOfCurrentMonth = endOfMonth(today);
      const qConceptos = firestoreQuery(conceptosCollRef, where("fechaCreacion", ">=", startOfCurrentMonth), where("fechaCreacion", "<=", endOfCurrentMonth), orderBy("fechaCreacion", "desc"));
      const conceptosSnap = await getDocs(qConceptos);
      const fetchedConceptos: ConceptoGastoData[] = conceptosSnap.docs.map(d => ({ id: d.id, ...d.data() } as ConceptoGastoData));
      setConceptosGastoMesActual(fetchedConceptos);

      const yearMonth = format(new Date(), 'yyyy-MM');
      const recibosGuardadosPath = `condominios/${selectedCondominio.id}/recibos/${yearMonth}/departamentos`;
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
      setFullDepartmentsData(allDeptsData);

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
  }, [selectedCondominio, toast]);

  useEffect(() => {
    fetchDatosParaCierre();
  }, [fetchDatosParaCierre]);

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
    
    if (!selectedCondominio || !selectedCondominio.id || !deptoInfo || !calculatedReceiptDates || !deptoInfo.etapaId || !deptoInfo.torreId || !deptoInfo.id) {
        toast({ title: "Error de Datos", description: "Faltan IDs para generar la ruta.", variant: "destructive"});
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

      const condominioDataForPDF: CondominioInfoPDF = { ...selectedCondominio };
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
      const yearMonthForStorage = format(new Date(), 'yyyy-MM');
      const yearMonthDay = format(new Date(), 'yyyy-MM-dd');
      const fileName = `Recibo_${cleanPart(deptoInfo.etapaNombre || 'Etapa')}_${cleanPart(deptoInfo.torreNombre || 'Torre')}_${deptoInfo.id}_${yearMonthDay}.pdf`;
      const filePath = `condominios/${selectedCondominio.id}/Recibos/${yearMonthForStorage}/${fileName}`;
      
      if (!user) { console.error("[PDF DEBUG] User not authenticated!"); return {success: false}; }

      const fileRef = storageRefFirebase(storage, filePath);
      
      await uploadBytesResumable(fileRef, pdfBlob);
      
      const yearMonth = format(new Date(), 'yyyy-MM');
      const reciboDocRef = doc(db, `condominios/${selectedCondominio.id}/recibos/${yearMonth}/departamentos`, compositeId);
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
    
    setIsNotifyingAll(true); setNotificationProgress(0); setNotificationTotal(itemsToNotify.length);
    let successCount = 0; let failCount = 0;

    for (let i = 0; i < itemsToNotify.length; i++) {
      const item = itemsToNotify[i];
      const compositeId = `${item.deptoInfo.etapaId}-${item.deptoInfo.torreId}-${item.deptoInfo.id}`;
      try {
        const yearMonth = format(new Date(), 'yyyy-MM');
        const reciboDocRef = doc(db, `condominios/${selectedCondominio!.id}/recibos/${yearMonth}/departamentos`, compositeId);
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
      nombre: selectedCondominio.nombre,
      direccion: selectedCondominio.direccion,
      nombreTitularCuenta: selectedCondominio.nombreTitularCuenta,
      bancoRecaudacion: selectedCondominio.bancoRecaudacion,
      cuentaRecaudacion: selectedCondominio.cuentaRecaudacion,
      cci: selectedCondominio.cci,
      logoReciboUrl: selectedCondominio.logoReciboUrl,
      cobros: selectedCondominio.cobros,
      mancomunado: selectedCondominio.mancomunado,
   } : null;

   const confirmCerrarMes = async () => {
    if (!selectedCondominio?.id || !user?.email) {
      toast({ title: "Error", description: "Faltan datos de condominio o usuario.", variant: "destructive" });
      return;
    }
    setIsClosingMonth(true);
    toast({ title: "Iniciando Cierre de Mes...", description: "Este proceso puede tardar varios minutos. No cierres la ventana.", duration: 10000 });
  
    try {
      const batches: any[] = [writeBatch(db)];
      let currentBatchIndex = 0;
      let operationsInCurrentBatch = 0;
      const MAX_OPS_PER_BATCH = 490;
  
      const nextBatch = () => {
        if (operationsInCurrentBatch >= MAX_OPS_PER_BATCH) {
          currentBatchIndex++;
          batches.push(writeBatch(db));
          operationsInCurrentBatch = 0;
        }
      };

      const yearMonth = format(new Date(), 'yyyy-MM');
      const closeDate = endOfMonth(new Date());
      const yearMonthDay = format(closeDate, 'yyyy-MM-dd');

      // NEW STEP 1: Archive generated receipts to a dated document
      const sourceRecibosPath = `condominios/${selectedCondominio.id}/recibos/${yearMonth}/departamentos`;
      const recibosSnapshot = await getDocs(collection(db, sourceRecibosPath));

      if (!recibosSnapshot.empty) {
        const destinationParentDocRef = doc(db, `condominios/${selectedCondominio.id}/recibos`, yearMonthDay);
        
        batches[currentBatchIndex].set(destinationParentDocRef, {
          cerradoEn: Timestamp.now(),
          cerradoPor: user.email,
          resumen: {
            totalRecibos: recibosSnapshot.size,
            montoTotalFacturado: parseFloat(resumenGeneral.totalFacturado),
          }
        }, { merge: true });
        operationsInCurrentBatch++;

        for (const reciboDoc of recibosSnapshot.docs) {
          nextBatch();
          const destinationReciboDocRef = doc(destinationParentDocRef, "departamentos", reciboDoc.id);
          batches[currentBatchIndex].set(destinationReciboDocRef, reciboDoc.data());
          operationsInCurrentBatch++;
        }
      }
      
      // Step 2 & 3: Shift Water Meter Readings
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
  
      // Step 4: Handle recurring expenses & water supply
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
      
      const cierreDocRef = doc(db, `condominios/${selectedCondominio.id}/cierres_mes/${yearMonth}`);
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
      setIsCierreDialogOpen(false);
    }
  };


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
          <Card className="max-w-3xl mx-auto w-full shadow-lg rounded-2xl"><CardContent className="pt-6"><div className="flex flex-col items-center text-center gap-4 py-8"><AlertTriangle className="h-12 w-12 text-amber-500" /><p className="text-lg font-semibold">No has seleccionado un condominio</p><p className="text-muted-foreground px-4 sm:px-8">Selecciona un condominio para ver esta sección.</p>{role === 'gerente' && (<Link href="/condominio" passHref><Button variant="outline"><Building className="mr-2 h-4 w-4" /> Ir a Gestión</Button></Link>)}</div></CardContent></Card>
        ) : (
          <>
            <Card className="shadow-lg rounded-2xl"><CardHeader><CardTitle className="flex items-center gap-2"><TrendingUp className="h-6 w-6 text-primary"/>Resumen del Cierre - {selectedCondominio.nombre}</CardTitle><CardDescription>Vistazo general de la facturación de este mes.</CardDescription></CardHeader><CardContent className="grid md:grid-cols-2 gap-4 text-sm"><div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg border"><Users className="h-7 w-7 text-primary"/><div><p className="text-muted-foreground">N° de Recibos a Emitir:</p><p className="font-semibold text-lg">{isLoadingCierre ? <Loader2 className="h-5 w-5 animate-spin"/> : resumenGeneral.numeroRecibos}</p></div></div><div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg border"><FilePieChart className="h-7 w-7 text-primary"/><div><p className="text-muted-foreground">Monto Total a Facturar:</p><p className="font-semibold text-lg">S/. {isLoadingCierre ? <Loader2 className="h-5 w-5 animate-spin"/> : resumenGeneral.totalFacturado}</p></div></div></CardContent></Card>
            
            <Card className="shadow-lg rounded-2xl">
              <CardHeader><CardTitle>Proceso de Facturación</CardTitle><CardDescription>Ejecuta los pasos de facturación para todos los departamentos de forma masiva.</CardDescription></CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 border rounded-lg flex flex-col">
                      <h3 className="font-semibold mb-2">Paso 1: Generar PDFs</h3>
                      <p className="text-sm text-muted-foreground mb-3 flex-grow">
                          Crea todos los archivos PDF para los recibos que están en estado "Pendiente". ({resumenGeneral.recibosPendientes} pendientes)
                      </p>
                      <Button onClick={handleGenerateAllPdfs} disabled={isClosingMonth || isMonthClosed || isGeneratingAll || isNotifyingAll || isLoadingCierre || resumenGeneral.recibosPendientes === 0} className="mt-auto">
                          {isGeneratingAll ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileDown className="mr-2 h-4 w-4"/>}
                          {isGeneratingAll ? `Generando... (${generationProgress}/${generationTotal})` : `Generar PDFs Pendientes`}
                      </Button>
                      {isGeneratingAll && <Progress value={(generationProgress / generationTotal) * 100} className="mt-2" />}
                    </div>

                    <div className="p-4 border rounded-lg flex flex-col">
                      <h3 className="font-semibold mb-2">Paso 2: Notificar por Correo</h3>
                      <p className="text-sm text-muted-foreground mb-3 flex-grow">
                          Envía un correo a cada residente que tenga un recibo "Generado" y un email registrado. ({resumenGeneral.emailsParaEnviar} listos para enviar)
                      </p>
                      <Button onClick={handleNotifyAllByEmail} disabled={isClosingMonth || isMonthClosed || isGeneratingAll || isNotifyingAll || isLoadingCierre || resumenGeneral.emailsParaEnviar === 0} className="mt-auto">
                          {isNotifyingAll ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Mail className="mr-2 h-4 w-4"/>}
                          {isNotifyingAll ? `Enviando... (${notificationProgress}/${notificationTotal})` : `Notificar Recibos Generados`}
                      </Button>
                      {isNotifyingAll && <Progress value={(notificationProgress / notificationTotal) * 100} className="mt-2" />}
                    </div>
                </div>

                <div className="p-4 border-2 border-destructive/50 rounded-lg bg-destructive/5">
                  <h3 className="font-semibold text-destructive flex items-center gap-2">
                      <ShieldAlert className="h-5 w-5"/>
                      Paso 3: Confirmar Cierre del Mes (Acción Irreversible)
                  </h3>
                   {isMonthClosed ? (
                      <div className="mt-2 text-center p-3 bg-green-100 dark:bg-green-900/40 rounded-md border border-green-500">
                          <p className="font-semibold text-green-800 dark:text-green-300">Este mes ya ha sido cerrado.</p>
                          <p className="text-xs text-green-700 dark:text-green-400">Cerrado el: {monthClosedAt || "Fecha no disponible"}</p>
                      </div>
                  ) : (
                    <>
                      <p className="text-xs text-muted-foreground mt-2">
                          Al cerrar el mes, se finalizarán los registros actuales y se preparará el sistema para el siguiente ciclo. Esta acción no se puede deshacer.
                      </p>
                      <div className="mt-4 p-3 bg-background/50 rounded-md border space-y-2">
                          <p className="text-sm">Fecha de Cierre: <span className="font-semibold">{format(endOfMonth(new Date()), "PPP", { locale: es })}</span></p>
                          <Separator />
                          <h4 className="font-medium text-sm pt-1">Resumen de Acciones:</h4>
                          <ul className="list-disc list-inside text-xs text-muted-foreground space-y-1 pl-2">
                              <li>Recibos Generados (PDF): <span className="font-semibold text-foreground">{resumenGeneral.recibosGenerados + resumenGeneral.correosEnviados} / {resumenGeneral.numeroRecibos}</span></li>
                              <li>Correos Enviados: <span className="font-semibold text-foreground">{resumenGeneral.correosEnviados}</span></li>
                              <li>Monto Total Facturado: <span className="font-semibold text-foreground">S/. {resumenGeneral.totalFacturado}</span></li>
                              <li>Cobros Especiales Aplicados: <span className="font-semibold text-foreground">N/A en esta versión</span></li>
                          </ul>
                      </div>
                      <Button className="w-full mt-4" variant="destructive" onClick={() => setIsCierreDialogOpen(true)} disabled={isClosingMonth || isMonthClosed || isGeneratingAll || isNotifyingAll}>
                          {isClosingMonth ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                          {isClosingMonth ? "Cerrando Mes..." : "Cerrar Mes y Preparar el Siguiente"}
                      </Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-lg rounded-2xl"><CardHeader><CardTitle>Tabla de Cierre de Mes</CardTitle><CardDescription>Detalle de los montos calculados por departamento. Para generar o enviar, usa los botones globales de arriba.</CardDescription></CardHeader>
              <CardContent>
                {isLoadingCierre ? (
                  <div className="flex justify-center items-center py-10"><Loader2 className="h-10 w-10 animate-spin text-primary" /><p className="ml-4 text-muted-foreground">Calculando cierre...</p></div>
                ) : cierreMesData.length === 0 ? (
                   <p className="text-muted-foreground text-center py-6">No hay datos para procesar el cierre.</p>
                ) : (
                  <div className="overflow-auto max-h-[490px] rounded-lg border">
                    <Table><TableHeader><TableRow><TableHead className="min-w-[250px]">Propietario / Depto.</TableHead><TableHead className="text-right">Total Recibo (S/.)</TableHead><TableHead className="text-center">Estado</TableHead><TableHead className="text-center">Acciones</TableHead></TableRow></TableHeader>
                      <TableBody>
                        {cierreMesData.map((item) => {
                          const compositeId = `${item.deptoInfo.etapaId}-${item.deptoInfo.torreId}-${item.deptoInfo.id}`;
                          return (
                            <TableRow key={compositeId}>
                              <TableCell><div className="font-medium">{item.deptoInfo.nombreCliente}</div><div className="text-xs text-muted-foreground">{item.deptoInfo.etapaNombre} - {item.deptoInfo.torreNombre} - {item.deptoInfo.numeroDepto}</div></TableCell>
                              <TableCell className="text-right font-semibold text-primary">{item.montoTotalReciboSoles.toFixed(2)}</TableCell>
                              <TableCell className="text-center"><span className={`px-2 py-0.5 text-xs rounded-full ${item.estadoEmision === 'Pendiente' ? 'bg-amber-100 text-amber-700' : item.estadoEmision === 'Generado' ? 'bg-blue-100 text-blue-700' : item.estadoEmision === 'Enviado' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{item.estadoEmision}</span></TableCell>
                              <TableCell className="text-center">
                                <Button variant="outline" size="icon" className="h-8 w-8" title="Ver detalle del recibo" onClick={() => handleOpenVerReciboDialog(item)}>
                                  <Eye className="h-4 w-4" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>

       <AlertDialog open={isCierreDialogOpen} onOpenChange={setIsCierreDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-destructive"/>
              ¿Confirmar Cierre de Mes?
            </DialogTitle>
            <DialogDescription>
              Esta acción es <strong>IRREVERSIBLE</strong>. Se archivarán los datos actuales, se rotarán las lecturas de agua y se limpiarán los conceptos temporales para preparar el siguiente ciclo de facturación. ¿Estás seguro de que deseas continuar?
            </DialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isClosingMonth}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmCerrarMes} disabled={isClosingMonth}>
              {isClosingMonth && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
              Sí, Cerrar Mes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {reciboParaVisualizar && (
        <Dialog open={isVerReciboDialogOpen} onOpenChange={setIsVerReciboDialogOpen}>
          <DialogContent className="max-w-4xl p-0">
            <DialogHeader className="p-4 border-b">
              <DialogTitle>Vista Previa del Recibo: {reciboParaVisualizar.deptoInfo.nombreCliente}</DialogTitle>
              <DialogDescription className="sr-only">
                Este es el detalle del recibo de servicios para el departamento {reciboParaVisualizar.deptoInfo.numeroDepto} en {selectedCondominio?.nombre}.
              </DialogDescription>
            </DialogHeader>
             <ReciboPreview
                id="recibo-preview-dialog"
                selectedCondominio={condominioParaPreview}
                currentDepartamento={reciboParaVisualizar.deptoInfo}
                calculatedReceiptDates={calculatedReceiptDates}
                isLoadingBillingConfig={isLoadingCierre}
                totalAreaPropiedadesCliente={reciboParaVisualizar.deptoInfo.unidades.reduce((s, u) => s + u.area, 0)}
                consumoData={{
                    anterior: `${reciboParaVisualizar.deptoInfo.lectura_anterior_contometro?.toFixed(3) || 'N/A'} m³`,
                    actual: `${reciboParaVisualizar.deptoInfo.lectura_actual_contometro?.toFixed(3) || 'N/A'} m³`,
                    total: `${reciboParaVisualizar.consumoAguaM3.toFixed(3)} m³`,
                    totalNumerico: reciboParaVisualizar.consumoAguaM3,
                }}
                cargosData={reciboParaVisualizar.conceptosAplicados.map(c => ({ concepto: c.nombre, monto: c.monto.toFixed(2) }))}
                totalAPagarData={reciboParaVisualizar.montoTotalReciboSoles.toFixed(2)}
                verificacionImagenUrl={reciboParaVisualizar.deptoInfo.url_foto_lectura_actual}
                verificacionImagenUrlAnterior={reciboParaVisualizar.deptoInfo.url_foto_lectura_anterior}
                precioAguaM3={precioAguaMesActual}
            />
          </DialogContent>
        </Dialog>
      )}

    </ProtectedRouteClient>
  );
}

