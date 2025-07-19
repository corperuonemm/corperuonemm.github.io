
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { Building, AlertTriangle, Loader2, Save, Edit3, Trash2, Settings2, CalendarDays, Coins } from "lucide-react"; // Changed DollarSign to Coins
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { doc, getDoc, setDoc, deleteDoc, Timestamp } from 'firebase/firestore';
import { format, addMonths, setDate, isPast, endOfMonth, addDays, getDate as dfnsGetDate, startOfDay } from 'date-fns';
import { es } from 'date-fns/locale';
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { cn } from "@/lib/utils";

interface BillingConfig {
  diaEmision?: number; // 1-31
  diaVencimiento?: number; // 1-31
  diaInicioMorosidad?: number; // 1-31
  montoMoraDiaria?: number;
  plazoCorteServicio?: number; // 0 for Inmediato, 30, 60, 90, or custom days
}

interface FirestoreBillingConfig {
  diaEmision?: number;
  diaVencimiento?: number;
  diaInicioMorosidad?: number;
  montoMoraDiaria?: number;
  plazoCorteServicio?: number;
  updatedAt: Timestamp;
}

interface NextCycleDates {
  emision?: string;
  vencimiento?: string;
  morosidad?: string;
  corte?: string;
  rawEmisionDate?: Date;
}

const dayOptions = Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: (i + 1).toString() }));
const plazoOptions = [
  { value: 0, label: "Inmediato" },
  { value: 30, label: "30 días" },
  { value: 60, label: "60 días" },
  { value: 90, label: "90 días" },
  { value: "otro", label: "Otro (personalizado)" },
];

export default function MiCondominioPage() {
  const auth = useAuth();
  const { role: authRole, loading: authLoading } = auth;
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();

  const [billingConfig, setBillingConfig] = useState<BillingConfig>({});
  const [isEditingDates, setIsEditingDates] = useState(true);
  const [isLoadingConfig, setIsLoadingConfig] = useState(false);
  const [hasEstablishedDates, setHasEstablishedDates] = useState(false);

  const [isCustomPlazoActive, setIsCustomPlazoActive] = useState(false);
  const [customPlazoValue, setCustomPlazoValue] = useState<string>("");

  const [isMonthClosed, setIsMonthClosed] = useState(false);
  const [isLoadingClosureStatus, setIsLoadingClosureStatus] = useState(true);


  const configDocPath = useCallback(() => {
    if (!selectedCondominio?.id) return null;
    return `condominios/${selectedCondominio.id}/configuracion/facturacion`;
  }, [selectedCondominio?.id]);

  const fetchPageData = useCallback(async () => {
    const path = configDocPath();
    if (!path) {
      setBillingConfig({ diaEmision: 1, diaVencimiento: 5, diaInicioMorosidad: 6, montoMoraDiaria: 0, plazoCorteServicio: 30 });
      setIsEditingDates(true); setHasEstablishedDates(false); setIsCustomPlazoActive(false); setCustomPlazoValue("");
      setIsMonthClosed(false); setIsLoadingClosureStatus(false);
      return;
    }
    
    setIsLoadingConfig(true); setIsLoadingClosureStatus(true);
    
    // Fetch Billing Config
    try {
      const docRef = doc(db, path);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data() as FirestoreBillingConfig;
        const loadedPlazo = data.plazoCorteServicio;
        const isPlazoPredefined = plazoOptions.some(opt => typeof opt.value === 'number' && opt.value === loadedPlazo);

        setBillingConfig({ diaEmision: data.diaEmision, diaVencimiento: data.diaVencimiento, diaInicioMorosidad: data.diaInicioMorosidad, montoMoraDiaria: data.montoMoraDiaria, plazoCorteServicio: loadedPlazo });
        setIsCustomPlazoActive(!isPlazoPredefined && typeof loadedPlazo === 'number');
        setCustomPlazoValue((!isPlazoPredefined && typeof loadedPlazo === 'number') ? loadedPlazo.toString() : "");

        setIsEditingDates(false); setHasEstablishedDates(true);
      } else {
        setBillingConfig({ diaEmision: 1, diaVencimiento: 5, diaInicioMorosidad: 6, montoMoraDiaria: 0, plazoCorteServicio: 30 });
        setIsEditingDates(true); setHasEstablishedDates(false); setIsCustomPlazoActive(false); setCustomPlazoValue("");
      }
    } catch (error) {
      console.error("Error fetching billing config:", error);
      toast({ title: "Error", description: "No se pudo cargar la configuración de facturación.", variant: "destructive" });
    } finally {
      setIsLoadingConfig(false);
    }

    // Fetch Closure Status
    const yearMonth = format(new Date(), 'yyyy-MM');
    const cierreDocRef = doc(db, `condominios/${selectedCondominio!.id}/cierres_mes/${yearMonth}`);
    try {
      const cierreDocSnap = await getDoc(cierreDocRef);
      const data = cierreDocSnap.data();
      setIsMonthClosed(cierreDocSnap.exists() && data?.cerrado === true);
    } catch (error) {
      console.error("Error checking for month closure:", error);
      setIsMonthClosed(false);
    } finally {
      setIsLoadingClosureStatus(false);
    }
  }, [configDocPath, toast, selectedCondominio]);

  useEffect(() => {
    if (selectedCondominio?.id) {
      fetchPageData();
    } else {
      setBillingConfig({ diaEmision: 1, diaVencimiento: 5, diaInicioMorosidad: 6, montoMoraDiaria: 0, plazoCorteServicio: 30 });
      setIsEditingDates(true); setHasEstablishedDates(false); setIsCustomPlazoActive(false); setCustomPlazoValue("");
      setIsMonthClosed(false); setIsLoadingClosureStatus(true);
    }
  }, [selectedCondominio?.id, fetchPageData]);

  const handleConfigChange = (field: keyof BillingConfig, value: number | undefined | string) => {
    if (field === 'plazoCorteServicio') {
      if (value === "otro") {
        setIsCustomPlazoActive(true);
        const currentCustom = billingConfig.plazoCorteServicio;
        if (typeof currentCustom === 'number' && !plazoOptions.some(opt => opt.value === currentCustom)) {
             setCustomPlazoValue(currentCustom.toString());
        } else {
            setCustomPlazoValue("15"); 
        }
      } else {
        setIsCustomPlazoActive(false);
        setBillingConfig(prev => ({ ...prev, [field]: value !== undefined ? Number(value) : undefined }));
      }
    } else {
      setBillingConfig(prev => ({ ...prev, [field]: value !== undefined ? Number(value) : undefined }));
    }
  };
  
  const handleCustomPlazoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setCustomPlazoValue(val);
    const numVal = parseInt(val, 10);
    if (!isNaN(numVal) && numVal >= 0) {
      setBillingConfig(prev => ({ ...prev, plazoCorteServicio: numVal }));
    } else {
      setBillingConfig(prev => ({ ...prev, plazoCorteServicio: undefined })); 
    }
  };


  const handleSetDates = async () => {
    const path = configDocPath();
    if (!path) {
      toast({ title: "Error", description: "No hay condominio seleccionado.", variant: "destructive" });
      return;
    }
    
    let finalPlazoCorteServicio = billingConfig.plazoCorteServicio;
    if (isCustomPlazoActive) {
        const customDays = parseInt(customPlazoValue, 10);
        if (isNaN(customDays) || customDays < 0) {
            toast({ title: "Validación", description: "El plazo de corte personalizado debe ser un número de días válido (0 o mayor).", variant: "destructive" });
            return;
        }
        finalPlazoCorteServicio = customDays;
    }

    if (!billingConfig.diaEmision || !billingConfig.diaVencimiento || !billingConfig.diaInicioMorosidad || finalPlazoCorteServicio === undefined || finalPlazoCorteServicio < 0) {
      toast({ title: "Validación", description: "Todos los campos de configuración de días y plazos son obligatorios y deben ser válidos.", variant: "destructive" });
      return;
    }
    if (billingConfig.montoMoraDiaria !== undefined && (isNaN(billingConfig.montoMoraDiaria) || billingConfig.montoMoraDiaria < 0)) {
        toast({ title: "Validación", description: "El monto de mora diaria debe ser un número válido (0 o mayor).", variant: "destructive"});
        return;
    }

    setIsLoadingConfig(true);
    try {
      const dataToSave: FirestoreBillingConfig = {
        diaEmision: billingConfig.diaEmision,
        diaVencimiento: billingConfig.diaVencimiento,
        diaInicioMorosidad: billingConfig.diaInicioMorosidad,
        montoMoraDiaria: billingConfig.montoMoraDiaria === undefined || isNaN(billingConfig.montoMoraDiaria) ? 0 : billingConfig.montoMoraDiaria,
        plazoCorteServicio: finalPlazoCorteServicio,
        updatedAt: Timestamp.now(),
      };
      await setDoc(doc(db, path), dataToSave);
      toast({ title: "Guardado", description: "Configuración de facturación establecida." });
      setIsEditingDates(false);
      setHasEstablishedDates(true);
      setBillingConfig(prev => ({...prev, plazoCorteServicio: finalPlazoCorteServicio}));
    } catch (error) {
      console.error("Error setting billing dates:", error);
      toast({ title: "Error", description: "No se pudo guardar la configuración.", variant: "destructive" });
    } finally {
      setIsLoadingConfig(false);
    }
  };

  const handleEditDates = () => {
    setIsEditingDates(true);
    const currentPlazo = billingConfig.plazoCorteServicio;
    const isPredefined = plazoOptions.some(opt => typeof opt.value === 'number' && opt.value === currentPlazo);
    if (!isPredefined && typeof currentPlazo === 'number') {
        setIsCustomPlazoActive(true);
        setCustomPlazoValue(currentPlazo.toString());
    } else {
        setIsCustomPlazoActive(false);
    }
  };

  const handleClearDates = async () => {
    const path = configDocPath();
    if (!path) return;
    setIsLoadingConfig(true);
    try {
      await deleteDoc(doc(db, path));
      setBillingConfig({ diaEmision: 1, diaVencimiento: 5, diaInicioMorosidad: 6, montoMoraDiaria: 0, plazoCorteServicio: 30 });
      setIsEditingDates(true);
      setHasEstablishedDates(false);
      setIsCustomPlazoActive(false);
      setCustomPlazoValue("");
      toast({ title: "Limpiado", description: "Configuración de facturación borrada." });
    } catch (error) {
      console.error("Error clearing billing dates:", error);
      toast({ title: "Error", description: "No se pudo limpiar la configuración.", variant: "destructive" });
    } finally {
      setIsLoadingConfig(false);
    }
  };

  const configFields: {
    label: string;
    field: keyof BillingConfig;
    type: 'day' | 'plazo' | 'currency'; 
    options?: { value: number | string; label: string }[]; 
    isCustomActive?: boolean;
    customValue?: string;
    onCustomValueChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
    customInputPlaceholder?: string;
  }[] = [
    { label: "DÍA DE EMISIÓN DE RECIBOS", field: "diaEmision", type: 'day' },
    { label: "DÍA DE VENCIMIENTO DE RECIBOS", field: "diaVencimiento", type: 'day' },
    { label: "DÍA DE INICIO DE MOROSIDAD", field: "diaInicioMorosidad", type: 'day' },
    { label: "MONTO DE MORA DIARIA (S/.)", field: "montoMoraDiaria", type: 'currency', customInputPlaceholder: "Ej: 1.50" },
    { 
      label: "PLAZO CORTE DE SERVICIOS (tras vencimiento)", 
      field: "plazoCorteServicio", 
      type: 'plazo', 
      options: plazoOptions,
      isCustomActive: isCustomPlazoActive,
      customValue: customPlazoValue,
      onCustomValueChange: handleCustomPlazoChange,
      customInputPlaceholder: "Ej: 45"
    },
  ];

  const nextCycleDates = useMemo<NextCycleDates | null>(() => {
    if (!billingConfig?.diaEmision || !billingConfig.diaVencimiento || !billingConfig.diaInicioMorosidad || billingConfig.plazoCorteServicio === undefined) {
      return null;
    }
    
    const today = new Date();
    // If the month is closed, the reference date for the next cycle is next month. Otherwise, it's this month.
    const referenceDate = isMonthClosed ? addMonths(today, 1) : today;
    
    const nextMonthYear = referenceDate.getFullYear();
    const nextMonth = referenceDate.getMonth();
    
    const calculateSafeDate = (year: number, month: number, day: number): Date => {
        const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
        const safeDay = Math.min(day, lastDayOfMonth);
        return new Date(year, month, safeDay);
    };

    const emisionDate = calculateSafeDate(nextMonthYear, nextMonth, billingConfig.diaEmision);

    let vencimientoMonth = emisionDate.getMonth();
    let vencimientoYear = emisionDate.getFullYear();
    if (billingConfig.diaVencimiento < billingConfig.diaEmision) {
        const nextVencimientoMonthDate = addMonths(new Date(vencimientoYear, vencimientoMonth, 1), 1);
        vencimientoMonth = nextVencimientoMonthDate.getMonth();
        vencimientoYear = nextVencimientoMonthDate.getFullYear();
    }
    const vencimientoDate = calculateSafeDate(vencimientoYear, vencimientoMonth, billingConfig.diaVencimiento);

    let morosidadMonth = vencimientoDate.getMonth();
    let morosidadYear = vencimientoDate.getFullYear();
    if (billingConfig.diaInicioMorosidad <= billingConfig.diaVencimiento) {
        const nextMorosidadMonthDate = addMonths(new Date(morosidadYear, morosidadMonth, 1), 1);
        morosidadMonth = nextMorosidadMonthDate.getMonth();
        morosidadYear = nextMorosidadMonthDate.getFullYear();
    }
    const morosidadDate = calculateSafeDate(morosidadYear, morosidadMonth, billingConfig.diaInicioMorosidad);
    
    const corteDate = addDays(vencimientoDate, billingConfig.plazoCorteServicio);
    const formatDateFns = (date?: Date) => date ? format(date, "PPP", { locale: es }) : "N/A";

    return {
      emision: formatDateFns(emisionDate),
      vencimiento: formatDateFns(vencimientoDate),
      morosidad: formatDateFns(morosidadDate),
      corte: formatDateFns(corteDate),
      rawEmisionDate: emisionDate,
    };
  }, [billingConfig, isMonthClosed]);

  const isEmissionDateOverdue = useMemo(() => {
    if (!nextCycleDates?.rawEmisionDate || isMonthClosed) {
      return false;
    }
    return isPast(nextCycleDates.rawEmisionDate) && startOfDay(new Date()) >= startOfDay(nextCycleDates.rawEmisionDate);
  }, [nextCycleDates, isMonthClosed]);


  if (isLoadingCondominio || authLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando información...</p>
      </div>
    );
  }

  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor', 'administrador']}>
      <div className="flex flex-col gap-6">
        {!selectedCondominio ? (
          <Card className="max-w-3xl mx-auto w-full shadow-lg rounded-2xl">
            <CardContent className="pt-6">
              <div className="flex flex-col items-center text-center gap-4 py-8">
                <AlertTriangle className="h-12 w-12 text-amber-500" />
                {authRole === 'administrador' ? (
                  <><p className="text-lg font-semibold">No tienes un condominio asignado</p><p className="text-muted-foreground text-justify px-4 sm:px-8">Tu cuenta de administrador no está asignada a ningún condominio.</p></>
                ) : authRole === 'gerente' || authRole === 'supervisor' ? (
                  <><p className="text-lg font-semibold">No has seleccionado un condominio</p><p className="text-muted-foreground text-justify px-4 sm:px-8">Para ver y configurar fechas, primero selecciona un condominio.</p><Link href="/condominio" passHref><Button variant="outline"> Ir a Gestión de Condominios</Button></Link></>
                ) : (
                   <><p className="text-lg font-semibold">Condominio no disponible</p><p className="text-muted-foreground text-justify px-4 sm:px-8">La información del condominio no está disponible.</p></>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="max-w-3xl mx-auto w-full shadow-lg rounded-2xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building className="h-6 w-6 text-primary"/>
                  Condominio Activo: {selectedCondominio.nombre}
                </CardTitle>
                <CardDescription>
                  {selectedCondominio.direccion}
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="max-w-3xl mx-auto w-full shadow-lg rounded-2xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Settings2 className="h-6 w-6 text-primary"/>Configuración de Ciclo de Facturación Mensual</CardTitle>
                <CardDescription>Establece los parámetros para el ciclo de facturación del condominio: <span className="font-semibold text-foreground">{selectedCondominio.nombre}</span>.</CardDescription>
              </CardHeader>
              <CardContent>
                {isLoadingConfig ? (
                  <div className="flex justify-center items-center py-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                ) : (
                  <div className="space-y-6">
                    {!hasEstablishedDates && !isLoadingConfig && (
                      <Alert variant="destructive" className="rounded-2xl">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertTitle>¡Atención!</AlertTitle>
                        <AlertDescription>No se han establecido los parámetros de facturación para este condominio. Por favor, configúralos a continuación.</AlertDescription>
                      </Alert>
                    )}
                    <Table>
                      <TableBody>
                        {configFields.map((item) => (
                          <TableRow key={item.field}>
                            <TableCell className="font-medium w-2/5 py-3 align-top">
                              <Label htmlFor={item.field} className="pt-2 block">{item.label}</Label>
                            </TableCell>
                            <TableCell className="py-3 align-top w-3/5">
                              {item.type === 'day' || item.type === 'plazo' ? (
                                <>
                                  <Select
                                    value={item.isCustomActive ? "otro" : (billingConfig[item.field]?.toString() || "")}
                                    onValueChange={(value) => handleConfigChange(item.field, value)}
                                    disabled={!isEditingDates || isLoadingConfig}
                                  >
                                    <SelectTrigger id={item.field} className="max-w-xs rounded-xl">
                                      <SelectValue placeholder={`Seleccionar ${item.type === 'day' ? 'día' : 'plazo'}`} />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {(item.type === 'day' ? dayOptions : item.options)?.map(opt => (
                                        <SelectItem key={String(opt.value)} value={String(opt.value)}>{opt.label}</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                  {item.isCustomActive && (
                                    <Input
                                      type="number"
                                      placeholder={item.customInputPlaceholder || "Días"}
                                      value={item.customValue}
                                      onChange={item.onCustomValueChange}
                                      disabled={!isEditingDates || isLoadingConfig}
                                      className="mt-2 max-w-xs rounded-xl"
                                      min="0"
                                    />
                                  )}
                                </>
                              ) : item.type === 'currency' ? (
                                 <div className="relative max-w-xs">
                                  <Coins className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                  <Input
                                      id={item.field}
                                      type="number"
                                      step="0.01"
                                      placeholder={item.customInputPlaceholder || "0.00"}
                                      value={billingConfig[item.field]?.toString() || ""}
                                      onChange={(e) => handleConfigChange(item.field, e.target.value ? parseFloat(e.target.value) : undefined)}
                                      disabled={!isEditingDates || isLoadingConfig}
                                      className="pl-10 rounded-xl"
                                      min="0"
                                  />
                                 </div>
                              ) : null}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>

                    <div className="flex flex-col sm:flex-row justify-end gap-3 pt-4 border-t">
                      {isEditingDates ? (
                        <Button onClick={handleSetDates} disabled={isLoadingConfig} className="w-full sm:w-auto">
                          {isLoadingConfig ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                          Establecer Parámetros
                        </Button>
                      ) : (
                        <>
                          <Button onClick={handleClearDates} variant="outline" disabled={isLoadingConfig} className="w-full sm:w-auto">
                            {isLoadingConfig ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                            Limpiar y Editar
                          </Button>
                          <Button onClick={handleEditDates} disabled={isLoadingConfig} className="w-full sm:w-auto">
                            <Edit3 className="mr-2 h-4 w-4" />
                            Editar Parámetros
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {hasEstablishedDates && !isEditingDates && nextCycleDates && (
              <Card className={cn("max-w-3xl mx-auto w-full shadow-lg rounded-2xl transition-all", isEmissionDateOverdue && "border-destructive bg-destructive/5")}>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <CalendarDays className="h-6 w-6 text-primary"/>
                    Fechas para el Ciclo Siguiente (Estimado)
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {isEmissionDateOverdue && (
                      <Alert variant="destructive" className="rounded-xl">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertTitle>Emisión Vencida</AlertTitle>
                        <AlertDescription>
                          La fecha de emisión estimada para este ciclo ha pasado. Por favor, realiza el <Link href="/otros-abonos" className="font-bold underline">Cierre de Mes</Link> para continuar con el siguiente ciclo.
                        </AlertDescription>
                      </Alert>
                  )}
                  <div>
                    <h4 className="font-semibold text-muted-foreground mb-2">Parámetros Configurados:</h4>
                    <ul className="list-disc list-inside space-y-1 text-sm">
                      <li>Día de Emisión: <span className="font-medium">{billingConfig.diaEmision}</span></li>
                      <li>Día de Vencimiento: <span className="font-medium">{billingConfig.diaVencimiento}</span></li>
                      <li>Día de Inicio de Morosidad: <span className="font-medium">{billingConfig.diaInicioMorosidad}</span></li>
                      <li>Monto de Mora Diaria: <span className="font-medium">S/. {billingConfig.montoMoraDiaria?.toFixed(2) || "0.00"}</span></li>
                      <li>Plazo para Corte de Servicio: <span className="font-medium">{billingConfig.plazoCorteServicio === 0 ? "Inmediato" : `${billingConfig.plazoCorteServicio} día(s)`}</span> (después del vencimiento)</li>
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold text-muted-foreground mb-2">Fechas Estimadas:</h4>
                    <ul className="list-disc list-inside space-y-1 text-sm">
                      <li>Fecha de Emisión: <span className="font-medium text-primary">{nextCycleDates.emision}</span></li>
                      <li>Fecha de Vencimiento: <span className="font-medium text-destructive">{nextCycleDates.vencimiento}</span></li>
                      <li>Inicio de Morosidad: <span className="font-medium text-orange-600">{nextCycleDates.morosidad}</span></li>
                      <li>Corte de Servicio (Estimado): <span className="font-medium text-red-700">{nextCycleDates.corte}</span></li>
                    </ul>
                  </div>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>
    </ProtectedRouteClient>
  );
}

