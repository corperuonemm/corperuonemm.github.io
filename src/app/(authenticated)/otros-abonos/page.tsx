
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { Printer, AlertTriangle, Building, Loader2, Eye, Send, TrendingUp, Users, FilePieChart, FileDown, Mail, CheckCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db, storage } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery, doc, getDoc, Timestamp, orderBy, where, setDoc, updateDoc } from 'firebase/firestore';
import { format, addMonths, setDate, isPast, endOfMonth, getDate as dfnsGetDate, startOfMonth } from 'date-fns';
import { es } from 'date-fns/locale';
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";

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

  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const [isNotifyingSingle, setIsNotifyingSingle] = useState<Record<string, boolean>>({});
  const [isNotifyingAll, setIsNotifyingAll] = useState(false);
  const [notificationProgress, setNotificationProgress] = useState(0);
  const [notificationTotal, setNotificationTotal] = useState(0);

  const calculateSafeDate = (year: number, month: number, day: number): Date => {
    const date = new Date(year, month, day);
    if (date.getMonth() !== month) {
        return new Date(year, month + 1, 0);
    }
    return date;
  };
  
  const totalEmailsToNotify = useMemo(() => cierreMesData.filter(item => !!item.deptoInfo.correo).length, [cierreMesData]);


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
    return { numeroRecibos, totalFacturado: totalFacturado.toFixed(2) };
  }, [cierreMesData]);
  


  const fetchDatosParaCierre = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setCierreMesData([]); setPrecioAguaMesActual(null); setConceptosGastoMesActual([]);
      setBillingConfig(null); setFullDepartmentsData([]); return;
    }
    setIsLoadingCierre(true);

    try {
      // Fetch billing config, water price, monthly concepts (existing logic)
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

      // Fetch saved receipts for the current month
      const yearMonth = format(new Date(), 'yyyy-MM');
      const recibosGuardadosPath = `condominios/${selectedCondominio.id}/recibos/${yearMonth}/departamentos`;
      const recibosGuardadosRef = collection(db, recibosGuardadosPath);
      const recibosGuardadosSnap = await getDocs(recibosGuardadosRef);
      const recibosGuardadosData: Record<string, { pdfUrl?: string; pdfStoragePath?: string; estadoNotificacion: 'Generado' | 'Enviado' }> = {};
      recibosGuardadosSnap.forEach(docSnap => {
        recibosGuardadosData[docSnap.id] = docSnap.data() as { pdfUrl?: string; pdfStoragePath?: string; estadoNotificacion: 'Generado' | 'Enviado' };
      });

      // Fetch all departments (existing logic)
      const allDeptsData: DepartamentoInfoPDF[] = [];
      const etapasSnapshot = await getDocs(collection(db, "condominios", selectedCondominio.id, "etapas"));
      for (const etapaDoc of etapasSnapshot.docs) {
        const etapaData = etapaDoc.data();
        const torresSnapshot = await getDocs(collection(db, "condominios", selectedCondominio.id, "etapas", etapaDoc.id, "torres"));
        for (const torreDoc of torresSnapshot.docs) {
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
            });
          });
        }
      }
      allDeptsData.sort((a,b) => (a.etapaNombre + a.torreNombre + a.numeroDepto).localeCompare(b.etapaNombre + b.torreNombre + b.numeroDepto));
      setFullDepartmentsData(allDeptsData);

      // Merge calculated data with saved receipt data
      const calculosRecibos: CalculoReciboItem[] = allDeptsData.map(depto => {
        let consumoAguaM3 = 0;
        if (typeof depto.lectura_actual_contometro === 'number' && typeof depto.lectura_anterior_contometro === 'number') {
          consumoAguaM3 = Math.max(0, depto.lectura_actual_contometro - depto.lectura_anterior_contometro);
        }
        const costoAguaSoles = precioM3 !== null ? consumoAguaM3 * precioM3 : 0;
        const conceptosAplicadosAlDepto: { nombre: string; monto: number }[] = [];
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

  const handleGenerateAndUploadPdf = async (item: CalculoReciboItem): Promise<boolean> => {
    const { deptoInfo, consumoAguaM3, costoAguaSoles, conceptosAplicados, montoTotalReciboSoles } = item;
    
    console.log("[PDF DEBUG] Starting PDF generation for:", deptoInfo.id);
    
    if (!selectedCondominio || !selectedCondominio.id || !deptoInfo || !calculatedReceiptDates || !deptoInfo.etapaId || !deptoInfo.torreId || !deptoInfo.id) {
        toast({ title: "Error de Datos", description: "Faltan IDs para generar la ruta.", variant: "destructive"});
        return false;
    }

    const compositeId = `${deptoInfo.etapaId}-${deptoInfo.torreId}-${deptoInfo.id}`;
    setUploadProgress(prev => ({ ...prev, [compositeId]: 0 }));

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
      
      const cargosDataForPDF: CargoItem[] = [];
      if (costoAguaSoles > 0) {
        cargosDataForPDF.push({ concepto: `Consumo de agua (${consumoAguaM3.toFixed(3)} m³ @ S/. ${precioAguaMesActual?.toFixed(3)}/m³)`, monto: costoAguaSoles.toFixed(2) });
      }
      cargosDataForPDF.push(...conceptosAplicados.map(c => ({ concepto: c.nombre, monto: c.monto.toFixed(2) })));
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
      
      console.log("[PDF DEBUG] Final file path for upload:", filePath);
      if (!user) { console.error("[PDF DEBUG] User not authenticated!"); return false; }
      console.log("[PDF DEBUG] User UID:", user.uid);


      const fileRef = storageRefFirebase(storage, filePath);
      
      const uploadTask = uploadBytesResumable(fileRef, pdfBlob);
      uploadTask.on('state_changed',
        (snapshot) => { const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100; setUploadProgress(prev => ({ ...prev, [compositeId]: progress })); },
        (error) => {
          console.error("[PDF DEBUG] Upload failed. Error object:", error);
          toast({ title: "Error al Subir PDF", description: `Revisa la consola para ver los detalles. (${error.code})`, variant: "destructive" });
          setUploadProgress(prev => { const newState = {...prev}; delete newState[compositeId]; return newState; });
        },
        async () => {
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
          toast({ title: "PDF Subido a Storage", description: `Recibo para Depto. ${deptoInfo.numeroDepto} guardado en Storage.` });
          setTimeout(() => { setUploadProgress(prev => { const newState = { ...prev }; delete newState[compositeId]; return newState; }); }, 2000);
        }
      );
      return true;
    } catch (error: any) {
      console.error("[PDF DEBUG] Error in handleGenerateAndUploadPdf:", error); 
      toast({ title: "Error al Generar PDF", description: `Revisa la consola para ver detalles. (${error.message})`, variant: "destructive" });
      setUploadProgress(prev => { const newState = { ...prev }; delete newState[compositeId]; return newState; });
      return false;
    }
  };

  const handleNotifySingleByEmail = async (item: CalculoReciboItem) => {
    const compositeId = `${item.deptoInfo.etapaId}-${item.deptoInfo.torreId}-${item.deptoInfo.id}`;

    if (item.estadoEmision === 'Pendiente') {
        toast({ title: "Acción requerida", description: "Primero debes generar el PDF para este recibo antes de poder enviarlo.", variant: "default" });
        return;
    }
    if (!item.deptoInfo.correo) {
      toast({ title: "Correo no disponible", variant: "destructive" });
      return;
    }

    setIsNotifyingSingle(prev => ({ ...prev, [compositeId]: true }));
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
        toast({ title: "PDF no encontrado", description: "No se encontró la ruta del PDF en la base de datos. Por favor, genéralo de nuevo.", variant: "destructive" });
        setIsNotifyingSingle(prev => ({ ...prev, [compositeId]: false }));
        return;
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
      if (!response.ok || !result.success) throw new Error(result.message || 'Error desconocido al enviar el correo.');
      
      await setDoc(reciboDocRef, { estadoNotificacion: 'Enviado', notifiedAt: Timestamp.now() }, { merge: true });
      
      setCierreMesData(prev => prev.map(d => `${d.deptoInfo.etapaId}-${d.deptoInfo.torreId}-${d.deptoInfo.id}` === compositeId ? { ...d, estadoEmision: 'Enviado' } : d));
      toast({ title: "Correo Enviado", description: `Notificación enviada a ${item.deptoInfo.correo} con éxito.`, variant: "default" });
    } catch (error: any) {
      console.error(`Fallo al enviar a ${item.deptoInfo.correo}: ${error.message}`);
      toast({ title: "Error de Notificación", description: `No se pudo enviar el correo a ${item.deptoInfo.correo}. Detalles: ${error.message}`, variant: "destructive" });
    } finally {
      setIsNotifyingSingle(prev => { const newState = { ...prev }; delete newState[compositeId]; return newState; });
    }
  };

  const handleNotifyAllByEmail = async () => {
    const itemsToNotify = cierreMesData.filter(item => !!item.deptoInfo.correo && item.estadoEmision !== 'Pendiente');
    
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
          <Card className="max-w-3xl mx-auto w-full shadow-lg rounded-2xl"><CardContent className="pt-6"><div className="flex flex-col items-center text-center gap-4 py-8"><AlertTriangle className="h-12 w-12 text-amber-500" /><p className="text-lg font-semibold">No has seleccionado condominio</p><p className="text-muted-foreground px-4 sm:px-8">Selecciona un condominio para ver esta sección.</p>{role === 'gerente' && (<Link href="/condominio" passHref><Button variant="outline"><Building className="mr-2 h-4 w-4" /> Ir a Gestión</Button></Link>)}</div></CardContent></Card>
        ) : (
          <>
            <Card className="shadow-lg rounded-2xl"><CardHeader><CardTitle className="flex items-center gap-2"><TrendingUp className="h-6 w-6 text-primary"/>Resumen del Cierre - {selectedCondominio.nombre}</CardTitle><CardDescription>Vistazo general de la facturación de este mes.</CardDescription></CardHeader><CardContent className="grid md:grid-cols-2 gap-4 text-sm"><div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg border"><Users className="h-7 w-7 text-primary"/><div><p className="text-muted-foreground">N° de Recibos a Emitir:</p><p className="font-semibold text-lg">{isLoadingCierre ? <Loader2 className="h-5 w-5 animate-spin"/> : resumenGeneral.numeroRecibos}</p></div></div><div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg border"><FilePieChart className="h-7 w-7 text-primary"/><div><p className="text-muted-foreground">Monto Total a Facturar:</p><p className="font-semibold text-lg">S/. {isLoadingCierre ? <Loader2 className="h-5 w-5 animate-spin"/> : resumenGeneral.totalFacturado}</p></div></div></CardContent></Card>
            <Card className="shadow-lg rounded-2xl"><CardHeader><CardTitle>Tabla de Cierre de Mes</CardTitle><CardDescription>Detalle de los montos calculados. Genera el PDF y luego notifica por correo.</CardDescription></CardHeader>
              <CardContent>
                {isLoadingCierre ? (
                  <div className="flex justify-center items-center py-10"><Loader2 className="h-10 w-10 animate-spin text-primary" /><p className="ml-4 text-muted-foreground">Calculando cierre...</p></div>
                ) : cierreMesData.length === 0 ? (
                   <p className="text-muted-foreground text-center py-6">No hay datos para procesar el cierre.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table><TableHeader><TableRow><TableHead className="min-w-[250px]">Propietario / Depto.</TableHead><TableHead className="text-right">Total Recibo (S/.)</TableHead><TableHead className="text-center">Estado</TableHead><TableHead className="text-center">Acciones</TableHead></TableRow></TableHeader>
                      <TableBody>
                        {cierreMesData.map((item) => {
                          const compositeId = `${item.deptoInfo.etapaId}-${item.deptoInfo.torreId}-${item.deptoInfo.id}`;
                          const isBeingGenerated = typeof uploadProgress[compositeId] === 'number';
                          return (
                            <TableRow key={compositeId}>
                              <TableCell><div className="font-medium">{item.deptoInfo.nombreCliente}</div><div className="text-xs text-muted-foreground">{item.deptoInfo.etapaNombre} - {item.deptoInfo.torreNombre} - {item.deptoInfo.numeroDepto}</div></TableCell>
                              <TableCell className="text-right font-semibold text-primary">{item.montoTotalReciboSoles.toFixed(2)}</TableCell>
                              <TableCell className="text-center"><span className={`px-2 py-0.5 text-xs rounded-full ${item.estadoEmision === 'Pendiente' ? 'bg-amber-100 text-amber-700' : item.estadoEmision === 'Generado' ? 'bg-blue-100 text-blue-700' : item.estadoEmision === 'Enviado' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{item.estadoEmision}</span></TableCell>
                              <TableCell className="text-center">
                                <div className="flex items-center justify-center gap-2">
                                  <Link href={`/recibo-usuario?deptoId=${encodeURIComponent(item.deptoInfo.id)}&etapaId=${encodeURIComponent(item.deptoInfo.etapaId || '')}&torreId=${encodeURIComponent(item.deptoInfo.torreId || '')}`} passHref><Button variant="outline" size="icon" className="h-8 w-8" title="Ver detalle del recibo"><Eye className="h-4 w-4" /></Button></Link>
                                  {isBeingGenerated ? (<div className="flex flex-col items-center gap-1 w-20"><Progress value={uploadProgress[compositeId]} className="w-full h-2" /><span className="text-xs text-muted-foreground">{Math.round(uploadProgress[compositeId])}%</span></div>)
                                  : (<Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleGenerateAndUploadPdf(item)} disabled={isBeingGenerated || item.estadoEmision === 'Enviado'} title="Generar PDF">
                                      {item.estadoEmision === 'Pendiente' ? <FileDown className="h-4 w-4" /> : <CheckCircle className="h-4 w-4 text-green-600"/>}
                                    </Button>)}
                                   <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleNotifySingleByEmail(item)} title={item.estadoEmision === 'Pendiente' ? "Genera el PDF primero" : !item.deptoInfo.correo ? "Este departamento no tiene correo registrado" : "Notificar por correo"} disabled={item.estadoEmision === 'Pendiente' || !item.deptoInfo.correo || isNotifyingSingle[compositeId] || isNotifyingAll}>
                                    {isNotifyingSingle[compositeId] ? <Loader2 className="h-4 w-4 animate-spin"/> : <Mail className="h-4 w-4"/>}
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
              <CardFooter className="border-t pt-6 flex flex-col sm:flex-row justify-end gap-3">
                <Button className="w-full sm:w-auto" disabled={isNotifyingAll || isLoadingCierre || totalEmailsToNotify === 0} onClick={handleNotifyAllByEmail}>
                    {isNotifyingAll ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Mail className="mr-2 h-4 w-4"/>}
                    {isNotifyingAll ? `Enviando... (${notificationProgress}/${notificationTotal})` : `Notificar a Todos (${totalEmailsToNotify})`}
                </Button>
                <Button className="w-full sm:w-auto" disabled={true}><Send className="mr-2 h-4 w-4"/>Emitir Todos los Recibos (Próximamente)</Button>
              </CardFooter>
            </Card>
          </>
        )}
      </div>
    </ProtectedRouteClient>
  );
}
