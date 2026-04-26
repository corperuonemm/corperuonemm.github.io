"use client";
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Loader2, Building2, UploadCloud, Droplets, Building, Layers, FileClock, FileUp, User, RotateCcw, ZoomIn, ZoomOut, Undo2, Trash2, Crop, Save, Download, Trash, Info, XCircle } from "lucide-react";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db, storage } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery, doc, updateDoc, Timestamp, setDoc, getDoc, orderBy, collectionGroup, where } from 'firebase/firestore';
import { ref as storageFirebaseRef, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import { useIsMobile } from '@/hooks/use-mobile';
import * as XLSX from 'xlsx';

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
import { Button, buttonVariants } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Slider } from '@/components/ui/slider';
import { format, subMonths, getYear, getMonth, startOfMonth as startOfMonthFns } from 'date-fns';
import { es } from 'date-fns/locale';

// --- TYPE DEFINITIONS FOR THIS PAGE ---

type ReadingType = 'actual' | 'anterior';
type ApplyScope = 'condominio' | 'etapa' | 'torre';
type ModoRegistro = 'individual' | 'masiva'; 
type ReadingStatus = 'completo' | 'parcial' | 'pendiente';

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
  estadoLecturaActual: ReadingStatus;
  estadoLecturaAnterior: ReadingStatus;
  lectura_actual_contometro?: number | null;
  lectura_anterior_contometro?: number | null;
  fecha_lectura_actual?: Timestamp | null;
  fecha_lectura_anterior?: Timestamp | null;
  url_foto_lectura_actual?: string | null;
  url_foto_lectura_anterior?: string | null;
  fecha_foto_lectura_actual?: Timestamp | null;
  fecha_foto_lectura_anterior?: Timestamp | null;
}

interface UploadedImageState {
  id: string;
  file: File;
  previewUrl: string;
  assignedDeptId?: string;
  meterReading?: string;
  rotation: number;
  zoom: number;
  offsetX: number; // Position X (0-100)
  offsetY: number; // Position Y (0-100)
}

interface Period {
  year: number;
  month: number; // 0-11
}

const IndicadorLectura: React.FC<{ estado: ReadingStatus; tipo: 'actual' | 'anterior' }> = ({ estado, tipo }) => {
  const colorMap: Record<ReadingStatus, string> = {
    completo: 'bg-green-500',
    parcial: 'bg-yellow-500',
    pendiente: 'bg-red-500',
  };
  const borderColorMap: Record<ReadingStatus, string> = {
    completo: '#22c55e',
    parcial: '#eab308',
    pendiente: '#ef4444',
  };

  const colorClass = colorMap[estado] || 'bg-gray-400';
  const triangleBorderColor = borderColorMap[estado] || '#9ca3af';

  if (tipo === 'actual') {
    return <span className={cn("h-2 w-2 rounded-full flex-shrink-0", colorClass)} />;
  } else {
    return <span style={{ width: 0, height: 0, borderLeft: '4px solid transparent', borderRight: '4px solid transparent', borderBottom: `7px solid ${triangleBorderColor}` }} className="inline-block flex-shrink-0" />;
  }
};


export default function RegistroContometroPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio: isLoadingCondominioContext } = useCondominio();
  const { toast } = useToast();
  const isMobile = useIsMobile();
  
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
  const [isConfirmDeletePhotoOpen, setIsConfirmDeletePhotoOpen] = useState(false);
  const [photoToDelete, setPhotoToDelete] = useState<'actual' | 'anterior' | null>(null);

  // New state to control upload options visibility, lifted up from child components
  const [showUploadOptionsActual, setShowUploadOptionsActual] = React.useState(false);
  const [showUploadOptionsAnterior, setShowUploadOptionsAnterior] = React.useState(false);


  // State for mass upload form
  const [readingType, setReadingType] = React.useState<ReadingType | null>(null);
  const [selectedPeriod, setSelectedPeriod] = React.useState<string | undefined>();
  const [applyScope, setApplyScope] = React.useState<ApplyScope | null>(null);
  const [etapasList, setEtapasList] = React.useState<EtapaInfo[]>([]);
  const [isLoadingEtapas, setIsLoadingEtapas] = React.useState(false);
  const [selectedEtapaId, setSelectedEtapaId] = React.useState<string | undefined>();
  const [torresList, setTorresList] = React.useState<TorreInfo[]>([]);
  const [isLoadingTorres, setIsLoadingTorres] = React.useState(false);
  const [selectedTorreId, setSelectedTorreId] = React.useState<string | undefined>();
  const [departamentosParaCargaMasiva, setDepartamentosParaCargaMasiva] = useState<DepartamentoInfo[]>([]);
  const [uploadedImages, setUploadedImages] = useState<UploadedImageState[]>([]);
  const masiveFileInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingAll, setIsUploadingAll] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [totalFilesToUpload, setTotalFilesToUpload] = useState(0);
  
  const yearOptions = useMemo(() => Array.from({ length: 3 }, (_, i) => getYear(new Date()) - i), []);
  const monthOptions = useMemo(() => {
    const today = new Date();
    const currentYear = getYear(today);
    const currentMonth = getMonth(today);
    
    if (readingType === 'actual') {
      return [{ value: `${currentYear}-${currentMonth}`, label: format(today, 'MMMM yyyy', { locale: es }) }];
    }
    
    // For 'anterior'
    const options = [];
    for (let i = 1; i <= 12; i++) {
      const date = subMonths(today, i);
      options.push({ value: `${getYear(date)}-${getMonth(date)}`, label: format(date, 'MMMM yyyy', { locale: es }) });
    }
    return options;
  }, [readingType]);
  
  useEffect(() => {
    if (readingType === 'actual' && monthOptions.length > 0) {
      setSelectedPeriod(monthOptions[0].value);
    } else {
      setSelectedPeriod(undefined);
    }
  }, [readingType, monthOptions]);


  const currentDepartamento = React.useMemo(() => {
    if (!selectedDepartamentoId) return undefined;
    return registeredDepartamentos.find(d => `${d.etapaId}-${d.torreId}-${d.id}` === selectedDepartamentoId);
  }, [selectedDepartamentoId, registeredDepartamentos]);

  useEffect(() => {
    // Reset upload options when department changes
    setShowUploadOptionsActual(false);
    setShowUploadOptionsAnterior(false);
  }, [selectedDepartamentoId]);

  const isFormularioHabilitado = !!selectedCondominio;

  // --- LOGIC FOR MASS UPLOAD FORM ---
  const handleScopeChange = (value: ApplyScope) => {
    setApplyScope(value);
    setSelectedEtapaId(undefined);
    setSelectedTorreId(undefined);
    setTorresList([]);
    setUploadedImages([]); 
  };

  const handleEtapaChangeForTorres = (etapaId: string) => {
    setSelectedEtapaId(etapaId);
    setSelectedTorreId(undefined);
    fetchTorres(etapaId);
    setUploadedImages([]); 
  };
  
  const fetchDepartamentosParaCargaMasiva = useCallback(async () => {
    if(!selectedCondominio || !applyScope) return;
    
    const allDepts: DepartamentoInfo[] = [];
    try {
        const etapasSnapshot = await getDocs(collection(db, `condominios/${selectedCondominio.id}/etapas`));
        for (const etapaDoc of etapasSnapshot.docs) {
            if(applyScope === 'etapa' && etapaDoc.id !== selectedEtapaId) continue;
            const torresSnapshot = await getDocs(collection(etapaDoc.ref, "torres"));
            for (const torreDoc of torresSnapshot.docs) {
                 if(applyScope === 'torre' && torreDoc.id !== selectedTorreId) continue;
                 const deptosSnapshot = await getDocs(collection(torreDoc.ref, "departamentos"));
                 deptosSnapshot.forEach(deptoDoc => {
                     const data = deptoDoc.data() as FirestoreDepartamentoData;
                     allDepts.push({
                        id: deptoDoc.id, 
                        etapaId: etapaDoc.id,
                        torreId: torreDoc.id,
                        nombreCompleto: `${etapaDoc.data().nombre} - ${torreDoc.data().nombre} - Depto ${data.numero}`,
                        estadoLecturaActual: 'pendiente',
                        estadoLecturaAnterior: 'pendiente',
                     });
                 });
            }
        }
        allDepts.sort((a,b) => a.nombreCompleto.localeCompare(b.nombreCompleto));
        setDepartamentosParaCargaMasiva(allDepts);
    } catch (e) {
        console.error("Error fetching depts for mass upload:", e);
        toast({ title: "Error", description: "No se pudieron cargar los departamentos para el alcance seleccionado.", variant: "destructive"});
    }
  }, [applyScope, selectedCondominio, selectedEtapaId, selectedTorreId, toast]);

  useEffect(() => {
    if(applyScope && selectedCondominio){
      fetchDepartamentosParaCargaMasiva();
    } else {
      setDepartamentosParaCargaMasiva([]);
    }
  }, [applyScope, selectedEtapaId, selectedTorreId, selectedCondominio, fetchDepartamentosParaCargaMasiva]);


  const handleImageFilesSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      const filesArray = Array.from(event.target.files);
      const newImages: UploadedImageState[] = filesArray.map(file => ({
        id: `${file.name}-${file.lastModified}`,
        file,
        previewUrl: URL.createObjectURL(file),
        rotation: 0,
        zoom: 1,
        offsetX: 50,
        offsetY: 50,
      }));
      setUploadedImages(prev => [...prev, ...newImages]);
    }
  };
  
  const handleImageUpdate = (id: string, updates: Partial<UploadedImageState>) => {
    setUploadedImages(prev => prev.map(img => img.id === id ? {...img, ...updates} : img));
  };
  
  const handleDeleteSingleImage = (id: string) => {
    setUploadedImages(prev => {
        const imageToRemove = prev.find(img => img.id === id);
        if (imageToRemove) {
            URL.revokeObjectURL(imageToRemove.previewUrl);
        }
        return prev.filter(img => img.id !== id);
    });
  };

  const handleGlobalImageAction = (action: 'zoomIn' | 'zoomOut' | 'rotate' | 'undo') => {
      setUploadedImages(prev => prev.map(img => {
          switch(action) {
              case 'zoomIn': return {...img, zoom: Math.min(img.zoom + 0.2, 5)};
              case 'zoomOut': return {...img, zoom: Math.max(img.zoom - 0.2, 1)};
              case 'rotate': return {...img, rotation: (img.rotation + 90) % 360};
              case 'undo': return {...img, zoom: 1, rotation: 0, offsetX: 50, offsetY: 50};
              default: return img;
          }
      }));
  };
  
  const handleClearAllImages = () => {
    uploadedImages.forEach(img => URL.revokeObjectURL(img.previewUrl));
    setUploadedImages([]);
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
  
  React.useEffect(() => {
      if (selectedCondominio?.id) {
          fetchEtapas();
      }
  }, [selectedCondominio, fetchEtapas]);

  // --- LOGIC FOR INDIVIDUAL READING FORM ---
  const getReadingStatus = (hasReading: boolean, hasPhoto: boolean): ReadingStatus => {
    if (hasReading && hasPhoto) return 'completo';
    if (hasReading || hasPhoto) return 'parcial';
    return 'pendiente';
  };

  const fetchRegisteredDepartamentos = useCallback(async () => {
    if (!selectedCondominio?.id) {
      setIsLoadingDepartamentos(false); setRegisteredDepartamentos([]); setSelectedDepartamentoId(undefined);
      return;
    }
    setIsLoadingDepartamentos(true);
    const allDepts: DepartamentoInfo[] = [];
    try {
      // Use hierarchical fetch to ensure all depts are found even if condominioId is missing
      const etapasSnapshot = await getDocs(collection(db, `condominios/${selectedCondominio.id}/etapas`));
      for (const etapaDoc of etapasSnapshot.docs) {
          const etapaData = etapaDoc.data();
          const torresSnapshot = await getDocs(collection(etapaDoc.ref, "torres"));
          for (const torreDoc of torresSnapshot.docs) {
              const torreData = torreDoc.data();
              const deptosSnapshot = await getDocs(collection(torreDoc.ref, "departamentos"));
              
              deptosSnapshot.forEach(deptoDocSnap => {
                const data = deptoDocSnap.data() as FirestoreDepartamentoData;
                const etapaNombreCompleto = etapaData.nombre || data.etapaNombre || 'N/A';
                const torreNombreCompleto = torreData.nombre || data.torreNombre || 'N/A';

                const hasLecturaActual = data.lectura_actual_contometro !== undefined && data.lectura_actual_contometro !== null;
                const hasFotoActual = !!data.url_foto_lectura_actual;
                const hasLecturaAnterior = data.lectura_anterior_contometro !== undefined && data.lectura_anterior_contometro !== null;
                const hasFotoAnterior = !!data.url_foto_lectura_anterior;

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
                  estadoLecturaActual: getReadingStatus(hasLecturaActual, hasFotoActual),
                  estadoLecturaAnterior: getReadingStatus(hasLecturaAnterior, hasFotoAnterior),
                });
              });
          }
      }

      allDepts.sort((a, b) => a.nombreCompleto.localeCompare(b.nombreCompleto));
      setRegisteredDepartamentos(allDepts);
    } catch (error) {
      console.error("Error fetching departamentos:", error);
      toast({ title: "Error al Cargar Departamentos", variant: "destructive" });
      setRegisteredDepartamentos([]);
    } finally {
      setIsLoadingDepartamentos(false);
    }
  }, [selectedCondominio, toast]);

  useEffect(() => {
    fetchRegisteredDepartamentos();
  }, [fetchRegisteredDepartamentos]);


  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => { if (event.target.files && event.target.files[0]) { const file = event.target.files[0]; setSelectedFile(file); setPreviewUrl(URL.createObjectURL(file)); } };
  const handleFileChangeAnterior = (event: React.ChangeEvent<HTMLInputElement>) => { if (event.target.files && event.target.files[0]) { const file = event.target.files[0]; setSelectedFileAnterior(file); setPreviewUrlAnterior(URL.createObjectURL(file)); } };
  const handleRetakeOrReupload = () => { setSelectedFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; if (fileInputCaptureRef.current) fileInputCaptureRef.current.value = ""; };
  const handleRetakeOrReuploadAnterior = () => { setSelectedFileAnterior(null); if (fileInputRefAnterior.current) fileInputRefAnterior.current.value = ""; if (fileInputCaptureRefAnterior.current) fileInputCaptureRefAnterior.current.value = ""; };
  
  const handleDeletePhoto = (type: 'actual' | 'anterior') => {
    setPhotoToDelete(type);
    setIsConfirmDeletePhotoOpen(true);
  };
  
  const confirmDeletePhoto = async () => {
    if (!photoToDelete || !currentDepartamento || !selectedCondominio?.id) return;

    setIsSubmittingLecturaDepto(true); // Reuse submitting state to disable buttons
    
    const fieldUrl = `url_foto_lectura_${photoToDelete}`;
    const fieldDate = `fecha_foto_lectura_${photoToDelete}`;
    const urlToDelete = currentDepartamento[fieldUrl];

    if (!urlToDelete) {
        toast({ title: "Sin foto", description: "No hay foto para eliminar.", variant: "default" });
        setIsSubmittingLecturaDepto(false);
        setPhotoToDelete(null);
        setIsConfirmDeletePhotoOpen(false);
        return;
    }

    try {
        const fileRef = storageFirebaseRef(storage, urlToDelete);
        await deleteObject(fileRef);
        
        const departamentoDocRef = doc(db, "condominios", selectedCondominio.id, "etapas", currentDepartamento.etapaId, "torres", currentDepartamento.torreId, "departamentos", currentDepartamento.id);
        await updateDoc(departamentoDocRef, {
            [fieldUrl]: null,
            [fieldDate]: null,
        });

        if (photoToDelete === 'actual') {
            setPreviewUrl(null);
        } else {
            setPreviewUrlAnterior(null);
        }
        await fetchRegisteredDepartamentos(); 
        toast({ title: "Foto Eliminada", description: `La foto de la lectura ${photoToDelete} fue eliminada.` });
    } catch (error: any) {
        if (error.code === 'storage/object-not-found') {
            console.warn("Storage object not found, but proceeding to clear Firestore URL.");
            const departamentoDocRef = doc(db, "condominios", selectedCondominio.id, "etapas", currentDepartamento.etapaId, "torres", currentDepartamento.torreId, "departamentos", currentDepartamento.id);
            await updateDoc(departamentoDocRef, {
                [fieldUrl]: null,
                [fieldDate]: null,
            });
            if (photoToDelete === 'actual') setPreviewUrl(null);
            else setPreviewUrlAnterior(null);
            await fetchRegisteredDepartamentos();
            toast({ title: "Referencia Elimina", description: "La foto no existía en el almacenamiento pero la referencia fue eliminada.", variant: "default" });
        } else {
            console.error("Error deleting photo:", error);
            toast({ title: "Error al Eliminar", description: `No se pudo eliminar la foto. ${error.message}`, variant: "destructive" });
        }
    } finally {
        setIsSubmittingLecturaDepto(false);
        setPhotoToDelete(null);
        setIsConfirmDeletePhotoOpen(false);
    }
  };


  const proceedWithSave = async () => {
    if (!selectedDepartamentoId || !currentDepartamento || !selectedCondominio?.id) { toast({ title: "Error", description: "Selecciona condominio y depto.", variant: "destructive" }); return; }
    
    setIsSubmittingLecturaDepto(true);
    try {
      const departamentoDocRef = doc(db, "condominios", selectedCondominio.id, "etapas", currentDepartamento.etapaId, "torres", currentDepartamento.torreId, "departamentos", currentDepartamento.id);
      const dataToSave: Partial<FirestoreDepartamentoData> = {};
      
      const hasActualReadingInput = meterReading.trim() !== "";
      const hasAnteriorReadingInput = showLecturaAnterior && meterReadingAnterior.trim() !== "";

      // Logic for Lectura Actual
      if (hasActualReadingInput) {
        dataToSave.lectura_actual_contometro = parseFloat(meterReading);
        dataToSave.fecha_lectura_actual = Timestamp.now();
      }
      if (selectedFile) { // User uploaded a NEW photo
        if (currentDepartamento.url_foto_lectura_actual) { // Delete old photo if it exists
          try {
              const oldPhotoRef = storageFirebaseRef(storage, currentDepartamento.url_foto_lectura_actual);
              await deleteObject(oldPhotoRef);
          } catch (deleteError: any) {
              if (deleteError.code !== 'storage/object-not-found') {
                  console.warn("Could not delete old 'actual' photo, continuing upload...", deleteError);
              }
          }
        }
        const randomSuffix = Math.random().toString(36).substring(2, 8);
        const fileNameActual = `${selectedCondominio.id}_${currentDepartamento.id}_actual_${Date.now()}_${randomSuffix}.${selectedFile.name.split('.').pop()}`;
        const storagePath = `condominios/${selectedCondominio.id}/lecturas_agua/${currentDepartamento.etapaId}/${currentDepartamento.torreId}/${currentDepartamento.id}/${fileNameActual}`;
        const storageRef = storageFirebaseRef(storage, storagePath);
        const uploadTask = uploadBytesResumable(storageRef, selectedFile);
        await new Promise<void>((resolve, reject) => {
          uploadTask.on('state_changed', () => {}, reject, async () => {
            try {
              dataToSave.url_foto_lectura_actual = await getDownloadURL(uploadTask.snapshot.ref);
              dataToSave.fecha_foto_lectura_actual = Timestamp.now();
              resolve();
            } catch (error) { reject(error); }
          });
        });
      } else if (hasActualReadingInput && currentDepartamento.url_foto_lectura_actual) { // Preserve existing photo if no new one is provided AND a reading was entered
          dataToSave.url_foto_lectura_actual = currentDepartamento.url_foto_lectura_actual;
          dataToSave.fecha_foto_lectura_actual = currentDepartamento.fecha_foto_lectura_actual;
      }
      
      // Logic for Lectura Anterior
      if (showLecturaAnterior) {
        if (hasAnteriorReadingInput) {
            dataToSave.lectura_anterior_contometro = parseFloat(meterReadingAnterior);
            dataToSave.fecha_lectura_anterior = fechaLecturaAnteriorSeleccionada ? Timestamp.fromDate(fechaLecturaAnteriorSeleccionada) : Timestamp.now();
        }
        if (selectedFileAnterior) { // User uploaded a NEW photo for anterior
          if (currentDepartamento.url_foto_lectura_anterior) { // Delete old photo if it exists
            try {
                const oldPhotoRef = storageFirebaseRef(storage, currentDepartamento.url_foto_lectura_anterior);
                await deleteObject(oldPhotoRef);
            } catch (deleteError: any) {
                if (deleteError.code !== 'storage/object-not-found') {
                    console.warn("Could not delete old 'anterior' photo, continuing upload...", deleteError);
                }
            }
          }
          const randomSuffix = Math.random().toString(36).substring(2, 8);
          const fileNameAnterior = `${selectedCondominio.id}_${currentDepartamento.id}_anterior_${Date.now()}_${randomSuffix}.${selectedFileAnterior.name.split('.').pop()}`;
          const storagePathAnterior = `condominios/${selectedCondominio.id}/lecturas_agua/${currentDepartamento.etapaId}/${currentDepartamento.torreId}/${currentDepartamento.id}/${fileNameAnterior}`;
          const storageRefAnterior = storageFirebaseRef(storage, storagePathAnterior);
          const uploadTaskAnterior = uploadBytesResumable(storageRefAnterior, selectedFileAnterior);
          await new Promise<void>((resolve, reject) => {
            uploadTaskAnterior.on('state_changed', () => {}, reject, async () => {
              try {
                dataToSave.url_foto_lectura_anterior = await getDownloadURL(uploadTaskAnterior.snapshot.ref);
                dataToSave.fecha_foto_lectura_anterior = fechaLecturaAnteriorSeleccionada ? Timestamp.fromDate(fechaLecturaAnteriorSeleccionada) : Timestamp.now();
                resolve();
              } catch (error) { reject(error); }
            });
          });
        } else if (hasAnteriorReadingInput && currentDepartamento.url_foto_lectura_anterior) { // Preserve existing photo
          dataToSave.url_foto_lectura_anterior = currentDepartamento.url_foto_lectura_anterior;
          dataToSave.fecha_foto_lectura_anterior = currentDepartamento.fecha_foto_lectura_anterior;
        }
      }


      if (Object.keys(dataToSave).length > 0) {
        await updateDoc(departamentoDocRef, dataToSave);
        toast({ title: "Lectura(s) Guardada(s)", description: `Lectura(s) para depto. ${currentDepartamento.numeroDepto} guardada(s).` });
        await fetchRegisteredDepartamentos(); // Refresh all data to update indicators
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

    const hasActualReadingInput = meterReading.trim() !== "";
    const hasAnteriorReadingInput = showLecturaAnterior && meterReadingAnterior.trim() !== "";
    
    // Warn only if entering a new reading for a field that does NOT already have a photo
    const shouldWarnForCurrent = hasActualReadingInput && !selectedFile && !currentDepartamento?.url_foto_lectura_actual;
    const shouldWarnForAnterior = hasAnteriorReadingInput && !selectedFileAnterior && !currentDepartamento?.url_foto_lectura_anterior;

    if (shouldWarnForCurrent || shouldWarnForAnterior) {
        setIsConfirmNoPhotoOpen(true);
    } else {
        await proceedWithSave();
    }
  };

  const isScopeSelected = !!(readingType && applyScope && selectedPeriod);
  const showUploadButton = isScopeSelected && (
    applyScope === 'condominio' ||
    (applyScope === 'etapa' && !!selectedEtapaId) ||
    (applyScope === 'torre' && !!selectedTorreId)
  );

  const allowedRolesForPage: ("gerente" | "supervisor" | "administrador" | "agente_lecturas")[] = ['gerente', 'supervisor', 'administrador', 'agente_lecturas'];
  
  const assignedDeptIds = useMemo(() => new Set(uploadedImages.map(img => img.assignedDeptId).filter(Boolean)), [uploadedImages]);
  const isUploadAllDisabled = uploadedImages.length === 0 || uploadedImages.some(img => !img.assignedDeptId || !img.meterReading);

  const handleUploadAll = async () => {
    if (!selectedCondominio || !readingType || !selectedPeriod) {
        toast({ title: "Configuración Incompleta", description: "Por favor, selecciona el tipo de lectura y el período.", variant: "destructive" });
        return;
    }
    setIsUploadingAll(true);
    setTotalFilesToUpload(uploadedImages.length);
    setUploadProgress(0);
    toast({ title: "Iniciando Carga Masiva...", description: `Procesando ${uploadedImages.length} imágenes.` });

    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < uploadedImages.length; i++) {
        const image = uploadedImages[i];
        if (!image.assignedDeptId || !image.meterReading) {
            failCount++;
            setUploadProgress(i + 1); // Update progress even on failure to advance the bar
            continue;
        }

        try {
            const [etapaId, torreId, deptoId] = image.assignedDeptId.split('::');
            const departamentoDocRef = doc(db, "condominios", selectedCondominio.id, "etapas", etapaId, "torres", torreId, "departamentos", deptoId);
            const dataToSave: Partial<FirestoreDepartamentoData> = {};

            const fileExtension = image.file.name.split('.').pop() || 'jpg';
            const randomSuffix = Math.random().toString(36).substring(2, 8);
            const fileName = `${selectedCondominio.id}_${deptoId}_${readingType}_${Date.now()}_${randomSuffix}.${fileExtension}`;
            const storagePath = `condominios/${selectedCondominio.id}/lecturas_agua/${etapaId}/${torreId}/${deptoId}/${fileName}`;
            const storageRef = storageFirebaseRef(storage, storagePath);
            const uploadTask = uploadBytesResumable(storageRef, image.file);

            await new Promise<void>((resolve, reject) => {
                uploadTask.on('state_changed', () => { }, reject, async () => {
                    try {
                        const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
                        const readingValue = parseFloat(image.meterReading!);

                        if (readingType === 'actual') {
                            dataToSave.lectura_actual_contometro = readingValue;
                            dataToSave.fecha_lectura_actual = Timestamp.now();
                            dataToSave.url_foto_lectura_actual = downloadURL;
                            dataToSave.fecha_foto_lectura_actual = Timestamp.now();
                        } else {
                            const [year, month] = selectedPeriod.split('-').map(Number);
                            const periodDate = startOfMonthFns(new Date(year, month));
                            dataToSave.lectura_anterior_contometro = readingValue;
                            dataToSave.fecha_lectura_anterior = Timestamp.fromDate(periodDate);
                            dataToSave.url_foto_lectura_anterior = downloadURL;
                            dataToSave.fecha_foto_lectura_anterior = Timestamp.fromDate(periodDate);
                        }
                        
                        await updateDoc(departamentoDocRef, dataToSave);
                        successCount++;
                        resolve();
                    } catch (error) {
                        reject(error);
                    }
                });
            });
        } catch (error) {
            failCount++;
            console.error(`Error procesando imagen para depto ${image.assignedDeptId}:`, error);
        }
        setUploadProgress(i + 1);
    }

    setIsUploadingAll(false);
    toast({
        title: "Carga Masiva Completa",
        description: `${successCount} lecturas guardadas correctamente. ${failCount} fallaron.`,
        variant: failCount > 0 ? "destructive" : "default",
        duration: 8000
    });
    
    // Reset state after upload
    setUploadedImages([]);
    setReadingType(null);
    setSelectedPeriod(undefined);
    setApplyScope(null);
    setSelectedEtapaId(undefined);
    setSelectedTorreId(undefined);
    fetchRegisteredDepartamentos(); // Refresh department list with new indicators
  };

  const handleDownloadReport = () => {
    if (!selectedCondominio) {
      toast({ title: "Error", description: "Selecciona un condominio primero.", variant: "destructive" });
      return;
    }
    
    const dataForSheet = registeredDepartamentos.map(depto => {
      const consumo = (depto.lectura_actual_contometro !== null && depto.lectura_actual_contometro !== undefined && depto.lectura_anterior_contometro !== null && depto.lectura_anterior_contometro !== undefined && depto.lectura_actual_contometro >= depto.lectura_anterior_contometro)
        ? depto.lectura_actual_contometro - depto.lectura_anterior_contometro
        : 0;

      return {
        "Etapa": depto.etapaNombre || 'N/A',
        "Torre": depto.torreNombre || 'N/A',
        "Departamento": depto.numeroDepto || 'N/A',
        "Lectura Anterior (m³)": depto.lectura_anterior_contometro?.toFixed(3) || "0.000",
        "Lectura Actual (m³)": depto.lectura_actual_contometro?.toFixed(3) || "0.000",
        "Consumo del Mes (m³)" : consumo.toFixed(3),
        "Fecha Registro Actual": depto.fecha_lectura_actual ? format(depto.fecha_lectura_actual.toDate(), 'dd/MM/yyyy HH:mm') : 'N/A'
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(dataForSheet);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Lecturas Contometro");

    // Adjust column widths
    worksheet['!cols'] = [
      { wch: 25 }, // Etapa
      { wch: 25 }, // Torre
      { wch: 15 }, // Departamento
      { wch: 20 }, // Lectura Anterior
      { wch: 20 }, // Lectura Actual
      { wch: 20 }, // Consumo
      { wch: 20 }, // Fecha Registro
    ];

    XLSX.writeFile(workbook, `Reporte_Lecturas_Contometro_${selectedCondominio.nombre.replace(/\s+/g, '_')}.xlsx`);
    toast({ title: "Reporte Generado", description: "El archivo Excel con las lecturas ha sido descargado." });
  };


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
                    <RadioGroup
                        value={modoRegistro}
                        onValueChange={(value: ModoRegistro) => setModoRegistro(value)}
                        className="flex items-center space-x-4"
                    >
                        <div className="flex items-center space-x-2">
                            <RadioGroupItem value="individual" id="modo-individual" />
                            <Label htmlFor="modo-individual" className="cursor-pointer font-normal flex items-center gap-1.5 text-sm"><User className="h-4 w-4"/>Registro Individual</Label>
                        </div>
                        <div className="flex items-center space-x-2">
                            <RadioGroupItem value="masiva" id="modo-masiva" />
                            <Label htmlFor="modo-masiva" className="cursor-pointer font-normal flex items-center gap-1.5 text-sm"><UploadCloud className="h-4 w-4"/>Carga Masiva</Label>
                        </div>
                    </RadioGroup>
                </CardContent>
            </Card>

            <Card className="max-w-2xl mx-auto w-full shadow-lg rounded-2xl">
              <CardHeader>
                <CardTitle>Descargar Reporte de Lecturas</CardTitle>
                <CardDescription>Obtén un archivo Excel con todas las lecturas de contómetro registradas para el condominio activo.</CardDescription>
              </CardHeader>
              <CardContent>
                <Button onClick={handleDownloadReport} disabled={isLoadingDepartamentos || registeredDepartamentos.length === 0}>
                  <Download className="mr-2 h-4 w-4"/>
                  Descargar Reporte Excel
                </Button>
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
                    handleDeletePhoto={handleDeletePhoto}
                    fechaLecturaAnteriorSeleccionada={fechaLecturaAnteriorSeleccionada}
                    setFechaLecturaAnteriorSeleccionada={setFechaLecturaAnteriorSeleccionada}
                    
                    handleSubmitReading={handleSubmitLecturaDepto} isSubmitting={isSubmittingLecturaDepto}
                    condominioNombre={selectedCondominio.nombre} condominioId={selectedCondominio.id}
                    isFormularioHabilitado={isFormularioHabilitado}
                    isMobile={isMobile}
                    IndicadorLectura={IndicadorLectura} // Pass the component
                    showUploadOptionsActual={showUploadOptionsActual}
                    setShowUploadOptionsActual={setShowUploadOptionsActual}
                    showUploadOptionsAnterior={showUploadOptionsAnterior}
                    setShowUploadOptionsAnterior={setShowUploadOptionsAnterior}
                    />
                </CardContent>
                </Card>
            )}
            
            {modoRegistro === 'masiva' && (
              <div className="w-full">
                <Card className="max-w-2xl mx-auto w-full shadow-lg rounded-2xl">
                    <CardHeader className="p-4">
                        <CardTitle className="text-lg">Paso 1: Configurar la Carga Masiva</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 space-y-4">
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
                            <Label className="font-semibold text-sm">¿A qué período pertenecen estas lecturas?</Label>
                             <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
                              <SelectTrigger id="period-select">
                                <SelectValue placeholder="Seleccionar período" />
                              </SelectTrigger>
                              <SelectContent>
                                {monthOptions.map(option => (
                                  <SelectItem key={option.value} value={option.value}>
                                    {option.label.charAt(0).toUpperCase() + option.label.slice(1)}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}

                        {readingType && selectedPeriod && (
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
                    </CardContent>
                </Card>

                {showUploadButton && (
                  <Card className="max-w-7xl mx-auto w-full shadow-lg rounded-2xl mt-4">
                      <CardHeader>
                          <CardTitle className="text-lg">Paso 2: Cargar y Asignar Imágenes</CardTitle>
                      </CardHeader>
                      <CardContent>
                          <div className="flex justify-center mb-4">
                            <input
                              type="file"
                              multiple
                              accept="image/*"
                              ref={masiveFileInputRef}
                              onChange={handleImageFilesSelect}
                              className="hidden"
                            />
                            <Button onClick={() => masiveFileInputRef.current?.click()} variant="outline">
                              <UploadCloud className="mr-2 h-4 w-4"/>
                              Cargar Imágenes de Lecturas
                            </Button>
                          </div>
                          
                          {uploadedImages.length > 0 && (
                            <div className="space-y-4">
                              <div className="flex flex-wrap items-center gap-2 border-t pt-4">
                                <span className="text-sm font-semibold">Acciones Globales:</span>
                                <Button onClick={() => handleGlobalImageAction('undo')} variant="outline" size="sm"><RotateCcw className="mr-1 h-4 w-4"/> Restablecer</Button>
                                <Button onClick={() => handleGlobalImageAction('zoomIn')} variant="outline" size="sm"><ZoomIn className="mr-1 h-4 w-4"/> Acercar</Button>
                                <Button onClick={() => handleGlobalImageAction('zoomOut')} variant="outline" size="sm"><ZoomOut className="mr-1 h-4 w-4"/> Alejar</Button>
                                <Button onClick={() => handleGlobalImageAction('rotate')} variant="outline" size="sm"><RotateCcw className="mr-1 h-4 w-4"/> Girar 90°</Button>
                                <div className="flex-grow"/>
                                <Button onClick={handleUploadAll} size="sm" disabled={isUploadAllDisabled || isUploadingAll}>
                                  {isUploadingAll ? <Loader2 className="mr-1 h-4 w-4 animate-spin"/> : <UploadCloud className="mr-1 h-4 w-4"/>}
                                  {isUploadingAll ? `Subiendo... (${uploadProgress}/${totalFilesToUpload})` : "Subir Todo"}
                                </Button>
                                <Button onClick={handleClearAllImages} variant="destructive" size="sm"><Trash2 className="mr-1 h-4 w-4"/>Borrar Todo</Button>
                              </div>
                               {isUploadingAll && (
                                <div className="space-y-1">
                                  <Progress value={(uploadProgress / totalFilesToUpload) * 100} className="w-full" />
                                  <p className="text-xs text-muted-foreground text-center">Progreso: {uploadProgress} de {totalFilesToUpload}</p>
                                </div>
                              )}
                              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                                {uploadedImages.map(img => {
                                  const isCardComplete = img.assignedDeptId && img.meterReading;
                                  const availableDepts = departamentosParaCargaMasiva.filter(
                                    d => !assignedDeptIds.has(`${d.etapaId}::${d.torreId}::${d.id}`) || `${d.etapaId}::${d.torreId}::${d.id}` === img.assignedDeptId
                                  );

                                  return (
                                  <Card key={img.id} className={cn("overflow-hidden transition-colors border-2", 
                                      isCardComplete ? 'border-green-500' : 'border-red-500'
                                    )}>
                                    <CardContent className="p-3 space-y-4">
                                      <div className="grid grid-cols-[1fr_auto] gap-x-4 items-stretch">
                                          <div className="flex flex-col gap-4">
                                            <div className="aspect-square relative overflow-hidden bg-muted rounded-md border">
                                              <img 
                                                src={img.previewUrl} 
                                                alt="Vista previa" 
                                                className="w-full h-full object-cover transition-all duration-75" 
                                                style={{
                                                  objectPosition: `${img.offsetX}% ${img.offsetY}%`,
                                                  transform: `rotate(${img.rotation}deg) scale(${img.zoom})`
                                                }}
                                              />
                                            </div>
                                            {/* Horizontal Slider at the bottom of the image */}
                                            <div className="px-2">
                                              <Slider
                                                min={0}
                                                max={100}
                                                step={1}
                                                value={[img.offsetX]}
                                                onValueChange={(val) => handleImageUpdate(img.id, { offsetX: val[0] })}
                                              />
                                            </div>
                                          </div>
                                          {/* Vertical Slider on the right of the image */}
                                          <div className="flex flex-col py-2 pb-10">
                                            <Slider
                                              orientation="vertical"
                                              min={0}
                                              max={100}
                                              step={1}
                                              value={[img.offsetY]}
                                              onValueChange={(val) => handleImageUpdate(img.id, { offsetY: val[0] })}
                                              className="h-full"
                                            />
                                          </div>
                                      </div>

                                      <div className="space-y-2">
                                          <Select value={img.assignedDeptId} onValueChange={val => handleImageUpdate(img.id, {assignedDeptId: val})}>
                                            <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Asignar departamento..." /></SelectTrigger>
                                            <SelectContent>
                                              {availableDepts.map(d => <SelectItem key={`${d.etapaId}::${d.torreId}::${d.id}`} value={`${d.etapaId}::${d.torreId}::${d.id}`}>{d.nombreCompleto}</SelectItem>)}
                                            </SelectContent>
                                          </Select>
                                          <Input type="number" placeholder="Lectura (m³)" value={img.meterReading || ''} onChange={e => handleImageUpdate(img.id, {meterReading: e.target.value})} className="h-8 text-xs"/>
                                      </div>
                                      
                                      <div className="flex justify-between items-center gap-1 border-t pt-2">
                                         <Button onClick={() => handleImageUpdate(img.id, {zoom: 1, rotation: 0, offsetX: 50, offsetY: 50})} variant="ghost" size="icon" className="h-6 w-6" title="Deshacer cambios"><Undo2 className="h-4 w-4"/></Button>
                                         <Button onClick={() => handleImageUpdate(img.id, {zoom: Math.min(img.zoom + 0.5, 5)})} variant="ghost" size="icon" className="h-6 w-6" title="Acercar"><ZoomIn className="h-4 w-4"/></Button>
                                         <Button onClick={() => handleImageUpdate(img.id, {rotation: (img.rotation + 90) % 360})} variant="ghost" size="icon" className="h-6 w-6" title="Girar 90°"><RotateCcw className="h-4 w-4"/></Button>
                                         <Button onClick={() => handleDeleteSingleImage(img.id)} variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:bg-destructive/10 hover:text-destructive" title="Eliminar"><Trash2 className="h-4 w-4"/></Button>
                                      </div>
                                    </CardContent>
                                  </Card>
                                )})}
                              </div>
                            </div>
                          )}
                      </CardContent>
                  </Card>
                )}
              </div>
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

      <AlertDialog open={isConfirmDeletePhotoOpen} onOpenChange={setIsConfirmDeletePhotoOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar Foto Permanentemente?</AlertDialogTitle>
            <AlertDialogDescription>
              Estás a punto de eliminar la foto de la lectura {photoToDelete}. Esta acción es irreversible y borrará el archivo del servidor.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setIsConfirmDeletePhotoOpen(false)} disabled={isSubmittingLecturaDepto}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeletePhoto}
              disabled={isSubmittingLecturaDepto}
              className={buttonVariants({variant: "destructive"})}
            >
              {isSubmittingLecturaDepto ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Trash className="mr-2 h-4 w-4"/>}
              Sí, Eliminar Foto
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ProtectedRouteClient>
  );
}
