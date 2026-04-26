"use client";
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Loader2, Building2, UploadCloud, Droplets, Building, Layers, FileClock, FileUp, User, RotateCcw, ZoomIn, ZoomOut, Undo2, Trash2, Save, Download, Trash, Info, XCircle } from "lucide-react";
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
  offsetX: number; // 0-100
  offsetY: number; // 0-100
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

/**
 * Utility to physically crop the image based on zoom/rotation/offsets into a 1:1 square.
 */
async function processImageForUpload(imgState: UploadedImageState): Promise<Blob> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const size = 1024; // High-quality square size
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) return reject(new Error("Canvas context failed"));

            const { rotation, zoom, offsetX, offsetY } = imgState;
            const rad = (rotation * Math.PI) / 180;

            const ratio = img.width / img.height;
            let baseW, baseH;
            if (ratio > 1) { // Landscape
                baseH = size;
                baseW = size * ratio;
            } else { // Portrait or Square
                baseW = size;
                baseH = size / ratio;
            }

            const finalW = baseW * zoom;
            const finalH = baseH * zoom;

            ctx.save();
            ctx.translate(size / 2, size / 2);
            ctx.rotate(rad);

            const xTravel = finalW - size;
            const yTravel = finalH - size;
            
            // Map 0-100 offset to position
            const posX = -(xTravel * (offsetX / 100));
            const posY = -(yTravel * (offsetY / 100));

            // Adjust drawing coordinate to be relative to center translation
            const drawX = posX - (size / 2);
            const drawY = posY - (size / 2);

            ctx.drawImage(img, drawX, drawY, finalW, finalH);
            ctx.restore();

            canvas.toBlob((blob) => {
                if (blob) resolve(blob);
                else reject(new Error("Blob conversion failed"));
            }, 'image/jpeg', 0.9);
        };
        img.onerror = () => reject(new Error("Image loading failed"));
        img.src = imgState.previewUrl;
    });
}

export default function RegistroContometroPage() {
  const { role, user } = useAuth();
  const { selectedCondominio, isLoadingCondominio: isLoadingCondominioContext } = useCondominio();
  const { toast } = useToast();
  const isMobile = useIsMobile();
  
  const [modoRegistro, setModoRegistro] = useState<ModoRegistro>('individual');

  // --- INDIVIDUAL MODE ---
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
  const [showUploadOptionsActual, setShowUploadOptionsActual] = React.useState(false);
  const [showUploadOptionsAnterior, setShowUploadOptionsAnterior] = React.useState(false);

  // --- MASS MODE ---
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
  
  const monthOptions = useMemo(() => {
    const today = new Date();
    const currentYear = getYear(today);
    const currentMonth = getMonth(today);
    if (readingType === 'actual') {
      return [{ value: `${currentYear}-${currentMonth}`, label: format(today, 'MMMM yyyy', { locale: es }) }];
    }
    const options = [];
    for (let i = 1; i <= 12; i++) {
      const date = subMonths(today, i);
      options.push({ value: `${getYear(date)}-${getMonth(date)}`, label: format(date, 'MMMM yyyy', { locale: es }) });
    }
    return options;
  }, [readingType]);
  
  useEffect(() => {
    if (readingType === 'actual' && monthOptions.length > 0) setSelectedPeriod(monthOptions[0].value);
    else setSelectedPeriod(undefined);
  }, [readingType, monthOptions]);

  const currentDepartamento = React.useMemo(() => {
    if (!selectedDepartamentoId) return undefined;
    return registeredDepartamentos.find(d => `${d.etapaId}-${d.torreId}-${d.id}` === selectedDepartamentoId);
  }, [selectedDepartamentoId, registeredDepartamentos]);

  useEffect(() => {
    setShowUploadOptionsActual(false);
    setShowUploadOptionsAnterior(false);
  }, [selectedDepartamentoId]);

  const isFormularioHabilitado = !!selectedCondominio;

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
                        id: deptoDoc.id, etapaId: etapaDoc.id, torreId: torreDoc.id, 
                        nombreCompleto: `${etapaDoc.data().nombre} - ${torreDoc.data().nombre} - Depto ${data.numero}`,
                        estadoLecturaActual: 'pendiente', estadoLecturaAnterior: 'pendiente',
                     });
                 });
            }
        }
        allDepts.sort((a,b) => a.nombreCompleto.localeCompare(b.nombreCompleto));
        setDepartamentosParaCargaMasiva(allDepts);
    } catch (e) {
        toast({ title: "Error", description: "No se pudieron cargar departamentos.", variant: "destructive"});
    }
  }, [applyScope, selectedCondominio, selectedEtapaId, selectedTorreId, toast]);

  useEffect(() => {
    if(applyScope && selectedCondominio) fetchDepartamentosParaCargaMasiva();
    else setDepartamentosParaCargaMasiva([]);
  }, [applyScope, selectedEtapaId, selectedTorreId, selectedCondominio, fetchDepartamentosParaCargaMasiva]);

  const handleImageFilesSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      const filesArray = Array.from(event.target.files);
      const newImages: UploadedImageState[] = filesArray.map(file => ({
        id: `${file.name}-${file.lastModified}-${Math.random()}`,
        file, previewUrl: URL.createObjectURL(file),
        rotation: 0, zoom: 1, offsetX: 50, offsetY: 50,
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
        if (imageToRemove) URL.revokeObjectURL(imageToRemove.previewUrl);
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
          const snapshot = await getDocs(firestoreQuery(collection(db, "condominios", selectedCondominio.id, "etapas"), orderBy("nombre", "asc")));
          setEtapasList(snapshot.docs.map(doc => ({ id: doc.id, nombre: doc.data().nombre })));
      } catch (error) { toast({ title: "Error", variant: "destructive" }); } finally { setIsLoadingEtapas(false); }
  }, [selectedCondominio, toast]);

  const fetchTorres = React.useCallback(async (etapaId: string) => {
      if (!selectedCondominio?.id) return;
      setIsLoadingTorres(true);
      try {
          const snapshot = await getDocs(firestoreQuery(collection(db, "condominios", selectedCondominio.id, "etapas", etapaId, "torres"), orderBy("nombre", "asc")));
          setTorresList(snapshot.docs.map(doc => ({ id: doc.id, nombre: doc.data().nombre })));
      } catch (error) { toast({ title: "Error", variant: "destructive" }); } finally { setIsLoadingTorres(false); }
  }, [selectedCondominio, toast]);
  
  React.useEffect(() => { if (selectedCondominio?.id) fetchEtapas(); }, [selectedCondominio, fetchEtapas]);

  const fetchRegisteredDepartamentos = useCallback(async () => {
    if (!selectedCondominio?.id) { setIsLoadingDepartamentos(false); setRegisteredDepartamentos([]); return; }
    setIsLoadingDepartamentos(true);
    const allDepts: DepartamentoInfo[] = [];
    try {
      const etapasSnapshot = await getDocs(collection(db, `condominios/${selectedCondominio.id}/etapas`));
      for (const etapaDoc of etapasSnapshot.docs) {
          const stagesData = etapaDoc.data();
          const torresSnapshot = await getDocs(collection(etapaDoc.ref, "torres"));
          for (const torreDoc of torresSnapshot.docs) {
              const towerData = torreDoc.data();
              const deptosSnapshot = await getDocs(collection(torreDoc.ref, "departamentos"));
              deptosSnapshot.forEach(deptoDocSnap => {
                const data = deptoDocSnap.data() as FirestoreDepartamentoData;
                const hasLecturaActual = data.lectura_actual_contometro != null;
                const hasFotoActual = !!data.url_foto_lectura_actual;
                const hasLecturaAnterior = data.lectura_anterior_contometro != null;
                const hasFotoAnterior = !!data.url_foto_lectura_anterior;
                allDepts.push({
                  id: deptoDocSnap.id, etapaId: etapaDoc.id, torreId: torreDoc.id, 
                  etapaNombre: stagesData.nombre || data.etapaNombre, torreNombre: towerData.nombre || data.torreNombre,
                  numeroDepto: data.numero, propietarioNombre: data.propietarioNombre,
                  nombreCompleto: `${stagesData.nombre} - ${towerData.nombre} - Depto ${data.numero} (${data.propietarioNombre})`,
                  lectura_actual_contometro: data.lectura_actual_contometro, lectura_anterior_contometro: data.lectura_anterior_contometro,
                  fecha_lectura_actual: data.fecha_lectura_actual, fecha_lectura_anterior: data.fecha_lectura_anterior,
                  url_foto_lectura_actual: data.url_foto_lectura_actual, url_foto_lectura_anterior: data.url_foto_lectura_anterior,
                  estadoLecturaActual: getReadingStatus(hasLecturaActual, hasFotoActual),
                  estadoLecturaAnterior: getReadingStatus(hasLecturaAnterior, hasFotoAnterior),
                });
              });
          }
      }
      allDepts.sort((a, b) => a.nombreCompleto.localeCompare(b.nombreCompleto));
      setRegisteredDepartamentos(allDepts);
    } catch (error) { toast({ title: "Error", variant: "destructive" }); } finally { setIsLoadingDepartamentos(false); }
  }, [selectedCondominio, toast]);

  useEffect(() => { fetchRegisteredDepartamentos(); }, [fetchRegisteredDepartamentos]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => { if (e.target.files?.[0]) { const f = e.target.files[0]; setSelectedFile(f); setPreviewUrl(URL.createObjectURL(f)); } };
  const handleFileChangeAnterior = (e: React.ChangeEvent<HTMLInputElement>) => { if (e.target.files?.[0]) { const f = e.target.files[0]; setSelectedFileAnterior(f); setPreviewUrlAnterior(URL.createObjectURL(f)); } };
  const handleRetakeOrReupload = () => { setSelectedFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; if (fileInputCaptureRef.current) fileInputCaptureRef.current.value = ""; };
  const handleRetakeOrReuploadAnterior = () => { setSelectedFileAnterior(null); if (fileInputRefAnterior.current) fileInputRefAnterior.current.value = ""; if (fileInputCaptureRefAnterior.current) fileInputCaptureRefAnterior.current.value = ""; };
  const handleDeletePhoto = (type: 'actual' | 'anterior') => { setPhotoToDelete(type); setIsConfirmDeletePhotoOpen(true); };
  
  const confirmDeletePhoto = async () => {
    if (!photoToDelete || !currentDepartamento || !selectedCondominio?.id) return;
    setIsSubmittingLecturaDepto(true);
    const fieldUrl = `url_foto_lectura_${photoToDelete}` as const;
    const fieldDate = `fecha_foto_lectura_${photoToDelete}` as const;
    const url = currentDepartamento[fieldUrl];
    if (!url) { setIsSubmittingLecturaDepto(false); return; }
    try {
        await deleteObject(storageFirebaseRef(storage, url));
        const deptoRef = doc(db, "condominios", selectedCondominio.id, "etapas", currentDepartamento.etapaId, "torres", currentDepartamento.torreId, "departamentos", currentDepartamento.id);
        await updateDoc(deptoRef, { [fieldUrl]: null, [fieldDate]: null });
        if (photoToDelete === 'actual') setPreviewUrl(null); else setPreviewUrlAnterior(null);
        await fetchRegisteredDepartamentos();
        toast({ title: "Foto Eliminada" });
    } catch (e: any) { toast({ title: "Error", variant: "destructive" }); } finally { setIsSubmittingLecturaDepto(false); setPhotoToDelete(null); setIsConfirmDeletePhotoOpen(false); }
  };

  const proceedWithSave = async () => {
    if (!selectedDepartamentoId || !currentDepartamento || !selectedCondominio?.id) return;
    setIsSubmittingLecturaDepto(true);
    try {
      const deptoRef = doc(db, "condominios", selectedCondominio.id, "etapas", currentDepartamento.etapaId, "torres", currentDepartamento.torreId, "departamentos", currentDepartamento.id);
      const data: Partial<FirestoreDepartamentoData> = {};
      const hasActual = meterReading.trim() !== "";
      const hasAnterior = showLecturaAnterior && meterReadingAnterior.trim() !== "";
      if (hasActual) { data.lectura_actual_contometro = parseFloat(meterReading); data.fecha_lectura_actual = Timestamp.now(); }
      if (selectedFile) {
        const path = `condominios/${selectedCondominio.id}/lecturas_agua/${currentDepartamento.etapaId}/${currentDepartamento.torreId}/${currentDepartamento.id}/actual_${Date.now()}.${selectedFile.name.split('.').pop()}`;
        const sRef = storageFirebaseRef(storage, path);
        await uploadBytesResumable(sRef, selectedFile);
        data.url_foto_lectura_actual = await getDownloadURL(sRef); data.fecha_foto_lectura_actual = Timestamp.now();
      }
      if (showLecturaAnterior) {
        if (hasAnterior) { data.lectura_anterior_contometro = parseFloat(meterReadingAnterior); data.fecha_lectura_anterior = fechaLecturaAnteriorSeleccionada ? Timestamp.fromDate(fechaLecturaAnteriorSeleccionada) : Timestamp.now(); }
        if (selectedFileAnterior) {
          const path = `condominios/${selectedCondominio.id}/lecturas_agua/${currentDepartamento.etapaId}/${currentDepartamento.torreId}/${currentDepartamento.id}/anterior_${Date.now()}.${selectedFileAnterior.name.split('.').pop()}`;
          const sRef = storageFirebaseRef(storage, path);
          await uploadBytesResumable(sRef, selectedFileAnterior);
          data.url_foto_lectura_anterior = await getDownloadURL(sRef); data.fecha_foto_lectura_anterior = fechaLecturaAnteriorSeleccionada ? Timestamp.fromDate(fechaLecturaAnteriorSeleccionada) : Timestamp.now();
        }
      }
      if (Object.keys(data).length > 0) { await updateDoc(deptoRef, data); toast({ title: "Guardado" }); await fetchRegisteredDepartamentos(); }
    } catch (e: any) { toast({ title: "Error", variant: "destructive" }); } finally { setIsSubmittingLecturaDepto(false); }
  };

  const handleSubmitLecturaDepto = () => {
    if (!meterReading.trim() && (!showLecturaAnterior || !meterReadingAnterior.trim())) return;
    const shouldWarn = (meterReading.trim() && !selectedFile && !currentDepartamento?.url_foto_lectura_actual) || (showLecturaAnterior && meterReadingAnterior.trim() && !selectedFileAnterior && !currentDepartamento?.url_foto_lectura_anterior);
    if (shouldWarn) setIsConfirmNoPhotoOpen(true); else proceedWithSave();
  };

  const handleUploadAll = async () => {
    if (!selectedCondominio || !readingType || !selectedPeriod) return;
    setIsUploadingAll(true); setTotalFilesToUpload(uploadedImages.length); setUploadProgress(0);
    let successCount = 0; let failCount = 0;
    for (let i = 0; i < uploadedImages.length; i++) {
        const image = uploadedImages[i];
        if (!image.assignedDeptId || !image.meterReading) { failCount++; setUploadProgress(i + 1); continue; }
        try {
            const [etapaId, torreId, deptoId] = image.assignedDeptId.split('::');
            const deptoRef = doc(db, "condominios", selectedCondominio.id, "etapas", etapaId, "torres", torreId, "departamentos", deptoId);
            
            // Generate the square cropped blob based on user framing
            const croppedBlob = await processImageForUpload(image);
            
            const path = `condominios/${selectedCondominio.id}/lecturas_agua/${etapaId}/${torreId}/${deptoId}/${readingType}_${Date.now()}_cropped.jpg`;
            const sRef = storageFirebaseRef(storage, path);
            await uploadBytesResumable(sRef, croppedBlob);
            const downloadURL = await getDownloadURL(sRef);
            const val = parseFloat(image.meterReading);
            const update: any = {};
            if (readingType === 'actual') { update.lectura_actual_contometro = val; update.fecha_lectura_actual = Timestamp.now(); update.url_foto_lectura_actual = downloadURL; update.fecha_foto_lectura_actual = Timestamp.now(); }
            else { 
                const [y, m] = selectedPeriod.split('-').map(Number); const pDate = startOfMonthFns(new Date(y, m));
                update.lectura_anterior_contometro = val; update.fecha_lectura_anterior = Timestamp.fromDate(pDate); update.url_foto_lectura_anterior = downloadURL; update.fecha_foto_lectura_anterior = Timestamp.fromDate(pDate);
            }
            await updateDoc(deptoRef, update); successCount++;
        } catch (e) { failCount++; }
        setUploadProgress(i + 1);
    }
    setIsUploadingAll(false); toast({ title: "Carga Masiva Completa", description: `${successCount} exitosos, ${failCount} fallidos.` });
    setUploadedImages([]); setReadingType(null); setSelectedPeriod(undefined); setApplyScope(null);
    fetchRegisteredDepartamentos();
  };

  const handleDownloadReport = () => {
    const data = registeredDepartamentos.map(d => ({
        "Etapa": d.etapaNombre, "Torre": d.torreNombre, "Depto": d.numeroDepto,
        "Lect. Anterior (m³)": d.lectura_anterior_contometro?.toFixed(3) || "0.000",
        "Lect. Actual (m³)": d.lectura_actual_contometro?.toFixed(3) || "0.000",
        "Consumo (m³)": (d.lectura_actual_contometro != null && d.lectura_anterior_contometro != null) ? (d.lectura_actual_contometro - d.lectura_anterior_contometro).toFixed(3) : "0.000"
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Lecturas");
    XLSX.writeFile(wb, `Reporte_Lecturas_${selectedCondominio?.nombre}.xlsx`);
  };

  const assignedDeptIds = useMemo(() => new Set(uploadedImages.map(img => img.assignedDeptId).filter(Boolean)), [uploadedImages]);

  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor', 'administrador', 'agente_lecturas']}>
      <div className="flex flex-col gap-6">
        <FacturacionAguaHeader />
        {!selectedCondominio ? <Card className="max-w-2xl mx-auto w-full shadow-lg rounded-2xl"><CardContent className="pt-6"><CondominioNotSelectedView role={role} /></CardContent></Card> : (
          <>
            <Card className="max-w-2xl mx-auto w-full shadow-lg rounded-2xl">
                <CardHeader><CardTitle>Modo de Registro</CardTitle></CardHeader>
                <CardContent>
                    <RadioGroup value={modoRegistro} onValueChange={(v: ModoRegistro) => setModoRegistro(v)} className="flex items-center space-x-4">
                        <div className="flex items-center space-x-2"><RadioGroupItem value="individual" id="m-ind" /><Label htmlFor="m-ind" className="flex items-center gap-1.5"><User className="h-4 w-4"/>Individual</Label></div>
                        <div className="flex items-center space-x-2"><RadioGroupItem value="masiva" id="m-mas" /><Label htmlFor="m-mas" className="flex items-center gap-1.5"><UploadCloud className="h-4 w-4"/>Masiva</Label></div>
                    </RadioGroup>
                </CardContent>
            </Card>
            <div className="max-w-2xl mx-auto w-full"><Button onClick={handleDownloadReport} variant="outline" className="w-full" disabled={registeredDepartamentos.length === 0}><Download className="mr-2 h-4 w-4"/>Descargar Reporte</Button></div>
            {modoRegistro === 'individual' ? (
                <Card className={cn("max-w-2xl mx-auto w-full shadow-lg rounded-2xl")}>
                <CardHeader><CardTitle className="flex items-center gap-2"><User className="h-5 w-5 text-primary"/>Registro Individual</CardTitle></CardHeader>
                <CardContent>
                    <FacturacionAguaForm
                    registeredDepartamentos={registeredDepartamentos} isLoadingDepartamentos={isLoadingDepartamentos}
                    selectedDepartamentoId={selectedDepartamentoId} setSelectedDepartamentoId={setSelectedDepartamentoId}
                    currentDepartamento={currentDepartamento} meterReading={meterReading} setMeterReading={setMeterReading}
                    previewUrl={previewUrl} setPreviewUrl={setPreviewUrl} handleFileChange={handleFileChange}
                    fileInputRef={fileInputRef} fileInputCaptureRef={fileInputCaptureRef} handleRetakeOrReupload={handleRetakeOrReupload}
                    showLecturaAnterior={showLecturaAnterior} setShowLecturaAnterior={setShowLecturaAnterior}
                    meterReadingAnterior={meterReadingAnterior} setMeterReadingAnterior={setMeterReadingAnterior}
                    previewUrlAnterior={previewUrlAnterior} setPreviewUrlAnterior={setPreviewUrlAnterior}
                    handleFileChangeAnterior={handleFileChangeAnterior} fileInputRefAnterior={fileInputRefAnterior}
                    fileInputCaptureRefAnterior={fileInputCaptureRefAnterior} handleRetakeOrReuploadAnterior={handleRetakeOrReuploadAnterior}
                    handleDeletePhoto={handleDeletePhoto} fechaLecturaAnteriorSeleccionada={fechaLecturaAnteriorSeleccionada}
                    setFechaLecturaAnteriorSeleccionada={setFechaLecturaAnteriorSeleccionada} handleSubmitReading={handleSubmitLecturaDepto}
                    isSubmitting={isSubmittingLecturaDepto} condominioNombre={selectedCondominio.nombre} condominioId={selectedCondominio.id}
                    isFormularioHabilitado={isFormularioHabilitado} isMobile={isMobile} IndicadorLectura={IndicadorLectura}
                    showUploadOptionsActual={showUploadOptionsActual} setShowUploadOptionsActual={setShowUploadOptionsActual}
                    showUploadOptionsAnterior={showUploadOptionsAnterior} setShowUploadOptionsAnterior={setShowUploadOptionsAnterior}
                    />
                </CardContent></Card>
            ) : (
              <div className="w-full space-y-4">
                <Card className="max-w-2xl mx-auto w-full shadow-lg rounded-2xl">
                    <CardHeader><CardTitle>Paso 1: Configuración</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-2"><Label className="font-semibold text-sm">¿Tipo de lectura?</Label>
                           <RadioGroup value={readingType || ""} onValueChange={(v) => setReadingType(v as ReadingType)} className="flex items-center gap-4">
                                <div className="flex items-center space-x-2"><RadioGroupItem value="actual" id="t-act" /><Label htmlFor="t-actual" className="flex items-center gap-1.5"><FileUp className="h-4 w-4"/>Actual</Label></div>
                                <div className="flex items-center space-x-2"><RadioGroupItem value="anterior" id="t-ant" /><Label htmlFor="t-ant" className="flex items-center gap-1.5"><FileClock className="h-4 w-4"/>Anterior</Label></div>
                            </RadioGroup>
                        </div>
                        {readingType && (<div className="space-y-2 pt-2 border-t"><Label className="text-sm">¿Período?</Label>
                             <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
                              <SelectTrigger><SelectValue placeholder="Seleccionar período" /></SelectTrigger>
                              <SelectContent>{monthOptions.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                            </Select></div>)}
                        {readingType && selectedPeriod && (<div className="space-y-2 pt-2 border-t"><Label className="text-sm">Aplicar a:</Label>
                                <RadioGroup value={applyScope || ""} onValueChange={(v) => handleScopeChange(v as ApplyScope)} className="flex items-center gap-4">
                                    <div className="flex items-center space-x-2"><RadioGroupItem value="condominio" id="s-con" /><Label htmlFor="s-con" className="flex items-center gap-1.5"><Building className="h-4 w-4"/>Todo</Label></div>
                                    <div className="flex items-center space-x-2"><RadioGroupItem value="etapa" id="s-eta" /><Label htmlFor="s-eta" className="flex items-center gap-1.5"><Layers className="h-4 w-4"/>Etapa</Label></div>
                                    <div className="flex items-center space-x-2"><RadioGroupItem value="torre" id="s-tor" /><Label htmlFor="s-tor" className="flex items-center gap-1.5"><Building2 className="h-4 w-4"/>Torre</Label></div>
                                </RadioGroup></div>)}
                        {applyScope === 'etapa' && (<div className="pt-2"><Label className="text-xs">Seleccionar Etapa</Label><Select value={selectedEtapaId} onValueChange={setSelectedEtapaId} disabled={isLoadingEtapas}><SelectTrigger><SelectValue placeholder="Elige etapa"/></SelectTrigger><SelectContent>{etapasList.map(e => <SelectItem key={e.id} value={e.id}>{e.nombre}</SelectItem>)}</SelectContent></Select></div>)}
                        {applyScope === 'torre' && (<div className="pt-2 space-y-3"><div><Label className="text-xs">1. Etapa</Label><Select value={selectedEtapaId} onValueChange={handleEtapaChangeForTorres} disabled={isLoadingEtapas}><SelectTrigger><SelectValue placeholder="Elige etapa"/></SelectTrigger><SelectContent>{etapasList.map(e => <SelectItem key={e.id} value={e.id}>{e.nombre}</SelectItem>)}</SelectContent></Select></div>{selectedEtapaId && (<div><Label className="text-xs">2. Torre</Label><Select value={selectedTorreId} onValueChange={setSelectedTorreId} disabled={isLoadingTorres}><SelectTrigger><SelectValue placeholder="Elige torre"/></SelectTrigger><SelectContent>{torresList.map(t => <SelectItem key={t.id} value={t.id}>{t.nombre}</SelectItem>)}</SelectContent></Select></div>)}</div>)}
                    </CardContent>
                </Card>
                {applyScope && (
                  <Card className="max-w-7xl mx-auto w-full shadow-lg rounded-2xl">
                      <CardHeader><CardTitle>Paso 2: Cargar y Encuadrar Imágenes</CardTitle><CardDescription>Ajusta el cuadro 1:1 usando los deslizadores a la derecha y abajo de cada foto para centrar el medidor.</CardDescription></CardHeader>
                      <CardContent>
                          <div className="flex justify-center mb-6"><input type="file" multiple accept="image/*" ref={masiveFileInputRef} onChange={handleImageFilesSelect} className="hidden"/><Button onClick={() => masiveFileInputRef.current?.click()} variant="outline" className="rounded-xl"><UploadCloud className="mr-2"/>Seleccionar Imágenes</Button></div>
                          {uploadedImages.length > 0 && (
                            <div className="space-y-6">
                              <div className="flex flex-wrap items-center gap-2 border-y py-4 justify-between">
                                <div className="flex gap-2"><Button onClick={() => handleGlobalImageAction('undo')} variant="outline" size="sm">Restablecer Todo</Button><Button onClick={() => handleGlobalImageAction('rotate')} variant="outline" size="sm">Girar 90°</Button></div>
                                <Button onClick={handleUploadAll} disabled={isUploadingAll || uploadedImages.some(img => !img.assignedDeptId || !img.meterReading)}>
                                  {isUploadingAll ? <Loader2 className="mr-2 animate-spin"/> : <UploadCloud className="mr-2"/>}
                                  {isUploadingAll ? `Subiendo ${uploadProgress}/${totalFilesToUpload}` : "Procesar y Subir Todo"}
                                </Button>
                              </div>
                              {isUploadingAll && <Progress value={(uploadProgress / totalFilesToUpload) * 100} className="h-2 mb-4" />}
                              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                                {uploadedImages.map(img => {
                                  const availableDepts = departamentosParaCargaMasiva.filter(d => !assignedDeptIds.has(`${d.etapaId}::${d.torreId}::${d.id}`) || `${d.etapaId}::${d.torreId}::${d.id}` === img.assignedDeptId);
                                  return (
                                  <Card key={img.id} className={cn("overflow-hidden border-2", img.assignedDeptId && img.meterReading ? 'border-green-500' : 'border-destructive')}>
                                    <CardContent className="p-3 space-y-4">
                                      <div className="flex gap-2">
                                          <div className="flex-1 flex flex-col gap-2">
                                            <div className="aspect-square relative overflow-hidden bg-muted rounded-lg border">
                                              <img src={img.previewUrl} className="w-full h-full object-cover" style={{ objectPosition: `${img.offsetX}% ${img.offsetY}%`, transform: `rotate(${img.rotation}deg) scale(${img.zoom})` }}/>
                                            </div>
                                            <div className="px-1"><Slider min={0} max={100} step={1} value={[img.offsetX]} onValueChange={v => handleImageUpdate(img.id, {offsetX: v[0]})}/></div>
                                          </div>
                                          <div className="w-6 py-2"><Slider orientation="vertical" min={0} max={100} step={1} value={[img.offsetY]} onValueChange={v => handleImageUpdate(img.id, {offsetY: v[0]})}/></div>
                                      </div>
                                      <div className="space-y-2">
                                          <Select value={img.assignedDeptId} onValueChange={v => handleImageUpdate(img.id, {assignedDeptId: v})}><SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Asignar depto..." /></SelectTrigger><SelectContent>{availableDepts.map(d => <SelectItem key={`${d.etapaId}::${d.torreId}::${d.id}`} value={`${d.etapaId}::${d.torreId}::${d.id}`}>{d.nombreCompleto}</SelectItem>)}</SelectContent></Select>
                                          <Input type="number" step="0.001" placeholder="Lectura (m³)" value={img.meterReading || ''} onChange={e => handleImageUpdate(img.id, {meterReading: e.target.value})} className="h-8 text-xs"/>
                                      </div>
                                      <div className="flex justify-between border-t pt-2">
                                         <Button onClick={() => handleImageUpdate(img.id, {zoom: Math.min(img.zoom + 0.2, 5)})} variant="ghost" size="icon" className="h-7 w-7"><ZoomIn className="h-4 w-4"/></Button>
                                         <Button onClick={() => handleImageUpdate(img.id, {zoom: Math.max(img.zoom - 0.2, 1)})} variant="ghost" size="icon" className="h-7 w-7"><ZoomOut className="h-4 w-4"/></Button>
                                         <Button onClick={() => handleImageUpdate(img.id, {rotation: (img.rotation + 90) % 360})} variant="ghost" size="icon" className="h-7 w-7"><RotateCcw className="h-4 w-4"/></Button>
                                         <Button onClick={() => handleDeleteSingleImage(img.id)} variant="ghost" size="icon" className="h-7 w-7 text-destructive"><Trash2 className="h-4 w-4"/></Button>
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
      <AlertDialog open={isConfirmNoPhotoOpen} onOpenChange={setIsConfirmNoPhotoOpen}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>¿Confirmar sin Foto?</AlertDialogTitle><AlertDialogDescription>Se recomienda adjuntar una foto como evidencia. ¿Continuar?</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>No</AlertDialogCancel><AlertDialogAction onClick={() => { setIsConfirmNoPhotoOpen(false); proceedWithSave(); }}>Sí, Continuar</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
      <AlertDialog open={isConfirmDeletePhotoOpen} onOpenChange={setIsConfirmDeletePhotoOpen}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>¿Eliminar Foto?</AlertDialogTitle></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={confirmDeletePhoto} className={buttonVariants({variant: "destructive"})}>Sí, Eliminar</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    </ProtectedRouteClient>
  );
}

function getReadingStatus(hasReading: boolean, hasPhoto: boolean): ReadingStatus {
    if (hasReading && hasPhoto) return 'completo';
    if (hasReading || hasPhoto) return 'parcial';
    return 'pendiente';
}
