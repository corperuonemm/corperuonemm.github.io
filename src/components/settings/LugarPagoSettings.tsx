
"use client";

import React, { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { Settings, Loader2, Save, PlusCircle, Trash2 } from "lucide-react";
import { Input } from '@/components/ui/input';

interface LugarPagoSettingsProps {
  initialLugarDePago: string[];
  isLoading: boolean;
  onLugarDePagoUpdate: () => void;
  selectedCondominioId: string | undefined;
}

const LugarPagoSettings: React.FC<LugarPagoSettingsProps> = ({ initialLugarDePago, isLoading, onLugarDePagoUpdate, selectedCondominioId }) => {
  const { toast } = useToast();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [lugares, setLugares] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isDialogOpen) {
      setLugares(initialLugarDePago || []);
    }
  }, [initialLugarDePago, isDialogOpen]);

  const handleLugarChange = (index: number, value: string) => {
    const newLugares = [...lugares];
    newLugares[index] = value;
    setLugares(newLugares);
  };

  const handleAddLugar = () => {
    setLugares([...lugares, ""]);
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
      // Filter out empty strings before saving
      const lugaresToSave = lugares.filter(l => l.trim() !== '');
      await setDoc(configDocRef, { lugaresDePago: lugaresToSave }, { merge: true });
      toast({ title: "Guardado", description: "Los lugares de pago han sido actualizados." });
      onLugarDePagoUpdate();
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
        Configurar Lugar de Pago
      </Button>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Gestionar Lugares de Pago</DialogTitle>
            <DialogDescription>
              Añade, edita o elimina los lugares de pago que aparecerán en todos los recibos para este condominio.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-3 max-h-[60vh] overflow-y-auto">
            {isLoading ? (
                <div className="flex justify-center items-center h-24"><Loader2 className="h-6 w-6 animate-spin"/></div>
            ) : (
              <>
                {lugares.map((lugar, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <Input
                      value={lugar}
                      onChange={(e) => handleLugarChange(index, e.target.value)}
                      placeholder={`Línea de pago ${index + 1}`}
                      className="flex-grow"
                    />
                    <Button variant="ghost" size="icon" onClick={() => handleRemoveLugar(index)} className="flex-shrink-0">
                      <Trash2 className="h-4 w-4 text-destructive"/>
                    </Button>
                  </div>
                ))}
                <Button variant="outline" size="sm" onClick={handleAddLugar} className="mt-2">
                  <PlusCircle className="mr-2 h-4 w-4"/>
                  Añadir Lugar
                </Button>
              </>
            )}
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
