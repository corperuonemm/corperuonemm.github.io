
"use client";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { Building2, AlertTriangle, Building, Loader2, Save, Edit3, Trash2, Settings2, CalendarDays } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { doc, getDoc, setDoc, deleteDoc, Timestamp } from 'firebase/firestore';
import { format, addMonths, setDate, isPast, endOfMonth, addDays, getDate as dfnsGetDate } from 'date-fns';
import { es } from 'date-fns/locale';

interface BillingConfig {
  diaEmision?: number; // 1-31
  diaVencimiento?: number; // 1-31
  diaInicioMorosidad?: number; // 1-31
  plazoCorteServicio?: 30 | 60 | 90; // days
}

interface FirestoreBillingConfig {
  diaEmision?: number;
  diaVencimiento?: number;
  diaInicioMorosidad?: number;
  plazoCorteServicio?: 30 | 60 | 90;
  updatedAt: Timestamp;
}

interface NextCycleDates {
  emision?: string;
  vencimiento?: string;
  morosidad?: string;
  corte?: string;
}

const dayOptions = Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: (i + 1).toString() }));
const plazoOptions = [
  { value: 30, label: "30 días" },
  { value: 60, label: "60 días" },
  { value: 90, label: "90 días" },
];

export default function MiCondominioPage() {
  const auth = useAuth();
  const { role: authRole, loading: authLoading } = auth;
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();

  const [billingConfig, setBillingConfig] = useState<BillingConfig>({});
  const [isEditingDates, setIsEditingDates] = useState(true);
  const [isLoadingDates, setIsLoadingDates] = useState(false);
  const [hasEstablishedDates, setHasEstablishedDates] = useState(false);

  const configDocPath = useCallback(() => {
    if (!selectedCondominio?.id) return null;
    return `condominios/${selectedCondominio.id}/configuracion/facturacion`;
  }, [selectedCondominio?.id]);

  const fetchBillingConfig = useCallback(async () => {
    const path = configDocPath();
    if (!path) {
      setBillingConfig({});
      setIsEditingDates(true);
      setHasEstablishedDates(false);
      return;
    }
    setIsLoadingDates(true);
    try {
      const docRef = doc(db, path);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data() as FirestoreBillingConfig;
        setBillingConfig({
          diaEmision: data.diaEmision,
          diaVencimiento: data.diaVencimiento,
          diaInicioMorosidad: data.diaInicioMorosidad,
          plazoCorteServicio: data.plazoCorteServicio,
        });
        setIsEditingDates(false);
        setHasEstablishedDates(true);
      } else {
        setBillingConfig({ diaEmision: 1, diaVencimiento: 5, diaInicioMorosidad: 6, plazoCorteServicio: 30 }); // Default values
        setIsEditingDates(true);
        setHasEstablishedDates(false);
      }
    } catch (error) {
      console.error("Error fetching billing config:", error);
      toast({ title: "Error", description: "No se pudo cargar la configuración de facturación.", variant: "destructive" });
    } finally {
      setIsLoadingDates(false);
    }
  }, [configDocPath, toast]);

  useEffect(() => {
    if (selectedCondominio?.id) {
      fetchBillingConfig();
    } else {
      setBillingConfig({});
      setIsEditingDates(true);
      setHasEstablishedDates(false);
    }
  }, [selectedCondominio?.id, fetchBillingConfig]);

  const handleConfigChange = (field: keyof BillingConfig, value: number | undefined) => {
    setBillingConfig(prev => ({ ...prev, [field]: value }));
  };

  const handleSetDates = async () => {
    const path = configDocPath();
    if (!path) {
      toast({ title: "Error", description: "No hay condominio seleccionado.", variant: "destructive" });
      return;
    }
    if (!billingConfig.diaEmision || !billingConfig.diaVencimiento || !billingConfig.diaInicioMorosidad || !billingConfig.plazoCorteServicio) {
      toast({ title: "Validación", description: "Todos los campos de configuración son obligatorios.", variant: "destructive" });
      return;
    }

    setIsLoadingDates(true);
    try {
      const dataToSave: FirestoreBillingConfig = {
        diaEmision: billingConfig.diaEmision,
        diaVencimiento: billingConfig.diaVencimiento,
        diaInicioMorosidad: billingConfig.diaInicioMorosidad,
        plazoCorteServicio: billingConfig.plazoCorteServicio,
        updatedAt: Timestamp.now(),
      };
      await setDoc(doc(db, path), dataToSave);
      toast({ title: "Guardado", description: "Configuración de facturación establecida." });
      setIsEditingDates(false);
      setHasEstablishedDates(true);
    } catch (error) {
      console.error("Error setting billing dates:", error);
      toast({ title: "Error", description: "No se pudo guardar la configuración.", variant: "destructive" });
    } finally {
      setIsLoadingDates(false);
    }
  };

  const handleEditDates = () => setIsEditingDates(true);

  const handleClearDates = async () => {
    const path = configDocPath();
    if (!path) return;
    setIsLoadingDates(true);
    try {
      await deleteDoc(doc(db, path));
      setBillingConfig({ diaEmision: 1, diaVencimiento: 5, diaInicioMorosidad: 6, plazoCorteServicio: 30 });
      setIsEditingDates(true);
      setHasEstablishedDates(false);
      toast({ title: "Limpiado", description: "Configuración de facturación borrada." });
    } catch (error) {
      console.error("Error clearing billing dates:", error);
      toast({ title: "Error", description: "No se pudo limpiar la configuración.", variant: "destructive" });
    } finally {
      setIsLoadingDates(false);
    }
  };

  const configFields: {
    label: string;
    field: keyof BillingConfig;
    type: 'day' | 'plazo';
    options?: { value: number; label: string }[];
  }[] = [
    { label: "DÍA DE EMISIÓN DE RECIBOS", field: "diaEmision", type: 'day' },
    { label: "DÍA DE VENCIMIENTO DE RECIBOS", field: "diaVencimiento", type: 'day' },
    { label: "DÍA DE INICIO DE MOROSIDAD", field: "diaInicioMorosidad", type: 'day' },
    { label: "PLAZO CORTE DE SERVICIOS (tras vencimiento)", field: "plazoCorteServicio", type: 'plazo', options: plazoOptions },
  ];

  const nextCycleDates = useMemo<NextCycleDates | null>(() => {
    if (!billingConfig.diaEmision || !billingConfig.diaVencimiento || !billingConfig.diaInicioMorosidad || !billingConfig.plazoCorteServicio) {
      return null;
    }

    const today = new Date();
    
    const calculateSafeDate = (year: number, month: number, day: number): Date => {
        let dt = new Date(year, month, day);
        if (dt.getMonth() !== month) { // Day was too high for the month, rolled over
            dt = endOfMonth(new Date(year, month, 1));
        }
        return dt;
    };

    let nextEmisionDate = calculateSafeDate(today.getFullYear(), today.getMonth(), billingConfig.diaEmision);
    if (isPast(nextEmisionDate) && dfnsGetDate(today) >= billingConfig.diaEmision) {
      nextEmisionDate = calculateSafeDate(today.getFullYear(), today.getMonth() + 1, billingConfig.diaEmision);
    }

    let nextVencimientoDateMonth = nextEmisionDate.getMonth();
    let nextVencimientoDateYear = nextEmisionDate.getFullYear();
    if (billingConfig.diaVencimiento < billingConfig.diaEmision) {
        const tempDate = addMonths(new Date(nextVencimientoDateYear, nextVencimientoDateMonth, 1), 1);
        nextVencimientoDateMonth = tempDate.getMonth();
        nextVencimientoDateYear = tempDate.getFullYear();
    }
    let nextVencimientoDate = calculateSafeDate(nextVencimientoDateYear, nextVencimientoDateMonth, billingConfig.diaVencimiento);

    let nextMorosidadDateMonth = nextEmisionDate.getMonth();
    let nextMorosidadDateYear = nextEmisionDate.getFullYear();
     if (billingConfig.diaInicioMorosidad < billingConfig.diaEmision) { // Assuming morosidad relative to emission, or could be relative to vencimiento
        const tempDate = addMonths(new Date(nextMorosidadDateYear, nextMorosidadDateMonth, 1), 1);
        nextMorosidadDateMonth = tempDate.getMonth();
        nextMorosidadDateYear = tempDate.getFullYear();
    }
    let nextMorosidadDate = calculateSafeDate(nextMorosidadDateYear, nextMorosidadDateMonth, billingConfig.diaInicioMorosidad);
    
    // Ensure morosidad is after or on vencimiento
    if (isPast(nextMorosidadDate) || nextMorosidadDate < nextVencimientoDate) {
        // If diaInicioMorosidad is less than diaVencimiento and they are in the same conceptual "billing cycle month"
        // or if the calculated morosidad date has passed relative to vencimiento, adjust morosidad to be after vencimiento.
        // This logic might need refinement based on exact business rules for morosidad relative to vencimiento.
        // For now, let's assume diaInicioMorosidad is meant to be on or after diaVencimiento in the same cycle.
        if (billingConfig.diaInicioMorosidad < billingConfig.diaVencimiento) {
            // If morosidad day is numerically smaller than vencimiento day, it implies next month for vencimiento cycle
            nextMorosidadDate = calculateSafeDate(nextVencimientoDate.getFullYear(), nextVencimientoDate.getMonth(), billingConfig.diaInicioMorosidad);
            if (nextMorosidadDate <= nextVencimientoDate) { // If still before or same, push to next month from vencimiento
                 const morosidadBase = addMonths(nextVencimientoDate,1);
                 nextMorosidadDate = calculateSafeDate(morosidadBase.getFullYear(), morosidadBase.getMonth(), billingConfig.diaInicioMorosidad);
            }
        } else { // if diaInicioMorosidad >= diaVencimiento
             nextMorosidadDate = calculateSafeDate(nextVencimientoDate.getFullYear(), nextVencimientoDate.getMonth(), billingConfig.diaInicioMorosidad);
        }
    }


    const nextCorteDate = addDays(nextVencimientoDate, billingConfig.plazoCorteServicio);

    const formatDate = (date?: Date) => date ? format(date, "PPP", { locale: es }) : "N/A";

    return {
      emision: formatDate(nextEmisionDate),
      vencimiento: formatDate(nextVencimientoDate),
      morosidad: formatDate(nextMorosidadDate),
      corte: formatDate(nextCorteDate),
    };
  }, [billingConfig]);


  if (isLoadingCondominio || authLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando información...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-secondary p-4 rounded-2xl shadow-md">
        <div className="flex items-center gap-3">
          <CalendarDays className="h-7 w-7 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">Configuración del Ciclo de Facturación</h1>
        </div>
      </div>

      {!selectedCondominio ? (
        <Card className="max-w-3xl mx-auto w-full shadow-lg rounded-2xl">
          <CardContent className="pt-6">
            <div className="flex flex-col items-center text-center gap-4 py-8">
              <AlertTriangle className="h-12 w-12 text-amber-500" />
              {authRole === 'admin' ? (
                <><p className="text-lg font-semibold">No tienes un condominio asignado</p><p className="text-muted-foreground text-justify px-4 sm:px-8">Tu cuenta de administrador no está asignada a ningún condominio.</p></>
              ) : authRole === 'manager' ? (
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
                <Building2 className="h-6 w-6 text-primary"/>
                Condominio Activo: {selectedCondominio.nombre}
              </CardTitle>
              <CardDescription>
                {selectedCondominio.direccion}
              </CardDescription>
            </CardHeader>
          </Card>

          <Card className="max-w-3xl mx-auto w-full shadow-lg rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Settings2 className="h-6 w-6 text-primary"/>Configuración de Días de Facturación Mensual</CardTitle>
              <CardDescription>Establece los días del mes para los eventos clave del ciclo de facturación del condominio: <span className="font-semibold text-foreground">{selectedCondominio.nombre}</span>.</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoadingDates ? (
                <div className="flex justify-center items-center py-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
              ) : (
                <div className="space-y-6">
                  {!hasEstablishedDates && !isLoadingDates && (
                    <Alert variant="destructive" className="rounded-2xl">
                      <AlertTriangle className="h-4 w-4" />
                      <AlertTitle>¡Atención!</AlertTitle>
                      <AlertDescription>No se han establecido los días de facturación para este condominio. Por favor, configúralos a continuación.</AlertDescription>
                    </Alert>
                  )}
                  <Table>
                    <TableBody>
                      {configFields.map((item) => (
                        <TableRow key={item.field}>
                          <TableCell className="font-medium w-2/5 py-3 align-middle">
                            <Label htmlFor={item.field}>{item.label}</Label>
                          </TableCell>
                          <TableCell className="py-3 align-middle w-3/5">
                            <Select
                              value={billingConfig[item.field]?.toString() || ""}
                              onValueChange={(value) => handleConfigChange(item.field, value ? parseInt(value) : undefined)}
                              disabled={!isEditingDates || isLoadingDates}
                            >
                              <SelectTrigger id={item.field} className="max-w-xs rounded-xl">
                                <SelectValue placeholder={`Seleccionar ${item.type === 'day' ? 'día' : 'plazo'}`} />
                              </SelectTrigger>
                              <SelectContent>
                                {(item.type === 'day' ? dayOptions : item.options)?.map(opt => (
                                  <SelectItem key={opt.value} value={opt.value.toString()}>{opt.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>

                  <div className="flex flex-col sm:flex-row justify-end gap-3 pt-4 border-t">
                    {isEditingDates ? (
                      <Button onClick={handleSetDates} disabled={isLoadingDates} className="w-full sm:w-auto">
                        {isLoadingDates ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                        Establecer Días
                      </Button>
                    ) : (
                      <>
                        <Button onClick={handleClearDates} variant="outline" disabled={isLoadingDates} className="w-full sm:w-auto">
                          {isLoadingDates ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                          Limpiar y Editar
                        </Button>
                        <Button onClick={handleEditDates} disabled={isLoadingDates} className="w-full sm:w-auto">
                          <Edit3 className="mr-2 h-4 w-4" />
                          Editar Días
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {hasEstablishedDates && !isEditingDates && nextCycleDates && (
            <Card className="max-w-3xl mx-auto w-full shadow-lg rounded-2xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><CalendarDays className="h-6 w-6 text-primary"/>Resumen de Configuración y Próximo Ciclo</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <h4 className="font-semibold text-muted-foreground mb-2">Días Configurados para Cada Mes:</h4>
                  <ul className="list-disc list-inside space-y-1 text-sm">
                    <li>Día de Emisión: <span className="font-medium">{billingConfig.diaEmision}</span></li>
                    <li>Día de Vencimiento: <span className="font-medium">{billingConfig.diaVencimiento}</span></li>
                    <li>Día de Inicio de Morosidad: <span className="font-medium">{billingConfig.diaInicioMorosidad}</span></li>
                    <li>Plazo para Corte de Servicio: <span className="font-medium">{billingConfig.plazoCorteServicio} días</span> (después del vencimiento)</li>
                  </ul>
                </div>
                <div>
                  <h4 className="font-semibold text-muted-foreground mb-2">Próximo Ciclo de Facturación (Estimado):</h4>
                  <ul className="list-disc list-inside space-y-1 text-sm">
                    <li>Próxima Emisión: <span className="font-medium text-primary">{nextCycleDates.emision}</span></li>
                    <li>Próximo Vencimiento: <span className="font-medium text-destructive">{nextCycleDates.vencimiento}</span></li>
                    <li>Próximo Inicio de Morosidad: <span className="font-medium text-orange-600">{nextCycleDates.morosidad}</span></li>
                    <li>Próximo Corte de Servicio (Estimado): <span className="font-medium text-red-700">{nextCycleDates.corte}</span></li>
                  </ul>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

