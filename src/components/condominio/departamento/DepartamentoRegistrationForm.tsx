
"use client";

import type { Control, UseFormReturn, UseFieldArrayReturn } from "react-hook-form";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PlusCircle, Loader2, Trash2 } from "lucide-react";
import type { DepartamentoFormValues, UnidadInmobiliariaAdicional } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";

interface DepartamentoRegistrationFormProps {
  form: UseFormReturn<DepartamentoFormValues>;
  onSubmit: (data: DepartamentoFormValues) => void;
  unidadesFieldArray: UseFieldArrayReturn<DepartamentoFormValues, "unidadesAdicionales", "id">;
  torreNombreParaVistaPrevia: string;
  previewText: string;
  torreNombreOriginal: string;
  etapaNombreOriginal: string;
  condominioPorcentaje: boolean; // New prop
}

export default function DepartamentoRegistrationForm({
  form,
  onSubmit,
  unidadesFieldArray,
  torreNombreParaVistaPrevia,
  previewText,
  torreNombreOriginal,
  etapaNombreOriginal,
  condominioPorcentaje, // Destructure new prop
}: DepartamentoRegistrationFormProps) {
  const { fields, append, remove } = unidadesFieldArray;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Agregar Nuevo Departamento</CardTitle>
        <CardDescription className="whitespace-normal">
          Ingresa los detalles del departamento y su propietario para la Torre {torreNombreOriginal}, Etapa {etapaNombreOriginal}.
          {condominioPorcentaje && <span className="block text-primary font-semibold mt-1">La primera unidad (departamento) es obligatoria.</span>}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="numero"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="department-id-input-field">Número de Departamento (ID único en torre)</FormLabel>
                  <div className="flex items-stretch gap-0 border border-input rounded-md overflow-hidden focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
                    <span className="px-3 py-2 bg-muted text-sm text-muted-foreground whitespace-nowrap flex items-center border-r">
                      {(torreNombreParaVistaPrevia ? `Torre ${torreNombreParaVistaPrevia}` : 'Torre') + ' -'}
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
                    <span className="px-3 py-2 bg-muted text-sm text-foreground whitespace-nowrap flex items-center border-l min-w-[100px] justify-center">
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
            
            <div className="mt-6 space-y-4 border-t pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-medium text-foreground">Unidades Inmobiliarias</h3>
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

              {fields.map((item, index) => {
                const isFirstUnitAndPercentageMode = condominioPorcentaje && index === 0;
                return (
                  <Card key={item.id} className="p-4 shadow-sm bg-muted/50">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 items-start">
                      <FormField
                        control={form.control}
                        name={`unidadesAdicionales.${index}.tipo`}
                        render={({ field: tipoField }) => (
                          <FormItem>
                            <FormLabel>Tipo Unidad {index + 1} {isFirstUnitAndPercentageMode ? "(Departamento Principal - Requerido)" : ""}</FormLabel>
                            <Select 
                              onValueChange={tipoField.onChange} 
                              defaultValue={tipoField.value}
                              value={isFirstUnitAndPercentageMode ? 'departamento' : tipoField.value}
                              disabled={isFirstUnitAndPercentageMode}
                            >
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
                            <FormLabel>Número Unidad {index + 1} {isFirstUnitAndPercentageMode ? "(Requerido)" : ""}</FormLabel>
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
                            <FormLabel>m² Unidad {index + 1} {isFirstUnitAndPercentageMode ? "(Requerido)" : ""}</FormLabel>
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
                      disabled={isFirstUnitAndPercentageMode}
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                      Quitar Unidad {index + 1}
                    </Button>
                  </Card>
                );
              })}
              {fields.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-2">
                  {condominioPorcentaje 
                    ? "La unidad principal (departamento) es obligatoria y se ha añadido automáticamente. Completa sus datos." 
                    : "No se han agregado unidades inmobiliarias. Si el departamento principal tiene área, agrégala aquí como tipo 'Departamento'."}
                </p>
              )}
            </div>
            
            <Button type="submit" disabled={form.formState.isSubmitting} className="w-full mt-6">
              {form.formState.isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4" />}
              Guardar Departamento
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
