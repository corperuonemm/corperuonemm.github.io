
"use client";

import React, { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { Settings, PlusCircle, Trash2, Loader2, Save } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

interface LugarPagoSettingsProps {
  initialLugaresDePago: string[];
  isLoading: boolean;
  onLugaresPagoUpdate: () => void;
  selectedCondominioId: string | undefined; // Added prop
}

const LugarPagoSettings: React.FC<LugarPagoSettingsProps> = ({ initialLugaresDePago, isLoading, onLugaresPagoUpdate, selectedCondominioId }) => {
  const { toast } = useToast();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [lugares, setLugares] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isDialogOpen) {
      setLugares(initialLugaresDePago);
    }
  }, [initialLugaresDePago, isDialogOpen]);

  const handleAddLugar = () => {
    setLugares([...lugares, ""]);
  };

  const handleLugarChange = (index: number, value: string) => {
    const newLugares = [...lugares];
    newLugares[index] = value;
    setLugares(newLugares);
  };

  const handleRemoveLugar = (index: number) => {
    const newLugares = lugares.filter((_, i) => i !== index);
    setLugares(newLugares);
  };

  const handleSaveChanges = async () => {
    if (!selectedCondominioId) {
        toast({ title: "Error", description: "No hay un condominio seleccionado para guardar la configuración.", variant: "destructive" });
        return;
    }

    setIsSaving(true);
    try {
      const configDocRef = doc(db, `condominios/${selectedCondominioId}/configuracion/reciboSettings`);
      await setDoc(configDocRef, { lugaresDePago: lugares.filter(l => l.trim() !== "") }, { merge: true });
      toast({ title: "Guardado", description: "La lista de lugares de pago ha sido actualizada." });
      onLugaresPagoUpdate(); // Notify parent to re-fetch
      setIsDialogOpen(false);
    } catch (error: any) {
      console.error("Error saving lugares de pago:", error);
      toast({ title: "Error", description: "No se pudo guardar la configuración.", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <Button variant="outline" className="rounded-md" onClick={() => setIsDialogOpen(true)} disabled={isLoading || !selectedCondominioId}>
        <Settings className="mr-2 h-4 w-4" />
        Configurar Lugares de Pago
      </Button>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Gestionar Lugares de Pago</DialogTitle>
            <DialogDescription>
              Añade, edita o elimina los lugares de pago que aparecerán en todos los recibos para este condominio.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 max-h-[50vh] overflow-y-auto pr-2 space-y-3">
            {isLoading ? (
                <div className="flex justify-center items-center h-20"><Loader2 className="h-6 w-6 animate-spin"/></div>
            ) : (
                <AnimatePresence>
                    {lugares.map((lugar, index) => (
                        <motion.div
                            key={index}
                            layout
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, x: -20, transition: { duration: 0.2 } }}
                            className="flex items-center gap-2"
                        >
                            <Input
                                type="text"
                                placeholder={`Lugar de pago ${index + 1}`}
                                value={lugar}
                                onChange={(e) => handleLugarChange(index, e.target.value)}
                                className="flex-1"
                            />
                            <Button variant="destructive" size="icon" className="h-9 w-9 flex-shrink-0" onClick={() => handleRemoveLugar(index)}>
                                <Trash2 className="h-4 w-4" />
                            </Button>
                        </motion.div>
                    ))}
                </AnimatePresence>
            )}
            <Button variant="outline" size="sm" className="w-full mt-2" onClick={handleAddLugar} disabled={isLoading}>
              <PlusCircle className="mr-2 h-4 w-4" /> Añadir Nuevo Lugar
            </Button>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="secondary" disabled={isSaving}>Cancelar</Button>
            </DialogClose>
            <Button onClick={handleSaveChanges} disabled={isSaving || isLoading}>
              {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Save className="mr-2 h-4 w-4"/>}
              Guardar Cambios
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default LugarPagoSettings;
