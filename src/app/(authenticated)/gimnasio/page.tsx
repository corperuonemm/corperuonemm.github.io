
"use client";
import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { Dumbbell, AlertTriangle, Building, Loader2, CalendarDays, Clock, ChevronLeft, ChevronRight, Info } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Calendar } from "@/components/ui/calendar";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { format, addMonths, subMonths, startOfMonth, eachDayOfInterval, isSameDay, isPast, set, getHours, addHours, parseISO, getDay, addDays } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';

interface Reservation {
  id: string;
  date: string; // ISO string for date part
  timeSlot: string; // e.g., "10:00"
  userName?: string;
}

const HORARIO_APERTURA = 8; // 8 AM
const HORARIO_CIERRE = 22; // 10 PM
const DURACION_SLOT_MINUTOS = 60;

export default function GimnasioPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();

  const [currentDisplayMonth, setCurrentDisplayMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string | undefined>(undefined);
  const [reservations, setReservations] = useState<Reservation[]>([]); // Mock data
  const [isBookingDialogOpen, setIsBookingDialogOpen] = useState(false);
  const [isLoadingAction, setIsLoadingAction] = useState(false);

  // Simulate fetching reservations for the selected condominio
  useEffect(() => {
    if (selectedCondominio) {
      // En una aplicación real, aquí se cargarían las reservas desde Firestore
      // Para este ejemplo, usaremos datos mock o un estado limpio.
      setReservations([
        { id: 'res1', date: format(new Date(), 'yyyy-MM-dd'), timeSlot: '10:00', userName: 'Usuario Ejemplo' },
      ]);
      setSelectedDate(undefined); // Reset date selection when condominio changes
      setSelectedTimeSlot(undefined);
    }
  }, [selectedCondominio]);

  const timeSlots = useMemo(() => {
    if (!selectedDate) return [];
    const slots = [];
    let currentTime = set(selectedDate, { hours: HORARIO_APERTURA, minutes: 0, seconds: 0, milliseconds: 0 });
    const endTime = set(selectedDate, { hours: HORARIO_CIERRE, minutes: 0, seconds: 0, milliseconds: 0 });

    while (currentTime < endTime) {
      slots.push(format(currentTime, 'HH:mm'));
      currentTime = addHours(currentTime, DURACION_SLOT_MINUTOS / 60);
    }
    return slots;
  }, [selectedDate]);

  const isSlotReserved = (date: Date | undefined, timeSlot: string): boolean => {
    if (!date) return false;
    const dateString = format(date, 'yyyy-MM-dd');
    return reservations.some(res => res.date === dateString && res.timeSlot === timeSlot);
  };
  
  const isSlotInPast = (date: Date | undefined, timeSlot: string): boolean => {
    if (!date) return true;
    const now = new Date();
    const [hours, minutes] = timeSlot.split(':').map(Number);
    const slotDateTime = set(date, { hours, minutes });
    return slotDateTime < now;
  }

  const handleDateSelect = (date: Date | undefined) => {
    if (date && isPast(date) && !isSameDay(date, new Date())) {
      toast({ title: "Fecha pasada", description: "No puedes seleccionar una fecha pasada.", variant: "destructive" });
      setSelectedDate(undefined);
      setSelectedTimeSlot(undefined);
      return;
    }
    setSelectedDate(date);
    setSelectedTimeSlot(undefined); // Reset time slot when date changes
  };

  const handleTimeSlotSelect = (timeSlot: string) => {
    if (!selectedDate || isSlotReserved(selectedDate, timeSlot) || isSlotInPast(selectedDate, timeSlot)) {
        toast({title: "Horario no disponible", description: "Este horario ya está reservado o ha pasado.", variant: "destructive"});
        return;
    }
    setSelectedTimeSlot(timeSlot);
  };

  const handleConfirmBooking = () => {
    if (!selectedDate || !selectedTimeSlot || !selectedCondominio) return;
    
    setIsLoadingAction(true);
    // Simulate booking
    setTimeout(() => {
      const newReservation: Reservation = {
        id: `res-${Date.now()}`,
        date: format(selectedDate, 'yyyy-MM-dd'),
        timeSlot: selectedTimeSlot,
        userName: "Usuario Actual" // En una app real, obtener del contexto de Auth
      };
      setReservations(prev => [...prev, newReservation]);
      toast({ title: "Reserva Exitosa", description: `Gimnasio reservado para el ${format(selectedDate, 'PPP', {locale: es})} a las ${selectedTimeSlot}.` });
      setIsBookingDialogOpen(false);
      setSelectedTimeSlot(undefined);
      setIsLoadingAction(false);
    }, 1000);
  };

  const footerCalendar = selectedDate ? (
    <p className="text-sm text-center pt-2">Has seleccionado: <span className="font-semibold">{format(selectedDate, 'PPP', { locale: es })}</span>.</p>
  ) : (
    <p className="text-sm text-center pt-2 text-muted-foreground">Por favor, selecciona un día.</p>
  );

  if (isLoadingCondominio) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando información del condominio...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-secondary p-4 rounded-2xl shadow-md">
        <div className="flex items-center gap-3">
          <Dumbbell className="h-7 w-7 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">Gimnasio</h1>
        </div>
      </div>

      {!selectedCondominio ? (
        <Card className="max-w-4xl mx-auto w-full shadow-lg rounded-2xl">
          <CardContent className="pt-6">
            <div className="flex flex-col items-center text-center gap-4 py-8">
              <AlertTriangle className="h-12 w-12 text-amber-500" />
              <p className="text-lg font-semibold">No has seleccionado un condominio</p>
              <p className="text-muted-foreground text-justify px-4 sm:px-8">
                Para ver la disponibilidad, primero debes seleccionar un condominio activo.
                {role === 'manager' && " Puedes crear uno nuevo si aún no existe."}
              </p>
              {role === 'manager' && (
                <Link href="/condominio" passHref>
                  <Button variant="outline" className="rounded-xl"><Building className="mr-2 h-4 w-4" /> Ir a Gestión de Condominios</Button>
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-1 shadow-lg rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg"><CalendarDays className="h-5 w-5 text-primary"/>Selecciona una Fecha</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={handleDateSelect}
                month={currentDisplayMonth}
                onMonthChange={setCurrentDisplayMonth}
                locale={es}
                disabled={(date) => isPast(date) && !isSameDay(date, new Date())}
                footer={footerCalendar}
                className="rounded-md border p-3"
              />
            </CardContent>
          </Card>

          <Card className="lg:col-span-2 shadow-lg rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg"><Clock className="h-5 w-5 text-primary"/>Horarios Disponibles</CardTitle>
              <CardDescription>
                {selectedDate ? `Horarios para el ${format(selectedDate, 'PPP', { locale: es })}.` : 'Selecciona una fecha para ver los horarios.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {selectedDate ? (
                timeSlots.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {timeSlots.map((slot) => {
                      const reserved = isSlotReserved(selectedDate, slot);
                      const past = isSlotInPast(selectedDate, slot);
                      const isSelectedSlot = selectedTimeSlot === slot;
                      return (
                        <Button
                          key={slot}
                          variant={isSelectedSlot ? "default" : "outline"}
                          onClick={() => handleTimeSlotSelect(slot)}
                          disabled={reserved || past}
                          className={cn(
                            "rounded-lg py-3 text-sm",
                            reserved && "bg-destructive/20 text-destructive-foreground cursor-not-allowed hover:bg-destructive/30",
                            past && !reserved && "bg-muted/50 text-muted-foreground cursor-not-allowed",
                            isSelectedSlot && "ring-2 ring-primary ring-offset-2"
                          )}
                          title={reserved ? "Reservado" : past ? "Pasado" : `Reservar ${slot}`}
                        >
                          {slot}
                          {reserved && <Info className="ml-2 h-3.5 w-3.5 opacity-70" />}
                        </Button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-muted-foreground text-center py-4">No hay horarios disponibles para este día.</p>
                )
              ) : (
                <p className="text-muted-foreground text-center py-4">Selecciona una fecha en el calendario.</p>
              )}
            </CardContent>
            {selectedDate && selectedTimeSlot && (
              <CardFooter className="border-t pt-4">
                 <AlertDialog open={isBookingDialogOpen} onOpenChange={setIsBookingDialogOpen}>
                    <AlertDialogTrigger asChild>
                        <Button className="w-full sm:w-auto rounded-xl" disabled={!selectedTimeSlot || isLoadingAction}>
                            {isLoadingAction ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                            Reservar Gimnasio a las {selectedTimeSlot}
                        </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                        <AlertDialogTitle>Confirmar Reserva</AlertDialogTitle>
                        <AlertDialogDescription>
                            ¿Deseas reservar el gimnasio para el <span className="font-semibold">{format(selectedDate, 'PPP', {locale: es})}</span> a las <span className="font-semibold">{selectedTimeSlot}</span>?
                        </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                        <AlertDialogCancel disabled={isLoadingAction}>Cancelar</AlertDialogCancel>
                        <AlertDialogAction onClick={handleConfirmBooking} disabled={isLoadingAction}>
                            {isLoadingAction ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                            Confirmar Reserva
                        </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
              </CardFooter>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
