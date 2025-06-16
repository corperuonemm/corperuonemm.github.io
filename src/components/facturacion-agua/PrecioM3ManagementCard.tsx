
"use client";
import type React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Loader2, Save, Settings, DollarSign, Edit, Trash2, XCircle } from "lucide-react"; 
import { cn } from '@/lib/utils';

interface PrecioM3ManagementCardProps {
  selectedCondominioName: string | undefined;
  isLoadingPrecioM3: boolean;
  isPrecioM3Establecido: boolean;
  isEditingPrecioM3: boolean;
  precioM3: number | null;
  inputPrecioM3: string;
  onInputPrecioM3Change: (value: string) => void;
  isGuardandoPrecioM3: boolean;
  onGuardarPrecioM3: () => Promise<void>;
  onEditPrecio: () => void;
  onCancelEditPrecio: () => void;
  onEliminarPrecioM3: () => Promise<void>;
}

const PrecioM3ManagementCard: React.FC<PrecioM3ManagementCardProps> = ({
  selectedCondominioName,
  isLoadingPrecioM3,
  isPrecioM3Establecido,
  isEditingPrecioM3,
  precioM3,
  inputPrecioM3,
  onInputPrecioM3Change,
  isGuardandoPrecioM3,
  onGuardarPrecioM3,
  onEditPrecio,
  onCancelEditPrecio,
  onEliminarPrecioM3,
}) => {
  const isCardCompact = isPrecioM3Establecido && !isEditingPrecioM3 && !isLoadingPrecioM3;
  const cardTitle = isCardCompact 
    ? "PRECIO por m³ ESTABLECIDO" 
    : `Establecer Precio por m³ de Agua (Mes Actual) para ${selectedCondominioName || 'Condominio'}`;

  return (
    <Card className="max-w-2xl mx-auto w-full shadow-lg rounded-2xl">
      <CardHeader className={cn(isCardCompact ? "py-3 px-4" : "py-4 px-6")}>
        <CardTitle className="flex items-center gap-2 text-lg">
          <DollarSign className="h-5 w-5 text-primary"/>{cardTitle}
        </CardTitle>
        {!isCardCompact && (
          <CardDescription className="text-sm">
            Define el costo por metro cúbico de agua. Se guardará para el mes y año actual.
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className={cn(isCardCompact ? "px-4 pt-2 pb-1" : "py-4 px-6")}>
        {isLoadingPrecioM3 ? (
          <div className="flex items-center justify-center h-16"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : (
          <div className="space-y-3">
            {isCardCompact ? (
                isPrecioM3Establecido && precioM3 !== null && (
                <div className="flex items-center justify-between">
                    <p className="text-sm text-muted-foreground mb-0">
                    Precio actual guardado: <span className="font-semibold text-primary">S/ {precioM3.toString()} por m³</span>
                    </p>
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={onEliminarPrecioM3} disabled={isGuardandoPrecioM3} className="h-8 px-3 text-xs">
                            <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Eliminar
                        </Button>
                        <Button onClick={onEditPrecio} disabled={isGuardandoPrecioM3} className="h-8 px-3 text-xs">
                            <Edit className="mr-1.5 h-3.5 w-3.5" /> Editar
                        </Button>
                    </div>
                </div>
                )
            ) : (isEditingPrecioM3 || !isPrecioM3Establecido) ? (
              <div className="space-y-1">
                <Label htmlFor="precio-m3-input" className="text-sm">Precio por m³ (S/.)</Label>
                <Input
                  id="precio-m3-input" type="number" step="any" placeholder="Ej: 3.4 o 3.582"
                  value={inputPrecioM3}
                  onChange={(e) => onInputPrecioM3Change(e.target.value)}
                  disabled={isGuardandoPrecioM3}
                  className="h-9 text-sm"
                />
              </div>
            ) : (
                isPrecioM3Establecido && precioM3 !== null && (
                <p className="text-sm text-muted-foreground mb-0">
                    Precio actual guardado: <span className="font-semibold text-primary">S/ {precioM3.toString()} por m³</span>
                </p>
                )
            )}
          </div>
        )}
      </CardContent>
      <CardFooter className={cn("flex flex-col sm:flex-row gap-2 justify-end", isCardCompact ? "hidden" : "py-3 px-6 pt-2")}>
        {isLoadingPrecioM3 ? null : 
          (isEditingPrecioM3 || !isPrecioM3Establecido) ? (
            <>
              <Button onClick={onGuardarPrecioM3} disabled={isGuardandoPrecioM3 || !inputPrecioM3.trim()} className="w-full sm:w-auto h-9 text-sm">
                {isGuardandoPrecioM3 ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                {isPrecioM3Establecido && isEditingPrecioM3 ? "Guardar Cambios" : "Guardar Precio"}
              </Button>
              {isPrecioM3Establecido && isEditingPrecioM3 && ( 
                <Button variant="outline" onClick={onCancelEditPrecio} disabled={isGuardandoPrecioM3} className="w-full sm:w-auto h-9 text-sm">
                  <XCircle className="mr-2 h-4 w-4" /> Cancelar Edición
                </Button>
              )}
            </>
          ) : null
        }
      </CardFooter>
    </Card>
  );
};

export default PrecioM3ManagementCard;
