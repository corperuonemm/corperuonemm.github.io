
"use client";
import React, { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { FileDown, Mail, Loader2, ShieldAlert, FileText as ExcelIcon, AlertTriangle, DownloadCloud } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { CalculoReciboItem } from '@/app/(authenticated)/otros-abonos/page';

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
  onOpenDownloadDialog: () => void;
  handleDownloadExcelReport: () => void;
  cierreMesData: CalculoReciboItem[];
}

const ProcesoFacturacion: React.FC<ProcesoFacturacionProps> = ({
  resumen, isMonthClosed, monthClosedAt, isLoading,
  isGeneratingAll, generationProgress, generationTotal, handleGenerateAllPdfs,
  isNotifyingAll, notificationProgress, notificationTotal, handleNotifyAllByEmail,
  confirmCierreMes,
  isClosingMonth, displayMonth, nextCycleStartDate, emissionDateHasPassed,
  onOpenDownloadDialog,
  handleDownloadExcelReport,
  cierreMesData,
}) => {
  const [isCierreDialogOpen, setIsCierreDialogOpen] = useState(false);
  const [isGeneratePdfsConfirmOpen, setIsGeneratePdfsConfirmOpen] = useState(false);
  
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
              <Button onClick={() => setIsGeneratePdfsConfirmOpen(true)} disabled={isMonthClosed || isGeneratingAll || isNotifyingAll || isLoading || resumen.recibosPendientes === 0} className="mt-auto">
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
          
           <Card className="p-4 border-2 border-primary/40 rounded-lg space-y-3 bg-primary/5 shadow-inner">
              <h3 className="font-semibold flex items-center gap-2 text-primary">
                <DownloadCloud className="h-6 w-6"/>
                Descargas y Reportes
              </h3>
               <p className="text-sm text-primary/80">
                Esta es la sección recomendada para descargar archivos consolidados.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <Button onClick={onOpenDownloadDialog} variant="default" disabled={isMonthClosed || isGeneratingAll || isLoading || cierreMesData.length === 0}>
                   <FileDown className="mr-2 h-4 w-4" />
                  Descargar Consolidado PDF
                </Button>
                 <Button onClick={handleDownloadExcelReport} variant="secondary" disabled={isMonthClosed || isGeneratingAll || isLoading || cierreMesData.length === 0}>
                  <ExcelIcon className="mr-2 h-4 w-4" />
                  Descargar Reporte Excel
                </Button>
              </div>
           </Card>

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
      
      <AlertDialog open={isGeneratePdfsConfirmOpen} onOpenChange={setIsGeneratePdfsConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              ¿Confirmar Generación de PDFs?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción <strong>generará los archivos PDF en el servidor</strong>, pero <strong>NO</strong> los descargará a tu computadora.
              <br/><br/>
              El propósito principal es preparar los PDFs para que puedan ser enviados por correo electrónico en el 'Paso 2'.
              <br/><br/>
              Si tu objetivo es descargar un archivo con todos los recibos, utiliza la opción <strong>"Descargar Consolidado PDF"</strong> en la sección "Descargas y Reportes".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isGeneratingAll}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleGenerateAllPdfs} disabled={isGeneratingAll}>
              {isGeneratingAll && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Sí, Entendido y Generar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
