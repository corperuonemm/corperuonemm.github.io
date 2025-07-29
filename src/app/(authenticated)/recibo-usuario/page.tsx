
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { ScrollText, AlertTriangle, Building, Loader2, FileDown, Download, History, Eye, CheckCircle, Settings } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { collection, getDocs, query, doc, getDoc, Timestamp, orderBy, where } from 'firebase/firestore';
import { generateReciboPDF } from '@/lib/pdfGenerator';
import ReciboPreview from '@/components/recibo/ReciboPreview';
import { format, endOfMonth, setDate as fnsSetDate, addMonths, isPast, getDate as dfnsGetDate, startOfMonth, subMonths } from 'date-fns';
import { es } from 'date-fns/locale';

import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import type { ConceptoHistorialItem, SuministroAguaDataFirestore } from '@/app/(authenticated)/facturacion-individual/page';
import DialogoVerRecibo from '@/components/otros-abonos/DialogoVerRecibo';
import LugarPagoSettings from '@/components/settings/LugarPagoSettings'; 


export interface UnidadInmobiliariaPDF {
  tipo: string;
  numero: string;
  area: number;
}
export interface CondominioInfoPDF {
  id?: string;
  nombre: string;
  direccion: string;
  cuentaRecaudacion?: string | null;
  cci?: string | null;
  nombreTitularCuenta?: string | null;
  bancoRecaudacion?: string | null;
  adminEmail?: string | null;
  logoReciboUrl?: string | null;
  porcentaje?: boolean;
  mancomunado?: boolean;
  cobros?: 'condominio' | 'etapa' | 'torre';
}
export interface DepartamentoInfoPDF {
  id: string;
  etapaId?: string;
  torreId?: string;
  nombreCliente: string;
  numeroDepto: string;
  unidades: UnidadInmobiliariaPDF[];
  etapaNombre?: string;
  torreNombre?: string;
  correo?: string;
  celular?: string;
  lectura_actual_contometro?: number | null;
  lectura_anterior_contometro?: number | null;
  url_foto_lectura_actual?: string | null;
  url_foto_lectura_anterior?: string | null;
  participacion?: string;
  etapaNombreTitularCuenta?: string | null;
  etapaBancoRecaudacion?: string | null;
  etapaCuentaRecaudacion?: string | null;
  etapaCci?: string | null;
  torreNombreTitularCuenta?: string | null;
  torreBancoRecaudacion?: string | null;
  torreCuentaRecaudacion?: string | null;
  torreCci?: string | null;
}
export interface CalculatedReceiptDates {
  currentMonthEmissionDate?: string;
  currentMonthDueDate?: string;
}
export interface ConsumoData {
  anterior: string;
  actual: string;
  total: string;
  totalNumerico: number;
}
export interface CargoItem {
  concepto: string;
  monto: string;
}

export type { CondominioInfoPDF, DepartamentoInfoPDF, CalculatedReceiptDates, ConsumoData, CargoItem };

interface BillingConfig {
    fechaEmision?: Timestamp;
    fechaVencimiento?: Timestamp;
}

interface HistoricalReceipt {
  id: string; // The doc ID, e.g., "2024-07"
  periodo: string; // The display name, e.g., "Julio 2024"
  fullData: any; // The full document data from Firestore
}

interface CalculatedReceiptData {
  consumo: ConsumoData;
  cargosDelMes: CargoItem[];
  subtotalMes: number;
  deudaAnterior: number;
  saldoAFavor: number;
  totalAPagar: string;
}


export default function ReciboUsuarioPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio: isLoadingCondominioContext } = useCondominio();
  const { toast } = useToast();

  const [registeredDepartamentos, setRegisteredDepartamentos] = useState<DepartamentoInfoPDF[]>([]);
  const [isLoadingDepartamentos, setIsLoadingDepartamentos] = useState(false);
  
  // State for current month preview
  const [selectedDepartamentoId, setSelectedDepartamentoId] = useState<string | undefined>();
  const [currentDepartamento, setCurrentDepartamento] = useState<DepartamentoInfoPDF | undefined>();
  const [calculatedReceiptData, setCalculatedReceiptData] = useState<CalculatedReceiptData | null>(null);
  const [isLoadingCalculations, setIsLoadingCalculations] = useState(false);
  
  // State for historical receipts section
  const [selectedDeptIdForHistory, setSelectedDeptIdForHistory] = useState<string | undefined>();
  const [availableHistoricalReceipts, setAvailableHistoricalReceipts] = useState<HistoricalReceipt[]>([]);
  const [selectedHistoricalPeriodId, setSelectedHistoricalPeriodId] = useState<string | undefined>();
  const [historicalReceiptToPreview, setHistoricalReceiptToPreview] = useState<any | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Shared State
  const [billingConfig, setBillingConfig] = useState<BillingConfig | null>(null);
  const [isLoadingBillingConfig, setIsLoadingBillingConfig] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [precioAguaM3, setPrecioAguaM3] = useState<number | null>(null);
  const [generalLogoUrl, setGeneralLogoUrl] = useState<string | null>(null);
  
  // Dialog state
  const [isVerReciboDialogOpen, setIsVerReciboDialogOpen] = useState(false);
  const [reciboParaVisualizar, setReciboParaVisualizar] = useState<{
      deptoInfo: DepartamentoInfoPDF;
      consumoAguaM3: number;
      conceptosAplicados: { nombre: string; monto: number }[];
      montoTotalReciboSoles: number;
  } | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  // NEW state for lugar de pago
  const [lugaresDePago, setLugaresDePago] = useState<string[]>([]);
  const [isLoadingLugarPago, setIsLoadingLugarPago] = useState(true);

  // Fetch lugar de pago
  const fetchLugaresDePago = useCallback(async () => {
    if (!selectedCondominio?.id) {
        setLugaresDePago([]);
        setIsLoadingLugarPago(false);
        return;
    }
    setIsLoadingLugarPago(true);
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
    } finally {
      setIsLoadingLugarPago(false);
    }
  }, [selectedCondominio?.id]);

  useEffect(() => {
    fetchLugaresDePago();
  }, [fetchLugaresDePago]);

  useEffect(() => {
    const fetchLogo = async () => {
      try {
        const configDocRef = doc(db, "config", "reciboSettings");
        const docSnap = await getDoc(configDocRef);
        if (docSnap.exists() && docSnap.data().logoReciboUrl) {
          setGeneralLogoUrl(docSnap.data().logoReciboUrl);
        }
      } catch (error) {
        console.warn("Could not fetch general logo. This might be a permissions issue if the doc doesn't exist, which is okay.", error);
      }
    };
    fetchLogo();
  }, []);

  const fetchDepartamentos = useCallback(async () => {
    if (!selectedCondominio?.id) {
        setRegisteredDepartamentos([]);
        setIsLoadingDepartamentos(false);
        return;
    }
    setIsLoadingDepartamentos(true);
    const allDepts: DepartamentoInfoPDF[] = [];
    try {
        const etapasCollectionRef = collection(db, "condominios", selectedCondominio.id, "etapas");
        const qEtapas = query(etapasCollectionRef, orderBy("createdAt", "asc"));
        const etapasSnapshot = await getDocs(qEtapas);

        for (const etapaDoc of etapasSnapshot.docs) {
            const etapaData = etapaDoc.data() as any;
            const torresCollectionRef = collection(db, "condominios", selectedCondominio.id, "etapas", etapaDoc.id, "torres");
            const qTorres = query(torresCollectionRef, orderBy("createdAt", "asc"));
            const torresSnapshot = await getDocs(qTorres);

            for (const torreDoc of torresSnapshot.docs) {
                const torreData = torreDoc.data() as any;
                const deptosCollectionRef = collection(db, "condominios", selectedCondominio.id, "etapas", etapaDoc.id, "torres", torreDoc.id, "departamentos");
                const qDeptos = query(deptosCollectionRef, orderBy("numero", "asc"));
                const deptosSnapshot = await getDocs(qDeptos);

                deptosSnapshot.forEach((deptoDocSnap) => {
                    const data = deptoDocSnap.data() as FirestoreDepartamentoData;
                    const { nombreTitularCuenta: torreNombreTitularCuenta, bancoRecaudacion: torreBancoRecaudacion, cuentaRecaudacion: torreCuentaRecaudacion, cci: torreCci } = torreData || {};
                    const { nombreTitularCuentaEtapa, bancoRecaudacionEtapa, cuentaRecaudacionEtapa, cciEtapa } = etapaData || {};

                    allDepts.push({
                      id: deptoDocSnap.id, etapaId: etapaDoc.id, torreId: torreDoc.id,
                      nombreCliente: data.propietarioNombre, numeroDepto: data.numero,
                      unidades: (data.unidadesAdicionales || []).map(u => ({ tipo: u.tipo, numero: u.numero, area: u.metrosCuadrados })),
                      etapaNombre: etapaData?.nombre || 'N/A', torreNombre: torreData?.nombre || 'N/A',
                      correo: data.correo, celular: data.celular,
                      lectura_actual_contometro: data.lectura_actual_contometro, lectura_anterior_contometro: data.lectura_anterior_contometro,
                      url_foto_lectura_actual: data.url_foto_lectura_actual, url_foto_lectura_anterior: data.url_foto_lectura_anterior,
                      participacion: data.participacion?.toString(),
                      etapaNombreTitularCuenta: nombreTitularCuentaEtapa || null,
                      etapaBancoRecaudacion: bancoRecaudacionEtapa || null,
                      etapaCuentaRecaudacion: cuentaRecaudacionEtapa || null,
                      etapaCci: cciEtapa || null,
                      torreNombreTitularCuenta: torreNombreTitularCuenta || null, 
                      torreBancoRecaudacion: torreBancoRecaudacion || null, 
                      torreCuentaRecaudacion: torreCuentaRecaudacion || null, 
                      torreCci: torreCci || null,
                    });
                });
            }
        }
        setRegisteredDepartamentos(allDepts);
    } catch (error) {
        console.error("Error fetching departamentos:", error);
        toast({ title: "Error al Cargar Departamentos", variant: "destructive" });
    } finally {
        setIsLoadingDepartamentos(false);
    }
}, [selectedCondominio, toast]);


  useEffect(() => { fetchDepartamentos(); }, [fetchDepartamentos]);

  useEffect(() => {
    if (!selectedCondominio?.id) { setBillingConfig(null); setCalculatedReceiptData(null); setIsLoadingBillingConfig(false); return; }
    const fetchConfig = async () => {
      setIsLoadingBillingConfig(true);
      const configDocRef = doc(db, `condominios/${selectedCondominio.id}/configuracion/facturacion`);
      try {
        const docSnap = await getDoc(configDocRef);
        setBillingConfig(docSnap.exists() ? (docSnap.data() as BillingConfig) : null);
      } catch (error) { toast({ title: "Error al cargar configuración", variant: "destructive" }); }
      finally { setIsLoadingBillingConfig(false); }
    };
    fetchConfig();
  }, [selectedCondominio, toast]);

  const calculatedReceiptDates = useMemo<CalculatedReceiptDates | null>(() => {
    if (!billingConfig?.fechaEmision || !billingConfig.fechaVencimiento) return null;
    
    const emissionDate = billingConfig.fechaEmision.toDate();
    const dueDate = billingConfig.fechaVencimiento.toDate();
    
    const formatOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' };
    
    return {
      currentMonthEmissionDate: new Intl.DateTimeFormat('es-ES', formatOptions).format(emissionDate),
      currentMonthDueDate: new Intl.DateTimeFormat('es-ES', formatOptions).format(dueDate),
    };
  }, [billingConfig]);


  const calculateReceiptForDepartment = useCallback(async (depto: DepartamentoInfoPDF) => {
    if (!selectedCondominio?.id || !billingConfig) {
      setIsLoadingCalculations(false);
      return;
    }
    setIsLoadingCalculations(true);
    setCalculatedReceiptData(null);
    try {
      let precioM3: number | null = null;
      const suministrosAguaQuery = query(collection(db, `condominios/${selectedCondominio.id}/Agua`), orderBy("datosReciboAguaUpdatedAt", "desc"));
      const suministrosSnapshot = await getDocs(suministrosAguaQuery);

      if (!suministrosSnapshot.empty) {
        // Find the supply record that corresponds to the department's etapa
        const suministroCorrecto = suministrosSnapshot.docs.find(doc => {
            const data = doc.data() as SuministroAguaDataFirestore;
            return data.lecturasEtapas?.some(etapaLectura => etapaLectura.etapaId === depto.etapaId);
        });

        if (suministroCorrecto) {
            const data = suministroCorrecto.data() as SuministroAguaDataFirestore;
            if (data.precioAguaM3Calculado) {
                precioM3 = data.precioAguaM3Calculado;
            }
        }
      }
      setPrecioAguaM3(precioM3);

      const consumoAguaM3 = (depto.lectura_actual_contometro && depto.lectura_anterior_contometro) ? Math.max(0, depto.lectura_actual_contometro - depto.lectura_anterior_contometro) : 0;
      const costoAguaSoles = precioM3 !== null ? consumoAguaM3 * precioM3 : 0;

      const cargosDelMes: CargoItem[] = [];
      if (costoAguaSoles > 0 && precioM3 !== null) {
        cargosDelMes.push({ concepto: `Consumo agua (${consumoAguaM3.toFixed(3)} m³ @ S/. ${precioM3.toFixed(3)}/m³)`, monto: costoAguaSoles.toFixed(2) });
      }

      const conceptosCollRef = collection(db, `condominios/${selectedCondominio.id}/conceptos_gasto`);
      const refDate = billingConfig.fechaEmision ? billingConfig.fechaEmision.toDate() : new Date();
      const startOfBillingMonth = startOfMonth(refDate);

      const qConceptos = query(conceptosCollRef, orderBy("fechaCreacion", "desc"));
      const conceptosSnap = await getDocs(qConceptos);

      const conceptosAplicablesDelPeriodo = conceptosSnap.docs.map(d => ({id: d.id, ...d.data()} as ConceptoHistorialItem)).filter(c => {
        if (c.frecuencia === 'renovar_mensual') return true;
        if (c.frecuencia === 'fraccionado' && (c.mesesRestantesFraccionamiento ?? 0) > 0) return true;
        const creacion = (c.fechaCreacion as Timestamp)?.toDate();
        if (creacion && c.frecuencia === 'eliminar_al_facturar') {
            return creacion >= startOfBillingMonth && creacion <= endOfMonth(refDate);
        }
        return false;
      });

      conceptosAplicablesDelPeriodo.forEach(concepto => {
        let aplica = false;
        if (concepto.aplicableA === 'condominio') aplica = true;
        else if (concepto.aplicableA === 'etapa' && concepto.etapasSeleccionadasIds?.includes(depto.etapaId || '')) aplica = true;
        else if (concepto.aplicableA === 'torre' && concepto.etapaUnicaFiltroTorresId === depto.etapaId && concepto.torresSeleccionadasIds?.includes(depto.torreId || '')) aplica = true;

        if (aplica && typeof concepto.montoGasto === 'number') {
          let montoConceptoParaDepto = 0;
          if (concepto.frecuencia === 'fraccionado' && typeof concepto.montoPorDepartamentoFraccionado === 'number') {
              montoConceptoParaDepto = concepto.montoPorDepartamentoFraccionado;
          } else if (concepto.tipoCalculoMonto === 'porcentaje' && depto.participacion) {
            const participacionNum = parseFloat(depto.participacion);
            if (!isNaN(participacionNum)) {
              montoConceptoParaDepto = (participacionNum / 100) * concepto.montoGasto;
            }
          } else if (concepto.tipoCalculoMonto === 'division' && typeof concepto.montoPorDepartamentoCalculado === 'number') {
            montoConceptoParaDepto = concepto.montoPorDepartamentoCalculado;
          }
          
          let nombreConceptoDisplay = concepto.conceptoGeneral;
          if (concepto.tipoConcepto === 'suministro_energia' && concepto.numeroSuministro) {
              nombreConceptoDisplay += ` (Suministro: ${concepto.numeroSuministro})`;
          }

          cargosDelMes.push({ concepto: nombreConceptoDisplay, monto: montoConceptoParaDepto.toFixed(2) });
        }
      });
      
      let deudaAnteriorTotal = 0;
      let deudaFraccionadaMes = 0;
      let nombreConceptoFraccionado = "";
      let saldoAFavorTotal = 0;
      
      const referenceMonthLower = format(refDate, "MMMM yyyy", { locale: es }).toLowerCase();

      if (depto.etapaId && depto.torreId && depto.id) {
          const historicalReceiptsRef = collection(db, `condominios/${selectedCondominio.id}/etapas/${depto.etapaId}/torres/${depto.torreId}/departamentos/${depto.id}/recibos_historicos`);
          
          const qHistoricos = query(historicalReceiptsRef, where('estado', 'in', ['Vencido', 'Pendiente', 'aFavor']));
          const snapshotHistoricos = await getDocs(qHistoricos);
          
          snapshotHistoricos.forEach(docSnap => {
              const reciboData = docSnap.data();
              if (reciboData.estado === 'aFavor') {
                  saldoAFavorTotal += (Number(reciboData.montoTotal) || 0);
              } else if (reciboData.tipo === 'REF' && reciboData.estado === 'Pendiente') {
                  const periodoHistoricoLower = (reciboData.periodo || "").toLowerCase();
                  if (periodoHistoricoLower === referenceMonthLower) {
                      deudaFraccionadaMes += (Number(reciboData.montoTotal) || 0);
                      nombreConceptoFraccionado = reciboData.nombreConcepto || `Refinanciado (${reciboData.periodo})`;
                  }
              } else if (reciboData.estado === 'Vencido') {
                 deudaAnteriorTotal += (Number(reciboData.montoTotal) || 0) + (Number(reciboData.morasAcumuladas) || 0);
              }
          });
      }

      if (deudaFraccionadaMes > 0) {
        cargosDelMes.push({ concepto: nombreConceptoFraccionado, monto: deudaFraccionadaMes.toFixed(2)});
      }

      const subtotalMes = cargosDelMes.reduce((sum, cargo) => sum + parseFloat(cargo.monto), 0);
      const totalAPagar = subtotalMes + deudaAnteriorTotal - saldoAFavorTotal;

      setCalculatedReceiptData({
        consumo: { anterior: `${depto.lectura_anterior_contometro?.toFixed(3) || 'N/A'} m³`, actual: `${depto.lectura_actual_contometro?.toFixed(3) || 'N/A'} m³`, total: `${consumoAguaM3.toFixed(3)} m³`, totalNumerico: consumoAguaM3 },
        cargosDelMes,
        subtotalMes,
        deudaAnterior: deudaAnteriorTotal,
        saldoAFavor: saldoAFavorTotal,
        totalAPagar: totalAPagar.toFixed(2),
      });

    } catch (error) { 
      console.error("Error al Calcular Recibo:", error);
      toast({ title: "Error al Calcular Recibo", variant: "destructive" }); 
    }
    finally { setIsLoadingCalculations(false); }
  }, [selectedCondominio, toast, billingConfig]);

  useEffect(() => {
    const depto = registeredDepartamentos.find(d => `${d.etapaId}::${d.torreId}::${d.id}` === selectedDepartamentoId);
    setCurrentDepartamento(depto);
    if (depto && billingConfig) {
      calculateReceiptForDepartment(depto);
    } else {
      setCalculatedReceiptData(null);
    }
  }, [selectedDepartamentoId, registeredDepartamentos, calculateReceiptForDepartment, billingConfig]);
  
  const handleDownloadPdf = async () => {
    setIsGeneratingPdf(true);
    let pdfData;
    const isHistorical = !!historicalReceiptToPreview;

    if (isHistorical) {
        const deptoInfoSnapshot = historicalReceiptToPreview.deptoInfoSnapshot;
        let precioHistoricoM3 = null;
        if (historicalReceiptToPreview.precioAguaM3) {
            precioHistoricoM3 = historicalReceiptToPreview.precioAguaM3;
        } else {
            // Fallback: try to find the price for the historical period if not stored on the receipt
            const suministrosAguaQuery = query(collection(db, `condominios/${selectedCondominio?.id}/Agua`));
            const suministrosSnapshot = await getDocs(suministrosAguaQuery);
            const suministroCorrecto = suministrosSnapshot.docs.find(doc => {
                const data = doc.data() as SuministroAguaDataFirestore;
                // Find the supply record where the etapaId of a detailed reading matches the department's etapaId
                return data.lecturasEtapas?.some(etapaLectura => etapaLectura.etapaId === deptoInfoSnapshot.etapaId);
            });
            if (suministroCorrecto) {
                precioHistoricoM3 = (suministroCorrecto.data() as SuministroAguaDataFirestore).precioAguaM3Calculado || null;
            }
        }
        
        pdfData = {
            condominio: { ...(historicalReceiptToPreview.condominioInfoSnapshot || {}), logoReciboUrl: generalLogoUrl },
            departamento: deptoInfoSnapshot,
            receiptDates: {
                currentMonthEmissionDate: historicalReceiptToPreview.fechaEmision ? format(historicalReceiptToPreview.fechaEmision.toDate(), 'PPP', { locale: es }) : 'N/A',
                currentMonthDueDate: historicalReceiptToPreview.fechaVencimiento ? format(historicalReceiptToPreview.fechaVencimiento.toDate(), 'PPP', { locale: es }) : 'N/A',
            },
            consumo: {
                anterior: `${deptoInfoSnapshot?.lectura_anterior_contometro?.toFixed(3) || 'N/A'} m³`,
                actual: `${deptoInfoSnapshot?.lectura_actual_contometro?.toFixed(3) || 'N/A'} m³`,
                total: `${(historicalReceiptToPreview.consumoAguaM3 ?? 0).toFixed(3)} m³`,
                totalNumerico: historicalReceiptToPreview.consumoAguaM3 ?? 0,
            },
            cargos: (historicalReceiptToPreview.conceptosAplicados || []).map((c: any) => ({ ...c, monto: (c.monto ?? 0).toFixed(2) })),
            totalAPagar: (historicalReceiptToPreview.montoTotal ?? 0).toFixed(2),
            precioAguaM3: precioHistoricoM3,
            isHistorical: true,
            lugaresDePago: lugaresDePago,
        };
    } else if (currentDepartamento && calculatedReceiptData && selectedCondominio && calculatedReceiptDates) {
        const fullCargosList: CargoItem[] = [
          ...calculatedReceiptData.cargosDelMes,
        ];
        if (calculatedReceiptData.deudaAnterior > 0) {
          fullCargosList.push({ concepto: 'Deuda Anterior', monto: calculatedReceiptData.deudaAnterior.toFixed(2) });
        }
        if (calculatedReceiptData.saldoAFavor > 0) {
          fullCargosList.push({ concepto: 'Saldo a Favor', monto: `-${calculatedReceiptData.saldoAFavor.toFixed(2)}` });
        }

        pdfData = {
            condominio: { ...selectedCondominio, logoReciboUrl: generalLogoUrl },
            departamento: currentDepartamento,
            receiptDates: calculatedReceiptDates,
            consumo: calculatedReceiptData.consumo,
            cargos: fullCargosList,
            totalAPagar: calculatedReceiptData.totalAPagar,
            precioAguaM3: precioAguaM3,
            isHistorical: false,
            lugaresDePago: lugaresDePago,
        };
    } else {
        toast({ title: "Error", description: "No hay datos de recibo para generar el PDF.", variant: "destructive" });
        setIsGeneratingPdf(false);
        return;
    }

    try {
        const pdfDoc = await generateReciboPDF(pdfData as any);
        if (pdfDoc) {
            const fileName = `Recibo_${pdfData.condominio?.nombre?.replace(/\s+/g, '_') || 'Condo'}_${pdfData.departamento?.numeroDepto || 'Depto'}.pdf`;
            pdfDoc.save(fileName);
            toast({ title: "PDF descargado", description: `Se ha descargado ${fileName}` });
        } else {
            throw new Error("Fallo en la generación del PDF.");
        }
    } catch (error) {
        console.error("Error en handleDownloadPdf:", error);
        toast({ title: "Error al generar PDF", variant: "destructive" });
    } finally {
        setIsGeneratingPdf(false);
    }
  };


  const handleSelectDeptForHistory = useCallback(async (compositeId: string | undefined) => {
    setSelectedDeptIdForHistory(compositeId);
    setSelectedHistoricalPeriodId(undefined);
    setHistoricalReceiptToPreview(null);
    setAvailableHistoricalReceipts([]);

    if (!compositeId || !selectedCondominio?.id) return;
    
    setIsLoadingHistory(true);
    const [etapaId, torreId, deptoId] = compositeId.split('::');
    if (!etapaId || !torreId || !deptoId) {
        setIsLoadingHistory(false);
        return;
    }
    
    const historyPath = `condominios/${selectedCondominio.id}/etapas/${etapaId}/torres/${torreId}/departamentos/${deptoId}/recibos_historicos`;
    try {
        const q = query(collection(db, historyPath), orderBy("fechaVencimiento", "desc"));
        const snapshot = await getDocs(q);
        if (snapshot.empty) {
            toast({ title: "Sin Historial", description: "Este departamento no tiene recibos históricos.", variant: "default" });
        }
        const receipts: HistoricalReceipt[] = snapshot.docs.map(doc => ({
            id: doc.id,
            periodo: doc.data().periodo || 'Periodo Desconocido',
            fullData: doc.data()
        }));
        setAvailableHistoricalReceipts(receipts);
    } catch (error) {
        console.error("Error fetching historical receipts:", error);
        toast({ title: "Error", description: "No se pudo cargar el historial de recibos.", variant: "destructive" });
    } finally {
        setIsLoadingHistory(false);
    }
  }, [selectedCondominio?.id, toast]);

  useEffect(() => {
    if (selectedHistoricalPeriodId && availableHistoricalReceipts.length > 0) {
      const receipt = availableHistoricalReceipts.find(r => r.id === selectedHistoricalPeriodId);
      setHistoricalReceiptToPreview(receipt?.fullData || null);
    } else {
      setHistoricalReceiptToPreview(null);
    }
  }, [selectedHistoricalPeriodId, availableHistoricalReceipts]);

  const condominioParaPreview = selectedCondominio ? {
      ...selectedCondominio,
      logoReciboUrl: generalLogoUrl,
  } : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-secondary p-4 rounded-2xl shadow-md print:hidden">
        <div className="flex items-center gap-3"><ScrollText className="h-7 w-7 text-primary" /><h1 className="text-2xl font-bold text-foreground">Recibo de Usuario</h1></div>
      </div>
      
      {/* Settings Card */}
      {role === 'gerente' && (
        <Card className="mx-auto w-full shadow-lg max-w-4xl print:hidden">
            <CardHeader>
                <CardTitle className="flex items-center gap-2"><Settings className="h-5 w-5 text-primary"/>Configuración General de Recibos</CardTitle>
                <CardDescription>Define configuraciones que se aplicarán a todos los recibos.</CardDescription>
            </CardHeader>
            <CardContent>
                <LugarPagoSettings 
                    onLugarDePagoUpdate={fetchLugaresDePago} 
                    initialLugarDePago={lugaresDePago}
                    isLoading={isLoadingLugarPago}
                    selectedCondominioId={selectedCondominio?.id}
                />
            </CardContent>
        </Card>
      )}

      <Card className="mx-auto w-full shadow-lg max-w-4xl print:shadow-none print:border-none print:max-w-full">
        <CardHeader className="print:hidden">
          <CardTitle>Visualización y Descarga de Recibo (Mes Actual)</CardTitle>
          <CardDescription>Selecciona un departamento para ver su recibo calculado para el mes actual.</CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          {isLoadingCondominioContext ? (
            <div className="flex flex-col items-center justify-center h-40"><Loader2 className="h-8 w-8 animate-spin text-primary mb-3" /><p className="text-muted-foreground">Cargando...</p></div>
          ) : !selectedCondominio ? (
            <div className="flex flex-col items-center text-center gap-4 py-8"><AlertTriangle className="h-12 w-12 text-amber-500" /><p className="text-lg font-semibold">No hay condominio seleccionado</p>{role === 'gerente' && (<Link href="/condominio" passHref><Button variant="outline"><Building className="mr-2 h-4 w-4" /> Ir a Gestión</Button></Link>)}</div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 items-center gap-4 mb-6 print:hidden">
                <Select onValueChange={setSelectedDepartamentoId} value={selectedDepartamentoId} disabled={isLoadingDepartamentos || registeredDepartamentos.length === 0}>
                  <SelectTrigger className="flex-1 min-w-[200px] text-sm"><SelectValue placeholder={isLoadingDepartamentos ? "Cargando..." : (registeredDepartamentos.length === 0 ? "No hay deptos." : "Seleccionar Departamento")} /></SelectTrigger>
                  <SelectContent>
                    {registeredDepartamentos.map((depto) => {
                      const compositeId = `${depto.etapaId}::${depto.torreId}::${depto.id}`;
                      return (<SelectItem key={compositeId} value={compositeId} className="text-sm">{`${depto.etapaNombre} / ${depto.torreNombre} / ${depto.numeroDepto} (${depto.nombreCliente})`}</SelectItem>);
                    })}
                  </SelectContent>
                </Select>
                 <Button onClick={handleDownloadPdf} disabled={!currentDepartamento || !calculatedReceiptData || isLoadingCalculations || isGeneratingPdf}>
                    {isGeneratingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Download className="mr-2 h-4 w-4"/>}
                    {isLoadingCalculations ? "Calculando..." : "Descargar Recibo en PDF"}
                </Button>
              </div>

              {isLoadingCalculations ? (
                 <div className="flex flex-col items-center justify-center h-60 border-2 border-dashed rounded-lg"><Loader2 className="h-8 w-8 animate-spin text-primary" /><p className="mt-2 text-muted-foreground">Calculando recibo...</p></div>
              ) : currentDepartamento && calculatedReceiptData ? (
                 <ReciboPreview
                    id="recibo-preview-actual"
                    selectedCondominio={condominioParaPreview}
                    currentDepartamento={currentDepartamento}
                    calculatedReceiptDates={calculatedReceiptDates}
                    isLoadingBillingConfig={isLoadingBillingConfig}
                    totalAreaPropiedadesCliente={(currentDepartamento?.unidades || []).reduce((s, u) => s + (u.area || 0), 0)}
                    consumoData={calculatedReceiptData.consumo}
                    cargosDelMes={calculatedReceiptData.cargosDelMes}
                    subtotalMes={calculatedReceiptData.subtotalMes}
                    deudaAnterior={calculatedReceiptData.deudaAnterior}
                    saldoAFavor={calculatedReceiptData.saldoAFavor}
                    totalAPagarData={calculatedReceiptData.totalAPagar}
                    verificacionImagenUrl={currentDepartamento.url_foto_lectura_actual}
                    verificacionImagenUrlAnterior={currentDepartamento.url_foto_lectura_anterior}
                    precioAguaM3={precioAguaM3}
                    isHistorical={false}
                    lugaresDePago={lugaresDePago}
                 />
              ) : selectedDepartamentoId ? (
                <p className="text-center text-muted-foreground py-6">Seleccionado, pero no se pudieron calcular los datos del recibo.</p>
              ) : (
                 <p className="text-center text-muted-foreground py-6 print:hidden">Selecciona un departamento para ver su recibo.</p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {selectedCondominio && (
        <Card className="mx-auto w-full shadow-lg max-w-4xl mt-6 print:hidden">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><History className="h-5 w-5 text-primary"/>Historial de Recibos</CardTitle>
            <CardDescription>Consulta recibos de meses anteriores para cualquier departamento.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <Select onValueChange={handleSelectDeptForHistory} value={selectedDeptIdForHistory} disabled={isLoadingDepartamentos || registeredDepartamentos.length === 0}>
                <SelectTrigger><SelectValue placeholder={isLoadingDepartamentos ? "Cargando..." : "Seleccionar Departamento"} /></SelectTrigger>
                <SelectContent>
                  {registeredDepartamentos.map((depto) => {
                      const compositeId = `${depto.etapaId}::${depto.torreId}::${depto.id}`;
                      return (<SelectItem key={compositeId} value={compositeId}>{`${depto.etapaNombre} / ${depto.torreNombre} / ${depto.numeroDepto} (${depto.nombreCliente})`}</SelectItem>);
                  })}
                </SelectContent>
              </Select>
              <Select onValueChange={setSelectedHistoricalPeriodId} value={selectedHistoricalPeriodId} disabled={isLoadingHistory || availableHistoricalReceipts.length === 0}>
                <SelectTrigger><SelectValue placeholder={isLoadingHistory ? "Buscando..." : "Seleccionar Periodo"} /></SelectTrigger>
                <SelectContent>
                  {availableHistoricalReceipts.map(receipt => (<SelectItem key={receipt.id} value={receipt.id}>{receipt.periodo}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
             {historicalReceiptToPreview ? (
                <>
                 <Button onClick={handleDownloadPdf} disabled={isGeneratingPdf} className="mb-4">
                    {isGeneratingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Download className="mr-2 h-4 w-4"/>}
                    Descargar PDF del Historial
                 </Button>
                 <ReciboPreview
                    id="recibo-preview-historial"
                    selectedCondominio={historicalReceiptToPreview.condominioInfoSnapshot ? { ...historicalReceiptToPreview.condominioInfoSnapshot, logoReciboUrl: generalLogoUrl } : null}
                    currentDepartamento={historicalReceiptToPreview.deptoInfoSnapshot}
                    calculatedReceiptDates={{
                        currentMonthEmissionDate: historicalReceiptToPreview.fechaEmision ? format(historicalReceiptToPreview.fechaEmision.toDate(), 'PPP', { locale: es }) : 'N/A',
                        currentMonthDueDate: historicalReceiptToPreview.fechaVencimiento ? format(historicalReceiptToPreview.fechaVencimiento.toDate(), 'PPP', { locale: es }) : 'N/A',
                    }}
                    isLoadingBillingConfig={false}
                    totalAreaPropiedadesCliente={(historicalReceiptToPreview.deptoInfoSnapshot?.unidades || []).reduce((s: number, u: UnidadInmobiliariaPDF) => s + (u.area || 0), 0)}
                    consumoData={{
                        anterior: `${historicalReceiptToPreview.deptoInfoSnapshot?.lectura_anterior_contometro?.toFixed(3) || 'N/A'} m³`,
                        actual: `${historicalReceiptToPreview.deptoInfoSnapshot?.lectura_actual_contometro?.toFixed(3) || 'N/A'} m³`,
                        total: `${(historicalReceiptToPreview.consumoAguaM3 ?? 0).toFixed(3)} m³`,
                        totalNumerico: historicalReceiptToPreview.consumoAguaM3 ?? 0,
                    }}
                    cargosDelMes={(historicalReceiptToPreview.conceptosAplicados || []).filter((c: any) => c.concepto !== 'Deuda Anterior' && c.concepto !== 'Saldo a Favor')}
                    subtotalMes={(historicalReceiptToPreview.conceptosAplicados || []).filter((c: any) => c.concepto !== 'Deuda Anterior' && c.concepto !== 'Saldo a Favor').reduce((sum: number, c: any) => sum + (c.monto || 0), 0)}
                    deudaAnterior={historicalReceiptToPreview.conceptosAplicados?.find((c: any) => c.concepto === 'Deuda Anterior')?.monto || 0}
                    saldoAFavor={Math.abs(historicalReceiptToPreview.conceptosAplicados?.find((c: any) => c.concepto === 'Saldo a Favor')?.monto || 0)}
                    totalAPagarData={(historicalReceiptToPreview.montoTotal ?? 0).toFixed(2)}
                    precioAguaM3={historicalReceiptToPreview.precioAguaM3 || null}
                    isHistorical={true}
                    lugaresDePago={lugaresDePago}
                 />
                </>
             ) : selectedDeptIdForHistory ? (
                <p className="text-center text-muted-foreground py-6">Selecciona un período del historial para ver el recibo.</p>
             ) : (
                <p className="text-center text-muted-foreground py-6">Selecciona un departamento para ver su historial.</p>
             )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
    
