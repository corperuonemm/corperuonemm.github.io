
"use client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Loader2, Building2, Droplets, Building, Layers, FileClock, FileUp, User, UploadCloud } from "lucide-react";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db, storage } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery, doc, updateDoc, Timestamp, setDoc, getDoc, orderBy } from 'firebase/firestore';
import { ref as storageFirebaseRef, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import { useIsMobile } from '@/hooks/use-mobile';

import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import FacturacionAguaHeader from '@/components/facturacion-agua/FacturacionAguaHeader';
import CondominioNotSelectedView from '@/components/facturacion-agua/CondominioNotSelectedView';
import FacturacionAguaForm from '@/components/facturacion-agua/FacturacionAguaForm';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";


// --- TYPE DEFINITIONS FOR THIS PAGE ---

type ReadingType = 'actual' | 'anterior';
type ApplyScope = 'condominio' | 'etapa' | 'torre';
type ModoRegistro = 'individual' | 'masiva'; // New type for mode selection

interface EtapaInfo { id: string; nombre: string; }
interface TorreInfo { id: string; nombre: string; }

export interface DepartamentoInfo {
  id: string;
  etapaId: string;
  torreId: string;
  nombreCompleto: string;
  etapaNombre?: string;
  torreNombre?: string;
  numeroDepto?: string;
  propietarioNombre?: string;
  tieneLecturaActual?: boolean;
  tieneLecturaAnterior?: boolean;
  lectura_actual_contometro?: number | null;
  lectura_anterior_contometro?: number | null;
  fecha_lectura_actual?: Timestamp | null;
  fecha_lectura_anterior?: Timestamp | null;
  url_foto_lectura_actual?: string | null;
  url_foto_lectura_anterior?: string | null;
  fecha_foto_lectura_actual?: Timestamp | null;
  fecha_foto_lectura_anterior?: Timestamp | null;
}

interface DocumentoMesDatosReciboAgua {
  fechaReciboAgua?: Timestamp | null;
  lecturaMedidorGeneralAnterior?: number | null;
  lecturaMedidorGeneralActual?: number | null;
  consumoMedidorGeneral?: number | null;
  montoTotalReciboAgua?: number | null;
  precioAguaM3Calculado?: number | null;
  datosReciboAguaUpdatedAt?: Timestamp;
}


export default function RegistroContometroPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio: isLoadingCondominioContext } = useCondominio();
  const { toast } = useToast();
  const isMobile = useIsMobile();
  
  // New state for mode selection
  const [modoRegistro, setModoRegistro] = useState<ModoRegistro>('individual');

  // State for individual reading form
  const [registeredDepartamentos, setRegisteredDepartamentos] = React.useState<DepartamentoInfo[]>([]);
  const [isLoadingDepartamentos, setIsLoadingDepartamentos] = React.useState(true);
  const [selectedDepartamentoId, setSelectedDepartamentoId] = React.useState<string | undefined>();
  const [meterReading, setMeterReading] = React.useState<string>("");
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const fileInputCaptureRef = React.useRef<HTMLInputElement>(null);
  const [showLecturaAnterior, setShowLecturaAnterior] = React.useState<boolean>(false);
  const [meterReadingAnterior, setMeterReadingAnterior] = React.useState<string>("");
  const [selectedFileAnterior, setSelectedFileAnterior] = React.useState<File | null>(null);
  const [previewUrlAnterior, setPreviewUrlAnterior] = React.useState<string | null>(null);
  const fileInputRefAnterior = React.useRef<HTMLInputElement>(null);
  const fileInputCaptureRefAnterior = React.useRef<HTMLInputElement>(null);
  const [fechaLecturaAnteriorSeleccionada, setFechaLecturaAnteriorSeleccionada] = React.useState<Date | undefined>();
  const [isSubmittingLecturaDepto, setIsSubmittingLecturaDepto] = React.useState<boolean>(false);
  const [isConfirmNoPhotoOpen, setIsConfirmNoPhotoOpen] = React.useState(false);

  // State for mass upload form
  const [readingType, setReadingType] = React.useState<ReadingType | null>(null);
  const [applyScope, setApplyScope] = React.useState<ApplyScope | null>(null);
  const [etapasList, setEtapasList] = React.useState<EtapaInfo[]>([]);
  const [isLoadingEtapas, setIsLoadingEtapas] = React.useState(false);
  const [selectedEtapaId, setSelectedEtapaId] = React.useState<string | undefined>();
  const [torresList, setTorresList] = React.useState<TorreInfo[]>([]);
  const [isLoadingTorres, setIsLoadingTorres] = React.useState(false);
  const [selectedTorreId, setSelectedTorreId] = React.useState<string | undefined>();

  const currentDepartamento = React.useMemo(() => {
    if (!selectedDepartamentoId) return undefined;
    return registeredDepartamentos.find(d => `${d.etapaId}-${d.torreId}-${d.id}` === selectedDepartamentoId);
  }, [selectedDepartamentoId, registeredDepartamentos]);

  const isFormularioHabilitado = !!selectedCondominio;

  // --- LOGIC FOR MASS UPLOAD FORM ---
  const handleScopeChange = (value: ApplyScope) => {
    setApplyScope(value);
    setSelectedEtapaId(undefined);
    setSelectedTorreId(undefined);
    setTorresList([]);
  };

  const handleEtapaChangeForTorres = (etapaId: string) => {
    setSelectedEtapaId(etapaId);
    setSelectedTorreId(undefined);
    fetchTorres(etapaId);
  };

  const fetchEtapas = React.useCallback(async () => {
      if (!selectedCondominio?.id) return;
      setIsLoadingEtapas(true);
      try {
          const etapasRef = collection(db, "condominios", selectedCondominio.id, "etapas");
          const q = firestoreQuery(etapasRef, orderBy("nombre", "asc"));
          const snapshot = await getDocs(q);
          const fetchedEtapas: EtapaInfo[] = snapshot.docs.map(doc => ({ id: doc.id, nombre: doc.data().nombre }));
          setEtapasList(fetchedEtapas);
      } catch (error) {
          toast({ title: "Error", description: "No se pudieron cargar las etapas.", variant: "destructive" });
      } finally {
          setIsLoadingEtapas(false);
      }
  }, [selectedCondominio, toast]);

  const fetchTorres = React.useCallback(async (etapaId: string) => {
      if (!selectedCondominio?.id) return;
      setIsLoadingTorres(true);
      try {
          const torresRef = collection(db, "condominios", selectedCondominio.id, "etapas", etapaId, "torres");
          const q = firestoreQuery(torresRef, orderBy("nombre", "asc"));
          const snapshot = await getDocs(q);
          const fetchedTorres: TorreInfo[] = snapshot.docs.map(doc => ({ id: doc.id, nombre: doc.data().nombre }));
          setTorresList(fetchedTorres);
      } catch (error) {
          toast({ title: "Error", description: "No se pudieron cargar las torres.", variant: "destructive" });
      } finally {
          setIsLoadingTorres(false);
      }
  }, [selectedCondominio, toast]);
  
  // Fetch data for mass upload dropdowns when condominio is selected
  React.useEffect(() => {
      if (selectedCondominio?.id) {
          fetchEtapas();
      }
  }, [selectedCondominio, fetchEtapas]);

  // --- LOGIC FOR INDIVIDUAL READING FORM ---
  React.useEffect(() => {
    if (!selectedCondominio || !selectedCondominio.id) {
      setIsLoadingDepartamentos(false); setRegisteredDepartamentos([]); setSelectedDepartamentoId(undefined);
      return;
    }
    const fetchRegisteredDepartamentos = async () => {
      setIsLoadingDepartamentos(true);
      const allDepts: DepartamentoInfo[] = [];
      try {
        const etapasCollectionRef = collection(db, "condominios", selectedCondominio.id!, "etapas");
        const qEtapas = firestoreQuery(etapasCollectionRef, orderBy("createdAt", "asc"));
        const etapasSnapshot = await getDocs(qEtapas);

        for (const etapaDoc of etapasSnapshot.docs) {
          const etapaData = etapaDoc.data();
          const torresCollectionRef = collection(db, "condominios", selectedCondominio.id!, "etapas", etapaDoc.id, "torres");
          const qTorres = firestoreQuery(torresCollectionRef, orderBy("createdAt", "asc"));
          const torresSnapshot = await getDocs(qTorres);

          for (const torreDoc of torresSnapshot.docs) {
            const torreData = torreDoc.data();
            const deptosCollectionRef = collection(db, "condominios", selectedCondominio.id!, "etapas", etapaDoc.id, "torres", torreDoc.id, "departamentos");
            const qDeptos = firestoreQuery(deptosCollectionRef, orderBy("numero", "asc"));
            const deptosSnapshot = await getDocs(qDeptos);

            deptosSnapshot.forEach((deptoDocSnap) => {
              const data = deptoDocSnap.data() as FirestoreDepartamentoData;
              const etapaNombreCompleto = etapaData.nombre || 'N/A';
              const torreNombreCompleto = torreData.nombre || 'N/A';
              allDepts.push({
                id: deptoDocSnap.id, etapaId: etapaDoc.id, torreId: torreDoc.id, 
                etapaNombre: etapaNombreCompleto, 
                torreNombre: torreNombreCompleto,
                numeroDepto: data.numero, propietarioNombre: data.propietarioNombre,
                nombreCompleto: `${etapaNombreCompleto} - ${torreNombreCompleto} - Depto ${data.numero} (${data.propietarioNombre})`,
                lectura_actual_contometro: data.lectura_actual_contometro,
                lectura_anterior_contometro: data.lectura_anterior_contometro,
                fecha_lectura_actual: data.fecha_lectura_actual,
                fecha_lectura_anterior: data.fecha_lectura_anterior,
                url_foto_lectura_actual: data.url_foto_lectura_actual,
                url_foto_lectura_anterior: data.url_foto_lectura_anterior,
                fecha_foto_lectura_actual: data.fecha_foto_lectura_actual,
                fecha_foto_lectura_anterior: data.fecha_foto_lectura_anterior,
                tieneLecturaActual: data.lectura_actual_contometro !== undefined && data.lectura_actual_contometro !== null,
                tieneLecturaAnterior: data.lectura_anterior_contometro !== undefined && data.lectura_anterior_contometro !== null,
              });
            });
          }
        }
        setRegisteredDepartamentos(allDepts);
      } catch (error) {
        console.error("Error fetching departamentos:", error);
        toast({ title: "Error al Cargar Departamentos", variant: "destructive" });
        setRegisteredDepartamentos([]);
      } finally {
        setIsLoadingDepartamentos(false);
      }
    };
    fetchRegisteredDepartamentos();
  }, [selectedCondominio, toast]);


  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => { if (event.target.files && event.target.files[0]) { const file = event.target.files[0]; setSelectedFile(file); setPreviewUrl(URL.createObjectURL(file)); } };
  const handleFileChangeAnterior = (event: React.ChangeEvent<HTMLInputElement>) => { if (event.target.files && event.target.files[0]) { const file = event.target.files[0]; setSelectedFileAnterior(file); setPreviewUrlAnterior(URL.createObjectURL(file)); } };
  const handleRetakeOrReupload = () => { setPreviewUrl(null); setSelectedFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; if (fileInputCaptureRef.current) fileInputCaptureRef.current.value = ""; };
  
  const handleRetakeOrReuploadAnterior = async () => {
    setPreviewUrlAnterior(null);
    setSelectedFileAnterior(null);
    if (fileInputRefAnterior.current) fileInputRefAnterior.current.value = "";
    if (fileInputCaptureRefAnterior.current) fileInputCaptureRefAnterior.current.value = "";

    if (currentDepartamento?.url_foto_lectura_anterior && selectedCondominio?.id) {
        try {
            const fileRef = storageFirebaseRef(storage, currentDepartamento.url_foto_lectura_anterior);
            await deleteObject(fileRef);

            const departamentoDocRef = doc(db, "condominios", selectedCondominio.id, "etapas", currentDepartamento.etapaId, "torres", currentDepartamento.torreId, "departamentos", currentDepartamento.id);
            await updateDoc(departamentoDocRef, {
                url_foto_lectura_anterior: null,
                fecha_foto_lectura_anterior: null,
            });

            setRegisteredDepartamentos(prev =>
                prev.map(dep =>
                    dep.id === currentDepartamento.id
                        ? { ...dep, url_foto_lectura_anterior: null, fecha_foto_lectura_anterior: null }
                        : dep
                )
            );
            
            toast({
                title: "Foto Anterior Eliminada",
                description: "La foto anterior ha sido eliminada del servidor.",
            });

        } catch (error: any) {
            if (error.code === 'storage/object-not-found') {
                console.warn("Storage object not found, but proceeding to clear Firestore URL.");
                const departamentoDocRef = doc(db, "condominios", selectedCondominio.id, "etapas", currentDepartamento.etapaId, "torres", currentDepartamento.torreId, "departamentos", currentDepartamento.id);
                await updateDoc(departamentoDocRef, {
                    url_foto_lectura_anterior: null,
                    fecha_foto_lectura_anterior: null,
                });
                setRegisteredDepartamentos(prev =>
                    prev.map(dep =>
                        dep.id === currentDepartamento.id
                            ? { ...dep, url_foto_lectura_anterior: null, fecha_foto_lectura_anterior: null }
                            : dep
                    )
                );
                toast({
                    title: "Referencia de Foto Eliminada",
                    description: "La foto no se encontró en el almacenamiento, pero la referencia ha sido eliminada.",
                    variant: "default"
                });
            } else {
                console.error("Error deleting previous photo:", error);
                toast({
                    title: "Error al Eliminar Foto",
                    description: "No se pudo eliminar la foto anterior. Por favor, inténtalo de nuevo.",
                    variant: "destructive",
                });
            }
        }
    }
  };
  
  const proceedWithSave = async () => {
    if (!selectedDepartamentoId || !currentDepartamento || !selectedCondominio?.id) { toast({ title: "Error", description: "Selecciona condominio y depto.", variant: "destructive" }); return; }
    
    setIsSubmittingLecturaDepto(true);
    try {
      const departamentoDocRef = doc(db, "condominios", selectedCondominio.id, "etapas", currentDepartamento.etapaId, "torres", currentDepartamento.torreId, "departamentos", currentDepartamento.id);
      const dataToSave: Partial<FirestoreDepartamentoData> = {};
      let actualReadingWasSavedInThisOperation = false;
      let anteriorReadingWasSavedInThisOperation = false;

      if (meterReading.trim()) {
        dataToSave.lectura_actual_contometro = parseFloat(meterReading); dataToSave.fecha_lectura_actual = Timestamp.now();
        actualReadingWasSavedInThisOperation = true;
        if (selectedFile) {
          let fileNameActual = ''; let fileExtensionActual = '.jpg'; const nameParts = selectedFile.name.split('.');
          if (nameParts.length > 1) { const ext = nameParts.pop()?.toLowerCase(); if (ext && ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) fileExtensionActual = `.${ext}`; }
          const randomSuffixActual = Math.random().toString(36).substring(2, 8);
          fileNameActual = `${selectedCondominio.id}_${currentDepartamento.id}_actual_${Date.now()}_${randomSuffixActual}${fileExtensionActual}`;
          const storagePath = `condominios/${selectedCondominio.id}/lecturas_agua/${currentDepartamento.etapaId}/${currentDepartamento.torreId}/${currentDepartamento.id}/${fileNameActual}`;
          const storageRef = storageFirebaseRef(storage, storagePath); const uploadTask = uploadBytesResumable(storageRef, selectedFile);
          await new Promise<void>((resolve, reject) => { uploadTask.on('state_changed', () => { }, reject, async () => { try { dataToSave.url_foto_lectura_actual = await getDownloadURL(uploadTask.snapshot.ref); dataToSave.fecha_foto_lectura_actual = Timestamp.now(); resolve(); } catch (error) { reject(error); } }); });
        } else if (!dataToSave.url_foto_lectura_actual && currentDepartamento.url_foto_lectura_actual && meterReading === currentDepartamento.lectura_actual_contometro?.toString()) {
          dataToSave.url_foto_lectura_actual = currentDepartamento.url_foto_lectura_actual;
          dataToSave.fecha_foto_lectura_actual = currentDepartamento.fecha_foto_lectura_actual;
        } else if (!selectedFile && dataToSave.url_foto_lectura_actual === undefined) { 
           dataToSave.url_foto_lectura_actual = null;
           dataToSave.fecha_foto_lectura_actual = null;
        }

      }

      if (showLecturaAnterior) {
        if(meterReadingAnterior.trim()) {
            dataToSave.lectura_anterior_contometro = parseFloat(meterReadingAnterior); dataToSave.fecha_lectura_anterior = fechaLecturaAnteriorSeleccionada ? Timestamp.fromDate(fechaLecturaAnteriorSeleccionada) : Timestamp.now();
            anteriorReadingWasSavedInThisOperation = true;
            if (selectedFileAnterior) {
            let fileNameAnterior = ''; let fileExtensionAnterior = '.jpg'; const namePartsAnterior = selectedFileAnterior.name.split('.');
            if (namePartsAnterior.length > 1) { const ext = namePartsAnterior.pop()?.toLowerCase(); if (ext && ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) fileExtensionAnterior = `.${ext}`; }
            const randomSuffixAnterior = Math.random().toString(36).substring(2, 8);
            fileNameAnterior = `${selectedCondominio.id}_${currentDepartamento.id}_anterior_${Date.now()}_${randomSuffixAnterior}${fileExtensionAnterior}`;
            const storagePathAnterior = `condominios/${selectedCondominio.id}/lecturas_agua/${currentDepartamento.etapaId}/${currentDepartamento.torreId}/${currentDepartamento.id}/${fileNameAnterior}`;
            const storageRefAnterior = storageFirebaseRef(storage, storagePathAnterior); const uploadTaskAnterior = uploadBytesResumable(storageRefAnterior, selectedFileAnterior);
            await new Promise<void>((resolve, reject) => { uploadTaskAnterior.on('state_changed', () => { }, reject, async () => { try { dataToSave.url_foto_lectura_anterior = await getDownloadURL(uploadTaskAnterior.snapshot.ref); dataToSave.fecha_foto_lectura_anterior = fechaLecturaAnteriorSeleccionada ? Timestamp.fromDate(fechaLecturaAnteriorSeleccionada) : Timestamp.now(); resolve(); } catch (error) { reject(error); } }); });
            } else if (!dataToSave.url_foto_lectura_anterior && currentDepartamento.url_foto_lectura_anterior && meterReadingAnterior === currentDepartamento.lectura_anterior_contometro?.toString()) {
                dataToSave.url_foto_lectura_anterior = currentDepartamento.url_foto_lectura_anterior;
                dataToSave.fecha_foto_lectura_anterior = currentDepartamento.fecha_foto_lectura_anterior;
            } else if (!selectedFileAnterior && dataToSave.url_foto_lectura_anterior === undefined) {
                dataToSave.url_foto_lectura_anterior = null;
                dataToSave.fecha_foto_lectura_anterior = null;
            }
        }
      }

      if (Object.keys(dataToSave).length > 0) {
        await updateDoc(departamentoDocRef, dataToSave);
        toast({ title: "Lectura(s) Guardada(s)", description: `Lectura(s) para depto. ${currentDepartamento.numeroDepto} guardada(s).` });

        setRegisteredDepartamentos(prev => prev.map(dep => {
           if (dep.id === currentDepartamento?.id && dep.etapaId === currentDepartamento?.etapaId && dep.torreId === currentDepartamento?.torreId) {
             const updatedDep = { ...dep };
            if (actualReadingWasSavedInThisOperation) {
              updatedDep.lectura_actual_contometro = parseFloat(meterReading);
              updatedDep.fecha_lectura_actual = Timestamp.now();
              updatedDep.tieneLecturaActual = true;
            }
            if (dataToSave.url_foto_lectura_actual !== undefined) {
              updatedDep.url_foto_lectura_actual = dataToSave.url_foto_lectura_actual;
              updatedDep.fecha_foto_lectura_actual = dataToSave.fecha_foto_lectura_actual;
            }
            if (anteriorReadingWasSavedInThisOperation) {
              updatedDep.lectura_anterior_contometro = parseFloat(meterReadingAnterior);
              updatedDep.fecha_lectura_anterior = fechaLecturaAnteriorSeleccionada ? Timestamp.fromDate(fechaLecturaAnteriorSeleccionada) : Timestamp.now();
              updatedDep.tieneLecturaAnterior = true;
            }
            if (dataToSave.url_foto_lectura_anterior !== undefined) {
                updatedDep.url_foto_lectura_anterior = dataToSave.url_foto_lectura_anterior;
                updatedDep.fecha_foto_lectura_anterior = dataToSave.fecha_foto_lectura_anterior;
            }
            return updatedDep;
           }
           return dep;
        }));
      } else {
        toast({ title: "Sin cambios", description: "No se ingresaron datos nuevos para guardar.", variant: "default" });
      }
    } catch (error: any) {
      console.error("Error saving reading:", error); toast({ title: "Error al Guardar Lectura(s)", description: `Error: ${error.message}`, variant: "destructive" });
    } finally {
      setIsSubmittingLecturaDepto(false);
    }
  };

  const handleSubmitLecturaDepto = async () => {
    if (!isFormularioHabilitado) { toast({ title: "Error", description: "El formulario no está habilitado.", variant: "destructive" }); return; }
    if (!meterReading.trim() && (!showLecturaAnterior || !meterReadingAnterior.trim())) { toast({ title: "Error", description: "Ingresa lectura actual o anterior.", variant: "destructive" }); return; }

    const hasCurrentReading = meterReading.trim() !== "";
    const hasAnteriorReading = showLecturaAnterior && meterReadingAnterior.trim() !== "";

    let warnForCurrent = false;
    if (hasCurrentReading && !selectedFile) {
        const hasExistingPhoto = !!currentDepartamento?.url_foto_lectura_actual;
        const readingIsUnchanged = meterReading === currentDepartamento?.lectura_actual_contometro?.toString();
        if (!(hasExistingPhoto && readingIsUnchanged)) {
            warnForCurrent = true;
        }
    }

    let warnForAnterior = false;
    if (hasAnteriorReading && !selectedFileAnterior) {
        const hasExistingPhoto = !!currentDepartamento?.url_foto_lectura_anterior;
        const readingIsUnchanged = meterReadingAnterior === currentDepartamento?.lectura_anterior_contometro?.toString();
        if (!(hasExistingPhoto && readingIsUnchanged)) {
            warnForAnterior = true;
        }
    }

    if (warnForCurrent || warnForAnterior) {
        setIsConfirmNoPhotoOpen(true);
    } else {
        await proceedWithSave();
    }
  };

  const allowedRolesForPage: ("gerente" | "supervisor" | "administrador" | "agente_lecturas")[] = ['gerente', 'supervisor', 'administrador', 'agente_lecturas'];

  return (
    <ProtectedRouteClient allowedRoles={allowedRolesForPage}>
      <div className="flex flex-col gap-6">
        <FacturacionAguaHeader />

        {isLoadingCondominioContext ? (
          <div className="flex flex-col items-center justify-center h-64"><Loader2 className="h-12 w-12 animate-spin text-primary mb-4" /><p className="text-muted-foreground">Cargando...</p></div>
        ) : !selectedCondominio || !selectedCondominio.id ? (
          <Card className="max-w-2xl mx-auto w-full shadow-lg rounded-2xl"><CardContent className="pt-6"><CondominioNotSelectedView role={role} /></CardContent></Card>
        ) : (
          <>
            <Card className="max-w-2xl mx-auto w-full shadow-lg rounded-2xl">
                <CardHeader>
                    <CardTitle>Seleccionar Modo de Registro</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center space-x-2">
                        <Label htmlFor="modo-registro-switch" className={cn(modoRegistro === 'individual' && 'text-primary font-semibold')}>Registro Individual</Label>
                        <Switch
                            id="modo-registro-switch"
                            checked={modoRegistro === 'masiva'}
                            onCheckedChange={(checked) => setModoRegistro(checked ? 'masiva' : 'individual')}
                        />
                        <Label htmlFor="modo-registro-switch" className={cn(modoRegistro === 'masiva' && 'text-primary font-semibold')}>Carga Masiva</Label>
                    </div>
                </CardContent>
            </Card>

            {modoRegistro === 'individual' && (
                <Card className={cn("max-w-2xl mx-auto w-full shadow-lg rounded-2xl transition-opacity duration-300", {
                'opacity-100': isFormularioHabilitado,
                'opacity-50 pointer-events-none': !isFormularioHabilitado
                })}>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-lg"><User className="h-5 w-5 text-primary"/>Registrar Lectura Individual</CardTitle>
                    <CardDescription className="text-sm">
                    {!isFormularioHabilitado
                        ? "El formulario de lecturas está deshabilitado. Asegúrate de que un condominio esté seleccionado."
                        : "Selecciona el departamento, ingresa las lecturas y adjunta las fotos."
                    }
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <FacturacionAguaForm
                    registeredDepartamentos={registeredDepartamentos} isLoadingDepartamentos={isLoadingDepartamentos}
                    selectedDepartamentoId={selectedDepartamentoId} setSelectedDepartamentoId={setSelectedDepartamentoId}
                    currentDepartamento={currentDepartamento}

                    meterReading={meterReading} setMeterReading={setMeterReading}
                    previewUrl={previewUrl} setPreviewUrl={setPreviewUrl}
                    handleFileChange={handleFileChange}
                    fileInputRef={fileInputRef}
                    fileInputCaptureRef={fileInputCaptureRef}
                    handleRetakeOrReupload={handleRetakeOrReupload}

                    showLecturaAnterior={showLecturaAnterior} setShowLecturaAnterior={setShowLecturaAnterior}
                    meterReadingAnterior={meterReadingAnterior} setMeterReadingAnterior={setMeterReadingAnterior}
                    previewUrlAnterior={previewUrlAnterior} setPreviewUrlAnterior={setPreviewUrlAnterior}
                    handleFileChangeAnterior={handleFileChangeAnterior}
                    fileInputRefAnterior={fileInputRefAnterior}
                    fileInputCaptureRefAnterior={fileInputCaptureRefAnterior}
                    handleRetakeOrReuploadAnterior={handleRetakeOrReuploadAnterior}
                    fechaLecturaAnteriorSeleccionada={fechaLecturaAnteriorSeleccionada}
                    setFechaLecturaAnteriorSeleccionada={setFechaLecturaAnteriorSeleccionada}

                    handleSubmitReading={handleSubmitLecturaDepto} isSubmitting={isSubmittingLecturaDepto}
                    condominioNombre={selectedCondominio.nombre} condominioId={selectedCondominio.id}
                    isFormularioHabilitado={isFormularioHabilitado}
                    isMobile={isMobile}
                    />
                </CardContent>
                </Card>
            )}
            
            {modoRegistro === 'masiva' && (
                <Card className="max-w-2xl mx-auto w-full shadow-lg rounded-2xl">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-lg"><UploadCloud className="h-5 w-5 text-primary"/>Carga Masiva de Lecturas</CardTitle>
                        <CardDescription className="text-sm">
                        Prepara tu archivo de Excel para subir múltiples lecturas de contómetro a la vez.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="p-4">
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <Label className="font-semibold text-sm">¿Qué tipo de lectura deseas subir?</Label>
                                <RadioGroup
                                    value={readingType || ""}
                                    onValueChange={(value) => setReadingType(value as ReadingType)}
                                    className="flex items-center gap-4"
                                >
                                    <div className="flex items-center space-x-2">
                                        <RadioGroupItem value="actual" id="tipo-actual" />
                                        <Label htmlFor="tipo-actual" className="cursor-pointer font-normal flex items-center gap-1.5"><FileUp className="h-4 w-4"/>Lectura Actual</Label>
                                    </div>
                                    <div className="flex items-center space-x-2">
                                        <RadioGroupItem value="anterior" id="tipo-anterior" />
                                        <Label htmlFor="tipo-anterior" className="cursor-pointer font-normal flex items-center gap-1.5"><FileClock className="h-4 w-4"/>Lectura Anterior</Label>
                                    </div>
                                </RadioGroup>
                            </div>
                            
                            {readingType && (
                                <div className="space-y-2 pt-2 border-t">
                                    <Label className="font-semibold text-sm">Aplicar carga a:</Label>
                                    <RadioGroup
                                        value={applyScope || ""}
                                        onValueChange={(value) => handleScopeChange(value as ApplyScope)}
                                        className="flex items-center gap-4"
                                    >
                                        <div className="flex items-center space-x-2">
                                            <RadioGroupItem value="condominio" id="scope-condo" />
                                            <Label htmlFor="scope-condo" className="cursor-pointer font-normal flex items-center gap-1.5"><Building className="h-4 w-4 text-muted-foreground"/>Todo el Condominio</Label>
                                        </div>
                                        <div className="flex items-center space-x-2">
                                            <RadioGroupItem value="etapa" id="scope-etapa" />
                                            <Label htmlFor="scope-etapa" className="cursor-pointer font-normal flex items-center gap-1.5"><Layers className="h-4 w-4 text-muted-foreground"/>Etapa</Label>
                                        </div>
                                        <div className="flex items-center space-x-2">
                                            <RadioGroupItem value="torre" id="scope-torre" />
                                            <Label htmlFor="scope-torre" className="cursor-pointer font-normal flex items-center gap-1.5"><Building2 className="h-4 w-4 text-muted-foreground"/>Torre</Label>
                                        </div>
                                    </RadioGroup>
                                </div>
                            )}

                            {applyScope === 'etapa' && (
                                <div className="pt-2 space-y-1">
                                    <Label htmlFor="select-etapa" className="text-xs">Seleccionar Etapa</Label>
                                    <Select
                                        value={selectedEtapaId}
                                        onValueChange={setSelectedEtapaId}
                                        disabled={isLoadingEtapas}
                                    >
                                        <SelectTrigger id="select-etapa" className="h-9">
                                            <SelectValue placeholder={isLoadingEtapas ? "Cargando etapas..." : "Elige una etapa"} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {etapasList.map(etapa => (
                                                <SelectItem key={etapa.id} value={etapa.id}>{etapa.nombre}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}

                            {applyScope === 'torre' && (
                                <div className="pt-2 space-y-3">
                                    <div className="space-y-1">
                                        <Label htmlFor="select-etapa-for-torre" className="text-xs">1. Seleccionar Etapa</Label>
                                        <Select
                                            value={selectedEtapaId}
                                            onValueChange={handleEtapaChangeForTorres}
                                            disabled={isLoadingEtapas}
                                        >
                                            <SelectTrigger id="select-etapa-for-torre" className="h-9">
                                                <SelectValue placeholder={isLoadingEtapas ? "Cargando etapas..." : "Elige una etapa"} />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {etapasList.map(etapa => (
                                                    <SelectItem key={etapa.id} value={etapa.id}>{etapa.nombre}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    {selectedEtapaId && (
                                    <div className="space-y-1">
                                        <Label htmlFor="select-torre" className="text-xs">2. Seleccionar Torre</Label>
                                        <Select
                                            value={selectedTorreId}
                                            onValueChange={setSelectedTorreId}
                                            disabled={isLoadingTorres}
                                        >
                                            <SelectTrigger id="select-torre" className="h-9">
                                                <SelectValue placeholder={isLoadingTorres ? "Cargando torres..." : "Elige una torre"} />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {torresList.map(torre => (
                                                    <SelectItem key={torre.id} value={torre.id}>{torre.nombre}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    )}
                                </div>
                            )}
                            <p className="text-xs text-muted-foreground text-center pt-2">
                                (El siguiente paso será descargar la plantilla y subir el archivo Excel. Funcionalidad en desarrollo.)
                            </p>
                        </div>
                    </CardContent>
                </Card>
            )}

          </>
        )}
      </div>

       <AlertDialog open={isConfirmNoPhotoOpen} onOpenChange={setIsConfirmNoPhotoOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Confirmar sin Foto?</AlertDialogTitle>
            <AlertDialogDescription>
              No has adjuntado una foto para la lectura que estás registrando. Se recomienda siempre adjuntar una foto como evidencia. ¿Estás seguro de que deseas continuar sin la foto?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setIsConfirmNoPhotoOpen(false)} disabled={isSubmittingLecturaDepto}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setIsConfirmNoPhotoOpen(false);
                proceedWithSave();
              }}
              disabled={isSubmittingLecturaDepto}
            >
              {isSubmittingLecturaDepto ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}
              Continuar sin Foto
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ProtectedRouteClient>
  );
}

