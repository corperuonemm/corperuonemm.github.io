"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ImageUp, Trash2, Loader2 } from "lucide-react";
import { useToast } from '@/hooks/use-toast';
import { db, storage } from '@/lib/firebase';
import { doc, updateDoc, getDoc, setDoc } from 'firebase/firestore';
import { ref as storageRefFirebase, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';

const GENERAL_CONFIG_PATH = "config/reciboSettings";

interface ReciboLogoUploaderProps {}

const ReciboLogoUploader: React.FC<ReciboLogoUploaderProps> = () => {
  const { toast } = useToast();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [currentLogoUrl, setCurrentLogoUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isLoadingLogo, setIsLoadingLogo] = useState(true);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const fetchGeneralLogo = useCallback(async () => {
    setIsLoadingLogo(true);
    try {
        const configDocRef = doc(db, GENERAL_CONFIG_PATH);
        const docSnap = await getDoc(configDocRef);
        if (docSnap.exists() && docSnap.data().logoReciboUrl) {
            const url = docSnap.data().logoReciboUrl;
            setCurrentLogoUrl(url);
            setPreviewUrl(url);
        } else {
            setCurrentLogoUrl(null);
            setPreviewUrl(null);
        }
    } catch (error: any) {
        // Don't show a toast for permission errors, which can happen if the doc doesn't exist
        // and security rules are strict. Silently fail and assume no logo exists.
        if (error.code !== 'permission-denied') {
          console.error("Error fetching general logo:", error);
          toast({ title: "Error", description: "No se pudo cargar la configuración del logo general.", variant: "destructive" });
        } else {
           console.warn("Could not fetch general logo due to permissions. This is expected if the document doesn't exist or rules are restrictive.");
           setCurrentLogoUrl(null);
           setPreviewUrl(null);
        }
    } finally {
        setIsLoadingLogo(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchGeneralLogo();
  }, [fetchGeneralLogo]);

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
    if (!selectedFile) {
      toast({ title: "Sin Archivo", description: "Por favor, selecciona un archivo para subir.", variant: "destructive" });
      return;
    }

    setIsUploading(true);
    try {
      const fileExtension = selectedFile.name.split('.').pop() || 'png';
      const logoPath = `general/logos/recibo_logo_main.${fileExtension}`;
      const fileRef = storageRefFirebase(storage, logoPath);

      if (currentLogoUrl) {
        try {
          const oldLogoRef = storageRefFirebase(storage, currentLogoUrl);
          await deleteObject(oldLogoRef);
        } catch (deleteError: any) {
          if (deleteError.code !== 'storage/object-not-found') {
            console.warn("Could not delete old logo from storage during replacement:", deleteError);
          }
        }
      }

      await uploadBytes(fileRef, selectedFile);
      const downloadURL = await getDownloadURL(fileRef);

      const configDocRef = doc(db, GENERAL_CONFIG_PATH);
      await setDoc(configDocRef, { logoReciboUrl: downloadURL }, { merge: true });

      setCurrentLogoUrl(downloadURL);
      toast({ title: "Logo General Guardado", description: "El nuevo logo se aplicará a todos los recibos." });
      setSelectedFile(null); 
    } catch (error: any) {
      console.error("Error uploading logo:", error);
      toast({ title: "Error al Subir Logo", description: error.message || "No se pudo guardar el logo.", variant: "destructive" });
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveLogo = async () => {
    if (!currentLogoUrl) {
      toast({ title: "Sin Logo", description: "No hay un logo configurado para eliminar.", variant: "default" });
      return;
    }

    setIsDeleting(true);
    try {
      const logoToDeleteRef = storageRefFirebase(storage, currentLogoUrl);
      await deleteObject(logoToDeleteRef);

      const configDocRef = doc(db, GENERAL_CONFIG_PATH);
      await updateDoc(configDocRef, { logoReciboUrl: null });

      setCurrentLogoUrl(null);
      setPreviewUrl(null);
      setSelectedFile(null);
      if(fileInputRef.current) fileInputRef.current.value = "";

      toast({ title: "Logo Eliminado", description: "El logo para los recibos ha sido eliminado." });
    } catch (error: any) {
      console.error("Error removing logo:", error);
       if (error.code === 'storage/object-not-found') {
        const configDocRef = doc(db, GENERAL_CONFIG_PATH);
        await updateDoc(configDocRef, { logoReciboUrl: null });
        setCurrentLogoUrl(null);
        setPreviewUrl(null);
        setSelectedFile(null);
        if(fileInputRef.current) fileInputRef.current.value = "";
        toast({ title: "Referencia de Logo Eliminada", description: "El archivo no se encontró en el almacenamiento, pero la referencia ha sido eliminada.", variant: "default" });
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
      <Label className="text-base font-semibold text-foreground">Logo General para Recibos</Label>
      {isLoadingLogo ? (
        <div className="flex justify-center items-center h-24"><Loader2 className="h-6 w-6 animate-spin"/></div>
      ) : (
        <>
          <div className="flex flex-col items-center gap-4">
            <div className="w-48 h-24 border-2 border-dashed border-muted-foreground/50 rounded-md flex items-center justify-center overflow-hidden bg-muted/20">
              {previewUrl ? (
                <img src={previewUrl} alt="Vista previa del logo" className="max-w-full max-h-full object-contain" />
              ) : (
                <span className="text-xs text-muted-foreground text-center p-2">
                  Sin logo general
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
            Sube el logo que aparecerá en todos los recibos (PNG, JPG, GIF, SVG). Máx 2MB. Se recomienda relación de aspecto 2:1 o 1:1.
          </p>
        </>
      )}
    </div>
  );
};

export default ReciboLogoUploader;
