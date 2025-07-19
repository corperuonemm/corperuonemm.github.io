
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { Building, AlertTriangle, Loader2, Save, Edit3, Trash2, Settings2, CalendarDays, Coins } from "lucide-react";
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
import { format, startOfDay, isPast, subMonths } from 'date-fns';
import { es } from 'date-fns/locale';
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';

interface BillingConfig {
  fechaEmision?: Date;
  fechaVencimiento?: Date;
  fechaInicioMorosidad?: Date;
  montoMoraDiaria?: number;
  plazoCorteServicio?: number;
}

interface FirestoreBillingConfig {
  fechaEmision?: Timestamp;
  fechaVencimiento?: Timestamp;
  fechaInicioMorosidad?: Timestamp;
  montoMoraDiaria?: number;
  plazoCorteServicio?: number;
  updatedAt: Timestamp;
}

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
      setBillingConfig({ montoMoraDiaria: 0, plazoCorteServicio: 30 });
      setIsEditingDates(true); setHasEstablishedDates(false); setIsCustomPlazoActive(false); setCustomPlazoValue("");
      setIsMonthClosed(false); setIsLoadingClosureStatus(false);
      return;
    }
    
    setIsLoadingConfig(true); setIsLoadingClosureStatus(true);
    
    try {
      const configDocRef = doc(db, path);
      const [configSnap, cierreSnap] = await Promise.all([
        getDoc(configDocRef),
        getDoc(doc(db, `condominios/${selectedCondominio!.id}/cierres_mes/${format(new Date(), 'yyyy-MM')}`))
      ]);

      if (configSnap.exists()) {
        const data = configSnap.data() as FirestoreBillingConfig;
        const loadedPlazo = data.plazoCorteServicio;
        const isPlazoPredefined = plazoOptions.some(opt => typeof opt.value === 'number' && opt.value === loadedPlazo);

        setBillingConfig({
          fechaEmision: data.fechaEmision?.toDate(),
          fechaVencimiento: data.fechaVencimiento?.toDate(),
          fechaInicioMorosidad: data.fechaInicioMorosidad?.toDate(),
          montoMoraDiaria: data.montoMoraDiaria,
          plazoCorteServicio: loadedPlazo
        });

        setIsCustomPlazoActive(!isPlazoPredefined && typeof loadedPlazo === 'number');
        setCustomPlazoValue((!isPlazoPredefined && typeof loadedPlazo === 'number') ? loadedPlazo.toString() : "");

        setIsEditingDates(false); setHasEstablishedDates(true);
      } else {
        setBillingConfig({ montoMoraDiaria: 0, plazoCorteServicio: 30 });
        setIsEditingDates(true); setHasEstablishedDates(false); setIsCustomPlazoActive(false); setCustomPlazoValue("");
      }

      setIsMonthClosed(cierreSnap.exists() && cierreSnap.data()?.cerrado === true);
    } catch (error) {
      console.error("Error fetching billing config:", error);
      toast({ title: "Error", description: "No se pudo cargar la configuración de facturación.", variant: "destructive" });
    } finally {
      setIsLoadingConfig(false);
      setIsLoadingClosureStatus(false);
    }
  }, [configDocPath, toast, selectedCondominio]);

  useEffect(() => {
    if (selectedCondominio?.id) {
      fetchPageData();
    } else {
      setBillingConfig({ montoMoraDiaria: 0, plazoCorteServicio: 30 });
      setIsEditingDates(true); setHasEstablishedDates(false); setIsCustomPlazoActive(false); setCustomPlazoValue("");
      setIsLoadingClosureStatus(true);
    }
  }, [selectedCondominio?.id, fetchPageData]);

  const handleDateChange = (field: keyof BillingConfig, value: Date | undefined) => {
    setBillingConfig(prev => ({ ...prev, [field]: value }));
  };
  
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

    if (!billingConfig.fechaEmision || !billingConfig.fechaVencimiento || !billingConfig.fechaInicioMorosidad || finalPlazoCorteServicio === undefined || finalPlazoCorteServicio < 0) {
      toast({ title: "Validación", description: "Todas las fechas y el plazo de corte son obligatorios y deben ser válidos.", variant: "destructive" });
      return;
    }
    if (billingConfig.montoMoraDiaria !== undefined && (isNaN(billingConfig.montoMoraDiaria) || billingConfig.montoMoraDiaria < 0)) {
        toast({ title: "Validación", description: "El monto de mora diaria debe ser un número válido (0 o mayor).", variant: "destructive"});
        return;
    }
    if (billingConfig.fechaVencimiento <= billingConfig.fechaEmision) {
        toast({ title: "Validación", description: "La fecha de vencimiento debe ser posterior a la fecha de emisión.", variant: "destructive"});
        return;
    }
     if (billingConfig.fechaInicioMorosidad <= billingConfig.fechaVencimiento) {
        toast({ title: "Validación", description: "La fecha de inicio de morosidad debe ser posterior a la fecha de vencimiento.", variant: "destructive"});
        return;
    }

    setIsLoadingConfig(true);
    try {
      const dataToSave: FirestoreBillingConfig = {
        fechaEmision: Timestamp.fromDate(billingConfig.fechaEmision),
        fechaVencimiento: Timestamp.fromDate(billingConfig.fechaVencimiento),
        fechaInicioMorosidad: Timestamp.fromDate(billingConfig.fechaInicioMorosidad),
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
      setBillingConfig({ montoMoraDiaria: 0, plazoCorteServicio: 30 });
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
  
  const workingMonthInfo = useMemo(() => {
    if (isLoadingClosureStatus || isLoadingConfig) {
      return { display: "Cargando...", emissionHasPassed: false };
    }
    
    // The reference date is ALWAYS the emission date set by the user, if available.
    // If not, we fallback to a logic based on month closure.
    const referenceDate = billingConfig.fechaEmision 
        ? billingConfig.fechaEmision 
        : isMonthClosed ? new Date() : subMonths(new Date(), 1);

    const display = format(referenceDate, 'MMMM yyyy', { locale: es });
    
    let emissionHasPassed = false;
    if (billingConfig.fechaEmision) {
      const today = startOfDay(new Date());
      const emissionDate = startOfDay(billingConfig.fechaEmision);
      // Check if the configured emission date is in the past, AND the current month hasn't been closed.
      if (today > emissionDate && !isMonthClosed) {
        emissionHasPassed = true;
      }
    }

    return { display, emissionHasPassed };
  }, [billingConfig.fechaEmision, isMonthClosed, isLoadingConfig, isLoadingClosureStatus]);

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
                    <CardTitle className="flex items-center gap-2"><CalendarDays className="h-6 w-6 text-primary"/>Estado del Ciclo</CardTitle>
                </CardHeader>
                <CardContent className="text-center">
                    <p className="text-muted-foreground mb-2">Actualmente trabajando en la facturación de:</p>
                    <p className="text-3xl font-bold text-foreground capitalize mb-4">{workingMonthInfo.display}</p>
                    {workingMonthInfo.emissionHasPassed && (
                        <Alert variant="destructive" className="max-w-md mx-auto">
                            <AlertTriangle className="h-4 w-4"/>
                            <AlertTitle>¡Cierre de Mes Retrasado!</AlertTitle>
                            <AlertDescription>
                                La fecha de emisión para {workingMonthInfo.display} ya pasó. Debes ir a "Proceso de Facturación" para cerrar el mes.
                            </AlertDescription>
                        </Alert>
                    )}
                </CardContent>
            </Card>

            <Card className="max-w-3xl mx-auto w-full shadow-lg rounded-2xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Settings2 className="h-6 w-6 text-primary"/>Configuración de Ciclo de Facturación</CardTitle>
                <CardDescription>Establece las fechas y parámetros clave para el ciclo de facturación del condominio.</CardDescription>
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
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {/* Fecha de Emisión */}
                        <div className="space-y-1">
                            <Label>FECHA DE EMISIÓN</Label>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !billingConfig.fechaEmision && "text-muted-foreground")} disabled={!isEditingDates}>
                                        <CalendarDays className="mr-2 h-4 w-4" />
                                        {billingConfig.fechaEmision ? format(billingConfig.fechaEmision, "PPP", { locale: es }) : <span>Seleccionar fecha</span>}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={billingConfig.fechaEmision} onSelect={(date) => handleDateChange('fechaEmision', date)} initialFocus /></PopoverContent>
                            </Popover>
                        </div>
                        {/* Fecha de Vencimiento */}
                        <div className="space-y-1">
                            <Label>FECHA DE VENCIMIENTO</Label>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !billingConfig.fechaVencimiento && "text-muted-foreground")} disabled={!isEditingDates}>
                                        <CalendarDays className="mr-2 h-4 w-4" />
                                        {billingConfig.fechaVencimiento ? format(billingConfig.fechaVencimiento, "PPP", { locale: es }) : <span>Seleccionar fecha</span>}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={billingConfig.fechaVencimiento} onSelect={(date) => handleDateChange('fechaVencimiento', date)} disabled={(date) => billingConfig.fechaEmision ? date <= billingConfig.fechaEmision : false} initialFocus /></PopoverContent>
                            </Popover>
                        </div>
                        {/* Fecha de Morosidad */}
                        <div className="space-y-1">
                             <Label>FECHA DE INICIO DE MORA</Label>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !billingConfig.fechaInicioMorosidad && "text-muted-foreground")} disabled={!isEditingDates}>
                                        <CalendarDays className="mr-2 h-4 w-4" />
                                        {billingConfig.fechaInicioMorosidad ? format(billingConfig.fechaInicioMorosidad, "PPP", { locale: es }) : <span>Seleccionar fecha</span>}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={billingConfig.fechaInicioMorosidad} onSelect={(date) => handleDateChange('fechaInicioMorosidad', date)} disabled={(date) => billingConfig.fechaVencimiento ? date <= billingConfig.fechaVencimiento : false} initialFocus /></PopoverContent>
                            </Popover>
                        </div>
                    </div>

                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <Label>MONTO DE MORA DIARIA (S/.)</Label>
                             <div className="relative">
                                  <Coins className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                  <Input type="number" step="0.01" placeholder="Ej: 1.50" value={billingConfig.montoMoraDiaria?.toString() || ""} onChange={(e) => handleConfigChange('montoMoraDiaria', e.target.value ? parseFloat(e.target.value) : undefined)} disabled={!isEditingDates || isLoadingConfig} className="pl-10" min="0" />
                             </div>
                        </div>
                         <div className="space-y-1">
                             <Label>PLAZO CORTE DE SERVICIOS (días tras vencimiento)</Label>
                            <div className="flex gap-2">
                              <Select value={isCustomPlazoActive ? "otro" : (billingConfig.plazoCorteServicio?.toString() || "")} onValueChange={(value) => handleConfigChange('plazoCorteServicio', value)} disabled={!isEditingDates || isLoadingConfig}>
                                <SelectTrigger><SelectValue placeholder="Seleccionar plazo" /></SelectTrigger>
                                <SelectContent>
                                  {plazoOptions.map(opt => <SelectItem key={String(opt.value)} value={String(opt.value)}>{opt.label}</SelectItem>)}
                                </SelectContent>
                              </Select>
                              {isCustomPlazoActive && (
                                <Input type="number" placeholder="Ej: 45" value={customPlazoValue} onChange={handleCustomPlazoChange} disabled={!isEditingDates || isLoadingConfig} className="w-24" min="0" />
                              )}
                            </div>
                         </div>
                     </div>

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
          </>
        )}
      </div>
    </ProtectedRouteClient>
  );
}
