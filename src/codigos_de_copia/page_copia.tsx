// src/app/(authenticated)/recibo-usuario/page.tsx
"use client";
import * as React from 'react';
import Link from 'next/link';
import { ScrollText, AlertTriangle, Building, Loader2, FileDown, Download, UserCircle, Receipt, Printer, Mail, Phone, MapPin, Layers, Building2 as TowerIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { collection, getDocs, query, doc, getDoc, Timestamp } from 'firebase/firestore'; // Added doc, getDoc, Timestamp
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";

// Importaciones para la generación del PDF
import { pdf, Font } from '@react-pdf/renderer';
import { ReciboDocument } from '@/components/ReciboDocument'; // Corrected path

// Definición de interfaces para mantener la claridad del código
interface UnidadInmobiliaria {
  tipo: string;
  numero: string;
  area: number;
}
interface DepartamentoInfo {
  id: string; // Firestore ID (ej: A-101)
  nombreCliente: string;
  numeroDepto: string; // User-entered number (ej: 101)
  unidades: UnidadInmobiliaria[];
  etapaNombre?: string;
  torreNombre?: string;
  correo?: string; 
  celular?: string;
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

interface CalculatedReceiptDates {
    currentMonthEmissionDate?: string;
    currentMonthDueDate?: string;
}


export default function ReciboUsuarioPageCopia() { 
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio: isLoadingCondominioContext } = useCondominio();
  const { toast } = useToast();

  const [registeredDepartamentos, setRegisteredDepartamentos] = React.useState<DepartamentoInfo[]>([]);
  const [isLoadingDepartamentos, setIsLoadingDepartamentos] = React.useState(true);
  const [selectedDepartamentoId, setSelectedDepartamentoId] = React.useState<string | undefined>();
  const [isGenerating, setIsGenerating] = React.useState(false);

  const [billingConfig, setBillingConfig] = React.useState<BillingConfig | null>(null);
  const [isLoadingBillingConfig, setIsLoadingBillingConfig] = React.useState(true);
  const [calculatedReceiptDates, setCalculatedReceiptDates] = React.useState<CalculatedReceiptDates | null>(null);


  const calculateSafeDate = (year: number, month: number, day: number): Date => {
    const date = new Date(year, month, day);
    if (date.getMonth() !== month) { // Day was too high, JS rolled over to next month
        return new Date(year, month + 1, 0); // Get last day of intended month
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

        // Fetch Billing Config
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
                setBillingConfig(null); // No config found
                toast({ title: "Advertencia", description: "No se encontró configuración de facturación para este condominio. Las fechas pueden no ser precisas.", variant: "default" });
            }
        } catch (error) {
            console.error("Error fetching billing config:", error);
            setBillingConfig(null);
            toast({ title: "Error", description: "No se pudo cargar la config. de facturación.", variant: "destructive" });
        } finally {
            setIsLoadingBillingConfig(false);
        }
        
        // Fetch Departments (existing logic)
        const allDepts: DepartamentoInfo[] = [];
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
             // Keep current selection if valid, otherwise if needed: setSelectedDepartamentoId(allDepts[0].id);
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
        const currentMonth = today.getMonth(); // 0-indexed

        const emissionDate = calculateSafeDate(currentYear, currentMonth, billingConfig.diaEmision);
        const dueDate = calculateSafeDate(currentYear, currentMonth, billingConfig.diaVencimiento);
        
        const formatOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' };

        setCalculatedReceiptDates({
            currentMonthEmissionDate: new Intl.DateTimeFormat('es-ES', formatOptions).format(emissionDate),
            currentMonthDueDate: new Intl.DateTimeFormat('es-ES', formatOptions).format(dueDate),
        });
    } else {
        setCalculatedReceiptDates(null); // Clear if config is incomplete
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

  const handleDownloadPdf = async () => {
    setIsGenerating(true);
    
    if (!selectedCondominio || typeof selectedCondominio.nombre !== 'string' ||
        !currentDepartamento || typeof currentDepartamento.nombreCliente !== 'string' || typeof currentDepartamento.id !== 'string'
    ) {
      toast({ 
        title: "Datos Incompletos para PDF", 
        description: "Asegúrate de que el condominio y el departamento estén seleccionados y tengan datos válidos.",
        variant: "destructive",
        duration: 7000 
      });
      setIsGenerating(false);
      return;
    }
    if (!calculatedReceiptDates?.currentMonthEmissionDate || !calculatedReceiptDates?.currentMonthDueDate) {
      toast({ 
        title: "Fechas no Calculadas", 
        description: "No se pudieron calcular las fechas de emisión y vencimiento. Verifica la configuración de facturación del condominio.",
        variant: "destructive",
        duration: 7000 
      });
      setIsGenerating(false);
      return;
    }

    toast({ title: "Generando PDF...", description: "Esto puede tardar unos momentos." });

    try {
      // Font.register({
      //   family: 'Inter',
      //   fonts: [
      //     { src: '/fonts/Inter-Regular.ttf', fontWeight: 400 },
      //     { src: '/fonts/Inter-Medium.ttf', fontWeight: 500 },
      //     { src: '/fonts/Inter-SemiBold.ttf', fontWeight: 600 },
      //     { src: '/fonts/Inter-Bold.ttf', fontWeight: 700 },
      //   ],
      // });
      
      const pdfCondominioData = {
        nombre: selectedCondominio.nombre,
        bancoRecaudacion: selectedCondominio.bancoRecaudacion || "BCP (Ejemplo)",
        cuentaRecaudacion: selectedCondominio.cuentaRecaudacion || "123-4567890-0-00 (Ejemplo)",
      };
      const pdfDepartamentoData = {
        nombreCliente: currentDepartamento.nombreCliente,
        numeroDepto: currentDepartamento.numeroDepto,
        unidades: currentDepartamento.unidades,
        etapaNombre: currentDepartamento.etapaNombre,
        torreNombre: currentDepartamento.torreNombre,
      };

      const docInstance = (
        <ReciboDocument 
          condominio={pdfCondominioData} 
          departamento={pdfDepartamentoData} 
          totalArea={totalAreaPropiedadesCliente}
          receiptEmissionDate={calculatedReceiptDates.currentMonthEmissionDate}
          receiptDueDate={calculatedReceiptDates.currentMonthDueDate}
        />
      );

      const blob = await pdf(docInstance).toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const fileName = `Recibo_${selectedCondominio.nombre.replace(/\s+/g, '_')}_Depto_${currentDepartamento.id.replace(/\s+/g, '_')}.pdf`;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast({ title: "PDF descargado con éxito." });
    } catch (error: any) {
      console.error("Error al generar el PDF:", error);
      toast({ title: "Ocurrió un error inesperado al generar el PDF.", variant: "destructive", description: error.message || String(error) });
    } finally {
      setIsGenerating(false);
    }
  };

  const canDownload = !isLoadingDepartamentos && currentDepartamento && selectedCondominio && !isLoadingCondominioContext && !isGenerating && !isLoadingBillingConfig && calculatedReceiptDates;

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-secondary p-4 rounded-lg shadow-md print:hidden">
        <div className="flex items-center gap-3">
          <ScrollText className="h-7 w-7 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">Recibo Usuario (Copia)</h1>
        </div>
      </div>

      <Card className="mx-auto w-full shadow-lg max-w-4xl print:shadow-none print:border-none print:max-w-full">
        <CardHeader className="print:hidden">
            <CardTitle>Visualización y Descarga de Recibo (Copia)</CardTitle>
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
                 <div className="border-2 border-foreground/20 bg-card text-card-foreground shadow-xl rounded-lg text-base leading-relaxed print:border-none print:shadow-none print:p-0 overflow-hidden">
                    {/* --- Cabecera --- */}
                    <div className="flex flex-row justify-between items-center bg-primary text-primary-foreground p-3 sm:p-4 md:p-5 rounded-t-md print:bg-transparent print:text-black print:border-black overflow-hidden border-b-2 border-foreground/20">
                        <div className="flex items-center space-x-2 sm:space-x-3">
                            <div className="w-12 h-12 sm:w-14 sm:h-14 bg-primary-foreground/20 rounded-md flex items-center justify-center text-primary-foreground text-xs sm:text-sm font-semibold print:bg-gray-200 print:text-black">
                                LOGO
                            </div>
                            <span className="text-lg sm:text-xl md:text-2xl font-bold">{selectedCondominio.nombre}</span>
                        </div>
                        <div className="text-right min-w-0">
                            <p className="text-lg sm:text-xl md:text-2xl font-semibold truncate">RECIBO DE SERVICIOS</p>
                            <p className="text-xs sm:text-sm opacity-90 truncate">Corperuone Servicios Generales S.a.C.S.</p>
                        </div>
                    </div>

                    {/* --- Cuerpo del Recibo (Wrapper con padding) --- */}
                    <div className="p-4 sm:p-6 md:p-8 flow-root"> 
                        {/* --- Cliente y Detalles del Recibo --- */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-6 mb-8">
                            {/* Columna Izquierda: Cliente */}
                            <div className="min-w-0">
                                <h3 className="text-base font-bold uppercase text-primary mb-2 pb-1 border-b-2 border-primary/20 print:text-black print:border-black">Cliente</h3>
                                <p className="text-sm text-foreground"><span className="font-semibold text-foreground/80">Nombre:</span> <span className="font-medium">{currentDepartamento.nombreCliente}</span></p>
                                {(currentDepartamento.etapaNombre && currentDepartamento.etapaNombre !== 'N/A') && (
                                    <p className="text-sm text-foreground"><span className="font-semibold text-foreground/80">Etapa:</span> <span className="font-medium">{currentDepartamento.etapaNombre}</span></p>
                                )}
                                {(currentDepartamento.torreNombre && currentDepartamento.torreNombre !== 'N/A') && (
                                    <p className="text-sm text-foreground"><span className="font-semibold text-foreground/80">Torre:</span> <span className="font-medium">{currentDepartamento.torreNombre}</span></p>
                                )}
                                <p className="text-sm text-foreground"><span className="font-semibold text-foreground/80">Dpto:</span> <span className="font-medium">{currentDepartamento.numeroDepto}</span></p>
                            </div>
                            {/* Columna Derecha: Detalles del Recibo */}
                            <div className="min-w-0 md:text-right">
                                <h3 className="text-base font-bold uppercase text-primary mb-2 pb-1 border-b-2 border-primary/20 print:text-black print:border-black">Detalles del Recibo</h3>
                                <p className="text-sm text-foreground">
                                    <span className="font-semibold text-foreground/80">Fecha Emisión:</span> 
                                    <span className="font-medium"> {isLoadingBillingConfig ? "Cargando..." : calculatedReceiptDates?.currentMonthEmissionDate || 'N/A'}</span>
                                </p>
                                <p className="text-sm text-foreground">
                                    <span className="font-semibold text-foreground/80">Vence:</span> 
                                    <span className="font-medium text-destructive"> {isLoadingBillingConfig ? "Cargando..." : calculatedReceiptDates?.currentMonthDueDate || 'N/A'}</span>
                                </p>
                                {/* Periodo eliminado */}
                            </div>
                        </div>
                        
                        {/* --- Unidades y Verificación de Lectura --- */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-6 mb-6 items-start">
                            {/* Columna Izquierda: Unidades Inmobiliarias */}
                            <div className="space-y-6 min-w-0">
                                <div> 
                                    <h3 className="text-base font-bold uppercase text-primary mb-2 pb-1 border-b-2 border-primary/20 print:text-black print:border-black">Unidades Inmobiliarias</h3>
                                    <div className="overflow-x-auto border-2 border-primary/40 rounded-md shadow-sm print:border-black">
                                        <table className="w-full min-w-[320px] text-left text-sm">
                                            <thead className="bg-primary/10 print:bg-gray-100">
                                                <tr>
                                                    <th className="p-2 sm:p-2.5 font-bold text-primary print:text-black border border-primary/30">Tipo</th>
                                                    <th className="p-2 sm:p-2.5 font-bold text-primary print:text-black border border-primary/30">Número</th>
                                                    <th className="p-2 sm:p-2.5 font-bold text-primary text-right print:text-black border border-primary/30">Área (m²)</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {currentDepartamento.unidades.length > 0 ? (
                                                    currentDepartamento.unidades.map((unidad, index) => (
                                                        <tr key={index} className="border-b border-primary/30 last:border-b-0 hover:bg-muted/50 print:border-gray-300">
                                                            <td className="p-2 sm:p-2.5 capitalize border border-primary/30 print:border-gray-300">{unidad.tipo}</td>
                                                            <td className="p-2 sm:p-2.5 border border-primary/30 print:border-gray-300">{unidad.numero}</td>
                                                            <td className="p-2 sm:p-2.5 text-right border border-primary/30 print:border-gray-300">{Number(unidad.area).toFixed(2)}</td>
                                                        </tr>
                                                    ))
                                                ) : (
                                                    <tr><td colSpan={3} className="p-3 text-center text-muted-foreground border border-primary/30 print:border-gray-300">No hay unidades adicionales.</td></tr>
                                                )}
                                            </tbody>
                                            {currentDepartamento.unidades.length > 0 && (
                                                <tfoot className="bg-primary/10 print:bg-gray-100">
                                                    <tr>
                                                        <td colSpan={2} className="p-2 sm:p-2.5 font-bold text-primary border border-primary/30 print:text-black print:border-gray-300">TOTAL ÁREA PROPIEDADES:</td>
                                                        <td className="p-2 sm:p-2.5 font-bold text-primary text-right border border-primary/30 print:text-black print:border-gray-300">{totalAreaPropiedadesCliente.toFixed(2)} m²</td>
                                                    </tr>
                                                </tfoot>
                                            )}
                                        </table>
                                    </div>
                                </div>
                            </div>
                            {/* Columna Derecha: Verificación de Lectura */}
                            <div className="min-w-0"> 
                                <h3 className="text-base font-bold uppercase text-primary mb-2 pb-1 border-b-2 border-primary/20 print:text-black print:border-black">Verificación de Lectura</h3>
                                <p className="text-xs text-muted-foreground mb-1.5">Foto del contómetro (funcionalidad futura).</p>
                                <div className="w-full aspect-[4/3] bg-muted rounded-lg flex items-center justify-center border-2 border-foreground/10 shadow-sm print:bg-gray-200 print:border-black">
                                    <span className="text-2xl sm:text-3xl md:text-4xl text-muted-foreground/60">FOTO</span>
                                </div>
                                <p className="text-xs text-muted-foreground mt-1.5 text-center">Imagen del contómetro no incluida en esta versión.</p>
                            </div>
                        </div>

                        {/* --- Detalle de Consumo y Detalle de Cargos --- */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-6 mb-6 items-start">
                            {/* Columna Izquierda: Detalle de Consumo */}
                            <div className="space-y-6 min-w-0">
                                <div> 
                                    <h3 className="text-base font-bold uppercase text-primary mb-2 pb-1 border-b-2 border-primary/20 print:text-black print:border-black">Detalle de Consumo (Agua)</h3>
                                    <div className="overflow-x-auto border-2 border-primary/40 rounded-md shadow-sm print:border-black">
                                        <table className="w-full min-w-[320px] text-left text-sm">
                                            <thead className="bg-primary/10 print:bg-gray-100">
                                                <tr><th className="p-2 sm:p-2.5 font-bold text-primary print:text-black border border-primary/30">Concepto</th><th className="p-2 sm:p-2.5 font-bold text-primary text-right print:text-black border border-primary/30">Valor</th></tr>
                                            </thead>
                                            <tbody>
                                                <tr className="border-b border-primary/30 hover:bg-muted/50 print:border-gray-300"><td className="p-2 sm:p-2.5 border border-primary/30 print:border-gray-300">LECT. ANTERIOR</td><td className="p-2 sm:p-2.5 text-right border border-primary/30 print:border-gray-300">120 m³</td></tr>
                                                <tr className="border-b border-primary/30 hover:bg-muted/50 print:border-gray-300"><td className="p-2 sm:p-2.5 border border-primary/30 print:border-gray-300">LECT. ACTUAL</td><td className="p-2 sm:p-2.5 text-right border border-primary/30 print:border-gray-300">135 m³</td></tr>
                                            </tbody>
                                            <tfoot className="bg-primary/10 print:bg-gray-100">
                                                <tr><td className="p-2 sm:p-2.5 font-bold text-primary border border-primary/30 print:text-black print:border-gray-300">CONSUMO TOTAL</td><td className="p-2 sm:p-2.5 font-bold text-primary text-right border border-primary/30 print:text-black print:border-gray-300">15 m³</td></tr>
                                            </tfoot>
                                        </table>
                                    </div>
                                </div>
                            </div>
                            {/* Columna Derecha: Detalle de Cargos */}
                            <div className="min-w-0">
                                <h3 className="text-base font-bold uppercase text-primary mb-2 pb-1 border-b-2 border-primary/20 print:text-black print:border-black">Detalle de Cargos</h3>
                                <div className="overflow-x-auto border-2 border-accent/40 rounded-md shadow-sm print:border-black">
                                    <table className="w-full text-left text-sm">
                                        <thead className="bg-accent/10 print:bg-gray-100">
                                            <tr><th className="p-2 sm:p-2.5 font-bold text-accent-foreground/80 print:text-black border border-accent/30">Concepto</th><th className="p-2 sm:p-2.5 font-bold text-accent-foreground/80 text-right print:text-black border border-accent/30">Monto (S/.)</th></tr>
                                        </thead>
                                        <tbody>
                                            <tr className="border-b border-accent/30 hover:bg-muted/50 print:border-gray-300"><td className="p-2 sm:p-2.5 border border-accent/30 print:border-gray-300">Servicios de administracion</td><td className="p-2 sm:p-2.5 text-right border border-accent/30 print:border-gray-300">80.00</td></tr>
                                            <tr className="border-b border-accent/30 hover:bg-muted/50 print:border-gray-300"><td className="p-2 sm:p-2.5 border border-accent/30 print:border-gray-300">Consumo de agua (15 m³ @ S/. 3.50)</td><td className="p-2 sm:p-2.5 text-right border border-accent/30 print:border-gray-300">52.50</td></tr>
                                            <tr className="border-b border-accent/30 hover:bg-muted/50 print:border-gray-300"><td className="p-2 sm:p-2.5 border border-accent/30 print:border-gray-300">Cuota comision bancaria</td><td className="p-2 sm:p-2.5 text-right border border-accent/30 print:border-gray-300">5.00</td></tr>
                                            <tr className="border-b border-accent/30 hover:bg-muted/50 print:border-gray-300"><td className="p-2 sm:p-2.5 border border-accent/30 print:border-gray-300">Cuota mantenimiento preventivo</td><td className="p-2 sm:p-2.5 text-right border border-accent/30 print:border-gray-300">30.00</td></tr>
                                            <tr className="border-b border-accent/30 hover:bg-muted/50 print:border-gray-300"><td className="p-2 sm:p-2.5 border border-accent/30 print:border-gray-300">Cuota de contingencia</td><td className="p-2 sm:p-2.5 text-right border border-accent/30 print:border-gray-300">15.00</td></tr>
                                            <tr className="border-b border-accent/30 hover:bg-muted/50 print:border-gray-300"><td className="p-2 sm:p-2.5 border border-accent/30 print:border-gray-300">Energia electrica BCI</td><td className="p-2 sm:p-2.5 text-right border border-accent/30 print:border-gray-300">10.00</td></tr>
                                            <tr className="border-b border-accent/30 hover:bg-muted/50 print:border-gray-300"><td className="p-2 sm:p-2.5 border border-accent/30 print:border-gray-300">Energia electrica areas comunes</td><td className="p-2 sm:p-2.5 text-right border border-accent/30 print:border-gray-300">40.00</td></tr>
                                            <tr className="hover:bg-muted/50 print:border-gray-300"><td className="p-2 sm:p-2.5 border border-accent/30 print:border-gray-300">Mantenimiento ascensores</td><td className="p-2 sm:p-2.5 text-right border border-accent/30 print:border-gray-300">25.00</td></tr>
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                        
                        <div className="bg-primary text-primary-foreground flex justify-between items-center p-3 sm:p-4 rounded-lg my-6 shadow-md print:bg-gray-700 print:text-white">
                            <span className="text-base sm:text-lg font-extrabold uppercase">TOTAL A PAGAR</span>
                            <span className="text-base sm:text-lg font-extrabold">S/. 257.50</span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6 mb-8">
                            <div className="min-w-0">
                                <h3 className="text-base font-bold uppercase text-primary mb-2 pb-1 border-b-2 border-primary/20 print:text-black print:border-black">Lugares de Pago</h3>
                                <ul className="list-disc list-inside pl-1 space-y-1 text-sm text-muted-foreground">
                                    <li>Administración del Condominio</li>
                                    <li>Banca por Internet (BCP, Interbank, etc.)</li>
                                </ul>
                                <p className="text-xs text-muted-foreground/80 mt-3">Conserva este recibo para cualquier reclamo.</p>
                            </div>
                            <div className="border-2 border-primary rounded-lg p-3 sm:p-4 text-center bg-primary/10 shadow-sm print:border-black print:bg-gray-100 min-w-0">
                                <h3 className="text-sm font-bold uppercase text-primary mb-1.5 print:text-black">Datos para Pago</h3>
                                <p className="text-sm"><span className="font-semibold">Banco:</span> <span className="font-medium text-foreground">{selectedCondominio.bancoRecaudacion || "BCP (Ejemplo)"}</span></p>
                                <p className="text-sm"><span className="font-semibold">Cuenta:</span> <span className="font-medium text-foreground">{selectedCondominio.cuentaRecaudacion || "123-4567890-0-00 (Ejemplo)"}</span></p>
                            </div>
                        </div>

                        <div className="text-center text-xs text-muted-foreground/80 pt-6 border-t-2 border-foreground/20 mt-8 print:border-black">
                            Corperuone Servicios Generales S.a.C.S. - Todos los derechos reservados.<br />
                            Este es un recibo de ejemplo. Los montos y conceptos son ilustrativos.
                        </div>
                    </div>
                  </div>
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
                    {isGenerating ? 'Generando PDF...' : 'Descargar PDF del Recibo'}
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

