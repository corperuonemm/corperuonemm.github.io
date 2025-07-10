
"use client";

import type { UseFormReturn, UseFieldArrayReturn } from "react-hook-form";
import React from 'react';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PlusCircle, Loader2, Trash2, History, CalendarIcon, ShieldAlert, Percent, PackagePlus } from "lucide-react";
import type { DepartamentoFormValues } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { format as formatDateFns, startOfMonth } from 'date-fns';
import { es as esLocale } from 'date-fns/locale';

interface DepartamentoRegistrationFormProps {
  form: UseFormReturn<DepartamentoFormValues>;
  unidadesFieldArray: UseFieldArrayReturn<DepartamentoFormValues, "unidadesAdicionales", "id">;
  torreNombreParaVistaPrevia: string;
  previewText: string;
  torreNombreOriginal: string;
  etapaNombreOriginal: string;
  condominioPorcentaje: boolean;
  condominioMancomunado: boolean;
}

export default function DepartamentoRegistrationForm({
  form,
  unidadesFieldArray,
  torreNombreParaVistaPrevia,
  previewText,
  torreNombreOriginal,
  etapaNombreOriginal,
  condominioPorcentaje,
  condominioMancomunado,
}: DepartamentoRegistrationFormProps) {
  const { fields, append, remove } = unidadesFieldArray;
  const { watch } = form; // Use watch from the passed form prop
  const watchedTieneDeuda = watch("tieneDeudaAnterior");
  const watchedMostrarUnidades = watch("mostrarUnidades");
  const [startOfCurrentMonth] = React.useState(startOfMonth(new Date()));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Agregar Nuevo Departamento</CardTitle>
        <CardDescription className="whitespace-normal">
          Ingresa los detalles del departamento y su propietario para la Torre {torreNombreOriginal}, Etapa {etapaNombreOriginal}.
        </CardDescription>
      </CardHeader>
      <CardContent>
          <div className="space-y-4">
            <FormField
              control={form.control}
              name="numero"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="department-id-input-field">Número de Departamento (ID único en torre)</FormLabel>
                  <div className="flex items-stretch gap-0 border border-input rounded-md overflow-hidden focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
                    <span className="px-3 py-2 bg-muted text-sm text-muted-foreground whitespace-nowrap flex items-center border-r">
                      {(torreNombreParaVistaPrevia ? `${torreNombreParaVistaPrevia}` : '') + '-'}
                    </span>
                    <FormControl className="flex-grow">
                      <Input
                        id="department-id-input-field"
                        placeholder="Ej: 101"
                        {...field}
                        className="border-0 shadow-none focus-visible:ring-0 rounded-none h-full py-2"
                        autoComplete="off"
                      />
                    </FormControl>
                    <span className="px-3 py-2 bg-muted border-l border-input text-sm text-foreground whitespace-nowrap flex items-center min-w-[100px] justify-center">
                      {previewText}
                    </span>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="propietarioNombre"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="prop-nombre">Nombre del Propietario (Titular)</FormLabel>
                  <FormControl>
                    <Input id="prop-nombre" placeholder="Ej: Juan Pérez González" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="inquilinoNombre"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="prop-inquilino">Nombre del Inquilino (Opcional)</FormLabel>
                  <FormControl>
                    <Input id="prop-inquilino" placeholder="Ej: María Luna Vargas" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="correo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="prop-correo">Correo Electrónico</FormLabel>
                  <FormControl>
                    <Input id="prop-correo" type="email" placeholder="Ej: correo@ejemplo.com" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="celular"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="prop-celular">Celular</FormLabel>
                  <FormControl>
                    <Input id="prop-celular" type="tel" placeholder="Ej: 987654321" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            
            {condominioPorcentaje && (
              <FormField
                control={form.control}
                name="participacion"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-2">
                      <Percent className="h-4 w-4 text-primary" />
                      Porcentaje de Participación (%)
                    </FormLabel>
                    <FormControl>
                      <Input 
                        type="number" 
                        placeholder="Ej: 1.25"
                        {...field}
                        onChange={e => field.onChange(parseFloat(e.target.value) || undefined)} 
                      />
                    </FormControl>
                    <FormDescription>Ingresa el porcentaje de participación de este departamento en los gastos comunes.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            
            {condominioMancomunado && (
              <FormField
                control={form.control}
                name="mostrarUnidades"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm mt-4">
                    <div className="space-y-0.5">
                      <FormLabel className="flex items-center gap-2 text-base">
                        <PackagePlus className="h-5 w-5 text-primary"/>
                        Registrar Unidades Inmobiliarias
                      </FormLabel>
                      <FormDescription className="text-xs">
                        Activa si deseas añadir estacionamientos, depósitos, etc. para este dpto. (Opcional).
                      </FormDescription>
                    </div>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
            )}
            
            {( !condominioMancomunado || watchedMostrarUnidades) && (
              <div className="mt-6 space-y-4 border-t pt-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-medium text-foreground">Unidades Inmobiliarias (Áreas)</h3>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => append({ id: `temp-${Date.now()}`, tipo: '' as any, numero: '', metrosCuadrados: '' as any })}
                  >
                    <PlusCircle className="mr-2 h-4 w-4" />
                    Agregar Unidad Adicional
                  </Button>
                </div>

                {fields.map((item, index) => (
                  <Card key={item.id} className="p-4 shadow-sm bg-muted/50">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 items-start">
                      <FormField
                        control={form.control}
                        name={`unidadesAdicionales.${index}.tipo`}
                        render={({ field: tipoField }) => (
                          <FormItem>
                            <FormLabel>Tipo Unidad {index + 1}</FormLabel>
                            <Select onValueChange={tipoField.onChange} defaultValue={tipoField.value}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Seleccionar tipo" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="departamento">Departamento</SelectItem>
                                <SelectItem value="estacionamiento">Estacionamiento</SelectItem>
                                <SelectItem value="deposito">Depósito</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name={`unidadesAdicionales.${index}.numero`}
                        render={({ field: numeroField }) => (
                          <FormItem>
                            <FormLabel>Número Unidad {index + 1}</FormLabel>
                            <FormControl>
                              <Input 
                                placeholder="Ej: E-1, D-B, 101" 
                                {...numeroField}
                                onChange={(e) => numeroField.onChange(e.target.value.toUpperCase())} 
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name={`unidadesAdicionales.${index}.metrosCuadrados`}
                        render={({ field: m2Field }) => (
                          <FormItem>
                            <FormLabel>m² Unidad {index + 1}</FormLabel>
                            <FormControl>
                              <Input type="number" placeholder="Ej: 12.5" {...m2Field} 
                                onChange={e => m2Field.onChange(parseFloat(e.target.value) || '')}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => remove(index)}
                      className="mt-3"
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                      Quitar Unidad {index + 1}
                    </Button>
                  </Card>
                ))}
                {fields.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-2">
                    Si el departamento principal tiene área, agrégala aquí como tipo 'Departamento'.
                  </p>
                )}
              </div>
            )}

            <Separator className="my-6" />

            <div className="space-y-4">
              <FormField
                control={form.control}
                name="tieneDeudaAnterior"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4 shadow-sm">
                    <div className="space-y-0.5">
                      <FormLabel className="text-base flex items-center gap-2">
                        <History className="h-5 w-5 text-primary" />
                        ¿Registrar Deuda Anterior?
                      </FormLabel>
                      <FormDescription className="text-xs">
                        Activa para migrar saldos pendientes de otro sistema.
                      </FormDescription>
                    </div>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              {watchedTieneDeuda && (
                <Card className="p-4 bg-amber-50 dark:bg-amber-900/20 border-amber-300 dark:border-amber-700/40">
                   <div className="flex items-start gap-3 mb-4">
                      <ShieldAlert className="h-6 w-6 text-amber-600 dark:text-amber-500 mt-1 flex-shrink-0" />
                      <div>
                        <h4 className="font-semibold text-amber-800 dark:text-amber-300">Registro de Deuda Migrada</h4>
                        <p className="text-xs text-amber-700 dark:text-amber-400">Estos datos crearán un recibo histórico vencido para este departamento.</p>
                      </div>
                    </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="montoDeudaAnterior"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Monto Total Deuda (S/.)</FormLabel>
                          <FormControl>
                            <Input type="number" step="0.01" placeholder="Ej: 250.50" {...field} onChange={e => field.onChange(parseFloat(e.target.value) || undefined)} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="fechaDeudaAnterior"
                      render={({ field }) => (
                        <FormItem className="flex flex-col">
                          <FormLabel>Periodo de la Deuda</FormLabel>
                          <Popover>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  variant={"outline"}
                                  className={cn(
                                    "w-full pl-3 text-left font-normal bg-card",
                                    !field.value && "text-muted-foreground"
                                  )}
                                >
                                  {field.value ? (
                                    formatDateFns(field.value, "MMMM yyyy", { locale: esLocale })
                                  ) : (
                                    <span>Seleccionar mes</span>
                                  )}
                                  <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                              <Calendar
                                mode="single"
                                selected={field.value}
                                onSelect={field.onChange}
                                disabled={(date) => date >= startOfCurrentMonth}
                                initialFocus
                              />
                            </PopoverContent>
                          </Popover>
                          <FormDescription className="text-xs">
                            Selecciona cualquier día del mes adeudado.
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                     <FormField
                      control={form.control}
                      name="fechaVencimientoDeudaAnterior"
                      render={({ field }) => (
                        <FormItem className="flex flex-col">
                          <FormLabel>Fecha de Vencimiento</FormLabel>
                          <Popover>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button variant={"outline"} className={cn("w-full pl-3 text-left font-normal bg-card", !field.value && "text-muted-foreground")}>
                                  {field.value ? formatDateFns(field.value, "PPP", { locale: esLocale }) : <span>Seleccionar fecha</span>}
                                  <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                              <Calendar mode="single" selected={field.value} onSelect={field.onChange} disabled={(date) => date >= new Date()} initialFocus />
                            </PopoverContent>
                          </Popover>
                           <FormDescription className="text-xs">Fecha límite de pago original.</FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                     <FormField
                      control={form.control}
                      name="fechaInicioMorosidadDeudaAnterior"
                      render={({ field }) => (
                        <FormItem className="flex flex-col">
                          <FormLabel>Fecha Inicio de Mora</FormLabel>
                           <Popover>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button variant={"outline"} className={cn("w-full pl-3 text-left font-normal bg-card", !field.value && "text-muted-foreground")}>
                                  {field.value ? formatDateFns(field.value, "PPP", { locale: esLocale }) : <span>Seleccionar fecha</span>}
                                  <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                              <Calendar mode="single" selected={field.value} onSelect={field.onChange} disabled={(date) => date >= new Date()} initialFocus />
                            </PopoverContent>
                          </Popover>
                          <FormDescription className="text-xs">Día en que empezó a correr la mora.</FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </Card>
              )}
            </div>
          </div>
      </CardContent>
    </Card>
  );
}
