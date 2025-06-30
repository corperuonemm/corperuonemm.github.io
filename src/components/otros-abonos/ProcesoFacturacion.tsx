
"use client";
import React, { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { FileDown, Mail, Loader2, ShieldAlert } from "lucide-react";
import { format, endOfMonth, addMonths, startOfMonth } from 'date-fns';
import { es } from 'date-fns/locale';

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
  yearMonth: string;
}

const ProcesoFacturacion: React.FC<ProcesoFacturacionProps> = ({
  resumen, isMonthClosed, monthClosedAt, isLoading,
  isGeneratingAll, generationProgress, generationTotal, handleGenerateAllPdfs,
  isNotifyingAll, notificationProgress, notificationTotal, handleNotifyAllByEmail,
  confirmCierreMes, isClosingMonth, yearMonth
}) => {
  const [isCierreDialogOpen, setIsCierreDialogOpen] = useState(false);
  const [isForceCierreDialogOpen, setIsForceCierreDialogOpen] = useState(false);

  const displayMonth = useMemo(() => {
    if (!yearMonth) return "";
    const [year, month] = yearMonth.split('-');
    const date = new Date(Number(year), Number(month) - 1, 1);
    const formatted = format(date, "MMMM yyyy", { locale: es });
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }, [yearMonth]);

  const nextCycleStartDate = useMemo(() => {
    const nextMonth = addMonths(new Date(), 1);
    const firstDayOfNextMonth = startOfMonth(nextMonth);
    return format(firstDayOfNextMonth, "PPP", { locale: es });
  }, []);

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
              <h3 className="font-semibold mb-2">Paso 1: Generar PDFs</h3>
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
                Envía un correo a cada residente que tenga un recibo "Generado" y un email registrado. ({resumen.emailsParaEnviar} listos para enviar)
              </p>
              <Button onClick={handleNotifyAllByEmail} disabled={isMonthClosed || isGeneratingAll || isNotifyingAll || isLoading || resumen.emailsParaEnviar === 0} className="mt-auto">
                {isNotifyingAll ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                {isNotifyingAll ? `Enviando... (${notificationProgress}/${notificationTotal})` : `Notificar Recibos Generados`}
              </Button>
              {isNotifyingAll && <Progress value={(notificationProgress / notificationTotal) * 100} className="mt-2" />}
            </div>
          </div>

          <div className="p-4 border-2 border-destructive/50 rounded-lg bg-destructive/5">
            <h3 className="font-semibold text-destructive flex items-center gap-2">
              <ShieldAlert className="h-5 w-5" />
              Paso 3: Confirmar Cierre del Mes (Acción Irreversible)
            </h3>
            {isMonthClosed ? (
               <div className="mt-2 text-center p-3 bg-green-100 dark:bg-green-900/40 rounded-md border border-green-500">
                <p className="font-semibold text-green-800 dark:text-green-300 capitalize">
                  El mes de {displayMonth} ya ha sido cerrado.
                </p>
                <p className="text-xs text-green-700 dark:text-green-400">
                  El proceso se habilitará de nuevo el <span className="font-bold">{nextCycleStartDate}</span>.
                </p>
                {monthClosedAt && (
                  <p className="text-xs text-green-700 dark:text-green-400 mt-1">
                    Cierre realizado el: {monthClosedAt}
                  </p>
                )}
                <Button 
                    variant="secondary" 
                    size="sm" 
                    className="mt-4" 
                    onClick={() => setIsForceCierreDialogOpen(true)}
                    disabled={isClosingMonth}>
                    Forzar Cierre de Mes (Prueba)
                </Button>
              </div>
            ) : (
              <>
                <p className="text-xs text-muted-foreground mt-2">
                  Al cerrar el mes, se finalizarán los registros actuales y se preparará el sistema para el siguiente ciclo. Esta acción no se puede deshacer.
                </p>
                <div className="mt-4 p-3 bg-background/50 rounded-md border space-y-2">
                  <p className="text-sm">Fecha de Cierre: <span className="font-semibold">{format(endOfMonth(new Date()), "PPP", { locale: es })}</span></p>
                  <Separator />
                  <h4 className="font-medium text-sm pt-1">Resumen de Acciones:</h4>
                  <ul className="list-disc list-inside text-xs text-muted-foreground space-y-1 pl-2">
                    <li>Recibos Generados (PDF): <span className="font-semibold text-foreground">{resumen.recibosGenerados + resumen.correosEnviados} / {resumen.numeroRecibos}</span></li>
                    <li>Correos Enviados: <span className="font-semibold text-foreground">{resumen.correosEnviados}</span></li>
                    <li>Monto Total Facturado: <span className="font-semibold text-foreground">S/. {resumen.totalFacturado}</span></li>
                    <li>Cobros Especiales Aplicados: <span className="font-semibold text-foreground">N/A en esta versión</span></li>
                  </ul>
                </div>
                <Button className="w-full mt-4" variant="destructive" onClick={() => setIsCierreDialogOpen(true)} disabled={isClosingMonth || isGeneratingAll || isNotifyingAll || resumen.numeroRecibos === 0}>
                  {isClosingMonth ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  {isClosingMonth ? "Cerrando Mes..." : "Cerrar Mes y Preparar el Siguiente"}
                </Button>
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

      <AlertDialog open={isForceCierreDialogOpen} onOpenChange={setIsForceCierreDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-destructive" />
              ¿Forzar Cierre de Mes (Prueba)?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm max-h-[50vh] overflow-y-auto pr-4">
                <p>Esta es una acción de prueba y es <strong>IRREVERSIBLE</strong>. Se volverá a ejecutar todo el proceso de cierre para el mes actual. Por favor, revisa las acciones que se realizarán:</p>
                <ul className="list-decimal list-inside space-y-2 text-muted-foreground text-xs">
                  <li>
                     <strong>Archivado Histórico:</strong> Todos los recibos del mes actual se guardarán permanentemente en la estructura de cada departamento (`.../departamentos/{ID}/{Año}/{Mes}`).
                  </li>
                  <li>
                    <strong>Limpieza de Datos Temporales:</strong> La colección de recibos de trabajo de este mes será eliminada.
                  </li>
                  <li>
                    <strong>Rotación de Lecturas (Deptos):</strong> Para cada departamento, la lectura y foto 'actual' del contómetro se moverán a 'anterior', y los campos 'actual' se vaciarán. La foto anterior antigua será eliminada.
                  </li>
                  <li>
                    <strong>Rotación de Suministros:</strong> Para los suministros de agua del condominio, la lectura 'actual' pasará a ser la 'anterior' y los datos del mes (monto, consumo, etc.) se reiniciarán.
                  </li>
                  <li>
                    <strong>Limpieza de Conceptos:</strong> Los conceptos de gasto configurados como "Eliminar al facturar" serán borrados.
                  </li>
                  <li>
                    <strong>Bloqueo del Mes:</strong> Se creará (o sobrescribirá) el registro que marca este mes como "cerrado".
                  </li>
                </ul>
                <p className="font-semibold text-destructive mt-2">¿Estás seguro de que quieres continuar?</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isClosingMonth} onClick={() => setIsForceCierreDialogOpen(false)}>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => {
                setIsForceCierreDialogOpen(false);
                confirmCierreMes();
              }} 
              disabled={isClosingMonth}
              className="bg-destructive hover:bg-destructive/90"
            >
              {isClosingMonth && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Sí, Forzar Cierre
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default ProcesoFacturacion;
