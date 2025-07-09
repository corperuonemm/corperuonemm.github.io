
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { Users, AlertTriangle, Building, Loader2, CalendarDays, DollarSign, Edit, Trash2, List, FileText, Save, Flame, Dumbbell, PersonStanding, Edit2 as Edit2Icon, Aperture } from "lucide-react"; 
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Calendar } from "@/components/ui/calendar";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { format, parseISO, isValid, startOfDay } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { db } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery } from 'firebase/firestore';
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";

const ZONAS_COMUNES = {
  SUM: "Zona SUM",
  PARRILLAS: "Zona Parrillas",
  GIMNASIO: "Gimnasio",
  YOGA: "Yoga",
  OTRO: "Otro (Especificar)",
} as const;

type ZonaComunKey = keyof typeof ZONAS_COMUNES;
type ZonaComunValue = (typeof ZONAS_COMUNES)[ZonaComunKey];

const alquilerSumSchema = z.object({
  tipoZona: z.nativeEnum(ZONAS_COMUNES, { required_error: "Debes seleccionar una zona." }),
  tipoZonaPersonalizado: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  departamentoId: z.string({ required_error: "Debes seleccionar un departamento." }).min(1, "Debes seleccionar un departamento."),
  fecha: z.date({ required_error: "Debes seleccionar una fecha." }),
  montoAlquiler: z.coerce.number().min(0.01, "El monto de alquiler debe ser mayor a cero.").positive("El monto debe ser positivo."),
  montoGarantia: z.coerce.number().min(0, "La garantía no puede ser negativa.").optional().or(z.literal('')), 
  notas: z.string().max(200, "Las notas no deben exceder los 200 caracteres.").optional(),
}).refine(data => {
    if (data.tipoZona === ZONAS_COMUNES.OTRO && (!data.tipoZonaPersonalizado || data.tipoZonaPersonalizado.trim() === "")) {
        return false;
    }
    return true;
}, {
    message: "Si seleccionas 'Otro', debes especificar el tipo de zona personalizado.",
    path: ["tipoZonaPersonalizado"],
});


type AlquilerSumFormValues = z.infer<typeof alquilerSumSchema>;

interface DepartamentoInfoSelect {
  id: string; 
  nombreCompleto: string; 
}

interface AlquilerSUM {
  id: string;
  tipoZona: ZonaComunValue; 
  tipoZonaPersonalizado?: string; 
  departamentoId: string;
  departamentoNombre: string;
  fecha: string; // YYYY-MM-DD
  montoAlquiler: number;
  montoGarantia?: number;
  notas?: string;
  createdAt: number; 
}

export default function ZonaSUMPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();

  const [currentDisplayMonth, setCurrentDisplayMonth] = useState<Date>(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  
  const [departamentos, setDepartamentos] = useState<DepartamentoInfoSelect[]>([]);
  const [isLoadingDepartamentos, setIsLoadingDepartamentos] = useState(false);

  const [alquileresSUM, setAlquileresSUM] = useState<AlquilerSUM[]>([]);
  const [isLoadingAlquileres, setIsLoadingAlquileres] = useState(false); 

  const [isConfirmDeleteDialogOpen, setIsConfirmDeleteDialogOpen] = useState(false);
  const [alquilerAEliminarId, setAlquilerAEliminarId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [editingAlquiler, setEditingAlquiler] = useState<AlquilerSUM | null>(null);

  const defaultFormValues: AlquilerSumFormValues = {
    tipoZona: ZONAS_COMUNES.SUM,
    tipoZonaPersonalizado: "",
    departamentoId: undefined,
    fecha: selectedDate || new Date(),
    montoAlquiler: undefined,
    montoGarantia: undefined,
    notas: "",
  };

  const form = useForm<AlquilerSumFormValues>({
    resolver: zodResolver(alquilerSumSchema),
    defaultValues: defaultFormValues,
  });
  
  const watchedTipoZona = form.watch("tipoZona");

  useEffect(() => {
    form.reset({
        tipoZona: editingAlquiler?.tipoZona || ZONAS_COMUNES.SUM,
        tipoZonaPersonalizado: editingAlquiler?.tipoZonaPersonalizado || "",
        departamentoId: editingAlquiler?.departamentoId || undefined,
        fecha: editingAlquiler?.fecha ? parseISO(editingAlquiler.fecha) : (selectedDate || new Date()),
        montoAlquiler: editingAlquiler?.montoAlquiler,
        montoGarantia: editingAlquiler?.montoGarantia,
        notas: editingAlquiler?.notas || "",
    });
  }, [editingAlquiler, form, selectedDate]);

  const fetchDepartamentos = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setDepartamentos([]);
      return;
    }
    setIsLoadingDepartamentos(true);
    const allDepts: DepartamentoInfoSelect[] = [];
    try {
      const etapasCollectionRef = collection(db, "condominios", selectedCondominio.id, "etapas");
      const etapasSnapshot = await getDocs(etapasCollectionRef);
      for (const etapaDoc of etapasSnapshot.docs) {
        const etapaData = etapaDoc.data();
        const torresCollectionRef = collection(db, "condominios", selectedCondominio.id, "etapas", etapaDoc.id, "torres");
        const torresSnapshot = await getDocs(torresCollectionRef);
        for (const torreDoc of torresSnapshot.docs) {
          const torreData = torreDoc.data();
          const deptosCollectionRef = collection(db, "condominios", selectedCondominio.id, "etapas", etapaDoc.id, "torres", torreDoc.id, "departamentos");
          const deptosSnapshot = await getDocs(deptosCollectionRef);
          deptosSnapshot.forEach((deptoDocSnap) => {
            const data = deptoDocSnap.data() as FirestoreDepartamentoData;
            const compositeId = `${etapaDoc.id}::${torreDoc.id}::${deptoDocSnap.id}`;
            allDepts.push({
              id: compositeId,
              nombreCompleto: `Depto ${data.numero} (Torre ${torreData.nombre?.replace(/^Torre\s+/i, '') || 'N/A'}, Etapa ${etapaData.nombre?.replace(/^Etapa\s+/i, '') || 'N/A'}) - ${data.propietarioNombre}`,
            });
          });
        }
      }
      allDepts.sort((a,b) => a.nombreCompleto.localeCompare(b.nombreCompleto));
      setDepartamentos(allDepts);
    } catch (error) {
      console.error("Error fetching departamentos for SUM:", error);
      toast({ title: "Error al Cargar Departamentos", variant: "destructive" });
    } finally {
      setIsLoadingDepartamentos(false);
    }
  }, [selectedCondominio, toast]);

  useEffect(() => {
    fetchDepartamentos();
    // Mock data (Replace with Firestore fetching)
    setAlquileresSUM([
      {id: 'sum1', tipoZona: ZONAS_COMUNES.SUM, departamentoId: 'mockDepto1', departamentoNombre: 'Depto A-101 (Mock Pérez)', fecha: format(new Date(), 'yyyy-MM-dd'), montoAlquiler: 100, montoGarantia: 50, notas: 'Evento familiar', createdAt: Date.now() - 100000},
      {id: 'parrilla1', tipoZona: ZONAS_COMUNES.PARRILLAS, departamentoId: 'mockDepto2', departamentoNombre: 'Depto B-202 (Mock Gonzales)', fecha: format(new Date(Date.now() + 86400000 * 2), 'yyyy-MM-dd'), montoAlquiler: 120, notas: 'Cumpleaños', createdAt: Date.now()},
      {id: 'otro1', tipoZona: ZONAS_COMUNES.OTRO, tipoZonaPersonalizado: "Cancha de Tenis", departamentoId: 'mockDepto3', departamentoNombre: 'Depto C-303 (Mock Rodríguez)', fecha: format(new Date(Date.now() + 86400000 * 3), 'yyyy-MM-dd'), montoAlquiler: 75, createdAt: Date.now() - 50000},

    ].sort((a,b) => b.createdAt - a.createdAt)); // Sort by creation date, newest first
  }, [selectedCondominio, fetchDepartamentos]);


  const handleDateSelect = (date: Date | undefined) => {
    if (date) {
        const today = startOfDay(new Date()); // Compare with the start of today
        if (startOfDay(date) < today) {
            toast({ title: "Fecha Inválida", description: "No puedes seleccionar una fecha pasada.", variant: "destructive"});
            setSelectedDate(undefined); // Clear selection or reset to today
            form.setValue("fecha", new Date()); // Reset form value to today or appropriate default
        } else {
            setSelectedDate(date);
            form.setValue("fecha", date, { shouldValidate: true });
        }
    } else {
        setSelectedDate(undefined);
        form.setValue("fecha", undefined as any, { shouldValidate: true }); // Handle undefined for zod
    }
  };

  const onSubmitAlquiler = (values: AlquilerSumFormValues) => {
    const deptoSeleccionado = departamentos.find(d => d.id === values.departamentoId);
    if (!deptoSeleccionado) {
      toast({ title: "Error", description: "Departamento no válido.", variant: "destructive" });
      return;
    }

    const newAlquiler: AlquilerSUM = {
      id: editingAlquiler?.id || `alq-${Date.now()}`, // Reuse ID if editing
      tipoZona: values.tipoZona,
      tipoZonaPersonalizado: values.tipoZona === ZONAS_COMUNES.OTRO ? values.tipoZonaPersonalizado : undefined,
      departamentoId: values.departamentoId,
      departamentoNombre: deptoSeleccionado.nombreCompleto,
      fecha: format(values.fecha, 'yyyy-MM-dd'),
      montoAlquiler: values.montoAlquiler,
      montoGarantia: typeof values.montoGarantia === 'number' ? values.montoGarantia : undefined, // Handle optional field
      notas: values.notas,
      createdAt: editingAlquiler?.createdAt || Date.now(), // Preserve original creation if editing
    };

    const successMessage = values.tipoZona === ZONAS_COMUNES.OTRO 
        ? (values.tipoZonaPersonalizado || 'Zona personalizada') 
        : newAlquiler.tipoZona;

    if (editingAlquiler) {
      // Update existing alquiler
      setAlquileresSUM(prev => prev.map(a => a.id === newAlquiler.id ? newAlquiler : a).sort((a,b) => b.createdAt - a.createdAt));
      toast({ title: "Alquiler Actualizado", description: `Alquiler de ${successMessage} para ${newAlquiler.departamentoNombre} actualizado.` });
    } else {
      // Add new alquiler
      setAlquileresSUM(prev => [newAlquiler, ...prev].sort((a,b) => b.createdAt - a.createdAt));
      toast({ title: "Alquiler Registrado", description: `Alquiler de ${successMessage} para ${newAlquiler.departamentoNombre} guardado.` });
    }
    form.reset(defaultFormValues);
    setSelectedDate(new Date()); // Reset selected date to today
    setEditingAlquiler(null); // Clear editing state
  };

  const handleEdit = (alquiler: AlquilerSUM) => {
    setEditingAlquiler(alquiler);
    setSelectedDate(parseISO(alquiler.fecha)); // Set calendar to the alquiler's date
    // Form values are set via useEffect on editingAlquiler
  };

  const handleDeleteRequest = (id: string) => {
    setAlquilerAEliminarId(id);
    setIsConfirmDeleteDialogOpen(true);
  };

  const confirmDelete = () => {
    if (!alquilerAEliminarId) return;
    setIsDeleting(true);
    // Simulate API call
    setTimeout(() => { 
      setAlquileresSUM(prev => prev.filter(a => a.id !== alquilerAEliminarId));
      toast({ title: "Alquiler Eliminado" });
      setIsDeleting(false);
      setIsConfirmDeleteDialogOpen(false);
      setAlquilerAEliminarId(null);
      if (editingAlquiler?.id === alquilerAEliminarId) { // If deleting the one being edited
        setEditingAlquiler(null);
        form.reset(defaultFormValues);
        setSelectedDate(new Date());
      }
    }, 500);
  };

  const filteredAlquileres = useMemo(() => {
    if (!selectedDate) return alquileresSUM;
    const selectedDateStr = format(selectedDate, 'yyyy-MM-dd');
    return alquileresSUM.filter(a => a.fecha === selectedDateStr);
  }, [alquileresSUM, selectedDate]);

  const footerCalendar = selectedDate ? (
    <p className="text-xs text-center pt-1">Fecha seleccionada: <span className="font-semibold">{format(selectedDate, 'PPP', { locale: es })}</span>.</p>
  ) : (
    <p className="text-xs text-center pt-1 text-muted-foreground">Por favor, selecciona una fecha.</p>
  );
  
  const getIconForZona = (zona: ZonaComunValue | undefined) => {
    if (!zona) return Aperture; 
    switch (zona) {
        case ZONAS_COMUNES.SUM: return Users;
        case ZONAS_COMUNES.PARRILLAS: return Flame; 
        case ZONAS_COMUNES.GIMNASIO: return Dumbbell;
        case ZONAS_COMUNES.YOGA: return PersonStanding;
        case ZONAS_COMUNES.OTRO: return Edit2Icon;
        default: return Aperture; 
    }
  };

  const zonaComunOptions = Object.entries(ZONAS_COMUNES).map(([key, value]) => ({
    value, // e.g., "Zona SUM"
    label: value,
    icon: getIconForZona(value as ZonaComunValue), // Cast because value could be any string if ZONAS_COMUNES was not 'as const'
  }));


  if (isLoadingCondominio) {
    return (<div className="flex flex-col items-center justify-center h-64"><Loader2 className="h-12 w-12 animate-spin text-primary mb-4" /><p className="text-muted-foreground">Cargando...</p></div>);
  }

  return (
    <ProtectedRouteClient>
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-2xl shadow-md">
          <div className="flex items-center gap-3"><Users className="h-7 w-7 text-primary" /><h1 className="text-2xl font-bold text-foreground">Reservas</h1></div>
        </div>

        {!selectedCondominio ? (
          <Card className="max-w-4xl mx-auto w-full shadow-lg rounded-2xl"><CardContent className="pt-6"><div className="flex flex-col items-center text-center gap-4 py-8"><AlertTriangle className="h-12 w-12 text-amber-500" /><p className="text-lg font-semibold">No has seleccionado un condominio</p><p className="text-muted-foreground text-justify px-4 sm:px-8">Para gestionar alquileres, primero debes seleccionar un condominio.</p>{role === 'manager' && (<Link href="/condominio" passHref><Button variant="outline" className="rounded-xl"><Building className="mr-2 h-4 w-4" /> Ir a Gestión</Button></Link>)}</div></CardContent></Card>
        ) : (
          <>
            <Card className="shadow-lg rounded-2xl">
              <CardHeader><CardTitle>{editingAlquiler ? "Editar Reserva de Zona Común" : "Registrar Nueva Reserva de Zona Común"}</CardTitle><CardDescription>Selecciona la zona, fecha, departamento y montos.</CardDescription></CardHeader>
              <CardContent>
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmitAlquiler)}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2">
                      {/* Columna Izquierda: Campos */}
                      <div className="space-y-2">
                        <FormField
                          control={form.control} name="tipoZona"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Zona a Alquilar</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl><SelectTrigger><SelectValue placeholder="Seleccionar zona" /></SelectTrigger></FormControl>
                                <SelectContent>
                                  {zonaComunOptions.map(zona => (
                                    <SelectItem key={zona.value} value={zona.value}>
                                      <span className="flex items-center gap-2"><zona.icon className="h-4 w-4 text-muted-foreground"/>{zona.label}</span>
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select><FormMessage />
                            </FormItem>
                          )}
                        />
                        {watchedTipoZona === ZONAS_COMUNES.OTRO && (
                           <FormField
                              control={form.control}
                              name="tipoZonaPersonalizado"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Especificar Zona</FormLabel>
                                  <FormControl>
                                    <Input placeholder="Ej: Sala de Juegos, Cancha de Squash" {...field} />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                        )}
                        <FormField
                            control={form.control} name="departamentoId"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Departamento</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value} disabled={isLoadingDepartamentos}>
                                  <FormControl><SelectTrigger><SelectValue placeholder={isLoadingDepartamentos ? "Cargando deptos..." : "Seleccionar departamento"} /></SelectTrigger></FormControl>
                                  <SelectContent className="max-h-56">
                                    {departamentos.map(d => (<SelectItem key={d.id} value={d.id}>{d.nombreCompleto}</SelectItem>))}
                                  </SelectContent>
                                </Select><FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control} name="montoAlquiler"
                            render={({ field }) => (
                              <FormItem><FormLabel>Monto Alquiler (S/.)</FormLabel><FormControl><Input type="number" placeholder="Ej: 150.00" {...field} onChange={e => field.onChange(parseFloat(e.target.value))} /></FormControl><FormMessage /></FormItem>
                            )}
                          />
                          <FormField
                            control={form.control} name="montoGarantia"
                            render={({ field }) => (
                              <FormItem><FormLabel>Monto Garantía (S/.) (Opcional)</FormLabel><FormControl><Input type="number" placeholder="Ej: 50.00" {...field} onChange={e => field.onChange(e.target.value ? parseFloat(e.target.value) : '')} /></FormControl><FormMessage /></FormItem>
                            )}
                          />
                          <FormField
                            control={form.control} name="notas"
                            render={({ field }) => (
                              <FormItem><FormLabel>Notas (Opcional)</FormLabel><FormControl><Textarea placeholder="Ej: Evento de cumpleaños, se requiere limpieza adicional..." {...field} /></FormControl><FormMessage /></FormItem>
                            )}
                          />
                      </div>
                      {/* Columna Derecha: Calendario */}
                      <div className="flex flex-col items-start">
                         <FormField
                            control={form.control}
                            name="fecha"
                            render={({ field }) => (
                              <FormItem className="flex flex-col items-start w-full">
                                  <FormLabel className="mb-1 self-start">Fecha de la Reserva</FormLabel>
                                  <FormControl>
                                     <div> {/* Wrapper div for FormControl's Slot */}
                                      <Calendar
                                          mode="single"
                                          selected={field.value}
                                          onSelect={(date) => { field.onChange(date); handleDateSelect(date); }}
                                          month={currentDisplayMonth}
                                          onMonthChange={setCurrentDisplayMonth}
                                          locale={es}
                                          disabled={(date) => startOfDay(date) < startOfDay(new Date())}
                                          footer={footerCalendar}
                                          className="rounded-md border shadow-sm self-start"
                                      />
                                    </div>
                                  </FormControl>
                                  <FormMessage className="self-start"/>
                              </FormItem>
                            )}
                        />
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2 pt-4 mt-4 border-t">
                        <Button type="submit" className="w-full sm:w-auto" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Save className="mr-2 h-4 w-4"/> }
                            {editingAlquiler ? "Actualizar Reserva" : "Guardar Reserva"}
                        </Button>
                        {(editingAlquiler || form.formState.isDirty) && (
                            <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => { form.reset(defaultFormValues); setSelectedDate(new Date()); setEditingAlquiler(null); }}>
                                Limpiar / Cancelar Edición
                            </Button>
                        )}
                    </div>
                  </form>
                </Form>
              </CardContent>
            </Card>

            <Card className="shadow-lg rounded-2xl mt-6">
              <CardHeader>
                  <CardTitle className="flex items-center gap-2"><List className="h-5 w-5 text-primary"/>Reservas Registradas {selectedDate ? `para el ${format(selectedDate, 'PPP', {locale: es})}` : "(Todas)"}</CardTitle>
                  <CardDescription>Listado de reservas para Zonas Comunes. {selectedDate ? "Mostrando para la fecha seleccionada." : "Mostrando todas las reservas."}</CardDescription>
              </CardHeader>
              <CardContent>
              {isLoadingAlquileres ? (<div className="flex justify-center py-6"><Loader2 className="h-8 w-8 animate-spin"/></div>) :
               filteredAlquileres.length === 0 ? (<p className="text-muted-foreground text-center py-4">No hay reservas registradas {selectedDate ? "para esta fecha." : "aún."}</p>) :
               (
                  <div className="overflow-x-auto">
                      <Table>
                          <TableHeader><TableRow><TableHead>Zona</TableHead><TableHead>Departamento</TableHead><TableHead>Fecha</TableHead><TableHead className="text-right">Monto Alquiler</TableHead><TableHead className="text-right">Monto Garantía</TableHead><TableHead>Notas</TableHead><TableHead className="text-center">Acciones</TableHead></TableRow></TableHeader>
                          <TableBody>
                              {filteredAlquileres.map(alq => {
                                  const IconoZona = getIconForZona(alq.tipoZona);
                                  const zonaDisplay = alq.tipoZona === ZONAS_COMUNES.OTRO ? (alq.tipoZonaPersonalizado || alq.tipoZona) : alq.tipoZona;
                                  return (
                                  <TableRow key={alq.id}>
                                      <TableCell className="font-medium">
                                         <span className="flex items-center gap-1.5"><IconoZona className="h-4 w-4 text-muted-foreground"/> {zonaDisplay}</span>
                                      </TableCell>
                                      <TableCell className="font-medium truncate max-w-xs" title={alq.departamentoNombre}>{alq.departamentoNombre}</TableCell>
                                      <TableCell>{format(parseISO(alq.fecha), 'PPP', {locale:es})}</TableCell>
                                      <TableCell className="text-right">S/. {alq.montoAlquiler.toFixed(2)}</TableCell>
                                      <TableCell className="text-right">{alq.montoGarantia ? `S/. ${alq.montoGarantia.toFixed(2)}` : '-'}</TableCell>
                                      <TableCell className="truncate max-w-[100px] sm:max-w-xs" title={alq.notas}>{alq.notas || '-'}</TableCell>
                                      <TableCell className="text-center">
                                          <div className="flex gap-2 justify-center">
                                              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleEdit(alq)}><Edit className="h-4 w-4"/></Button>
                                              <Button variant="destructive" size="icon" className="h-8 w-8" onClick={() => handleDeleteRequest(alq.id)}><Trash2 className="h-4 w-4"/></Button>
                                          </div>
                                      </TableCell>
                                  </TableRow>
                                  );
                              })}
                          </TableBody>
                      </Table>
                  </div>
               )
              }
              </CardContent>
            </Card>
          </>
        )}
        <AlertDialog open={isConfirmDeleteDialogOpen} onOpenChange={setIsConfirmDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>¿Confirmar Eliminación?</AlertDialogTitle><AlertDialogDescription>Esta acción no se puede deshacer. Se eliminará el registro de reserva de la Zona Común.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel><AlertDialogAction onClick={confirmDelete} disabled={isDeleting}>{isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}Eliminar</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </ProtectedRouteClient>
  );
}
