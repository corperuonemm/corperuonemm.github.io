"use client";
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Printer, AlertTriangle, Building, Loader2, Link as LinkIcon } from "lucide-react";
import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db, storage } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery, doc, getDoc, Timestamp, orderBy, where, setDoc, updateDoc, writeBatch, type DocumentReference, deleteDoc, collectionGroup } from 'firebase/firestore';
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
import DialogoDescargaPdf from '@/components/otros-abonos/DialogoDescargaPdf';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';


// Type Imports
import type { ConceptoHistorialItem as ConceptoGastoData, SuministroAguaDataFirestore } from '@/app/(authenticated)/facturacion-individual/page';
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import type { EtapaData as FirestoreEtapaData } from '@/app/(authenticated)/condominio/[nombre]/etapas/page';
import type { TorreData as FirestoreTorreData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page";
import { generateReciboPDF, appendReceiptToDocument } from '@/lib/pdfGenerator';
import type { DepartamentoInfoPDF, CondominioInfoPDF, CalculatedReceiptDates, ConsumoData, CargoItem } from '@/app/(authenticated)/recibo-usuario/page';

export interface CalculoReciboItem {
  deptoInfo: DepartamentoInfoPDF;
  consumoAguaM3: number;
  precioAguaM3Aplicado: number | null;
  conceptosAplicados: { nombre: string; monto: number }[]; 
  subtotalMesSoles: number;
  deudaAnteriorTotal: number;
  saldoAFavorTotal: number;
  montoTotalReciboSoles: number;
  estadoEmision: 'Pendiente' | 'Generado' | 'Enviado' | 'Error';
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

  const [isDownloadDialogOpen, setIsDownloadDialogOpen] = useState(false);

  // New state for overdue "Pendiente" receipts check
  const [hasOverduePendingReceipts, setHasOverduePendingReceipts] = useState(false);
  const [isLoadingOverdueCheck, setIsLoadingOverdueCheck] = useState(true);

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
      setHasOverduePendingReceipts(false); 
      return;
    }
    
    const checkCierreYPendientes = async () => {
      setIsLoadingOverdueCheck(true);
      const cierreDocRef = doc(db, `condominios/${selectedCondominio.id}/cierres_mes/${billingPeriod.yearMonth}`);
      
      try {
        const cierreDocSnap = await getDoc(cierreDocRef);
        const data = cierreDocSnap.data();
        if (cierreDocSnap.exists() && data?.cerrado === true) {
          setIsMonthClosed(true);
          setHasOverduePendingReceipts(false); 
          if (data.cerradoEn instanceof Timestamp) {
            setMonthClosedAt(format(data.cerradoEn.toDate(), 'PPP p', { locale: es }));
          }
        } else {
          setIsMonthClosed(false);
          setMonthClosedAt(null);
          // If month is not closed, check for overdue pending receipts
          const recibosQuery = firestoreQuery(
            collectionGroup(db, 'recibos_historicos'),
            where('condominioIdAplicable', '==', selectedCondominio.id),
            where('estado', '==', 'Pendiente'),
            where('fechaVencimiento', '<', Timestamp.fromDate(new Date()))
          );
          const pendientesVencidosSnapshot = await getDocs(recibosQuery);
          setHasOverduePendingReceipts(!pendientesVencidosSnapshot.empty);
        }
      } catch (error) {
        console.error("Error checking for month closure or pending receipts:", error);
        setIsMonthClosed(false);
        setMonthClosedAt(null);
        setHasOverduePendingReceipts(false);
      } finally {
        setIsLoadingOverdueCheck(false);
      }
    };
    checkCierreYPendientes();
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
      setCierreMesData([]);
      return;
    }
    setIsLoadingCierre(true);

    try {
      const [
        etapasTorresData,
        suministrosDataMap,
        conceptosDelPeriodo,
        recibosGuardadosData,
        allDeptsData,
        historicalDebts,
        historicalFavors
      ] = await Promise.all([
        (async () => {
            const data: { etapas: Map<string, FirestoreEtapaData>, torres: Map<string, FirestoreTorreData> } = { etapas: new Map(), torres: new Map() };
            const etapasSnap = await getDocs(collection(db, `condominios/${selectedCondominio.id}/etapas`));
            for (const etapaDoc of etapasSnap.docs) {
                data.etapas.set(etapaDoc.id, etapaDoc.data() as FirestoreEtapaData);
                const torresSnap = await getDocs(collection(db, etapaDoc.ref.path, 'torres'));
                torresSnap.forEach(torreDoc => data.torres.set(torreDoc.id, torreDoc.data() as FirestoreTorreData));
            }
            return data;
        })(),
        (async () => {
          const suministrosQuery = firestoreQuery(collection(db, `condominios/${selectedCondominio.id}/Agua`), where('estadoSuministro', '==', 'Activo'));
          const snapshot = await getDocs(suministrosQuery);
          const map = new Map<string, SuministroAguaDataFirestore>();
          snapshot.forEach(doc => map.set(doc.id, doc.data() as SuministroAguaDataFirestore));
          return map;
        })(),
        (async () => {
          const conceptosCollRef = collection(db, `condominios/${selectedCondominio.id}/conceptos_gasto`);
          const refDate = billingPeriod.referenceDate;
          const startOfBillingMonth = startOfMonth(refDate);
          const qConceptos = firestoreQuery(conceptosCollRef, orderBy("fechaCreacion", "desc"));
          const snapshot = await getDocs(qConceptos);
          return snapshot.docs.map(d => ({ id: d.id, ...d.data() } as ConceptoGastoData)).filter(c => {
            if (c.frecuencia === 'renovar_mensual') return true;
            if (c.frecuencia === 'fraccionado' && (c.mesesRestantesFraccionamiento ?? 0) > 0) return true;
            const creacion = (c.fechaCreacion as Timestamp)?.toDate();
            return creacion && c.frecuencia === 'eliminar_al_facturar' && creacion >= startOfBillingMonth && creacion <= endOfMonth(refDate);
          });
        })(),
        (async () => {
          const recibosPath = `condominios/${selectedCondominio.id}/recibos/${billingPeriod.yearMonth}/departamentos`;
          const snapshot = await getDocs(collection(db, recibosPath));
          const data: Record<string, { pdfStoragePath?: string; estadoNotificacion: 'Generado' | 'Enviado' }> = {};
          snapshot.forEach(doc => data[doc.id] = doc.data() as any);
          return data;
        })(),
        (async () => {
          // Use hierarchical fetch for departments to ensure consistency
          const depts: (FirestoreDepartamentoData & {id: string})[] = [];
          const stagesSnap = await getDocs(collection(db, `condominios/${selectedCondominio.id}/etapas`));
          for (const sDoc of stagesSnap.docs) {
              const towersSnap = await getDocs(collection(sDoc.ref, "torres"));
              for (const tDoc of towersSnap.docs) {
                  const deptsSnap = await getDocs(collection(tDoc.ref, "departamentos"));
                  deptsSnap.forEach(dDoc => depts.push({ ...dDoc.data() as FirestoreDepartamentoData, id: dDoc.id }));
              }
          }
          return depts;
        })(),
        (async () => {
            const historicalReceiptsRef = collectionGroup(db, `recibos_historicos`);
            const q = firestoreQuery(historicalReceiptsRef, where('condominioIdAplicable', '==', selectedCondominio.id), where('estado', '==', 'Vencido'));
            return await getDocs(q);
        })(),
        (async () => {
            const historicalFavorsRef = collectionGroup(db, `recibos_historicos`);
            const q = firestoreQuery(historicalFavorsRef, where('condominioIdAplicable', '==', selectedCondominio.id), where('estado', '==', 'aFavor'));
            return await getDocs(q);
        })()
      ]);

      const debtsMap = new Map<string, number>();
      historicalDebts.forEach(doc => {
          const data = doc.data();
          const deptoInfo = data.deptoInfoSnapshot;
          if (deptoInfo?.id && deptoInfo?.etapaId && deptoInfo?.torreId) {
              const compositeId = `${deptoInfo.etapaId}-${deptoInfo.torreId}-${deptoInfo.id}`;
              const currentDebt = debtsMap.get(compositeId) || 0;
              debtsMap.set(compositeId, currentDebt + (Number(data.montoTotal) || 0) + (Number(data.morasAcumuladas) || 0));
          }
      });
      const favorsMap = new Map<string, number>();
      historicalFavors.forEach(doc => {
          const data = doc.data();
          const deptoInfo = data.deptoInfoSnapshot;
           if (deptoInfo?.id && deptoInfo?.etapaId && deptoInfo?.torreId) {
              const compositeId = `${deptoInfo.etapaId}-${deptoInfo.torreId}-${deptoInfo.id}`;
              const currentFavor = favorsMap.get(compositeId) || 0;
              favorsMap.set(compositeId, currentFavor + (Number(data.montoTotal) || 0));
           }
      });

      const calculosRecibos = allDeptsData.map(depto => {
        const etapaData = depto.etapaId ? etapasTorresData.etapas.get(depto.etapaId) : undefined;
        const torreData = depto.torreId ? etapasTorresData.torres.get(depto.torreId) : undefined;
        
        const deptoInfo: DepartamentoInfoPDF = {
            id: depto.id, etapaId: depto.etapaId, torreId: depto.torreId,
            nombreCliente: depto.propietarioNombre, numeroDepto: depto.numero,
            unidades: (depto.unidadesAdicionales || []).map(u => ({ tipo: u.tipo, numero: u.numero, area: u.metrosCuadrados })),
            etapaNombre: etapaData?.nombre || depto.etapaNombre, torreNombre: torreData?.nombre || depto.torreNombre,
            correo: depto.correo, celular: depto.celular,
            lectura_actual_contometro: depto.lectura_actual_contometro, lectura_anterior_contometro: depto.lectura_anterior_contometro,
            url_foto_lectura_actual: depto.url_foto_lectura_actual, url_foto_lectura_anterior: depto.url_foto_lectura_anterior,
            participacion: depto.participacion?.toString(),
            participacionCondominio: depto.participacionCondominio,
            participacionEtapa: depto.participacionEtapa,
            participacionTorre: depto.participacionTorre,
            etapaNombreTitularCuenta: etapaData?.nombreTitularCuentaEtapa, etapaBancoRecaudacion: etapaData?.bancoRecaudacionEtapa, etapaCuentaRecaudacion: etapaData?.cuentaRecaudacionEtapa, etapaCci: etapaData?.cciEtapa,
            torreNombreTitularCuenta: torreData?.nombreTitularCuentaTorre, torreBancoRecaudacion: torreData?.bancoRecaudacionTorre, torreCuentaRecaudacion: torreData?.cuentaRecaudacionTorre, torreCci: torreData?.cciTorre,
        };
        
        let precioM3: number | null = null;
        for (const suministro of suministrosDataMap.values()) {
          if (suministro.lecturasEtapas?.some(e => e.etapaId === depto.etapaId)) {
            precioM3 = suministro.precioAguaM3Calculado ?? null; break;
          }
        }
        
        const consumoAguaM3 = (typeof depto.lectura_actual_contometro === 'number' && typeof depto.lectura_anterior_contometro === 'number') ? Math.max(0, depto.lectura_actual_contometro - depto.lectura_anterior_contometro) : 0;
        const costoAguaSoles = precioM3 !== null ? consumoAguaM3 * precioM3 : 0;
        
        const conceptosDelMes: { nombre: string; monto: number }[] = [];
        if (costoAguaSoles > 0 && precioM3 !== null) {
          conceptosDelMes.push({ nombre: `Consumo de agua (${consumoAguaM3.toFixed(3)} m³ @ S/. ${precioM3.toFixed(3)}/m³)`, monto: costoAguaSoles });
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
            } else if (concepto.tipoCalculoMonto === 'porcentaje' && concepto.montoGasto) {
              const nivel = concepto.nivelParticipacion || 'condominio';
              let participacionNum = 0;
              if (nivel === 'condominio') participacionNum = depto.participacionCondominio ?? 0;
              else if (nivel === 'etapa') participacionNum = depto.participacionEtapa ?? 0;
              else if (nivel === 'torre') participacionNum = depto.participacionTorre ?? 0;

              if (participacionNum > 0) {
                montoConceptoParaDepto = (participacionNum / 100) * concepto.montoGasto;
              }
            } else if (concepto.tipoCalculoMonto === 'division' && typeof concepto.montoPorDepartamentoCalculado === 'number') {
              montoConceptoParaDepto = concepto.montoPorDepartamentoCalculado;
            }
            
            let nombreConceptoDisplay = concepto.conceptoGeneral;
            if (concepto.tipoConcepto === 'suministro_energia' && concepto.numeroSuministro) {
                nombreConceptoDisplay += ` (Suministro: ${concepto.numeroSuministro})`;
            }
            conceptosDelMes.push({ nombre: nombreConceptoDisplay, monto: montoConceptoParaDepto });
          }
        });
        
        const subtotalMesSoles = conceptosDelMes.reduce((sum, cargo) => sum + cargo.monto, 0);
        
        const compositeId = `${depto.etapaId}-${depto.torreId}-${depto.id}`;
        const deudaAnteriorTotal = debtsMap.get(compositeId) || 0;
        const saldoAFavorTotal = favorsMap.get(compositeId) || 0;
        
        const montoTotalReciboSoles = subtotalMesSoles + deudaAnteriorTotal - saldoAFavorTotal;
        const reciboGuardado = recibosGuardadosData[compositeId];
        const estadoEmision = reciboGuardado ? reciboGuardado.estadoNotificacion : 'Pendiente';

        return { 
          deptoInfo, consumoAguaM3, precioAguaM3Aplicado: precioM3,
          conceptosAplicados: conceptosDelMes, subtotalMesSoles,
          deudaAnterior: deudaAnteriorTotal, saldoAFavor: saldoAFavorTotal, montoTotalReciboSoles, estadoEmision,
        };
      });

      calculosRecibos.sort((a,b) => (a.deptoInfo.etapaNombre + a.deptoInfo.torreNombre + a.deptoInfo.numeroDepto).localeCompare(b.deptoInfo.etapaNombre + b.deptoInfo.torreNombre + b.deptoInfo.numeroDepto, undefined, { numeric: true }));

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
          cargosDelMes: item.conceptosAplicados.map(c => ({...c, monto: c.monto})),
          subtotalMes: item.subtotalMesSoles,
          deudaAnterior: item.deudaAnteriorTotal,
          saldoAFavor: item.saldoAFavorTotal,
          totalAPagar: item.montoTotalReciboSoles.toFixed(2),
          precioAguaM3: item.precioAguaM3Aplicado,
          isHistorical: false, 
          lugaresDePago: lugaresDePago,
      };

      const pdfDoc = await generateReciboPDF(pdfData as any);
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

  const handleDownloadExcelReport = () => {
    if (cierreMesData.length === 0) {
      toast({ title: "Sin Datos", description: "No hay recibos calculados para generar el reporte." });
      return;
    }
    if (!selectedCondominio || !billingPeriod) return;

    const dataForSheet = cierreMesData.map(item => ({
      'Etapa': item.deptoInfo.etapaNombre || 'N/A',
      'Torre': item.deptoInfo.torreNombre || 'N/A',
      'Departamento': item.deptoInfo.numeroDepto || 'N/A',
      'Propietario': item.deptoInfo.nombreCliente || 'N/A',
      'Deuda Anterior (S/.)': item.deudaAnteriorTotal,
      'Saldo a Favor (S/.)': item.saldoAFavorTotal,
      'Cargo del Mes (S/.)': item.subtotalMesSoles,
      'Total a Pagar (S/.)': item.montoTotalReciboSoles,
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataForSheet);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, `Reporte ${billingPeriod.yearMonth}`);

    worksheet['!cols'] = [
      { wch: 20 }, { wch: 20 }, { wch: 15 }, { wch: 35 }, { wch: 20 }, { wch: 20 }, { wch: 20 }, { wch: 20 },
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
          id: deptoInfoToSaveRaw.id || null,
          etapaId: deptoInfoToSaveRaw.etapaId || null,
          torreId: deptoInfoToSaveRaw.torreId || null,
          nombreCliente: deptoInfoToSaveRaw.nombreCliente || null,
          numeroDepto: deptoInfoToSaveRaw.numeroDepto || null,
          unidades: deptoInfoToSaveRaw.unidades || null,
          etapaNombre: deptoInfoToSaveRaw.etapaNombre || null,
          torreNombre: deptoInfoToSaveRaw.torreNombre || null,
          correo: deptoInfoToSaveRaw.correo || null,
          celular: deptoInfoToSaveRaw.celular || null,
          lectura_actual_contometro: deptoInfoToSaveRaw.lectura_actual_contometro ?? null,
          lectura_anterior_contometro: deptoInfoToSaveRaw.lectura_anterior_contometro ?? null,
          participacion: deptoInfoToSaveRaw.participacion ?? null,
          participacionCondominio: deptoInfoToSaveRaw.participacionCondominio ?? null,
          participacionEtapa: deptoInfoToSaveRaw.participacionEtapa ?? null,
          participacionTorre: deptoInfoToSaveRaw.participacionTorre ?? null,
          etapaNombreTitularCuenta: deptoInfoToSaveRaw.etapaNombreTitularCuenta || null,
          etapaBancoRecaudacion: deptoInfoToSaveRaw.etapaBancoRecaudacion || null,
          etapaCuentaRecaudacion: deptoInfoToSaveRaw.etapaCuentaRecaudacion || null,
          etapaCci: deptoInfoToSaveRaw.etapaCci || null,
          torreNombreTitularCuenta: deptoInfoToSaveRaw.torreNombreTitularCuenta || null,
          torreBancoRecaudacion: deptoInfoToSaveRaw.torreBancoRecaudacion || null,
          torreCuentaRecaudacion: deptoInfoToSaveRaw.torreCuentaRecaudacion || null,
          torreCci: deptoInfoToSaveRaw.torreCci || null,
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
            montoTotal: receiptDetails.subtotalMesSoles,
            consumoAguaM3: receiptDetails.consumoAguaM3,
            conceptosAplicados: [
                ...receiptDetails.conceptosAplicados.map(c => ({...c, monto: Number(c.monto)})),
                ...(receiptDetails.deudaAnteriorTotal > 0 ? [{ nombre: 'Deuda Anterior', monto: receiptDetails.deudaAnteriorTotal }] : []),
                ...(receiptDetails.saldoAFavorTotal > 0 ? [{ nombre: 'Saldo a Favor', monto: -receiptDetails.saldoAFavorTotal }] : [])
            ],
            deptoInfoSnapshot: deptoInfoToSave,
            condominioInfoSnapshot: { nombre: selectedCondominio.nombre, direccion: selectedCondominio.direccion },
            precioAguaM3: receiptDetails.precioAguaM3Aplicado,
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
            
            {isLoadingOverdueCheck ? (
              <Card className="shadow-lg rounded-2xl p-6 flex items-center justify-center">
                <Loader2 className="mr-3 h-5 w-5 animate-spin" />
                <p className="text-muted-foreground">Verificando estado de recibos...</p>
              </Card>
            ) : hasOverduePendingReceipts ? (
              <Card className="shadow-lg rounded-2xl border-destructive/50 bg-destructive/5">
                <CardHeader>
                  <CardTitle className="text-destructive flex items-center gap-2">
                    <AlertTriangle className="h-6 w-6"/>
                    ¡Acción Requerida Urgente!
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <AlertDescription>
                    Se han detectado recibos vencidos que aún figuran como "Pendiente". Para asegurar la integridad de los datos y evitar errores en la facturación, <strong>las acciones de esta página han sido deshabilitadas</strong>.
                    <br/><br/>
                    Por favor, ve a la sección <strong>"Pago de Recibos"</strong> y haz clic en el botón de "Acción Requerida" para actualizar los estados.
                  </AlertDescription>
                </CardContent>
                 <CardFooter>
                    <Link href="/mis-recibos">
                        <Button variant="destructive">
                            <LinkIcon className="mr-2 h-4 w-4"/>
                            Ir a Pago de Recibos Ahora
                        </Button>
                    </Link>
                </CardFooter>
              </Card>
            ) : (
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
                onOpenDownloadDialog={() => setIsDownloadDialogOpen(true)}
                handleDownloadExcelReport={handleDownloadExcelReport}
                cierreMesData={cierreMesData}
              />
            )}
            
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
        isHistorical={false}
        onDownload={async () => {
          if (!reciboParaVisualizar || !billingPeriod) return;
          const pdfDoc = await generateReciboPDF({
            condominio: condominioParaPreview,
            departamento: reciboParaVisualizar.deptoInfo,
            receiptDates: calculatedReceiptDates,
            consumo: {
                anterior: `${reciboParaVisualizar.deptoInfo.lectura_anterior_contometro?.toFixed(3) || 'N/A'} m³`,
                actual: `${reciboParaVisualizar.deptoInfo.lectura_actual_contometro?.toFixed(3) || 'N/A'} m³`,
                total: `${(reciboParaVisualizar.consumoAguaM3 ?? 0).toFixed(3)} m³`,
                totalNumerico: reciboParaVisualizar.consumoAguaM3 ?? 0,
            },
            cargosDelMes: reciboParaVisualizar.conceptosAplicados.map(c => ({...c, monto: Number(c.monto)})),
            subtotalMes: reciboParaVisualizar.subtotalMesSoles,
            deudaAnterior: reciboParaVisualizar.deudaAnteriorTotal,
            saldoAFavor: reciboParaVisualizar.saldoAFavorTotal,
            totalAPagar: (reciboParaVisualizar.montoTotalReciboSoles || 0).toFixed(2),
            precioAguaM3: reciboParaVisualizar.precioAguaM3Aplicado,
            isHistorical: false,
            lugaresDePago: lugaresDePago,
          });
          pdfDoc?.save(`Recibo_${reciboParaVisualizar.deptoInfo.numeroDepto}_${billingPeriod?.yearMonth}.pdf`);
        }}
        lugaresDePago={lugaresDePago}
      />
      {selectedCondominio && cierreMesData.length > 0 && (
        <DialogoDescargaPdf
            isOpen={isDownloadDialogOpen}
            onOpenChange={setIsDownloadDialogOpen}
            cierreMesData={cierreMesData}
            condominio={condominioParaPreview}
            receiptDates={calculatedReceiptDates}
            billingPeriod={billingPeriod}
            lugaresDePago={lugaresDePago}
        />
      )}
    </ProtectedRouteClient>
  );
}
