
"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Loader2, Save, Settings, DollarSign, Edit, Trash2, XCircle, CalendarDays, Hash, FileText, TrendingUp } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from '@/lib/utils';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

export interface DatosReciboAgua {
  fechaReciboAgua?: Date | null;
  lecturaMedidorGeneralAnterior?: number | null;
  lecturaMedidorGeneralActual?: number | null;
  montoTotalReciboAgua?: number | null;
  precioAguaM3Calculado?: number | null; // Este se calcula y se muestra, pero también se guarda
}

interface PrecioM3ManagementCardProps {
  selectedCondominioName: string | undefined;
  isLoadingDatosRecibo: boolean; // Renamed from isLoadingPrecioM3
  datosReciboGuardados: DatosReciboAgua | null; // Replaces isPrecioM3Establecido and precioM3
  isEditingDatosRecibo: boolean; // Renamed from isEditingPrecioM3

  // Props for controlled components in edit mode
  fechaReciboInput: Date | undefined;
  onFechaReciboInputChange: (date: Date | undefined) => void;
  lecturaAnteriorGeneralInput: string;
  onLecturaAnteriorGeneralInputChange: (value: string) => void;
  lecturaActualGeneralInput: string;
  onLecturaActualGeneralInputChange: (value: string) => void;
  montoReciboInput: string;
  onMontoReciboInputChange: (value: string) => void;

  isProcessing: boolean; // Renamed from isGuardandoPrecioM3
  onGuardarDatosRecibo: () => Promise<void>; // Renamed from onGuardarPrecioM3
  onEditDatosRecibo: () => void; // Renamed from onEditPrecio
  onCancelEditDatosRecibo: () => void; // Renamed from onCancelEditPrecio
  onEliminarDatosRecibo: () => Promise<void>; // Renamed from onEliminarPrecioM3
}

const PrecioM3ManagementCard: React.FC<PrecioM3ManagementCardProps> = ({
  selectedCondominioName,
  isLoadingDatosRecibo,
  datosReciboGuardados,
  isEditingDatosRecibo,
  fechaReciboInput,
  onFechaReciboInputChange,
  lecturaAnteriorGeneralInput,
  onLecturaAnteriorGeneralInputChange,
  lecturaActualGeneralInput,
  onLecturaActualGeneralInputChange,
  montoReciboInput,
  onMontoReciboInputChange,
  isProcessing,
  onGuardarDatosRecibo,
  onEditDatosRecibo,
  onCancelEditDatosRecibo,
  onEliminarDatosRecibo,
}) => {
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);

  const consumoGeneralCalculado = useMemo(() => {
    const anterior = parseFloat(lecturaAnteriorGeneralInput);
    const actual = parseFloat(lecturaActualGeneralInput);
    if (!isNaN(anterior) && !isNaN(actual) && actual >= anterior) {
      return (actual - anterior).toFixed(3);
    }
    return "0.000";
  }, [lecturaAnteriorGeneralInput, lecturaActualGeneralInput]);

  const precioM3CalculadoLocalmente = useMemo(() => {
    const monto = parseFloat(montoReciboInput);
    const consumo = parseFloat(consumoGeneralCalculado);
    if (!isNaN(monto) && !isNaN(consumo) && consumo > 0 && monto >=0) {
      return (monto / consumo).toFixed(3);
    }
    return "0.000";
  }, [montoReciboInput, consumoGeneralCalculado]);

  const hayDatosGuardados = !!datosReciboGuardados && datosReciboGuardados.precioAguaM3Calculado !== null && datosReciboGuardados.precioAguaM3Calculado !== undefined;
  const isCardCompact = hayDatosGuardados && !isEditingDatosRecibo && !isLoadingDatosRecibo;

  const cardTitle = isCardCompact
    ? `Resumen: Recibo de Agua (Mes Actual) - ${selectedCondominioName || 'Condominio'}`
    : `Registrar Datos del Recibo de Agua (Mes Actual) - ${selectedCondominioName || 'Condominio'}`;

  return (
    <Card className="max-w-2xl mx-auto w-full shadow-lg rounded-2xl">
      <CardHeader className={cn(isCardCompact ? "py-3 px-4" : "py-4 px-6")}>
        <CardTitle className="flex items-center gap-2 text-lg">
          <FileText className="h-5 w-5 text-primary"/>{cardTitle}
        </CardTitle>
        {!isCardCompact && (
          <CardDescription className="text-sm">
            Ingresa los detalles del último recibo de agua del condominio para calcular el costo por m³.
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className={cn(isCardCompact ? "px-4 pt-2 pb-1" : "py-4 px-6")}>
        {isLoadingDatosRecibo ? (
          <div className="flex items-center justify-center h-16"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : isCardCompact && datosReciboGuardados ? (
            <div className="space-y-1 text-sm">
                <p><span className="font-semibold text-muted-foreground">Fecha Recibo:</span> <span className="text-foreground">{datosReciboGuardados.fechaReciboAgua ? format(new Date(datosReciboGuardados.fechaReciboAgua), 'PPP', {locale:es}) : 'N/A'}</span></p>
                <p><span className="font-semibold text-muted-foreground">Lect. Anterior General:</span> <span className="text-foreground">{datosReciboGuardados.lecturaMedidorGeneralAnterior?.toFixed(3) || '0.000'} m³</span></p>
                <p><span className="font-semibold text-muted-foreground">Lect. Actual General:</span> <span className="text-foreground">{datosReciboGuardados.lecturaMedidorGeneralActual?.toFixed(3) || '0.000'} m³</span></p>
                <p><span className="font-semibold text-muted-foreground">Consumo Total Condominio:</span> <span className="text-foreground">{((datosReciboGuardados.lecturaMedidorGeneralActual || 0) - (datosReciboGuardados.lecturaMedidorGeneralAnterior || 0)).toFixed(3)} m³</span></p>
                <p><span className="font-semibold text-muted-foreground">Monto Total Recibo:</span> <span className="text-foreground">S/. {datosReciboGuardados.montoTotalReciboAgua?.toFixed(2) || '0.00'}</span></p>
                <p className="pt-1"><span className="font-bold text-primary">Precio Calculado por m³:</span> <span className="font-bold text-primary text-base">S/. {datosReciboGuardados.precioAguaM3Calculado?.toFixed(3) || '0.000'}</span></p>
                 <div className="flex gap-2 pt-2 justify-end">
                    <Button variant="outline" onClick={onEliminarDatosRecibo} disabled={isProcessing} className="h-8 px-3 text-xs">
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Eliminar Datos
                    </Button>
                    <Button onClick={onEditDatosRecibo} disabled={isProcessing} className="h-8 px-3 text-xs">
                        <Edit className="mr-1.5 h-3.5 w-3.5" /> Editar Datos
                    </Button>
                </div>
            </div>
        ) : ( // Modo Edición o sin datos guardados
          <div className="space-y-4">
            <div>
              <Label htmlFor="fecha-recibo-agua" className="text-sm">Fecha del Recibo de Agua</Label>
              <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                <PopoverTrigger asChild>
                  <Button
                    id="fecha-recibo-agua" variant={"outline"}
                    className={cn("w-full justify-start text-left font-normal h-9 text-sm", !fechaReciboInput && "text-muted-foreground")}
                    disabled={isProcessing}
                    onClick={() => setIsDatePickerOpen(true)}
                  >
                    <CalendarDays className="mr-2 h-4 w-4" />
                    {fechaReciboInput ? format(fechaReciboInput, "PPP", { locale: es }) : <span>Seleccionar fecha</span>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar mode="single" selected={fechaReciboInput} onSelect={(date) => { onFechaReciboInputChange(date); setIsDatePickerOpen(false); }} initialFocus disabled={(date) => date > new Date() || date < new Date("2000-01-01")} />
                </PopoverContent>
              </Popover>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="lectura-anterior-general" className="text-sm">Lect. Anterior Medidor General (m³)</Label>
                <Input id="lectura-anterior-general" type="number" step="0.001" placeholder="Ej: 1500.000" value={lecturaAnteriorGeneralInput} onChange={(e) => onLecturaAnteriorGeneralInputChange(e.target.value)} disabled={isProcessing} className="h-9 text-sm"/>
              </div>
              <div>
                <Label htmlFor="lectura-actual-general" className="text-sm">Lect. Actual Medidor General (m³)</Label>
                <Input id="lectura-actual-general" type="number" step="0.001" placeholder="Ej: 1650.500" value={lecturaActualGeneralInput} onChange={(e) => onLecturaActualGeneralInputChange(e.target.value)} disabled={isProcessing} className="h-9 text-sm"/>
              </div>
            </div>
             <div>
                <Label className="text-sm flex items-center gap-1"><Hash className="h-4 w-4 text-muted-foreground"/>Consumo Total del Condominio (m³)</Label>
                <Input type="text" value={`${consumoGeneralCalculado} m³`} readOnly className="h-9 text-sm bg-muted font-medium"/>
            </div>
            <div>
              <Label htmlFor="monto-recibo-agua" className="text-sm">Monto Total del Recibo de Agua (S/.)</Label>
              <Input id="monto-recibo-agua" type="number" step="0.01" placeholder="Ej: 560.75" value={montoReciboInput} onChange={(e) => onMontoReciboInputChange(e.target.value)} disabled={isProcessing} className="h-9 text-sm"/>
            </div>
             <div>
                <Label className="text-sm flex items-center gap-1"><TrendingUp className="h-4 w-4 text-muted-foreground"/>Precio Calculado por m³ (S/.)</Label>
                <Input type="text" value={`S/. ${precioM3CalculadoLocalmente} / m³`} readOnly className="h-9 text-sm bg-muted font-bold text-primary"/>
                {parseFloat(consumoGeneralCalculado) <= 0 && parseFloat(montoReciboInput) > 0 && <p className="text-xs text-destructive mt-1">El consumo debe ser mayor a cero para calcular el precio.</p>}
            </div>
          </div>
        )}
      </CardContent>
      {!isCardCompact && (
        <CardFooter className="flex flex-col sm:flex-row gap-2 justify-end pt-4">
          {isLoadingDatosRecibo ? null :
            (isEditingDatosRecibo || !hayDatosGuardados) ? (
              <>
                <Button onClick={onGuardarDatosRecibo} disabled={isProcessing || parseFloat(consumoGeneralCalculado) <=0 || parseFloat(montoReciboInput) <=0} className="w-full sm:w-auto h-9 text-sm">
                  {isProcessing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                  {hayDatosGuardados && isEditingDatosRecibo ? "Actualizar Datos del Recibo" : "Guardar Datos del Recibo"}
                </Button>
                {hayDatosGuardados && isEditingDatosRecibo && (
                  <Button variant="outline" onClick={onCancelEditDatosRecibo} disabled={isProcessing} className="w-full sm:w-auto h-9 text-sm">
                    <XCircle className="mr-2 h-4 w-4" /> Cancelar Edición
                  </Button>
                )}
              </>
            ) : null
          }
        </CardFooter>
      )}
    </Card>
  );
};

export default PrecioM3ManagementCard;
