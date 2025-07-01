"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { Receipt, AlertTriangle, Building, Loader2, CalendarClock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { doc, getDoc, Timestamp } from 'firebase/firestore';
import { format, addMonths, setDate, isPast, endOfMonth, addDays } from 'date-fns';
import { es } from 'date-fns/locale';

interface BillingConfig {
  diaVencimiento?: number;
  diaInicioMorosidad?: number;
  plazoCorteServicio?: number;
}

export default function MisRecibosPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();

  const [billingConfig, setBillingConfig] = useState<BillingConfig | null>(null);
  const [isLoadingBillingConfig, setIsLoadingBillingConfig] = useState(true);
  const [isMonthClosed, setIsMonthClosed] = useState(false);
  const [isLoadingClosureStatus, setIsLoadingClosureStatus] = useState(true);

  const fetchBillingAndClosureStatus = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setIsLoadingBillingConfig(false);
      setBillingConfig(null);
      setIsMonthClosed(false);
      setIsLoadingClosureStatus(false);
      return;
    }
    setIsLoadingBillingConfig(true);
    setIsLoadingClosureStatus(true);
    
    try {
      const path = `condominios/${selectedCondominio.id}/configuracion/facturacion`;
      const docRef = doc(db, path);
      const docSnap = await getDoc(docRef);
      setBillingConfig(docSnap.exists() ? (docSnap.data() as BillingConfig) : null);
    } catch (error) { 
      setBillingConfig(null); 
    } 
    finally { setIsLoadingBillingConfig(false); }

    const yearMonth = format(new Date(), 'yyyy-MM');
    const cierreDocRef = doc(db, `condominios/${selectedCondominio.id}/cierres_mes/${yearMonth}`);
    try {
      const cierreDocSnap = await getDoc(cierreDocRef);
      const data = cierreDocSnap.data();
      setIsMonthClosed(cierreDocSnap.exists() && data?.cerrado === true);
    } catch (error) { 
      setIsMonthClosed(false); 
    } 
    finally { setIsLoadingClosureStatus(false); }
  }, [selectedCondominio?.id]);

  useEffect(() => {
    if (selectedCondominio) {
      fetchBillingAndClosureStatus();
    }
  }, [selectedCondominio, fetchBillingAndClosureStatus]);
  
  const calculateSafeDate = (year: number, month: number, day: number): Date => {
    const date = new Date(year, month, day);
    if (date.getMonth() !== month) return new Date(year, month + 1, 0);
    return date;
  };

  const nextCycleDates = useMemo(() => {
    if (!billingConfig?.diaVencimiento || !billingConfig.diaInicioMorosidad || billingConfig.plazoCorteServicio === undefined) return null;

    const referenceDate = new Date();
    const currentYear = referenceDate.getFullYear();
    const currentMonth = referenceDate.getMonth();
    
    const vencimientoDate = calculateSafeDate(currentYear, currentMonth, billingConfig.diaVencimiento);

    let morosidadMonth = vencimientoDate.getMonth(); 
    let morosidadYear = vencimientoDate.getFullYear();
    if (billingConfig.diaInicioMorosidad <= billingConfig.diaVencimiento) {
      const nextMonthDate = addMonths(new Date(vencimientoYear, vencimientoMonth, 1), 1);
      morosidadMonth = nextMonthDate.getMonth();
      morosidadYear = nextMonthDate.getFullYear();
    }
    const morosidadDate = calculateSafeDate(morosidadYear, morosidadMonth, billingConfig.diaInicioMorosidad);
    
    const corteDate = addDays(vencimientoDate, billingConfig.plazoCorteServicio);

    const formatDateFns = (date?: Date) => date ? format(date, "PPP", { locale: es }) : "N/A";

    return { 
      vencimiento: formatDateFns(vencimientoDate), 
      morosidad: formatDateFns(morosidadDate), 
      corte: formatDateFns(corteDate) 
    };
  }, [billingConfig]);

  if (isLoadingCondominio) {
    return (<div className="flex justify-center items-center h-64"><Loader2 className="h-12 w-12 animate-spin text-primary" /></div>);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-secondary p-4 rounded-2xl shadow-md">
        <div className="flex items-center gap-3">
          <Receipt className="h-7 w-7 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">Pago de Recibos</h1>
        </div>
      </div>

      {!selectedCondominio ? (
        <Card className="max-w-4xl mx-auto w-full shadow-lg rounded-2xl">
          <CardContent className="pt-6">
            <div className="flex flex-col items-center text-center gap-4 py-8">
              <AlertTriangle className="h-12 w-12 text-amber-500" />
              <p className="text-lg font-semibold">No has seleccionado un condominio</p>
              <p className="text-muted-foreground px-4 sm:px-8">Para ver los recibos, primero debes seleccionar un condominio activo.</p>
              {(role === 'gerente' || role === 'supervisor') && (
                <Link href="/condominio" passHref>
                  <Button variant="outline" className="rounded-xl"><Building className="mr-2 h-4 w-4" /> Ir a Gestión</Button>
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="shadow-lg rounded-2xl w-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <CalendarClock className="h-5 w-5 text-primary" />
              Cronograma de Control de Recibos
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoadingBillingConfig || isLoadingClosureStatus ? (
              <div className="flex justify-center py-4"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
            ) : nextCycleDates ? (
              <ul className="space-y-2 text-sm">
                <li className="flex justify-between items-center"><span className="text-muted-foreground">Vencimiento del Recibo:</span><span className="font-semibold text-destructive">{nextCycleDates.vencimiento}</span></li>
                <li className="flex justify-between items-center"><span className="text-muted-foreground">Inicio de Morosidad:</span><span className="font-semibold text-orange-600">{nextCycleDates.morosidad}</span></li>
                <li className="flex justify-between items-center"><span className="text-muted-foreground">Fecha de Corte de Servicio (aprox.):</span><span className="font-semibold text-red-700">{nextCycleDates.corte}</span></li>
              </ul>
            ) : (
              <p className="text-muted-foreground text-center text-sm py-4">El cronograma no está configurado para este condominio.</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}