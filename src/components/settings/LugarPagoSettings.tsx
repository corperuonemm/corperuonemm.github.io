
"use client";

import React, { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { Settings, Loader2, Save } from "lucide-react";

interface LugarPagoSettingsProps {
  initialLugarDePago: string; // Changed from array to single string
  isLoading: boolean;
  onLugarDePagoUpdate: () => void;
  selectedCondominioId: string | undefined;
}

const LugarPagoSettings: React.FC<LugarPagoSettingsProps> = ({ initialLugarDePago, isLoading, onLugarDePagoUpdate, selectedCondominioId }) => {
  const { toast } = useToast();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [lugar, setLugar] = useState<string>("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isDialogOpen) {
      setLugar(initialLugarDePago);
    }
  }, [initialLugarDePago, isDialogOpen]);


  const handleSaveChanges = async () => {
    if (!selectedCondominioId) {
        toast({ title: "Error", description: "No hay un condominio seleccionado para guardar la configuración.", variant: "destructive" });
        return;
    }

    setIsSaving(true);
    try {
      const configDocRef = doc(db, `condominios/${selectedCondominioId}/configuracion/reciboSettings`);
      // Save as a single string field
      await setDoc(configDocRef, { lugarDePago: lugar.trim() }, { merge: true });
      toast({ title: "Guardado", description: "El lugar de pago ha sido actualizado." });
      onLugarDePagoUpdate(); // Notify parent to re-fetch
      setIsDialogOpen(false);
    } catch (error: any) {
      console.error("Error saving lugar de pago:", error);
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
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Gestionar Lugar de Pago</DialogTitle>
            <DialogDescription>
              Define el lugar de pago que aparecerá en todos los recibos para este condominio.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-3">
            {isLoading ? (
                <div className="flex justify-center items-center h-20"><Loader2 className="h-6 w-6 animate-spin"/></div>
            ) : (
                <div className="flex items-center gap-2">
                    <Input
                        type="text"
                        placeholder={`Ej: Administración del Condominio`}
                        value={lugar}
                        onChange={(e) => setLugar(e.target.value)}
                        className="flex-1"
                    />
                </div>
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
