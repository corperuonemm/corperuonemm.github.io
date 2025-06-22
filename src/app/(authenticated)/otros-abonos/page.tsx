
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { Printer, AlertTriangle, Building, Loader2, Eye, Send, TrendingUp, Users, FilePieChart, FileDown, Mail } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose, DialogFooter } from '@/components/ui/dialog';
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db, storage } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery, doc, getDoc, Timestamp, orderBy, where } from 'firebase/firestore';
import { format, addMonths, setDate, isPast, endOfMonth, getDate as dfnsGetDate, startOfMonth } from 'date-fns';
import { es } from 'date-fns/locale';
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";

import { ref as storageFirebaseRef, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { Progress } from '@/components/ui/progress';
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

interface CalculoReciboItem {
  deptoInfo: DepartamentoInfoPDF; 
  consumoAguaM3: number;
  costoAguaSoles: number;
  totalOtrosConceptosSoles: number;
  montoTotalReciboSoles: number;
  estadoEmision: 'Pendiente' | 'Emitido' | 'Error';
  conceptosAplicados: { nombre: string; monto: number }[];
}

interface DocumentoMesConceptos {
  precioAguaM3?: number | null;
}
interface BillingConfig {
  diaEmision?: number;
  diaVencimiento?: number;
}


export default function EmisionRecibosGeneralesPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio: isLoadingCtxCondominio } = useCondominio();
  const { toast } = useToast();

  const [cierreMesData, setCierreMesData] = useState<CalculoReciboItem[]>([]);
  const [isLoadingCierre, setIsLoadingCierre] = useState(false);
  const [precioAguaMesActual, setPrecioAguaMesActual] = useState<number | null>(null);
  const [conceptosGastoMesActual, setConceptosGastoMesActual] = useState<ConceptoGastoData[]>([]);

  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const [billingConfig, setBillingConfig] = useState<BillingConfig | null>(null);
  const [fullDepartmentsData, setFullDepartmentsData] = useState<DepartamentoInfoPDF[]>([]);
  
  const [isNotifyingAll, setIsNotifyingAll] = useState(false);
  const [isNotifyingSingle, setIsNotifyingSingle] = useState<Record<string, boolean>>({});
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isPdfDialogOpen, setIsPdfDialogOpen] = useState(false);
  const [notificationProgress, setNotificationProgress] = useState(0);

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

  const fetchDatosParaCierre = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setCierreMesData([]);
      setPrecioAguaMesActual(null);
      setConceptosGastoMesActual([]);
      setBillingConfig(null);
      setFullDepartmentsData([]);
      return;
    }
    setIsLoadingCierre(true);

    try {
      const configDocRef = doc(db, `condominios/${selectedCondominio.id}/configuracion/facturacion`);
      const configSnap = await getDoc(configDocRef);
      if (configSnap.exists()) setBillingConfig(configSnap.data() as BillingConfig);

      let precioM3: number | null = null;
      const suministrosAguaQuery = firestoreQuery(
        collection(db, `condominios/${selectedCondominio.id}/Agua`),
        orderBy("datosReciboAguaUpdatedAt", "desc")
      );
      const suministrosSnapshot = await getDocs(suministrosAguaQuery);
      if (!suministrosSnapshot.empty) {
        const ultimoSuministro = suministrosSnapshot.docs[0].data();
        if (ultimoSuministro.precioAguaM3Calculado) {
          precioM3 = ultimoSuministro.precioAguaM3Calculado;
        }
      }
      setPrecioAguaMesActual(precioM3);

      const conceptosCollRef = collection(db, `condominios/${selectedCondominio.id}/conceptos_gasto`);
      const today = new Date();
      const startOfCurrentMonth = startOfMonth(today);
      const endOfCurrentMonth = endOfMonth(today);

      const qConceptos = firestoreQuery(conceptosCollRef, 
        where("fechaCreacion", ">=", startOfCurrentMonth),
        where("fechaCreacion", "<=", endOfCurrentMonth),
        orderBy("fechaCreacion", "desc")
      );
      const conceptosSnap = await getDocs(qConceptos);
      const fetchedConceptos: ConceptoGastoData[] = conceptosSnap.docs.map(d => ({ id: d.id, ...d.data() } as ConceptoGastoData));
      setConceptosGastoMesActual(fetchedConceptos);

      const allDeptsData: DepartamentoInfoPDF[] = [];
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
            allDeptsData.push({
              id: deptoDocSnap.id, etapaId: etapaDoc.id, torreId: torreDoc.id,
              nombreCliente: data.propietarioNombre, numeroDepto: data.numero,
              unidades: (data.unidadesAdicionales || []).map(u => ({ tipo: u.tipo, numero: u.numero, area: u.metrosCuadrados })),
              etapaNombre: etapaData.nombre || 'N/A',
              torreNombre: torreData.nombre || 'N/A',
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
        return { deptoInfo: depto, consumoAguaM3, costoAguaSoles, totalOtrosConceptosSoles, montoTotalReciboSoles, estadoEmision: 'Pendiente', conceptosAplicados: conceptosAplicadosAlDepto };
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

  const resumenGeneral = useMemo(() => {
    const numeroRecibos = cierreMesData.length;
    const totalFacturado = cierreMesData.reduce((sum, item) => sum + item.montoTotalReciboSoles, 0);
    return { numeroRecibos, totalFacturado: totalFacturado.toFixed(2) };
  }, [cierreMesData]);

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

  const handleGenerateAndStorePdf = async (item: CalculoReciboItem) => {
    const { deptoInfo, consumoAguaM3, costoAguaSoles, conceptosAplicados, montoTotalReciboSoles } = item;
    if (!selectedCondominio || !deptoInfo || !calculatedReceiptDates) {
      toast({ title: "Datos insuficientes", description: "No se puede generar el PDF.", variant: "destructive" });
      return;
    }
    const compositeId = `${deptoInfo.etapaNombre}-${deptoInfo.torreNombre}-${deptoInfo.id}`;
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
          anterior: `${deptoInfo.lectura_anterior_contometro?.toFixed(3) || 'N/A'} m³`,
          actual: `${deptoInfo.lectura_actual_contometro?.toFixed(3) || 'N/A'} m³`,
          total: `${consumoAguaM3.toFixed(3)} m³`,
          totalNumerico: consumoAguaM3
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
      const date = new Date();
      const yearMonth = format(date, 'yyyy-MM');
      const yearMonthDay = format(date, 'yyyy-MM-dd');

      const pathSegments = [
        "recibos",
        yearMonthDay,
        selectedCondominio.nombre,
        deptoInfo.etapaNombre,
        deptoInfo.torreNombre,
        "departamentos",
        `recibo_${deptoInfo.id}_${yearMonthDay}.pdf`
      ].filter(segment => segment && segment !== 'N/A').map(segment => segment.replace(/\//g, '_'));

      const filePath = pathSegments.join('/');

      const fileRef = storageFirebaseRef(storage, filePath);
      const uploadTask = uploadBytesResumable(fileRef, pdfBlob);

      uploadTask.on('state_changed',
        (snapshot) => {
          const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
          setUploadProgress(prev => ({ ...prev, [compositeId]: progress }));
        },
        (error) => {
          console.error("Error al subir PDF:", error);
          toast({ title: "Error al Subir PDF", description: "No se pudo guardar el recibo en Storage.", variant: "destructive" });
          setUploadProgress(prev => { const newState = {...prev}; delete newState[compositeId]; return newState; });
        },
        () => {
          toast({ title: "Creado con Éxito", description: `Recibo para Depto. ${deptoInfo.numeroDepto} guardado.` });
          setTimeout(() => {
            setUploadProgress(prev => { const newState = { ...prev }; delete newState[compositeId]; return newState; });
          }, 2000);
        }
      );

    } catch (error: any) {
      console.error("Error en handleGenerateAndStorePdf:", error);
      toast({ title: "Error al Generar PDF", description: error.message, variant: "destructive" });
      setUploadProgress(prev => { const newState = {...prev}; delete newState[compositeId]; return newState; });
    }
  };

  const handleNotifySingleByEmail = async (item: CalculoReciboItem) => {
    if (!item.deptoInfo.correo) {
      toast({ title: "Sin Correo", description: "Este departamento no tiene un correo electrónico registrado.", variant: "destructive" });
      return;
    }
    const compositeId = `${item.deptoInfo.etapaNombre}-${item.deptoInfo.torreNombre}-${item.deptoInfo.id}`;
    setIsNotifyingSingle(prev => ({ ...prev, [compositeId]: true }));
    
    toast({ title: "Enviando correo...", description: `Notificando a ${item.deptoInfo.nombreCliente}...`, variant: "default" });

    const asunto = `Notificación de Recibo - Condominio ${selectedCondominio?.nombre} - Depto. ${item.deptoInfo.numeroDepto}`;
    const cuerpoHtml = `
        <!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>${asunto}</title><style>body{font-family:sans-serif;color:#333;}.container{max-width:600px;margin:auto;padding:20px;border:1px solid #ddd;border-radius:8px;}.header{background-color:#f2f2f2;padding:10px;text-align:center;border-bottom:1px solid #ddd;}.content{padding:20px;}.footer{font-size:12px;text-align:center;color:#888;margin-top:20px;}</style></head><body><div class="container"><div class="header"><h2>Condominio ${selectedCondominio?.nombre}</h2></div><div class="content"><h3>Hola, ${item.deptoInfo.nombreCliente},</h3><p>Te informamos que tu recibo de mantenimiento para el departamento <strong>${item.deptoInfo.numeroDepto}</strong> ya está disponible.</p><p>El monto total a pagar es de: <strong>S/. ${item.montoTotalReciboSoles.toFixed(2)}</strong></p><p>La fecha de vencimiento es el: <strong>${calculatedReceiptDates?.currentMonthDueDate || 'N/A'}</strong></p><p>Puedes ver el detalle y realizar el pago desde el portal del condominio.</p><br><p>Atentamente,</p><p>La Administración</p></div><div class="footer">Este es un correo generado automáticamente. Por favor, no respondas a este mensaje.</div></div></body></html>`;

    try {
      const response = await fetch('/api/send-aws-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailDestino: item.deptoInfo.correo, asunto, cuerpoHtml }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Respuesta de API no exitosa');
      }
      toast({ title: "Correo Enviado", description: `Notificación enviada a ${item.deptoInfo.correo} con éxito.`, variant: "default" });
    } catch (error: any) {
      console.error(`Fallo al enviar a ${item.deptoInfo.correo}: ${error.message}`);
      toast({ title: "Error de Envío", description: `No se pudo enviar el correo a ${item.deptoInfo.correo}.`, variant: "destructive" });
    } finally {
      setIsNotifyingSingle(prev => {
        const newState = { ...prev };
        delete newState[compositeId];
        return newState;
      });
    }
  };


  const handleNotifyAllByEmail = async () => {
    if (!cierreMesData || cierreMesData.length === 0) {
      toast({ title: "Sin Datos", description: "No hay recibos para notificar.", variant: "default" });
      return;
    }

    const totalEmailsToSend = cierreMesData.filter(item => !!item.deptoInfo.correo).length;
    if (totalEmailsToSend === 0) {
      toast({ title: "Sin Correos", description: "Ningún departamento en la lista tiene un correo electrónico registrado.", variant: "default" });
      return;
    }

    setIsNotifyingAll(true);
    setNotificationProgress(0);
    toast({ title: "Iniciando envío masivo...", description: `Se notificarán ${totalEmailsToSend} recibos.`, variant: "default" });

    let successCount = 0;
    let failureCount = 0;
    let progressCounter = 0;

    for (const item of cierreMesData) {
      if (!item.deptoInfo.correo) continue;

      const asunto = `Notificación de Recibo - Condominio ${selectedCondominio?.nombre} - Depto. ${item.deptoInfo.numeroDepto}`;
      const cuerpoHtml = `
        <!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>${asunto}</title><style>body{font-family:sans-serif;color:#333;}.container{max-width:600px;margin:auto;padding:20px;border:1px solid #ddd;border-radius:8px;}.header{background-color:#f2f2f2;padding:10px;text-align:center;border-bottom:1px solid #ddd;}.content{padding:20px;}.footer{font-size:12px;text-align:center;color:#888;margin-top:20px;}</style></head><body><div class="container"><div class="header"><h2>Condominio ${selectedCondominio?.nombre}</h2></div><div class="content"><h3>Hola, ${item.deptoInfo.nombreCliente},</h3><p>Te informamos que tu recibo de mantenimiento para el departamento <strong>${item.deptoInfo.numeroDepto}</strong> ya está disponible.</p><p>El monto total a pagar es de: <strong>S/. ${item.montoTotalReciboSoles.toFixed(2)}</strong></p><p>La fecha de vencimiento es el: <strong>${calculatedReceiptDates?.currentMonthDueDate || 'N/A'}</strong></p><p>Puedes ver el detalle y realizar el pago desde el portal del condominio.</p><br><p>Atentamente,</p><p>La Administración</p></div><div class="footer">Este es un correo generado automáticamente. Por favor, no respondas a este mensaje.</div></div></body></html>`;

      try {
        const response = await fetch('/api/send-aws-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ emailDestino: item.deptoInfo.correo, asunto, cuerpoHtml }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || 'Respuesta de API no exitosa');
        }
        successCount++;
      } catch (error: any) {
        console.error(`Fallo al enviar a ${item.deptoInfo.correo}: ${error.message}`);
        failureCount++;
      }
      progressCounter++;
      setNotificationProgress(progressCounter);
    }
    
    toast({
      title: "Envío de Correos Completado",
      description: `Enviados: ${successCount}. Fallidos: ${failureCount}.`,
      variant: failureCount > 0 ? "destructive" : "default",
      duration: 7000
    });

    setIsNotifyingAll(false);
  };
  
  const totalEmailsToNotify = useMemo(() => cierreMesData.filter(item => !!item.deptoInfo.correo).length, [cierreMesData]);

  if (isLoadingCtxCondominio) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando información del condominio...</p>
      </div>
    );
  }


  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor', 'administrador']}>
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-2xl shadow-md">
          <div className="flex items-center gap-3"><Printer className="h-7 w-7 text-primary" /><h1 className="text-2xl font-bold text-foreground">Emisión de Recibos Generales (Cierre de Mes)</h1></div>
        </div>
        {!selectedCondominio ? (
          <Card className="max-w-3xl mx-auto w-full shadow-lg rounded-2xl"><CardContent className="pt-6"><div className="flex flex-col items-center text-center gap-4 py-8"><AlertTriangle className="h-12 w-12 text-amber-500" /><p className="text-lg font-semibold">No has seleccionado un condominio</p><p className="text-muted-foreground text-justify px-4 sm:px-8">Para ver la información de esta sección, primero debes seleccionar un condominio activo.{role === 'gerente' && " Puedes crear uno nuevo si aún no existe."}</p>{role === 'gerente' && (<Link href="/condominio" passHref><Button variant="outline"><Building className="mr-2 h-4 w-4" /> Ir a Gestión de Condominios</Button></Link>)}</div></CardContent></Card>
        ) : (
          <>
            <Card className="shadow-lg rounded-2xl">
              <CardHeader><CardTitle className="flex items-center gap-2"><TrendingUp className="h-6 w-6 text-primary"/>Resumen del Cierre Mensual - {selectedCondominio.nombre}</CardTitle><CardDescription>Un vistazo general de los montos calculados para la facturación de este mes.</CardDescription></CardHeader>
              <CardContent className="grid md:grid-cols-2 gap-4 text-sm">
                  <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg border"><Users className="h-7 w-7 text-primary"/><div><p className="text-muted-foreground">N° de Recibos a Emitir:</p><p className="font-semibold text-lg">{isLoadingCierre ? <Loader2 className="h-5 w-5 animate-spin"/> : resumenGeneral.numeroRecibos}</p></div></div>
                  <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg border"><FilePieChart className="h-7 w-7 text-primary"/><div><p className="text-muted-foreground">Monto Total a Facturar (Estimado):</p><p className="font-semibold text-lg">S/. {isLoadingCierre ? <Loader2 className="h-5 w-5 animate-spin"/> : resumenGeneral.totalFacturado}</p></div></div>
              </CardContent>
            </Card>
            <Card className="shadow-lg rounded-2xl">
              <CardHeader><CardTitle>Tabla de Cierre de Mes</CardTitle><CardDescription>Detalle de los montos calculados para cada departamento. El estado de emisión se actualizará al procesar.</CardDescription></CardHeader>
              <CardContent>
                {isLoadingCierre ? (
                  <div className="flex justify-center items-center py-10"><Loader2 className="h-10 w-10 animate-spin text-primary" /><p className="ml-4 text-muted-foreground">Calculando datos para el cierre de mes...</p></div>
                ) : cierreMesData.length === 0 ? (
                   <p className="text-muted-foreground text-center py-6">No hay departamentos o datos para procesar el cierre de mes.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="min-w-[250px]">Propietario / Depto.</TableHead>
                          <TableHead className="text-right">Total Otros Conceptos (S/.)</TableHead>
                          <TableHead className="text-right font-semibold">Total Recibo (S/.)</TableHead>
                          <TableHead className="text-center">Estado Emisión</TableHead>
                          <TableHead className="text-center">Acciones</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {cierreMesData.map((item) => {
                          const compositeId = `${item.deptoInfo.etapaNombre}-${item.deptoInfo.torreNombre}-${item.deptoInfo.id}`;
                          return (
                            <TableRow key={compositeId}>
                              <TableCell>
                                <div className="font-medium">{item.deptoInfo.nombreCliente}</div>
                                <div className="text-xs text-muted-foreground">{item.deptoInfo.numeroDepto}</div>
                              </TableCell>
                              <TableCell className="text-right">{item.totalOtrosConceptosSoles.toFixed(2)}</TableCell>
                              <TableCell className="text-right font-semibold text-primary">{item.montoTotalReciboSoles.toFixed(2)}</TableCell>
                              <TableCell className="text-center"><span className={`px-2 py-0.5 text-xs rounded-full ${item.estadoEmision === 'Pendiente' ? 'bg-amber-100 text-amber-700' : item.estadoEmision === 'Emitido' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{item.estadoEmision}</span></TableCell>
                              <TableCell className="text-center">
                                <div className="flex items-center justify-center gap-2">
                                  <Link href={`/recibo-usuario?deptoId=${encodeURIComponent(item.deptoInfo.id)}`} passHref>
                                    <Button variant="outline" size="icon" className="h-8 w-8" title="Ver detalle del recibo"><Eye className="h-4 w-4" /></Button>
                                  </Link>
                                  {typeof uploadProgress[compositeId] === 'number' ? (
                                      <div className="flex flex-col items-center gap-1 w-20">
                                          <Progress value={uploadProgress[compositeId]} className="w-full h-2" />
                                          <span className="text-xs text-muted-foreground">{Math.round(uploadProgress[compositeId])}%</span>
                                      </div>
                                  ) : (
                                      <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleGenerateAndStorePdf(item)} disabled={Object.values(uploadProgress).some(p => typeof p === 'number')} title="Generar jspdf">
                                        <FileDown className="h-4 w-4" />
                                      </Button>
                                  )}
                                   <Button
                                      variant="outline"
                                      size="icon"
                                      className="h-8 w-8"
                                      onClick={() => handleNotifySingleByEmail(item)}
                                      disabled={!item.deptoInfo.correo || !!isNotifyingSingle[compositeId] || isNotifyingAll}
                                      title={item.deptoInfo.correo ? `Notificar a ${item.deptoInfo.correo}` : "Correo no disponible"}
                                  >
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
                <Button className="w-full sm:w-auto" disabled={isLoadingCierre || cierreMesData.length === 0} onClick={() => toast({title: "Funcionalidad en Desarrollo", description: "La emisión masiva de recibos se implementará pronto."})}>
                    <Send className="mr-2 h-4 w-4"/>Generar y Enviar Todos los Recibos
                </Button>
                <Button variant="outline" className="w-full sm:w-auto" disabled={isLoadingCierre || cierreMesData.length === 0 || isNotifyingAll} onClick={handleNotifyAllByEmail}>
                    {isNotifyingAll ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Mail className="mr-2 h-4 w-4"/>}
                    {isNotifyingAll ? `Enviando... (${notificationProgress}/${totalEmailsToNotify})` : "Notificar con correo a propietario"}
                </Button>
              </CardFooter>
            </Card>
          </>
        )}
      </div>
      <Dialog open={isPdfDialogOpen} onOpenChange={setIsPdfDialogOpen}>
        <DialogContent className="max-w-3xl h-[90vh]">
          <DialogHeader><DialogTitle>Recibo Generado</DialogTitle></DialogHeader>
          {pdfUrl ? (<iframe src={pdfUrl} className="w-full h-full border-0" title="Recibo PDF" />) : (<div className="flex items-center justify-center h-full"><Loader2 className="h-8 w-8 animate-spin" /><p className="ml-2">Cargando PDF...</p></div>)}
          <DialogFooter><DialogClose asChild><Button type="button" variant="outline" className="mt-4">Cerrar</Button></DialogClose></DialogFooter>
        </DialogContent>
      </Dialog>
    </ProtectedRouteClient>
  );
}

