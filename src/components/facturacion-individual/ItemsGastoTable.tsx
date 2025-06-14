
"use client";

import type React from 'react';
import { useFormContext, useFieldArray, Controller } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from '@/components/ui/button';
import { Card, CardContent } from "@/components/ui/card"; // Removed CardHeader, CardTitle, CardDescription
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PlusCircle, MinusCircle, Trash2, Calculator, TrendingUp, Info } from "lucide-react";
import type { PlantillaGastoFormValues } from '@/app/(authenticated)/facturacion-individual/page';

interface ItemsGastoTableProps {
  montoTotalADistribuirCalculado: number;
  montoPorDepartamentoDefinido: number;
  sumaItemsGasto: number;
  watchedNumeroDepartamentos: number; 
  handleForceRecalculateAndNotify: () => void;
}

const ItemsGastoTable: React.FC<ItemsGastoTableProps> = ({
  montoTotalADistribuirCalculado,
  montoPorDepartamentoDefinido,
  sumaItemsGasto,
  watchedNumeroDepartamentos,
  handleForceRecalculateAndNotify,
}) => {
  const { control } = useFormContext<PlantillaGastoFormValues>();
  const { fields, append, remove } = useFieldArray({
    control,
    name: "itemsGasto",
  });

  const diferenciaSumaTotal = montoTotalADistribuirCalculado - sumaItemsGasto;

  return (
    <Card className="border-border shadow-sm">
      {/* CardHeader removed */}
      <CardContent className="space-y-6 pt-6"> {/* Added pt-6 to CardContent since CardHeader padding is gone */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField
            control={control}
            name="montoPorDepartamentoDefinido"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="font-semibold">Monto por Departamento (S/.)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="Ej: 150.00"
                    {...field}
                    className="h-10 text-base"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name="numeroDepartamentos"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="font-semibold">Número de Departamentos para División</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    placeholder="Ej: 10"
                    {...field}
                    className="h-10 text-base"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        
        <div className="flex justify-end">
          <Button 
            type="button" 
            variant="outline" 
            size="sm" 
            onClick={handleForceRecalculateAndNotify}
            title="Confirmar y recalcular montos"
          >
            <Calculator className="mr-2 h-4 w-4"/>
            Verificar Cálculos
          </Button>
        </div>

        <div className="mt-6">
          <h4 className="text-md font-semibold mb-2">Detalle de Ítems de Gasto (Referencial)</h4>
          <p className="text-sm text-muted-foreground mb-3">
            La suma de estos ítems debe idealmente coincidir con el "Monto Total a Distribuir (Calculado)".
          </p>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[50px] px-3 py-3 text-center text-xs font-medium uppercase text-muted-foreground">N°</TableHead>
                  <TableHead className="px-3 py-3 text-left text-xs font-medium uppercase text-muted-foreground">Datos</TableHead>
                  <TableHead className="min-w-[150px] px-3 py-3 text-center text-xs font-medium uppercase text-muted-foreground">N° Suministro (Opc.)</TableHead>
                  <TableHead className="min-w-[120px] px-3 py-3 text-center text-xs font-medium uppercase text-muted-foreground">Monto (S/.)</TableHead>
                  <TableHead className="min-w-[180px] px-3 py-3 text-center text-xs font-medium uppercase text-muted-foreground">Tipo</TableHead>
                  <TableHead className="w-[80px] px-3 py-3 text-center text-xs font-medium uppercase text-muted-foreground">Acción</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fields.map((field, index) => (
                  <TableRow key={field.id}>
                    <TableCell className="px-3 py-2 text-center align-middle">{index + 1}</TableCell>
                    <TableCell className="px-3 py-2 align-middle">
                      <FormField
                        control={control}
                        name={`itemsGasto.${index}.datos`}
                        render={({ field: itemField }) => (
                          <FormItem>
                            <FormControl><Input placeholder="Descripción del ítem" {...itemField} className="h-9" /></FormControl>
                            <FormMessage className="text-xs" />
                          </FormItem>
                        )}
                      />
                    </TableCell>
                    <TableCell className="px-3 py-2 align-middle">
                      <FormField
                        control={control}
                        name={`itemsGasto.${index}.numeroSuministro`}
                        render={({ field: itemField }) => (
                          <FormItem>
                            <FormControl><Input placeholder="Ej: 1692877" {...itemField} className="h-9 text-center" /></FormControl>
                            <FormMessage className="text-xs" />
                          </FormItem>
                        )}
                      />
                    </TableCell>
                    <TableCell className="px-3 py-2 align-middle">
                      <FormField
                        control={control}
                        name={`itemsGasto.${index}.monto`}
                        render={({ field: itemField }) => (
                          <FormItem>
                            <FormControl><Input type="number" step="0.01" placeholder="0.00" {...itemField} className="h-9 text-right" /></FormControl>
                            <FormMessage className="text-xs" />
                          </FormItem>
                        )}
                      />
                    </TableCell>
                    <TableCell className="px-3 py-2 align-middle">
                      <FormField
                        control={control}
                        name={`itemsGasto.${index}.tipo`}
                        render={({ field: itemField }) => (
                          <FormItem>
                            <Select onValueChange={itemField.onChange} defaultValue={itemField.value}>
                              <FormControl><SelectTrigger className="h-9"><SelectValue placeholder="Seleccionar tipo" /></SelectTrigger></FormControl>
                              <SelectContent>
                                <SelectItem value="Cobro">
                                  <div className="flex items-center"><PlusCircle className="mr-2 h-4 w-4 text-green-600"/>Cobro (Suma)</div>
                                </SelectItem>
                                <SelectItem value="Descuento">
                                  <div className="flex items-center"><MinusCircle className="mr-2 h-4 w-4 text-red-600"/>Descuento (Resta)</div>
                                </SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage className="text-xs" />
                          </FormItem>
                        )}
                      />
                    </TableCell>
                    <TableCell className="px-3 py-2 text-center align-middle">
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => remove(index)}
                        disabled={fields.length <= 1 && index === 0} 
                      >
                        <Trash2 className="h-4 w-4" />
                        <span className="sr-only">Eliminar ítem</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => append({ id: `item-${Date.now()}`, datos: "", numeroSuministro: "", monto: 0, tipo: "Cobro" })}
            className="mt-4"
          >
            <PlusCircle className="mr-2 h-4 w-4" />
            Agregar Ítem Detallado
          </Button>
        </div>
        
        <Table className="mt-6">
          <TableFooter>
             <TableRow className="bg-muted/30">
              <TableCell colSpan={2} className="px-3 py-2 text-right font-medium text-sm">
                Monto por Departamento (Definido):
              </TableCell>
              <TableCell className="px-3 py-2 text-right font-medium text-sm">
                S/ {montoPorDepartamentoDefinido.toFixed(2)}
              </TableCell>
            </TableRow>
            <TableRow className="bg-muted/30">
              <TableCell colSpan={2} className="px-3 py-2 text-right font-medium text-sm">
                Número de Departamentos:
              </TableCell>
              <TableCell className="px-3 py-2 text-right font-medium text-sm">
                {watchedNumeroDepartamentos}
              </TableCell>
            </TableRow>
            <TableRow className="bg-accent text-accent-foreground hover:bg-accent/90">
              <TableCell colSpan={2} className="px-3 py-2 text-right font-bold text-base">
                Monto Total a Distribuir (Calculado):
              </TableCell>
              <TableCell className="px-3 py-2 text-right font-bold text-base">
                S/ {montoTotalADistribuirCalculado.toFixed(2)}
              </TableCell>
            </TableRow>
             <TableRow className="bg-muted/50 hover:bg-muted/60">
                <TableCell colSpan={2} className="px-3 py-2 text-right font-medium text-sm text-foreground">
                  Suma de Ítems Detallados:
                </TableCell>
                <TableCell className="px-3 py-2 text-right font-medium text-sm text-foreground">
                  S/ {sumaItemsGasto.toFixed(2)}
                </TableCell>
              </TableRow>
              {Math.abs(diferenciaSumaTotal) > 0.001 && (
                 <TableRow className="bg-destructive/10">
                    <TableCell colSpan={2} className="px-3 py-2 text-right font-medium text-sm text-destructive-foreground">
                        <div className="flex items-center justify-end gap-1">
                            <Info size={16} /> Diferencia con Suma de Ítems:
                        </div>
                    </TableCell>
                    <TableCell className="px-3 py-2 text-right font-medium text-sm text-destructive-foreground">
                        S/ {diferenciaSumaTotal.toFixed(2)}
                    </TableCell>
                 </TableRow>
              )}
          </TableFooter>
        </Table>

      </CardContent>
    </Card>
  );
};

export default ItemsGastoTable;

