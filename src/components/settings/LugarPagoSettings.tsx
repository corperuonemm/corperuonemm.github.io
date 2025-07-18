
"use client";

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { Settings, Loader2, Save } from "lucide-react";
import 'react-quill/dist/quill.snow.css'; // Import Quill styles

// Dynamically import ReactQuill to ensure it's only loaded on the client side
const ReactQuill = dynamic(() => import('react-quill'), { 
  ssr: false,
  loading: () => <div className="flex justify-center items-center h-40 bg-muted rounded-md"><Loader2 className="h-6 w-6 animate-spin"/></div>
});

interface LugarPagoSettingsProps {
  initialLugarDePago: string;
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
      await setDoc(configDocRef, { lugarDePago: lugar.trim() }, { merge: true });
      toast({ title: "Guardado", description: "El lugar de pago ha sido actualizado." });
      onLugarDePagoUpdate();
      setIsDialogOpen(false);
    } catch (error: any) {
      console.error("Error saving lugar de pago:", error);
      toast({ title: "Error", description: "No se pudo guardar la configuración.", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const quillModules = {
    toolbar: [
      [{ 'header': [1, 2, false] }],
      ['bold', 'italic', 'underline','strike'],
      [{'list': 'ordered'}, {'list': 'bullet'}],
      ['link'],
      ['clean']
    ],
  };

  const quillFormats = [
    'header',
    'bold', 'italic', 'underline', 'strike',
    'list', 'bullet',
    'link'
  ];

  return (
    <>
      <Button variant="outline" className="rounded-md" onClick={() => setIsDialogOpen(true)} disabled={isLoading || !selectedCondominioId}>
        <Settings className="mr-2 h-4 w-4" />
        Configurar Lugar de Pago
      </Button>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Gestionar Lugar de Pago</DialogTitle>
            <DialogDescription>
              Define el contenido que aparecerá en la sección "Lugar de Pago" de los recibos. Puedes usar formato de texto.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-3">
            {isLoading ? (
                <div className="flex justify-center items-center h-40"><Loader2 className="h-6 w-6 animate-spin"/></div>
            ) : (
                <div className="flex flex-col gap-2">
                    <Label htmlFor="lugar-pago-editor">Contenido</Label>
                    <div className="bg-background rounded-md">
                      <ReactQuill
                        id="lugar-pago-editor"
                        theme="snow"
                        value={lugar}
                        onChange={setLugar}
                        modules={quillModules}
                        formats={quillFormats}
                        placeholder="Ej: Pagar en la oficina de administración de Lunes a Viernes de 9am a 5pm."
                      />
                    </div>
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
