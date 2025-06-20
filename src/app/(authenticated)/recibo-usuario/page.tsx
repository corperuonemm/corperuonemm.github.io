// src/app/(authenticated)/recibo-usuario/page.tsx
"use client";
import * as React from 'react';
import Link from 'next/link';
import { ScrollText, AlertTriangle, Building, Loader2, Download, Mail } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery, doc, getDoc, Timestamp, orderBy } from 'firebase/firestore';
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import type { SuministroAguaDataFirestore, ConceptoHistorialItem as ConceptoGastoData } from '@/app/(authenticated)/facturacion-individual/page';
import type { EtapaData as FirestoreEtapaData } from '@/app/(authenticated)/condominio/[nombre]/etapas/page';
import type { TorreData as FirestoreTorreData } from '@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page';
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import ReciboPreview from '@/components/recibo/ReciboPreview';
import { generateReciboPDF, type ThemeColorsPDF } from '@/lib/pdfGenerator';


// Definición de interfaces para mantener la claridad del código
export interface UnidadInmobiliariaPDF {
  tipo: string;
  numero: string;
  area: number;
}
export interface DepartamentoInfoPDF {
  id: string;
  nombreCliente: string;
  numeroDepto: string; // User-entered number
  unidades: UnidadInmobiliariaPDF[];
  etapaId?: string; 
  torreId?: string;
  etapaNombre?: string;
  torreNombre?: string;
  correo?: string;
  celular?: string;
  url_foto_lectura_actual?: string | null; 
  url_foto_lectura_anterior?: string | null; 
  participacion?: string;
  lectura_actual_contometro?: number | null;
  lectura_anterior_contometro?: number | null;

  // Campos para datos bancarios de etapa/torre
  etapaNombreTitularCuenta?: string | null;
  etapaBancoRecaudacion?: string | null;
  etapaCuentaRecaudacion?: string | null;
  etapaCci?: string | null;
  torreNombreTitularCuenta?: string | null;
  torreBancoRecaudacion?: string | null;
  torreCuentaRecaudacion?: string | null;
  torreCci?: string | null;
}
export interface CondominioInfoPDF {
  nombre: string;
  nombreTitularCuenta?: string | null;
  bancoRecaudacion?: string | null;
  cuentaRecaudacion?: string | null;
  cci?: string | null;
  direccion?: string | null;
  logoReciboUrl?: string | null;
  nivelCobroBancario?: 'condominio' | 'etapa' | 'torre';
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
  totalNumerico: number;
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

  const [suministrosDelMes, setSuministrosDelMes] = React.useState<SuministroAguaDataFirestore[]>([]);
  const [isLoadingSuministros, setIsLoadingSuministros] = React.useState(true);
  const [precioAguaM3DelDeptoActual, setPrecioAguaM3DelDeptoActual] = React.useState<number | null>(null);

  const [conceptosDelMes, setConceptosDelMes] = React.useState<ConceptoGastoData[]>([]);
  const [isLoadingConceptos, setIsLoadingConceptos] = React.useState(true);


  const calculateSafeDate = (year: number, month: number, day: number): Date => {
    const date = new Date(year, month, day);
    if (date.getMonth() !== month) {
        return new Date(year, month + 1, 0);
    }
    return date;
  };

  React.useEffect(() => {
    if (!selectedCondominio || !selectedCondominio.id) {
      setIsLoadingDepartamentos(false); setRegisteredDepartamentos([]); setSelectedDepartamentoId(undefined);
      setBillingConfig(null); setCalculatedReceiptDates(null); setIsLoadingBillingConfig(false);
      setSuministrosDelMes([]); setIsLoadingSuministros(false); setPrecioAguaM3DelDeptoActual(null);
      setConceptosDelMes([]); setIsLoadingConceptos(false);
      return;
    }

    const fetchAllData = async () => {
        setIsLoadingBillingConfig(true); setIsLoadingDepartamentos(true); setIsLoadingSuministros(true); setIsLoadingConceptos(true);

        try { 
            const configDocRef = doc(db, `condominios/${selectedCondominio.id}/configuracion/facturacion`);
            const configSnap = await getDoc(configDocRef);
            if (configSnap.exists()) {
                const data = configSnap.data() as BillingConfigFromDB;
                setBillingConfig({ diaEmision: data.diaEmision, diaVencimiento: data.diaVencimiento });
            } else {
                setBillingConfig(null);
                toast({ title: "Advertencia", description: "No se encontró config. de facturación.", variant: "default" });
            }
        } catch (error) { console.error("Error fetching billing config:", error); setBillingConfig(null); toast({ title: "Error", description: "No se pudo cargar config. de facturación.", variant: "destructive" });
        } finally { setIsLoadingBillingConfig(false); }

        const today = new Date(); const currentYear = today.getFullYear(); const currentMonthStr = (today.getMonth() + 1).toString().padStart(2, '0');
        const currentYearMonth = `${currentYear}-${currentMonthStr}`;

        try {
            const suministrosPath = `condominios/${selectedCondominio.id}/Agua/${currentYearMonth}/Suministros`;
            const qSuministros = firestoreQuery(collection(db, suministrosPath), orderBy("datosReciboAguaUpdatedAt", "desc"));
            const suministrosSnapshot = await getDocs(qSuministros);
            const fetchedSuministros: SuministroAguaDataFirestore[] = suministrosSnapshot.docs.map(docSnap => ({
                ...(docSnap.data() as SuministroAguaDataFirestore),
                numeroSuministroPrincipal: docSnap.id, 
            }));
            setSuministrosDelMes(fetchedSuministros);
            if (fetchedSuministros.length === 0) {
                 toast({ title: "Advertencia", description: "No hay suministros de agua registrados para este mes. El costo del agua no se calculará.", variant: "default"});
            }
        } catch (error) {
            console.error("Error fetching suministros de agua:", error); setSuministrosDelMes([]);
            toast({ title: "Error al Cargar Suministros", description: "No se pudieron obtener los suministros de agua.", variant: "destructive" });
        } finally { setIsLoadingSuministros(false); }

        const conceptosItemsPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}/items`;
        const conceptosCollRef = collection(db, conceptosItemsPath);
        const qConceptos = firestoreQuery(conceptosCollRef, orderBy("fechaCreacion", "asc"));
        try {
            const conceptosSnap = await getDocs(qConceptos);
            const fetchedConceptos: ConceptoGastoData[] = conceptosSnap.docs.map(d => ({ id: d.id, ...d.data() } as ConceptoGastoData));
            setConceptosDelMes(fetchedConceptos);
        } catch (error) {
            console.error("Error fetching conceptos del mes:", error);
            setConceptosDelMes([]);
            toast({ title: "Error al Cargar Conceptos de Gasto", variant: "destructive" });
        } finally { setIsLoadingConceptos(false); }

        const allDepts: DepartamentoInfoPDF[] = [];
        try {
          const etapasCollectionRef = collection(db, "condominios", selectedCondominio.id!, "etapas");
          const etapasSnapshot = await getDocs(etapasCollectionRef);
          for (const etapaDoc of etapasSnapshot.docs) {
            const etapaDataFirestore = etapaDoc.data() as FirestoreEtapaData; 
            const torresCollectionRef = collection(db, "condominios", selectedCondominio.id!, "etapas", etapaDoc.id, "torres");
            const torresSnapshot = await getDocs(torresCollectionRef);
            for (const torreDoc of torresSnapshot.docs) {
              const torreDataFirestore = torreDoc.data() as FirestoreTorreData; 
              const deptosCollectionRef = collection(db, "condominios", selectedCondominio.id!, "etapas", etapaDoc.id, "torres", torreDoc.id, "departamentos");
              const deptosSnapshot = await getDocs(deptosCollectionRef);
              deptosSnapshot.forEach((deptoDocSnap) => {
                const data = deptoDocSnap.data() as FirestoreDepartamentoData;
                let participacionString = "0.00";
                if (selectedCondominio?.porcentaje && selectedCondominio?.metrajeCondominio && selectedCondominio.metrajeCondominio > 0 && data.unidadesAdicionales) {
                    const totalMetrosDept = data.unidadesAdicionales.reduce((sum, u) => sum + (Number(u.metrosCuadrados) || 0), 0);
                    if (totalMetrosDept > 0) {
                        const percentage = (totalMetrosDept / selectedCondominio.metrajeCondominio) * 100;
                        participacionString = String(Number(percentage.toFixed(4)));
                    }
                }

                const deptoInfo: DepartamentoInfoPDF = {
                  id: deptoDocSnap.id, etapaId: etapaDoc.id, torreId: torreDoc.id,
                  nombreCliente: data.propietarioNombre, numeroDepto: data.numero,
                  unidades: (data.unidadesAdicionales || []).map(u => ({ tipo: u.tipo, numero: u.numero, area: u.metrosCuadrados })),
                  etapaNombre: etapaDataFirestore.nombre?.replace(/^Etapa\s+/i, '').trim() || 'N/A',
                  torreNombre: torreDataFirestore.nombre?.replace(/^Torre\s+/i, '').trim() || 'N/A',
                  correo: data.correo, celular: data.celular,
                  url_foto_lectura_actual: data.url_foto_lectura_actual || null, 
                  url_foto_lectura_anterior: data.url_foto_lectura_anterior || null,
                  participacion: participacionString,
                  lectura_actual_contometro: data.lectura_actual_contometro, lectura_anterior_contometro: data.lectura_anterior_contometro,
                  etapaNombreTitularCuenta: null, etapaBancoRecaudacion: null, etapaCuentaRecaudacion: null, etapaCci: null,
                  torreNombreTitularCuenta: null, torreBancoRecaudacion: null, torreCuentaRecaudacion: null, torreCci: null,
                };

                if (selectedCondominio?.nivelCobroBancario === 'etapa' && etapaDataFirestore.ingresarDetallesBancariosEtapa) {
                    deptoInfo.etapaNombreTitularCuenta = etapaDataFirestore.nombreTitularCuentaEtapa || null;
                    deptoInfo.etapaBancoRecaudacion = etapaDataFirestore.bancoRecaudacionEtapa || null;
                    deptoInfo.etapaCuentaRecaudacion = etapaDataFirestore.cuentaRecaudacionEtapa || null;
                    deptoInfo.etapaCci = etapaDataFirestore.cciEtapa || null;
                }
                if (selectedCondominio?.nivelCobroBancario === 'torre' && torreDataFirestore.ingresarDetallesBancariosTorre) {
                    deptoInfo.torreNombreTitularCuenta = torreDataFirestore.nombreTitularCuentaTorre || null;
                    deptoInfo.torreBancoRecaudacion = torreDataFirestore.bancoRecaudacionTorre || null;
                    deptoInfo.torreCuentaRecaudacion = torreDataFirestore.cuentaRecaudacionTorre || null;
                    deptoInfo.torreCci = torreDataFirestore.cciTorre || null;
                }
                allDepts.push(deptoInfo);
              });
            }
          }
          allDepts.sort((a,b) => {
            const etapaComp = (a.etapaNombre || '').localeCompare(b.etapaNombre || ''); if (etapaComp !== 0) return etapaComp;
            const torreComp = (a.torreNombre || '').localeCompare(b.torreNombre || ''); if (torreComp !== 0) return torreComp;
            return (a.numeroDepto || '').localeCompare(b.numeroDepto || '');
          });
          setRegisteredDepartamentos(allDepts);
          if (allDepts.length > 0 && !allDepts.find(d => d.id === selectedDepartamentoId)) { /* setSelectedDepartamentoId(allDepts[0].id); */ }
          else if (allDepts.length === 0) { setSelectedDepartamentoId(undefined); }
        } catch (error) { console.error("Error fetching departamentos:", error); toast({ title: "Error al Cargar Departamentos", variant: "destructive" }); setRegisteredDepartamentos([]); setSelectedDepartamentoId(undefined);
        } finally { setIsLoadingDepartamentos(false); }
      };
      fetchAllData();
  }, [selectedCondominio, toast, selectedDepartamentoId]);

  React.useEffect(() => {
    if (billingConfig && billingConfig.diaEmision && billingConfig.diaVencimiento) {
        const today = new Date(); const currentYear = today.getFullYear(); const currentMonth = today.getMonth();
        const emissionDate = calculateSafeDate(currentYear, currentMonth, billingConfig.diaEmision);
        const dueDate = calculateSafeDate(currentYear, currentMonth, billingConfig.diaVencimiento);
        const formatOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' };
        setCalculatedReceiptDates({
            currentMonthEmissionDate: new Intl.DateTimeFormat('es-ES', formatOptions).format(emissionDate),
            currentMonthDueDate: new Intl.DateTimeFormat('es-ES', formatOptions).format(dueDate),
        });
    } else { setCalculatedReceiptDates(null); }
  }, [billingConfig]);

  const currentDepartamento = React.useMemo(() =>
    registeredDepartamentos.find(d => d.id === selectedDepartamentoId),
    [selectedDepartamentoId, registeredDepartamentos]
  );

  React.useEffect(() => {
    if (currentDepartamento?.etapaId && suministrosDelMes.length > 0 && !isLoadingSuministros) {
      let foundPrice: number | null = null;
      let foundSuministroGeneral = false;
      // Prioritize suministro general for the etapa
      for (const suministro of suministrosDelMes) {
        if (suministro.lecturasEtapas?.some(et => et.etapaId === currentDepartamento.etapaId)) {
          if (suministro.precioAguaM3Calculado !== undefined && suministro.precioAguaM3Calculado !== null) {
            foundPrice = suministro.precioAguaM3Calculado;
            foundSuministroGeneral = true;
            break; 
          }
        }
      }
      // If no general suministro for etapa, check if any AC/Garita under *any* suministro services this etapa (less direct, more of a fallback)
      if (!foundSuministroGeneral) {
          for (const suministro of suministrosDelMes) {
              const acMatch = suministro.lecturasAreasComunes?.some(ac => ac.etapaId === currentDepartamento.etapaId);
              const gaMatch = suministro.lecturasGaritas?.some(ga => ga.etapaId === currentDepartamento.etapaId);
              if (acMatch || gaMatch) {
                 if (suministro.precioAguaM3Calculado !== undefined && suministro.precioAguaM3Calculado !== null) {
                    foundPrice = suministro.precioAguaM3Calculado;
                    break;
                 }
              }
          }
      }

      setPrecioAguaM3DelDeptoActual(foundPrice);
      if (foundPrice === null && suministrosDelMes.length > 0) {
         toast({ title: "Precio de Agua No Encontrado", description: `No se encontró un precio de agua específico para la etapa ${currentDepartamento.etapaNombre}. Se usará N/A.`, variant: "default"});
      }
    } else if (!isLoadingSuministros && suministrosDelMes.length > 0 && !currentDepartamento?.etapaId) {
       setPrecioAguaM3DelDeptoActual(null); 
    } else if (!isLoadingSuministros && suministrosDelMes.length === 0) {
       setPrecioAguaM3DelDeptoActual(null);
    }
  }, [currentDepartamento, suministrosDelMes, isLoadingSuministros, toast]);

  const totalAreaPropiedadesCliente = React.useMemo(() => {
    if (!currentDepartamento?.unidades) return 0;
    return currentDepartamento.unidades.reduce((sum, unidad) => sum + (Number(unidad.area) || 0), 0);
  }, [currentDepartamento]);

  const consumoDataCalculado = React.useMemo<ConsumoData>(() => {
    if (!currentDepartamento) return { anterior: "Sin Lectura", actual: "Sin Lectura", total: "0 m³", totalNumerico: 0 };
    const lecturaActualNum = currentDepartamento.lectura_actual_contometro; const lecturaAnteriorNum = currentDepartamento.lectura_anterior_contometro;

    const formatReading = (val?: number | null) => (typeof val === 'number' && !isNaN(val)) ? `${String(Number(val.toFixed(3)))} m³` : "Sin Lectura";
    const actualStr = formatReading(lecturaActualNum);
    const anteriorStr = formatReading(lecturaAnteriorNum);

    let totalStr = "0 m³"; let totalNum = 0;
    if (typeof lecturaActualNum === 'number' && typeof lecturaAnteriorNum === 'number' && !isNaN(lecturaActualNum) && !isNaN(lecturaAnteriorNum)) {
      const consumo = lecturaActualNum - lecturaAnteriorNum;
      if (consumo >= 0) { totalNum = consumo; totalStr = `${String(Number(consumo.toFixed(3)))} m³`; }
      else { totalStr = "Inválido"; }
    } else if (actualStr !== "Sin Lectura" && anteriorStr === "Sin Lectura") { totalStr = "N/A"; }
      else if (actualStr === "Sin Lectura" && anteriorStr !== "Sin Lectura") { totalStr = "N/A"; }
    return { anterior: anteriorStr, actual: actualStr, total: totalStr, totalNumerico: totalNum };
  }, [currentDepartamento]);

  const cargosDataDinamicos = React.useMemo<CargoItem[]>(() => {
    const cargos: CargoItem[] = [];
    if (!currentDepartamento || !selectedCondominio) return cargos;

    const precioM3ActualParaCalculo = (precioAguaM3DelDeptoActual !== null && precioAguaM3DelDeptoActual > 0) ? precioAguaM3DelDeptoActual : 0;
    const consumoTotalNumericoStr = String(Number(consumoDataCalculado.totalNumerico.toFixed(3)));
    const montoConsumoAgua = consumoDataCalculado.totalNumerico * precioM3ActualParaCalculo;

    if (precioM3ActualParaCalculo > 0 && consumoDataCalculado.totalNumerico > 0) {
      const conceptoAgua = `Consumo de agua (${consumoTotalNumericoStr} m³ @ S/. ${precioM3ActualParaCalculo.toFixed(3)} por m³)`;
      cargos.push({ concepto: conceptoAgua, monto: montoConsumoAgua.toFixed(2) });
    }

    conceptosDelMes.forEach(concepto => {
      let aplica = false;
      if (concepto.aplicableA === 'condominio') { aplica = true; }
      else if (concepto.aplicableA === 'etapa' && concepto.etapasSeleccionadasIds?.includes(currentDepartamento.etapaId || "")) { aplica = true; }
      else if (concepto.aplicableA === 'torre' && concepto.etapaUnicaFiltroTorresId === currentDepartamento.etapaId && concepto.torresSeleccionadasIds?.includes(currentDepartamento.torreId || "")) { aplica = true; }

      if (aplica) {
        let montoCalculadoConcepto = 0;

        if (concepto.tipoConcepto === 'suministro_agua' && Array.isArray(concepto.suministrosParaConcepto)) {
            (concepto.suministrosParaConcepto).forEach(suministroConcepto => {
                const precioSuministroDelConcepto = suministroConcepto.precioAguaM3CalculadoDelSuministro;
                if (Array.isArray(suministroConcepto.lecturasDetalladasParaEsteConcepto)) {
                    suministroConcepto.lecturasDetalladasParaEsteConcepto.forEach(lecturaDetallada => {
                        let aplicaLecturaDetalladaADepto = false;
                        
                        if (lecturaDetallada.unidadId) {
                           const [tipoUnidadKey, idEtapaDeLectura, nombreEspecificoUnidad] = lecturaDetallada.unidadId.split(':');
                           if (idEtapaDeLectura === currentDepartamento.etapaId) {
                               aplicaLecturaDetalladaADepto = true;
                           }
                        }

                        if (aplicaLecturaDetalladaADepto) {
                           if (typeof lecturaDetallada.monto === 'number' && !isNaN(lecturaDetallada.monto)) {
                               montoCalculadoConcepto += lecturaDetallada.monto;
                           } else if (typeof lecturaDetallada.consumoM3 === 'number' && !isNaN(lecturaDetallada.consumoM3) && typeof precioSuministroDelConcepto === 'number' && precioSuministroDelConcepto > 0) {
                               montoCalculadoConcepto += (lecturaDetallada.consumoM3 * precioSuministroDelConcepto);
                           }
                        }
                    });
                }
            });
        } else if (concepto.tipoCalculoMonto === 'porcentaje' && typeof concepto.montoGasto === 'number' && !isNaN(concepto.montoGasto)) {
          const participacionNum = parseFloat(currentDepartamento.participacion || "0");
          if (!isNaN(participacionNum) && participacionNum > 0) {
            montoCalculadoConcepto = (participacionNum / 100) * concepto.montoGasto;
          }
        } else if (concepto.tipoCalculoMonto === 'division') {
           montoCalculadoConcepto = (typeof concepto.montoPorDepartamentoCalculado === 'number' && !isNaN(concepto.montoPorDepartamentoCalculado))
             ? concepto.montoPorDepartamentoCalculado
             : 0;
        }

        let nombreConceptoDisplay = concepto.conceptoGeneral;
        if (concepto.tipoConcepto === 'suministro_energia' && concepto.numeroSuministro) {
             nombreConceptoDisplay += ` (Suministro: ${concepto.numeroSuministro})`;
        }

        if (montoCalculadoConcepto > 0.001) { // Avoid adding zero or near-zero amounts
          cargos.push({ concepto: nombreConceptoDisplay, monto: montoCalculadoConcepto.toFixed(2) });
        }
      }
    });
    return cargos;
  }, [currentDepartamento, selectedCondominio, conceptosDelMes, precioAguaM3DelDeptoActual, consumoDataCalculado.totalNumerico]);

  const totalAPagarDataDinamico = React.useMemo<string>(() => {
    return cargosDataDinamicos.reduce((sum, cargo) => sum + parseFloat(cargo.monto), 0).toFixed(2);
  }, [cargosDataDinamicos]);


  const hslToRgb = (hslStr: string): [number, number, number] => {
    if (!hslStr || typeof hslStr !== 'string') return [0, 0, 0];
    const parts = hslStr.match(/(\d+(\.?\d+)?)/g);
    if (!parts || parts.length < 3) return [0, 0, 0];

    const h = parseFloat(parts[0]);
    const s = parseFloat(parts[1]) / 100;
    const l = parseFloat(parts[2]) / 100;

    if (isNaN(h) || isNaN(s) || isNaN(l)) return [0, 0, 0];

    let c = (1 - Math.abs(2 * l - 1)) * s;
    let x = c * (1 - Math.abs((h / 60) % 2 - 1));
    let m = l - c / 2;
    let r = 0, g = 0, b = 0;

    if (0 <= h && h < 60) { r = c; g = x; b = 0; }
    else if (60 <= h && h < 120) { r = x; g = c; b = 0; }
    else if (120 <= h && h < 180) { r = 0; g = c; b = x; }
    else if (180 <= h && h < 240) { r = 0; g = x; b = c; }
    else if (240 <= h && h < 300) { r = x; g = 0; b = c; }
    else if (300 <= h && h < 360) { r = c; g = 0; b = x; }

    r = Math.round((r + m) * 255);
    g = Math.round((g + m) * 255);
    b = Math.round((b + m) * 255);

    return [r, g, b];
  };

  const handleDownloadPdf = async () => {
    if (!selectedCondominio || !currentDepartamento || !calculatedReceiptDates?.currentMonthEmissionDate || !calculatedReceiptDates?.currentMonthDueDate) {
      toast({ title: "Datos incompletos", description: "No se pueden generar el PDF sin todos los datos necesarios.", variant: "destructive" }); return;
    }
    setIsGeneratingPdf(true); toast({ title: "Generando PDF..." });

    const computedStyle = getComputedStyle(document.documentElement);
    const themeColorsForPDF: ThemeColorsPDF = {
      primary: hslToRgb(computedStyle.getPropertyValue('--primary').trim()),
      primaryForeground: hslToRgb(computedStyle.getPropertyValue('--primary-foreground').trim()),
      secondaryRgb: hslToRgb(computedStyle.getPropertyValue('--secondary').trim()),
      secondaryForeground: hslToRgb(computedStyle.getPropertyValue('--secondary-foreground').trim()),
      mutedRgb: hslToRgb(computedStyle.getPropertyValue('--muted').trim()),
      mutedForeground: hslToRgb(computedStyle.getPropertyValue('--muted-foreground').trim()),
      accent: hslToRgb(computedStyle.getPropertyValue('--accent').trim()),
      accentForeground: hslToRgb(computedStyle.getPropertyValue('--accent-foreground').trim()),
      foregroundRgb: hslToRgb(computedStyle.getPropertyValue('--foreground').trim()),
      borderRgb: hslToRgb(computedStyle.getPropertyValue('--border').trim()),
    };

    const condominioDataForPDF: CondominioInfoPDF = {
      nombre: selectedCondominio.nombre,
      nombreTitularCuenta: selectedCondominio.nombreTitularCuenta,
      bancoRecaudacion: selectedCondominio.bancoRecaudacion,
      cuentaRecaudacion: selectedCondominio.cuentaRecaudacion,
      cci: selectedCondominio.cci,
      direccion: selectedCondominio.direccion,
      logoReciboUrl: selectedCondominio.logoReciboUrl,
      nivelCobroBancario: selectedCondominio.nivelCobroBancario,
    };

    try {
      const doc = await generateReciboPDF({
        condominio: condominioDataForPDF,
        departamento: currentDepartamento,
        receiptDates: calculatedReceiptDates,
        totalArea: totalAreaPropiedadesCliente,
        consumo: consumoDataCalculado,
        cargos: cargosDataDinamicos,
        totalAPagar: totalAPagarDataDinamico,
        themeColors: themeColorsForPDF,
      });

      if (doc) {
        doc.save(`Recibo_${(currentDepartamento.nombreCliente || "Cliente").replace(/\s+/g, '_')}_Depto_${currentDepartamento.numeroDepto}.pdf`);
        toast({ title: "PDF Generado" });
      } else {
        toast({ title: "Error al Generar PDF", description: "No se pudo crear el documento PDF.", variant: "destructive" });
      }
    } catch (error: any) {
        console.error("Error al generar PDF:", error);
        toast({ title: "Error al Generar PDF", description: error.message || "Ocurrió un error inesperado.", variant: "destructive" });
    } finally {
        setIsGeneratingPdf(false);
    }
  };


  const handleSendEmail = () => {
      if (!currentDepartamento?.correo) {
          toast({ title: "Correo no disponible", description: "Este departamento no tiene un correo electrónico registrado.", variant: "destructive"});
          return;
      }
      const subject = `Recibo de Servicios - Condominio ${selectedCondominio?.nombre || ''} - Depto ${currentDepartamento.numeroDepto}`;
      const body = `Estimado(a) ${currentDepartamento.nombreCliente || 'Residente'},\n\nAdjunto encontrará su recibo de servicios para el departamento ${currentDepartamento.numeroDepto}.\n\nSaludos,\nLa Administración\nCondominio ${selectedCondominio?.nombre || ''}`;
      const mailtoLink = `mailto:${currentDepartamento.correo}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      window.location.href = mailtoLink;
      toast({ title: "Cliente de Correo Abierto", description: "Prepara el correo y adjunta el PDF descargado."});
  };
  const canDownloadOrEmail = !isLoadingDepartamentos && currentDepartamento && selectedCondominio && !isLoadingCondominioContext && !isLoadingBillingConfig && calculatedReceiptDates && !isLoadingSuministros && !isLoadingConceptos && !isGeneratingPdf;

  const condominioParaPreview: CondominioInfoPDF | null = selectedCondominio ? {
      nombre: selectedCondominio.nombre,
      direccion: selectedCondominio.direccion,
      nombreTitularCuenta: selectedCondominio.nombreTitularCuenta,
      bancoRecaudacion: selectedCondominio.bancoRecaudacion,
      cuentaRecaudacion: selectedCondominio.cuentaRecaudacion,
      cci: selectedCondominio.cci,
      logoReciboUrl: selectedCondominio.logoReciboUrl,
      nivelCobroBancario: selectedCondominio.nivelCobroBancario,
   } : null;


  return (
    <ProtectedRouteClient>
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-lg shadow-md print:hidden">
          <div className="flex items-center gap-3"> <ScrollText className="h-7 w-7 text-primary" /> <h1 className="text-2xl font-bold text-foreground">Recibo Usuario</h1> </div>
        </div>
        <Card className="mx-auto w-full shadow-lg max-w-4xl print:shadow-none print:border-none print:max-w-full">
          <CardHeader className="print:hidden"> <CardTitle>Visualización y Descarga de Recibo</CardTitle> <CardDescription> Selecciona un departamento para ver sus detalles y luego generar el recibo en formato PDF. </CardDescription> </CardHeader>
          <CardContent className="pt-6">
            {isLoadingCondominioContext ? ( <div className="flex flex-col items-center justify-center h-40 print:hidden"> <Loader2 className="h-8 w-8 animate-spin text-primary mb-3" /> <p className="text-muted-foreground">Cargando datos del condominio...</p> </div>
            ) : !selectedCondominio ? ( <div className="flex flex-col items-center text-center gap-4 py-8 print:hidden"> <AlertTriangle className="h-12 w-12 text-amber-500" /> <p className="text-lg font-semibold">No has seleccionado un condominio</p> {role === 'gerente' && ( <Link href="/condominio" passHref> <Button variant="outline"><Building className="mr-2 h-4 w-4" /> Ir a Gestión de Condominios</Button> </Link> )} </div>
            ) : (
              <>
                <div className="grid grid-cols-1 items-center gap-2 mb-6 print:hidden">
                  <Select onValueChange={setSelectedDepartamentoId} value={selectedDepartamentoId} disabled={isLoadingDepartamentos || registeredDepartamentos.length === 0}>
                    <SelectTrigger className="flex-1 min-w-[200px] text-sm">
                      <SelectValue placeholder={ isLoadingDepartamentos ? "Cargando departamentos..." : registeredDepartamentos.length === 0 ? "No hay deptos registrados" : "Seleccionar Departamento" } />
                    </SelectTrigger>
                    <SelectContent>
                      {registeredDepartamentos.length === 0 && !isLoadingDepartamentos && ( <div className="p-2 text-sm text-muted-foreground text-center">No hay departamentos para este condominio.</div> )}
                      {registeredDepartamentos.map((depto) => ( <SelectItem key={depto.id} value={depto.id} className="text-sm"> {`Etapa ${depto.etapaNombre || 'N/A'} - Torre ${depto.torreNombre || 'N/A'} - Depto ${depto.numeroDepto} (${depto.nombreCliente})`} </SelectItem> ))}
                    </SelectContent>
                  </Select>
                </div>
                {(isLoadingDepartamentos || isLoadingBillingConfig || isLoadingSuministros || isLoadingConceptos) && selectedCondominio ? (
                  <div className="flex justify-center items-center py-8 print:hidden"> <Loader2 className="h-8 w-8 animate-spin text-primary" /> <p className="ml-3 text-muted-foreground">Cargando detalles...</p> </div>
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
                      precioAguaM3={precioAguaM3DelDeptoActual} 
                    />
                ) : ( <p className="text-center text-muted-foreground py-6 print:hidden"> {selectedCondominio && registeredDepartamentos.length > 0 ? 'Selecciona un departamento para ver su recibo.' : selectedCondominio && registeredDepartamentos.length === 0 && !isLoadingBillingConfig && !isLoadingDepartamentos && !isLoadingSuministros && !isLoadingConceptos ? 'No hay departamentos registrados.' : 'Selecciona un condominio.' } </p> )}
                {currentDepartamento && selectedCondominio && (
                   <CardFooter className="pt-8 flex flex-col sm:flex-row justify-end gap-3 print:hidden">
                      <Button onClick={handleSendEmail} disabled={!canDownloadOrEmail || !currentDepartamento?.correo} className="w-full sm:w-auto text-base py-3 px-6" size="lg" variant="outline"> <Mail className="mr-2 h-5 w-5" /> Enviar por Correo </Button>
                      <Button onClick={handleDownloadPdf} disabled={!canDownloadOrEmail || isGeneratingPdf} className="w-full sm:w-auto text-base py-3 px-6" size="lg"> {isGeneratingPdf ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Download className="mr-2 h-5 w-5" />} {isGeneratingPdf ? 'Generando PDF...' : 'Descargar PDF'} </Button>
                  </CardFooter>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </ProtectedRouteClient>
  );
}
