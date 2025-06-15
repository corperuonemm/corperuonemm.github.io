
"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ImageUp, Trash2, Loader2, AlertCircle } from "lucide-react";
import type { CondominioDisplayData } from '@/app/(authenticated)/condominio/page';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db, storage } from '@/lib/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { ref as storageRefFirebase, uploadBytes, getDownloadURL, deleteObject, refFromURL } from 'firebase/storage'; // Added refFromURL

interface ReciboLogoUploaderProps {}

const ReciboLogoUploader: React.FC<ReciboLogoUploaderProps> = () => {
  const { selectedCondominio, setSelectedCondominio, allCondominios } = useCondominio();
  const { toast } = useToast();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [currentLogoUrl, setCurrentLogoUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selectedCondominio?.logoReciboUrl) {
      setCurrentLogoUrl(selectedCondominio.logoReciboUrl);
      setPreviewUrl(selectedCondominio.logoReciboUrl);
    } else {
      setCurrentLogoUrl(null);
      setPreviewUrl(null);
    }
    setSelectedFile(null); // Reset file selection when condominio changes
  }, [selectedCondominio]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      const file = event.target.files[0];
      if (file.size > 2 * 1024 * 1024) { // Max 2MB
        toast({ title: "Archivo Demasiado Grande", description: "El logo no debe exceder los 2MB.", variant: "destructive" });
        return;
      }
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleSaveLogo = async () => {
    if (!selectedCondominio || !selectedCondominio.id) {
      toast({ title: "Error", description: "No hay un condominio seleccionado.", variant: "destructive" });
      return;
    }
    if (!selectedFile) {
      toast({ title: "Sin Archivo", description: "Por favor, selecciona un archivo para subir.", variant: "destructive" });
      return;
    }

    setIsUploading(true);
    try {
      const logoFileName = `recibo_logo_${Date.now()}_${selectedFile.name}`;
      const logoPath = `condominios/${selectedCondominio.id}/logos/${logoFileName}`;
      const fileRef = storageRefFirebase(storage, logoPath);

      if (selectedCondominio.logoReciboUrl) {
        try {
          const oldLogoRef = refFromURL(storage, selectedCondominio.logoReciboUrl);
          await deleteObject(oldLogoRef);
        } catch (deleteError: any) {
          if (deleteError.code !== 'storage/object-not-found') {
            console.warn("Could not delete old logo from storage during replacement:", deleteError);
          }
        }
      }

      await uploadBytes(fileRef, selectedFile);
      const downloadURL = await getDownloadURL(fileRef);

      const condominioDocRef = doc(db, "condominios", selectedCondominio.id);
      await updateDoc(condominioDocRef, {
        logoReciboUrl: downloadURL
      });

      const updatedCondominio = { ...selectedCondominio, logoReciboUrl: downloadURL };
      setSelectedCondominio(updatedCondominio);
      
      setCurrentLogoUrl(downloadURL);
      toast({ title: "Logo Guardado", description: "El nuevo logo para los recibos ha sido guardado." });
      setSelectedFile(null); 
    } catch (error: any) {
      console.error("Error uploading logo:", error);
      toast({ title: "Error al Subir Logo", description: error.message || "No se pudo guardar el logo.", variant: "destructive" });
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveLogo = async () => {
    if (!selectedCondominio || !selectedCondominio.id || !selectedCondominio.logoReciboUrl) {
      toast({ title: "Sin Logo", description: "No hay un logo configurado para eliminar.", variant: "default" });
      return;
    }

    setIsDeleting(true);
    try {
      const logoToDeleteRef = refFromURL(storage, selectedCondominio.logoReciboUrl);
      await deleteObject(logoToDeleteRef);

      const condominioDocRef = doc(db, "condominios", selectedCondominio.id);
      await updateDoc(condominioDocRef, {
        logoReciboUrl: null 
      });

      const updatedCondominio = { ...selectedCondominio, logoReciboUrl: undefined };
      setSelectedCondominio(updatedCondominio);
      
      setCurrentLogoUrl(null);
      setPreviewUrl(null);
      setSelectedFile(null);
      if(fileInputRef.current) fileInputRef.current.value = "";

      toast({ title: "Logo Eliminado", description: "El logo para los recibos ha sido eliminado." });
    } catch (error: any) {
      console.error("Error removing logo:", error);
       if (error.code === 'storage/object-not-found') {
        const condominioDocRef = doc(db, "condominios", selectedCondominio.id);
        await updateDoc(condominioDocRef, { logoReciboUrl: null });
        const updatedCondominio = { ...selectedCondominio, logoReciboUrl: undefined };
        setSelectedCondominio(updatedCondominio);
        setCurrentLogoUrl(null);
        setPreviewUrl(null);
        setSelectedFile(null);
        if(fileInputRef.current) fileInputRef.current.value = "";
        toast({ title: "Logo Eliminado de la Configuración", description: "El archivo no se encontró en el almacenamiento, pero la referencia ha sido eliminada.", variant: "default" });
      } else {
        toast({ title: "Error al Eliminar Logo", description: error.message || "No se pudo eliminar el logo.", variant: "destructive" });
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const triggerFileSelect = () => fileInputRef.current?.click();

  return (
    <div className="space-y-3 pt-4 border-t">
      <Label className="text-base font-semibold text-foreground">Logo para Recibos</Label>
      {!selectedCondominio && (
        <p className="text-sm text-muted-foreground">Selecciona un condominio para gestionar su logo.</p>
      )}
      {selectedCondominio && (
        <>
          <div className="flex flex-col items-center gap-4">
            <div className="w-48 h-24 border-2 border-dashed border-muted-foreground/50 rounded-md flex items-center justify-center overflow-hidden bg-muted/20">
              {previewUrl ? (
                <img src={previewUrl} alt="Vista previa del logo" className="max-w-full max-h-full object-contain" />
              ) : (
                <span className="text-xs text-muted-foreground text-center p-2">
                  {currentLogoUrl ? 'Logo Actual Cargado' : 'Sin logo seleccionado'}
                </span>
              )}
            </div>
            <Input
              id="logo-recibo-upload"
              type="file"
              accept="image/png, image/jpeg, image/gif, image/svg+xml"
              onChange={handleFileChange}
              ref={fileInputRef}
              className="hidden"
            />
            <Button variant="outline" onClick={triggerFileSelect} disabled={isUploading || isDeleting}>
              <ImageUp className="mr-2 h-4 w-4" /> {selectedFile ? "Cambiar Archivo" : "Seleccionar Archivo"}
            </Button>
            {selectedFile && (
              <p className="text-xs text-muted-foreground">
                Archivo: {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
              </p>
            )}
          </div>

          <div className="flex gap-2 justify-center mt-3">
            <Button onClick={handleSaveLogo} disabled={!selectedFile || isUploading || isDeleting}>
              {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Guardar Logo
            </Button>
            {currentLogoUrl && (
              <Button variant="destructive" onClick={handleRemoveLogo} disabled={isDeleting || isUploading}>
                {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                Eliminar Logo Actual
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground text-center mt-2">
            Sube el logo de tu condominio (PNG, JPG, GIF, SVG). Máx 2MB. Se recomienda relación de aspecto 2:1 o 1:1.
          </p>
        </>
      )}
    </div>
  );
};

export default ReciboLogoUploader;
