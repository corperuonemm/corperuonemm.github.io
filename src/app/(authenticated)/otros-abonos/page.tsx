
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Printer, AlertTriangle, Building, Loader2 } from "lucide-react";
import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db, storage } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery, doc, getDoc, Timestamp, orderBy, where, setDoc, updateDoc, writeBatch, type DocumentReference, deleteDoc } from 'firebase/firestore';
import { format, startOfMonth, endOfMonth, setDate, addMonths, isPast, getDate as dfnsGetDate, subMonths, addDays, differenceInDays, startOfDay } from 'date-fns';
import { es } from 'date-fns/locale';
import { ref as storageRefFirebase, uploadBytesResumable, getDownloadURL, deleteObject, listAll } from 'firebase/storage';
import jsPDF from 'jspdf';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';

// Component Imports
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import ResumenCierre from '@/components/otros-abonos/ResumenCierre';
import ProcesoFacturacion from '@/components/otros-abonos/ProcesoFacturacion';
import TablaCierreMes from '@/components/otros-abonos/TablaCierreMes';
import DialogoVerRecibo from '@/components/otros-abonos/DialogoVerRecibo';

// Type Imports
import type { ConceptoHistorialItem as ConceptoGastoData } from '@/app/(authenticated)/facturacion-individual/page';
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import type { EtapaData as FirestoreEtapaData } from '@/app/(authenticated)/condominio/[nombre]/etapas/page";
import type { TorreData as FirestoreTorreData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page";
import { generateReciboPDF, appendReceiptToDocument } from '@/lib/pdfGenerator';
import type { DepartamentoInfoPDF, CondominioInfoPDF, CalculatedReceiptDates, ConsumoData, CargoItem } from '@/app/(authenticated)/recibo-usuario/page';

interface CalculoReciboItem {
  deptoInfo: DepartamentoInfoPDF;
  consumoAguaM3: number;
  costoAguaSoles: number;
  totalOtrosConceptosSoles: number;
  montoTotalReciboSoles: number;
  estadoEmision: 'Pendiente' | 'Generado' | 'Enviado' | 'Error';
  conceptosAplicados: { nombre: string; monto: number }[];
  deudaAnteriorTotal?: number; // Added for Excel report
}

interface BillingConfig {
  fechaEmision?: Timestamp;
  fechaVencimiento?: Timestamp;
  fechaInicioMorosidad?: Timestamp;
  plazoCorteServicio?: number;
  montoMoraDiaria?: number;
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
  const [emissionDateHasPassed, setEmissionDateHasPassed] = useState(false);

  const [billingPeriod, setBillingPeriod] = useState<{
    yearMonth: string;
    displayMonth: string;
    referenceDate: Date;
  } | null>(null);

  const [generalLogoUrl, setGeneralLogoUrl] = useState<string | null>(null);
  const [lugaresDePago, setLugaresDePago] = useState<string[]>([]);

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

  const fetchLugaresDePago = useCallback(async () => {
    if (!selectedCondominio?.id) {
        setLugaresDePago([]);
        return;
    }
    try {
      const configDocRef = doc(db, `condominios/${selectedCondominio.id}/configuracion/reciboSettings`);
      const docSnap = await getDoc(configDocRef);
      if (docSnap.exists() && Array.isArray(docSnap.data().lugaresDePago)) {
        setLugaresDePago(docSnap.data().lugaresDePago);
      } else {
        setLugaresDePago([]);
      }
    } catch (error) {
      console.warn("Could not fetch lugar de pago setting:", error);
      setLugaresDePago([]); 
    }
  }, [selectedCondominio?.id]);

  useEffect(() => {
    if (selectedCondominio) {
        fetchLugaresDePago();
    }
  }, [selectedCondominio, fetchLugaresDePago]);


  useEffect(() => {
    const fetchConfigAndSetPeriod = async () => {
      if (!selectedCondominio?.id) {
          setBillingPeriod(null);
          setBillingConfig(null);
          setEmissionDateHasPassed(false);
          return;
      }
      try {
        const configDocRef = doc(db, `condominios/${selectedCondominio.id}/configuracion/facturacion`);
        const configSnap = await getDoc(configDocRef);
        
        if (configSnap.exists()) {
            const configData = configSnap.data() as BillingConfig;
            setBillingConfig(configData);
            
            if (configData.fechaEmision) {
                const today = startOfDay(new Date());
                let refDate = configData.fechaEmision.toDate();
                
                // If today is before the emission day of the current month,
                // it means we are still in the cycle of the *previous* month.
                if (today < refDate) {
                  refDate = subMonths(refDate, 1);
                }

                const formattedDisplayMonth = format(refDate, "MMMM yyyy", { locale: es });
                setBillingPeriod({
                    yearMonth: format(refDate, 'yyyy-MM'),
                    displayMonth: formattedDisplayMonth.charAt(0).toUpperCase() + formattedDisplayMonth.slice(1),
                    referenceDate: refDate,
                });
                setEmissionDateHasPassed(today >= configData.fechaEmision.toDate());
            } else {
                 setBillingPeriod(null);
                 setEmissionDateHasPassed(false);
                 toast({ title: "Configuración Incompleta", description: "No se ha definido una fecha de emisión en la configuración de facturación.", variant: "destructive" });
            }
        } else {
          setBillingConfig(null);
          setBillingPeriod(null);
          setEmissionDateHasPassed(false);
          toast({ title: "Sin Configuración", description: "No se encontraron configuraciones de facturación para este condominio.", variant: "destructive" });
        }
      } catch (error) {
        console.error("Error fetching config for period:", error);
        setBillingPeriod(null);
        setBillingConfig(null);
        setEmissionDateHasPassed(false);
      }
    };

    if (selectedCondominio) {
      fetchConfigAndSetPeriod();
    }
  }, [selectedCondominio, toast]);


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

  const calculatedReceiptDates = useMemo<CalculatedReceiptDates | null>(() => {
    if (!billingConfig?.fechaEmision || !billingConfig.fechaVencimiento || !billingPeriod) return null;
    
    const emissionDate = billingConfig.fechaEmision.toDate();
    const dueDate = billingConfig.fechaVencimiento.toDate();
    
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
      
      const qConceptos = firestoreQuery(conceptosCollRef, 
        orderBy("fechaCreacion", "desc")
      );
      const conceptosSnap = await getDocs(qConceptos);
      const conceptosDelPeriodo: ConceptoGastoData[] = conceptosSnap.docs
        .map(d => ({ id: d.id, ...d.data() } as ConceptoGastoData))
        .filter(c => {
            if (c.frecuencia === 'renovar_mensual') return true;
            if (c.frecuencia === 'fraccionado' && (c.mesesRestantesFraccionamiento ?? 0) > 0) return true;
            const creacion = (c.fechaCreacion as Timestamp)?.toDate();
            if (creacion && c.frecuencia === 'eliminar_al_facturar') {
                return creacion >= startOfBillingMonth && creacion <= endOfMonth(billingPeriod.referenceDate);
            }
            return false;
        });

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
            allDeptsData.push({
              id: deptoDocSnap.id, etapaId: etapaDoc.id, torreId: torreDoc.id,
              nombreCliente: data.propietarioNombre, numeroDepto: data.numero,
              unidades: (data.unidadesAdicionales || []).map(u => ({ tipo: u.tipo, numero: u.numero, area: u.metrosCuadrados })),
              etapaNombre: etapaData.nombre || 'N/A', torreNombre: torreDoc.data().nombre || 'N/A',
              correo: data.correo, celular: data.celular,
              url_foto_lectura_actual: data.url_foto_lectura_actual || null, url_foto_lectura_anterior: data.url_foto_lectura_anterior || null,
              participacion: data.participacion?.toString(),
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
      
      const calculosRecibosPromises: Promise<CalculoReciboItem>[] = allDeptsData.map(async (depto) => {
        const conceptosAplicadosAlDepto: { nombre: string; monto: number }[] = [];
        const consumoAguaM3 = (typeof depto.lectura_actual_contometro === 'number' && typeof depto.lectura_anterior_contometro === 'number') ? Math.max(0, depto.lectura_actual_contometro - depto.lectura_anterior_contometro) : 0;
        const costoAguaSoles = precioM3 !== null ? consumoAguaM3 * precioM3 : 0;
        
        if (costoAguaSoles > 0 && precioM3 !== null) {
          conceptosAplicadosAlDepto.push({
            nombre: `Consumo de agua (${consumoAguaM3.toFixed(3)} m³ @ S/. ${precioM3.toFixed(3)}/m³)`,
            monto: costoAguaSoles,
          });
        }
        
        conceptosDelPeriodo.forEach(concepto => {
          let aplica = false;
          if (concepto.aplicableA === 'condominio') aplica = true;
          else if (concepto.aplicableA === 'etapa' && concepto.etapasSeleccionadasIds?.includes(depto.etapaId || '')) aplica = true;
          else if (concepto.aplicableA === 'torre' && concepto.etapaUnicaFiltroTorresId === depto.etapaId && concepto.torresSeleccionadasIds?.includes(depto.torreId || '')) aplica = true;
          
          if (aplica) {
            let montoConceptoParaDepto = 0;
            if (concepto.frecuencia === 'fraccionado' && typeof concepto.montoPorDepartamentoFraccionado === 'number') {
                montoConceptoParaDepto = concepto.montoPorDepartamentoFraccionado;
            } else if (concepto.tipoCalculoMonto === 'porcentaje' && depto.participacion && concepto.montoGasto) {
              const participacionNum = parseFloat(depto.participacion);
              if (!isNaN(participacionNum)) montoConceptoParaDepto = (participacionNum / 100) * concepto.montoGasto;
            } else if (concepto.tipoCalculoMonto === 'division' && typeof concepto.montoPorDepartamentoCalculado === 'number') {
              montoConceptoParaDepto = concepto.montoPorDepartamentoCalculado;
            }
            
            let nombreConceptoDisplay = concepto.conceptoGeneral;
            if (concepto.tipoConcepto === 'suministro_energia' && concepto.numeroSuministro) {
                nombreConceptoDisplay += ` (Suministro: ${concepto.numeroSuministro})`;
            }

            conceptosAplicadosAlDepto.push({ nombre: nombreConceptoDisplay, monto: montoConceptoParaDepto });
          }
        });
        
        const conceptosParaDisplay = [...conceptosAplicadosAlDepto];
        let deudaAnteriorTotal = 0;

        if (depto.etapaId && depto.torreId && depto.id) {
          const historicalReceiptsRef = collection(db, `condominios/${selectedCondominio.id}/etapas/${depto.etapaId}/torres/${depto.torreId}/departamentos/${depto.id}/recibos_historicos`);
          
          const qHistoricos = firestoreQuery(historicalReceiptsRef, where('estado', 'in', ['Vencido', 'Pendiente']));
          const snapshotHistoricos = await getDocs(qHistoricos);
                    
          snapshotHistoricos.forEach(docSnap => {
              const reciboData = docSnap.data();
              const periodoHistoricoLower = (reciboData.periodo || "").toLowerCase();
              const billingPeriodLower = (billingPeriod.displayMonth || "").toLowerCase();

              if (reciboData.tipo === 'REF' && reciboData.estado === 'Pendiente' && periodoHistoricoLower === billingPeriodLower) {
                conceptosParaDisplay.push({ nombre: reciboData.nombreConcepto || `Refinanciado (${reciboData.periodo})`, monto: Number(reciboData.montoTotal) || 0 });
              } else if (reciboData.estado === 'Vencido') {
                 deudaAnteriorTotal += (Number(reciboData.montoTotal) || 0) + (Number(reciboData.morasAcumuladas) || 0);
              }
          });

          if (deudaAnteriorTotal > 0) {
            conceptosParaDisplay.push({ nombre: 'Deuda Anterior', monto: deudaAnteriorTotal });
          }
        }
        
        const montoTotalReciboSoles = conceptosParaDisplay.reduce((sum, cargo) => sum + cargo.monto, 0);
        const compositeId = `${depto.etapaId}-${depto.torreId}-${depto.id}`;
        const reciboGuardado = recibosGuardadosData[compositeId];
        const estadoEmision = reciboGuardado ? reciboGuardado.estadoNotificacion : 'Pendiente';

        return { 
          deptoInfo: depto, 
          consumoAguaM3, 
          costoAguaSoles: conceptosParaDisplay.find(c => c.nombre.startsWith('Consumo de agua'))?.monto || 0, 
          totalOtrosConceptosSoles: conceptosParaDisplay.reduce((sum, c) => c.nombre.startsWith('Consumo de agua') ? sum : sum + c.monto, 0),
          montoTotalReciboSoles,
          estadoEmision, 
          conceptosAplicados: conceptosParaDisplay,
          deudaAnteriorTotal
        };
      });
      
      const calculosRecibos = await Promise.all(calculosRecibosPromises);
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
  }, [fetchDatosParaCierre, selectedCondominio, isLoadingCtxCondominio, billingPeriod]);


  const handleGenerateAndUploadPdf = async (item: CalculoReciboItem): Promise<{success: boolean, filePath?: string}> => {
    const { deptoInfo, consumoAguaM3 } = item;
    
    if (!selectedCondominio || !selectedCondominio.id || !deptoInfo || !calculatedReceiptDates || !deptoInfo.etapaId || !deptoInfo.torreId || !deptoInfo.id || !billingPeriod) {
        toast({ title: "Error de Datos", description: "Faltan IDs o período de facturación para generar la ruta.", variant: "destructive"});
        return {success: false};
    }
    const compositeId = `${deptoInfo.etapaId}-${deptoInfo.torreId}-${deptoInfo.id}`;

    const montoTotalConDeuda = item.conceptosAplicados.reduce((sum, cargo) => sum + cargo.monto, 0);

    try {
      const pdfData = {
          condominio: { ...selectedCondominio, logoReciboUrl: generalLogoUrl },
          departamento: deptoInfo,
          receiptDates: calculatedReceiptDates,
          consumo: {
              anterior: `${deptoInfo.lectura_anterior_contometro?.toFixed(3) || 'N/A'} m³`,
              actual: `${deptoInfo.lectura_actual_contometro?.toFixed(3) || 'N/A'} m³`,
              total: `${consumoAguaM3.toFixed(3)} m³`,
              totalNumerico: consumoAguaM3,
          },
          cargos: item.conceptosAplicados.map(c => ({ concepto: c.nombre, monto: c.monto.toFixed(2) })),
          totalAPagar: montoTotalConDeuda.toFixed(2),
          precioAguaM3: precioAguaMesActual,
          isHistorical: false, 
          lugaresDePago: lugaresDePago,
      };

      const pdfDoc = await generateReciboPDF(pdfData);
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
        montoTotal: item.montoTotalReciboSoles,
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
    if (!selectedCondominio?.id || !billingPeriod) {
        toast({ title: "Error", description: "Condominio o período no seleccionado.", variant: "destructive" });
        return;
    }

    toast({ title: "Iniciando proceso...", description: "Limpiando recibos antiguos (de más de 2 meses)..." });
    try {
        const twoMonthsAgo = startOfMonth(subMonths(new Date(), 2));
        const cutoffYearMonth = format(twoMonthsAgo, 'yyyy-MM');
        const recibosCollectionRef = collection(db, `condominios/${selectedCondominio.id}/recibos`);
        const q = firestoreQuery(recibosCollectionRef);
        const oldRecibosDocs = await getDocs(q);
        for (const docSnap of oldRecibosDocs.docs) {
            if (docSnap.id < cutoffYearMonth) {
                const deptoSubcollectionRef = collection(db, docSnap.ref.path, "departamentos");
                const deptoSnapshot = await getDocs(deptoSubcollectionRef);
                const deleteBatch = writeBatch(db);
                deptoSnapshot.forEach(docToDelete => deleteBatch.delete(docToDelete.ref));
                await deleteBatch.commit();
                await deleteDoc(docSnap.ref);
                const storageFolderRef = storageRefFirebase(storage, `condominios/${selectedCondominio.id}/Recibos/${docSnap.id}`);
                const res = await listAll(storageFolderRef);
                const deletePromises = res.items.map(itemRef => deleteObject(itemRef));
                await Promise.all(deletePromises);
                toast({ title: "Limpieza", description: `Se eliminaron los recibos antiguos de ${docSnap.id}.` });
            }
        }
    } catch (cleanupError) {
        console.error("Error during old receipts cleanup:", cleanupError);
        toast({ title: "Error de Limpieza", description: "No se pudieron eliminar los recibos antiguos. El proceso continuará.", variant: "destructive" });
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

  const handleDownloadConsolidatedPdf = async () => {
    if (cierreMesData.length === 0) {
        toast({title: "Sin Datos", description: "No hay recibos calculados para consolidar."});
        return;
    }
    if (!selectedCondominio || !billingPeriod) {
        toast({title: "Error", description: "Faltan datos del condominio o período."});
        return;
    }
    toast({title: "Consolidando PDF...", description: "Preparando un archivo con todos los recibos para la descarga."});
    
    setIsGeneratingAll(true); // Re-use loading state
    const masterDoc = new jsPDF({ orientation: 'p', unit: 'pt', format: 'a4' });
    try {
      for (let i = 0; i < cierreMesData.length; i++) {
          const item = cierreMesData[i];
          if (i > 0) {
              masterDoc.addPage();
          }
          
          const montoTotalConDeuda = item.conceptosAplicados.reduce((sum, cargo) => sum + cargo.monto, 0);

          await appendReceiptToDocument(masterDoc, {
              condominio: { ...selectedCondominio, logoReciboUrl: generalLogoUrl },
              departamento: item.deptoInfo,
              receiptDates: calculatedReceiptDates,
              consumo: {
                anterior: `${item.deptoInfo.lectura_anterior_contometro?.toFixed(3) || 'N/A'} m³`,
                actual: `${item.deptoInfo.lectura_actual_contometro?.toFixed(3) || 'N/A'} m³`,
                total: `${item.consumoAguaM3 ?? 0 .toFixed(3)} m³`,
                totalNumerico: item.consumoAguaM3 ?? 0,
              },
              cargos: item.conceptosAplicados.map(c => ({ concepto: c.nombre, monto: (c.monto || 0).toFixed(2) })),
              totalAPagar: montoTotalConDeuda.toFixed(2),
              precioAguaM3: precioAguaMesActual,
              isHistorical: false,
              lugaresDePago,
          });
      }
      
      const consolidatedFileName = `Recibos_Consolidados_${selectedCondominio.nombre.replace(/\s+/g, '_')}_${billingPeriod.yearMonth}.pdf`;
      masterDoc.save(consolidatedFileName);
      toast({title: "Descarga Iniciada", description: `Se está descargando "${consolidatedFileName}".`});
    } catch (error) {
      console.error("Error creating consolidated PDF:", error);
      toast({title: "Error al consolidar PDF", variant: "destructive"});
    } finally {
      setIsGeneratingAll(false);
    }
  };

  const handleDownloadExcelReport = () => {
    if (cierreMesData.length === 0) {
      toast({ title: "Sin Datos", description: "No hay recibos calculados para generar el reporte." });
      return;
    }
    if (!selectedCondominio || !billingPeriod) return;

    const dataForSheet = cierreMesData.map(item => {
      const cargoMesActual = item.montoTotalReciboSoles - (item.deudaAnteriorTotal || 0);
      return {
        'Etapa': item.deptoInfo.etapaNombre || 'N/A',
        'Torre': item.deptoInfo.torreNombre || 'N/A',
        'Departamento': item.deptoInfo.numeroDepto || 'N/A',
        'Propietario': item.deptoInfo.nombreCliente || 'N/A',
        'Deuda Anterior (S/.)': item.deudaAnteriorTotal || 0,
        'Cargo del Mes (S/.)': cargoMesActual,
        'Total a Pagar (S/.)': item.montoTotalReciboSoles,
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(dataForSheet);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, `Reporte ${billingPeriod.yearMonth}`);

    // Adjust column widths
    worksheet['!cols'] = [
      { wch: 20 }, // Etapa
      { wch: 20 }, // Torre
      { wch: 15 }, // Departamento
      { wch: 35 }, // Propietario
      { wch: 20 }, // Deuda Anterior
      { wch: 20 }, // Cargo del Mes
      { wch: 20 }, // Total a Pagar
    ];

    const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const dataBlob = new Blob([excelBuffer], {type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8"});
    saveAs(dataBlob, `Reporte_Facturacion_${selectedCondominio.nombre.replace(/\s+/g, '_')}_${billingPeriod.yearMonth}.xlsx`);
  };


  const handleNotifyAllByEmail = async () => {
    const NOTIFICATION_LIMIT = 250;
    const itemsToNotify = cierreMesData.filter(item => item.estadoEmision === 'Generado' && !!item.deptoInfo.correo);
    
    if (itemsToNotify.length === 0) {
      toast({ title: "Nada que hacer", description: "No hay recibos generados con correos válidos para notificar.", variant: "default" });
      return;
    }
    if (!billingPeriod) {
      toast({ title: "Error", description: "No se pudo determinar el período de facturación.", variant: "destructive" });
      return;
    }

    const itemsForThisBatch = itemsToNotify.slice(0, NOTIFICATION_LIMIT);
    
    setIsNotifyingAll(true); setNotificationProgress(0); setNotificationTotal(itemsForThisBatch.length);
    let successCount = 0; let failCount = 0;

    for (let i = 0; i < itemsForThisBatch.length; i++) {
      const item = itemsForThisBatch[i];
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

        const montoTotalConDeuda = item.conceptosAplicados.reduce((sum, cargo) => sum + cargo.monto, 0);

        const emailBodyData = {
          nombreCondominio: selectedCondominio?.nombre || "Su Condominio",
          nombreCliente: item.deptoInfo.nombreCliente,
          numeroDepto: item.deptoInfo.numeroDepto,
          montoTotal: montoTotalConDeuda,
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
    if (!selectedCondominio?.id || !user?.email || !billingPeriod || !billingConfig) {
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
      
      let emissionDate: Date | null = billingConfig?.fechaEmision?.toDate() || null;
      let dueDate: Date | null = billingConfig?.fechaVencimiento?.toDate() || null;
      let morosidadDate: Date | null = billingConfig?.fechaInicioMorosidad?.toDate() || null;
      let corteDate: Date | null = null;

      if (dueDate && billingConfig?.plazoCorteServicio !== undefined) {
          corteDate = addDays(dueDate, billingConfig.plazoCorteServicio);
      }

      for (const item of cierreMesData) {
        const { deptoInfo, ...receiptDetails } = item;
        if (!deptoInfo.etapaId || !deptoInfo.torreId || !deptoInfo.id) continue;

        nextBatch();
        
        const historicalReceiptRef = doc(db, 
            `condominios/${selectedCondominio.id}/etapas/${deptoInfo.etapaId}/torres/${deptoInfo.torreId}/departamentos/${deptoInfo.id}/recibos_historicos`, billingPeriod.yearMonth
        );
        
        const { url_foto_lectura_actual, url_foto_lectura_anterior, ...deptoInfoToSaveRaw } = deptoInfo;
        const deptoInfoToSave = {
          ...deptoInfoToSaveRaw,
          lectura_actual_contometro: deptoInfo.lectura_actual_contometro ?? null,
          lectura_anterior_contometro: deptoInfo.lectura_anterior_contometro ?? null,
          participacion: deptoInfo.participacion ?? null,
        };

        const dataToSave = {
            condominioIdAplicable: selectedCondominio.id,
            fechaGeneracion: Timestamp.now(),
            cerradoPor: user?.email,
            estado: 'Pendiente',
            periodo: billingPeriod.displayMonth,
            fechaEmision: emissionDate ? Timestamp.fromDate(emissionDate) : Timestamp.now(),
            fechaVencimiento: dueDate ? Timestamp.fromDate(dueDate) : Timestamp.now(),
            fechaInicioMorosidad: morosidadDate ? Timestamp.fromDate(morosidadDate) : null,
            fechaCorte: corteDate ? Timestamp.fromDate(corteDate) : null,
            montoTotal: receiptDetails.montoTotalReciboSoles,
            consumoAguaM3: receiptDetails.consumoAguaM3,
            conceptosAplicados: receiptDetails.conceptosAplicados,
            deptoInfoSnapshot: deptoInfoToSave,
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

      const qEliminar = firestoreQuery(collection(db, conceptosPath), where("frecuencia", "==", "eliminar_al_facturar"));
      const eliminarSnapshot = await getDocs(qEliminar);
      eliminarSnapshot.forEach(docSnap => {
          nextBatch();
          batches[currentBatchIndex].delete(docSnap.ref);
          operationsInCurrentBatch++;
      });
      
      const qFraccionado = firestoreQuery(collection(db, conceptosPath), where("frecuencia", "==", "fraccionado"));
      const fraccionadoSnapshot = await getDocs(qFraccionado);
      fraccionadoSnapshot.forEach(docSnap => {
        nextBatch();
        const concepto = docSnap.data();
        const mesesRestantes = (concepto.mesesRestantesFraccionamiento || 1) - 1;
        if (mesesRestantes <= 0) {
          batches[currentBatchIndex].delete(docSnap.ref);
        } else {
          batches[currentBatchIndex].update(docSnap.ref, { mesesRestantesFraccionamiento: mesesRestantes });
        }
        operationsInCurrentBatch++;
      });
  
      const suministrosPath = `condominios/${selectedCondominio.id}/Agua`;
      const suministrosSnapshot = await getDocs(collection(db, suministrosPath));
      suministrosSnapshot.forEach(docSnap => {
          nextBatch();
          const suministroData = docSnap.data();
          const updatedSuministro = {
              lecturaMedidorGeneralAnterior: suministroData.lecturaMedidorGeneralActual ?? null,
              fechaLecturaMedidorGeneralAnterior: Timestamp.now(),
              lecturaMedidorGeneralActual: null,
              montoTotalReciboAgua: null,
              precioAguaM3Calculado: null,
              consumoMedidorGeneral: null,
              estadoSuministro: 'Pendiente',
              saldoAFavor: null,
              lecturasEtapas: (suministroData.lecturasEtapas || []).map((l: any) => ({ ...l, lecturaAnterior: l.lecturaActual, lecturaActual: null, fechaLecturaAnterior: Timestamp.now() })),
              lecturasAreasComunes: (suministroData.lecturasAreasComunes || []).map((l: any) => ({ ...l, lecturaAnterior: l.lecturaActual, lecturaActual: null, fechaLecturaAnterior: Timestamp.now() })),
              lecturasGaritas: (suministroData.lecturasGaritas || []).map((l: any) => ({ ...l, lecturaAnterior: l.lecturaActual, lecturaActual: null, fechaLecturaAnterior: Timestamp.now() })),
          };
          batches[currentBatchIndex].update(docSnap.ref, updatedSuministro);
          operationsInCurrentBatch++;
      });
      
      const cierreDocRef = doc(db, `condominios/${selectedCondominio.id}/cierres_mes/${billingPeriod.yearMonth}`);
      batches[currentBatchIndex].set(cierreDocRef, { cerrado: true, cerradoEn: Timestamp.now(), cerradoPor: user.email });
      operationsInCurrentBatch++;

      // Advance billing dates for next cycle
      const configDocRef = doc(db, `condominios/${selectedCondominio.id}/configuracion/facturacion`);
      if (billingConfig?.fechaEmision && billingConfig?.fechaVencimiento && billingConfig?.fechaInicioMorosidad) {
        nextBatch();
        const newFechaEmision = addMonths(billingConfig.fechaEmision.toDate(), 1);
        const newFechaVencimiento = addMonths(billingConfig.fechaVencimiento.toDate(), 1);
        const newFechaInicioMorosidad = addMonths(billingConfig.fechaInicioMorosidad.toDate(), 1);
        const updatedConfig = {
          ...billingConfig,
          fechaEmision: Timestamp.fromDate(newFechaEmision),
          fechaVencimiento: Timestamp.fromDate(newFechaVencimiento),
          fechaInicioMorosidad: Timestamp.fromDate(newFechaInicioMorosidad),
          updatedAt: Timestamp.now(),
        };
        batches[currentBatchIndex].set(configDocRef, updatedConfig, { merge: true });
        operationsInCurrentBatch++;
      }
  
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

  const nextCycleStartDate = useMemo(() => {
    if (!billingPeriod) return null;
    const emissionDay = billingConfig?.fechaEmision?.toDate().getDate() || 1;
    const nextMonth = addMonths(billingPeriod.referenceDate, 1);
    const firstDayOfNextCycle = setDate(nextMonth, emissionDay);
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
              isClosingMonth={isClosingMonth}
              displayMonth={billingPeriod?.displayMonth}
              nextCycleStartDate={nextCycleStartDate}
              emissionDateHasPassed={emissionDateHasPassed}
              handleDownloadConsolidatedPdf={handleDownloadConsolidatedPdf}
              handleDownloadExcelReport={handleDownloadExcelReport}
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

```
  <change>
    <file>/src/components/otros-abonos/ProcesoFacturacion.tsx</file>
    <content><![CDATA[
"use client";
import React, { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { FileDown, Mail, Loader2, ShieldAlert, FileText as ExcelIcon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface Resumen {
  recibosPendientes: number;
  emailsParaEnviar: number;
  recibosGenerados: number;
  correosEnviados: number;
  numeroRecibos: number;
  totalFacturado: string;
}

interface ProcesoFacturacionProps {
  resumen: Resumen;
  isMonthClosed: boolean;
  monthClosedAt: string | null;
  isLoading: boolean;
  isGeneratingAll: boolean;
  generationProgress: number;
  generationTotal: number;
  isNotifyingAll: boolean;
  notificationProgress: number;
  notificationTotal: number;
  handleGenerateAllPdfs: () => void;
  handleNotifyAllByEmail: () => void;
  confirmCierreMes: () => void;
  isClosingMonth: boolean;
  displayMonth: string | null | undefined;
  nextCycleStartDate: string | null;
  emissionDateHasPassed: boolean;
  handleDownloadConsolidatedPdf: () => void;
  handleDownloadExcelReport: () => void;
}

const ProcesoFacturacion: React.FC<ProcesoFacturacionProps> = ({
  resumen, isMonthClosed, monthClosedAt, isLoading,
  isGeneratingAll, generationProgress, generationTotal, handleGenerateAllPdfs,
  isNotifyingAll, notificationProgress, notificationTotal, handleNotifyAllByEmail,
  confirmCierreMes,
  isClosingMonth, displayMonth, nextCycleStartDate, emissionDateHasPassed,
  handleDownloadConsolidatedPdf, handleDownloadExcelReport,
}) => {
  const [isCierreDialogOpen, setIsCierreDialogOpen] = useState(false);
  
  const disableCierreButton = useMemo(() => {
    return isMonthClosed || isClosingMonth || isGeneratingAll || isNotifyingAll || resumen.numeroRecibos === 0 || !emissionDateHasPassed;
  }, [isMonthClosed, isClosingMonth, isGeneratingAll, isNotifyingAll, resumen.numeroRecibos, emissionDateHasPassed]);

  const cierreTooltipContent = useMemo(() => {
    if (!emissionDateHasPassed && !isMonthClosed) {
      return "El cierre se habilitará en la fecha de emisión configurada.";
    }
    return null;
  }, [emissionDateHasPassed, isMonthClosed]);


  return (
    <>
      <Card className="shadow-lg rounded-2xl">
        <CardHeader>
          <CardTitle>Proceso de Facturación</CardTitle>
          <CardDescription>Ejecuta los pasos de facturación para todos los departamentos de forma masiva.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 border rounded-lg flex flex-col">
              <h3 className="font-semibold mb-2">Paso 1: Generar PDFs (Opcional)</h3>
              <p className="text-sm text-muted-foreground mb-3 flex-grow">
                Crea todos los archivos PDF para los recibos que están en estado "Pendiente". ({resumen.recibosPendientes} pendientes)
              </p>
              <Button onClick={handleGenerateAllPdfs} disabled={isMonthClosed || isGeneratingAll || isNotifyingAll || isLoading || resumen.recibosPendientes === 0} className="mt-auto">
                {isGeneratingAll ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileDown className="mr-2 h-4 w-4" />}
                {isGeneratingAll ? `Generando... (${generationProgress}/${generationTotal})` : `Generar PDFs Pendientes`}
              </Button>
              {isGeneratingAll && <Progress value={(generationProgress / generationTotal) * 100} className="mt-2" />}
            </div>

            <div className="p-4 border rounded-lg flex flex-col">
              <h3 className="font-semibold mb-2">Paso 2: Notificar por Correo</h3>
              <p className="text-sm text-muted-foreground mb-3 flex-grow">
                Envía un correo a cada residente que tenga un recibo "Generado" y un email registrado. Se enviarán hasta 250 notificaciones por día. ({resumen.emailsParaEnviar} listos para enviar)
              </p>
              <Button onClick={handleNotifyAllByEmail} disabled={isMonthClosed || isGeneratingAll || isNotifyingAll || isLoading || resumen.emailsParaEnviar === 0} className="mt-auto">
                {isNotifyingAll ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                {isNotifyingAll ? `Enviando... (${notificationProgress}/${notificationTotal})` : `Notificar Recibos Generados`}
              </Button>
              {isNotifyingAll && <Progress value={(notificationProgress / notificationTotal) * 100} className="mt-2" />}
            </div>
          </div>
          
           <div className="p-4 border rounded-lg space-y-3">
              <h3 className="font-semibold">Descargas y Reportes</h3>
              <div className="flex flex-col sm:flex-row gap-2">
                <Button onClick={handleDownloadConsolidatedPdf} variant="outline" disabled={isMonthClosed || isGeneratingAll || isLoading || cierreMesData.length === 0}>
                  {isGeneratingAll ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileDown className="mr-2 h-4 w-4" />}
                  Descargar Consolidado PDF
                </Button>
                 <Button onClick={handleDownloadExcelReport} variant="outline" disabled={isMonthClosed || isGeneratingAll || isLoading || cierreMesData.length === 0}>
                  {isGeneratingAll ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <ExcelIcon className="mr-2 h-4 w-4" />}
                  Descargar Reporte Excel
                </Button>
              </div>
           </div>

          <div className="p-4 border-2 border-destructive/50 rounded-lg bg-destructive/5">
            <h3 className="font-semibold text-destructive flex items-center gap-2">
              <ShieldAlert className="h-5 w-5" />
              Paso Final: Confirmar Cierre del Mes (Acción Irreversible)
            </h3>
            {isMonthClosed ? (
               <div className="mt-2 text-center p-3 bg-green-100 dark:bg-green-900/40 rounded-md border border-green-500">
                <p className="font-semibold text-green-800 dark:text-green-300 capitalize">
                  El mes de {displayMonth} ya ha sido cerrado.
                </p>
                <p className="text-xs text-green-700 dark:text-green-400">
                  El proceso se habilitará de nuevo el <span className="font-bold">{nextCycleStartDate || 'siguiente ciclo'}</span>.
                </p>
                {monthClosedAt && (
                  <p className="text-xs text-green-700 dark:text-green-400 mt-1">
                    Cierre realizado el: {monthClosedAt}
                  </p>
                )}
              </div>
            ) : (
              <>
                <p className="text-xs text-muted-foreground mt-2">
                  Al cerrar el mes, se finalizarán los registros actuales y se preparará el sistema para el siguiente ciclo. Esta acción no se puede deshacer.
                </p>
                <div className="mt-4 p-3 bg-background/50 rounded-md border space-y-2">
                  <p className="text-sm">Fecha de Cierre: <span className="font-semibold capitalize">{displayMonth}</span></p>
                  <Separator />
                  <h4 className="font-medium text-sm pt-1">Resumen de Acciones:</h4>
                  <ul className="list-disc list-inside text-xs text-muted-foreground space-y-1 pl-2">
                    <li>Recibos Generados (PDF): <span className="font-semibold text-foreground">{resumen.recibosGenerados + resumen.correosEnviados} / {resumen.numeroRecibos}</span></li>
                    <li>Correos Enviados: <span className="font-semibold text-foreground">{resumen.correosEnviados}</span></li>
                    <li>Monto Total Facturado: <span className="font-semibold text-foreground">S/. {resumen.totalFacturado}</span></li>
                    <li>Cobros Especiales Aplicados: <span className="font-semibold text-foreground">N/A en esta versión</span></li>
                  </ul>
                </div>
                 <TooltipProvider>
                  <Tooltip delayDuration={0}>
                    <TooltipTrigger asChild>
                      <div className="mt-4">
                        <Button className="w-full" variant="destructive" onClick={() => setIsCierreDialogOpen(true)} disabled={disableCierreButton}>
                          {isClosingMonth ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                          {isClosingMonth ? "Cerrando Mes..." : "Cerrar Mes y Preparar el Siguiente"}
                        </Button>
                      </div>
                    </TooltipTrigger>
                    {cierreTooltipContent && (
                      <TooltipContent>
                        <p>{cierreTooltipContent}</p>
                      </TooltipContent>
                    )}
                  </Tooltip>
                </TooltipProvider>
              </>
            )}
          </div>
        </CardContent>
      </Card>
      
      <AlertDialog open={isCierreDialogOpen} onOpenChange={setIsCierreDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-destructive" />
              ¿Confirmar Cierre de Mes?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción es <strong>IRREVERSIBLE</strong>. Se archivarán los datos actuales, se rotarán las lecturas de agua y se limpiarán los conceptos temporales para preparar el siguiente ciclo de facturación. ¿Estás seguro de que deseas continuar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isClosingMonth}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmCierreMes} disabled={isClosingMonth}>
              {isClosingMonth && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Sí, Cerrar Mes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default ProcesoFacturacion;

