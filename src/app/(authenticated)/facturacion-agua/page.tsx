
"use client";
import * as React from 'react';
import { Loader2 } from "lucide-react";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db, storage } from '@/lib/firebase'; 
import { collection, getDocs, query as firestoreQuery, doc, updateDoc, Timestamp } from 'firebase/firestore';
import { ref as storageFirebaseRef, uploadBytesResumable, getDownloadURL } from 'firebase/storage'; 
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";

// Import presentational components
import FacturacionAguaHeader from '@/components/facturacion-agua/FacturacionAguaHeader';
import CondominioNotSelectedView from '@/components/facturacion-agua/CondominioNotSelectedView';
import FacturacionAguaForm from '@/components/facturacion-agua/FacturacionAguaForm';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

export interface DepartamentoInfo {
  id: string; 
  etapaId: string;
  torreId: string;
  nombreCompleto: string; 
  etapaNombre?: string;
  torreNombre?: string;
  numeroDepto?: string;
  propietarioNombre?: string;
}

export default function RegistroContometroPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio: isLoadingCondominioContext } = useCondominio();
  const { toast } = useToast();

  const [registeredDepartamentos, setRegisteredDepartamentos] = React.useState<DepartamentoInfo[]>([]);
  const [isLoadingDepartamentos, setIsLoadingDepartamentos] = React.useState(true);
  const [selectedDepartamentoId, setSelectedDepartamentoId] = React.useState<string | undefined>();
  
  // Estados para lectura actual
  const [meterReading, setMeterReading] = React.useState<string>("");
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [hasCameraPermission, setHasCameraPermission] = React.useState<boolean | null>(null);
  const [isCameraActive, setIsCameraActive] = React.useState<boolean>(false);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Estados para lectura anterior
  const [showLecturaAnterior, setShowLecturaAnterior] = React.useState<boolean>(false);
  const [meterReadingAnterior, setMeterReadingAnterior] = React.useState<string>("");
  const [selectedFileAnterior, setSelectedFileAnterior] = React.useState<File | null>(null);
  const [previewUrlAnterior, setPreviewUrlAnterior] = React.useState<string | null>(null);
  const fileInputRefAnterior = React.useRef<HTMLInputElement>(null);
  const [fechaLecturaAnteriorSeleccionada, setFechaLecturaAnteriorSeleccionada] = React.useState<Date | undefined>();


  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false);


  const currentDepartamento = React.useMemo(() =>
    registeredDepartamentos.find(d => d.id === selectedDepartamentoId),
    [selectedDepartamentoId, registeredDepartamentos]
  );

  React.useEffect(() => {
    if (!selectedCondominio || !selectedCondominio.id) {
      setIsLoadingDepartamentos(false);
      setRegisteredDepartamentos([]);
      setSelectedDepartamentoId(undefined);
      return;
    }
    
    const fetchRegisteredDepartamentos = async () => {
      setIsLoadingDepartamentos(true);
      const allDepts: DepartamentoInfo[] = [];
      try {
        const etapasCollectionRef = collection(db, "condominios", selectedCondominio.id!, "etapas");
        const etapasSnapshot = await getDocs(etapasCollectionRef);
        for (const etapaDoc of etapasSnapshot.docs) {
          const etapaData = etapaDoc.data();
          const torresCollectionRef = collection(db, "condominios", selectedCondominio.id!, "etapas", etapaDoc.id, "torres");
          const torresSnapshot = await getDocs(torresCollectionRef);
          for (const torreDoc of torresSnapshot.docs) {
            const torreData = torreDoc.data();
            const deptosCollectionRef = collection(db, "condominios", selectedCondominio.id!, "etapas", etapaDoc.id, "torres", torreDoc.id, "departamentos");
            const deptosSnapshot = await getDocs(deptosCollectionRef);
            deptosSnapshot.forEach((deptoDocSnap) => {
              const data = deptoDocSnap.data() as FirestoreDepartamentoData;
              const etapaDisplay = etapaData.nombre?.replace(/^Etapa\s+/i, '').trim() || 'N/A';
              const torreDisplay = torreData.nombre?.replace(/^Torre\s+/i, '').trim() || 'N/A';
              allDepts.push({
                id: deptoDocSnap.id,
                etapaId: etapaDoc.id,
                torreId: torreDoc.id,
                etapaNombre: etapaDisplay,
                torreNombre: torreDisplay,
                numeroDepto: data.numero,
                propietarioNombre: data.propietarioNombre,
                nombreCompleto: `Etapa ${etapaDisplay} - Torre ${torreDisplay} - Depto ${data.numero} (${data.propietarioNombre})`
              });
            });
          }
        }
        allDepts.sort((a,b) => a.nombreCompleto.localeCompare(b.nombreCompleto));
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

  const requestCameraPermission = async () => {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        setHasCameraPermission(true);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        return stream; 
      } catch (error) {
        console.error('Error accessing camera:', error);
        setHasCameraPermission(false);
        toast({
          variant: 'destructive',
          title: 'Acceso a Cámara Denegado',
          description: 'Por favor, habilita los permisos de cámara en tu navegador.',
        });
        return null;
      }
    } else {
      setHasCameraPermission(false);
      toast({ variant: 'destructive', title: 'Cámara no Soportada', description: 'Tu navegador no soporta acceso a la cámara.' });
      return null;
    }
  };

  const handleActivateCamera = async () => {
    const stream = await requestCameraPermission();
    if (stream) {
      setIsCameraActive(true);
      setSelectedFile(null); 
      setPreviewUrl(null);
    }
  };

  const stopCameraStream = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false); 
  };
  
  React.useEffect(() => {
    return () => { 
      if (videoRef.current && videoRef.current.srcObject) {
          stopCameraStream();
      }
    };
  }, []);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      const file = event.target.files[0];
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      stopCameraStream(); 
    }
  };
  
  const handleFileChangeAnterior = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      const file = event.target.files[0];
      setSelectedFileAnterior(file);
      setPreviewUrlAnterior(URL.createObjectURL(file));
    }
  };

  const handleTakePhoto = () => {
    if (videoRef.current && isCameraActive) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      const context = canvas.getContext('2d');
      if (context) {
        context.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg');
        setPreviewUrl(dataUrl);
        setSelectedFile(null); 
        stopCameraStream(); 
      }
    }
  };

  const handleRetakeOrReupload = () => {
    setPreviewUrl(null);
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = ""; 
    }
    stopCameraStream(); 
  };

  const handleRetakeOrReuploadAnterior = () => {
    setPreviewUrlAnterior(null);
    setSelectedFileAnterior(null);
    if (fileInputRefAnterior.current) {
      fileInputRefAnterior.current.value = "";
    }
  };

  const handleToggleLecturaAnterior = () => {
    setShowLecturaAnterior(prev => {
      const newState = !prev;
      if (!newState) { // Si se va a ocultar
        setMeterReadingAnterior("");
        handleRetakeOrReuploadAnterior();
        setFechaLecturaAnteriorSeleccionada(undefined);
      }
      return newState;
    });
  };

  const handleSubmitReading = async () => {
    if (!selectedDepartamentoId || !currentDepartamento || !selectedCondominio?.id) {
      toast({ title: "Error", description: "Selecciona un condominio y departamento.", variant: "destructive" });
      return;
    }
    if (!meterReading.trim() && (!showLecturaAnterior || !meterReadingAnterior.trim())) {
      toast({ title: "Error", description: "Ingresa al menos la lectura actual o activa y completa la lectura anterior.", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    try {
      const departamentoDocRef = doc(
        db,
        "condominios", selectedCondominio.id,
        "etapas", currentDepartamento.etapaId,
        "torres", currentDepartamento.torreId,
        "departamentos", selectedDepartamentoId
      );

      const dataToSave: Partial<FirestoreDepartamentoData> = {};

      // Lectura Actual
      if (meterReading.trim()) {
        dataToSave.lectura_actual_contometro = parseFloat(meterReading);
        dataToSave.fecha_lectura_actual = Timestamp.now();

        let fileToUploadActual: File | Blob | null = null;
        let fileNameActual = '';
        let fileExtensionActual = '.jpg'; // Default extension

        if (selectedFile) {
          fileToUploadActual = selectedFile;
          const nameParts = selectedFile.name.split('.');
          if (nameParts.length > 1) {
            const ext = nameParts.pop()?.toLowerCase();
            if (ext && ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
              fileExtensionActual = `.${ext}`;
            }
          }
          fileNameActual = `${selectedCondominio.id}_${selectedDepartamentoId}_actual_${Date.now()}${fileExtensionActual}`;
        } else if (previewUrl?.startsWith('data:image/')) { // Check if it's a data URL from camera
          const fetchRes = await fetch(previewUrl);
          fileToUploadActual = await fetchRes.blob();
          const mimeType = (fileToUploadActual as Blob).type;
          if (mimeType === 'image/png') fileExtensionActual = '.png';
          else if (mimeType === 'image/gif') fileExtensionActual = '.gif';
          else if (mimeType === 'image/webp') fileExtensionActual = '.webp';
          // Default to .jpg if not one of the above or if type is not image/*
          fileNameActual = `${selectedCondominio.id}_${selectedDepartamentoId}_actual_${Date.now()}${fileExtensionActual}`;
        }


        if (fileToUploadActual && fileNameActual) {
          const storagePath = `condominios/${selectedCondominio.id}/lecturas_agua/${currentDepartamento.etapaId}/${currentDepartamento.torreId}/${selectedDepartamentoId}/${fileNameActual}`;
          const storageRef = storageFirebaseRef(storage, storagePath);
          const uploadTask = uploadBytesResumable(storageRef, fileToUploadActual);
          await new Promise<void>((resolve, reject) => {
            uploadTask.on('state_changed', 
              () => {}, // Progress observer (optional)
              reject, // Error observer
              async () => { // Completion observer
                try {
                  dataToSave.url_foto_lectura_actual = await getDownloadURL(uploadTask.snapshot.ref);
                  dataToSave.fecha_foto_lectura_actual = Timestamp.now();
                  resolve();
                } catch (error) { reject(error); }
              }
            );
          });
        }
      }

      // Lectura Anterior (only if shown and has data)
      if (showLecturaAnterior && meterReadingAnterior.trim()) {
        dataToSave.lectura_anterior_contometro = parseFloat(meterReadingAnterior);
        dataToSave.fecha_lectura_anterior = fechaLecturaAnteriorSeleccionada 
            ? Timestamp.fromDate(fechaLecturaAnteriorSeleccionada) 
            : Timestamp.now(); 

        if (selectedFileAnterior) {
          let fileNameAnterior = '';
          let fileExtensionAnterior = '.jpg'; 
          const namePartsAnterior = selectedFileAnterior.name.split('.');
          if (namePartsAnterior.length > 1) {
              const ext = namePartsAnterior.pop()?.toLowerCase();
              if (ext && ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
                fileExtensionAnterior = `.${ext}`;
              }
          }
          fileNameAnterior = `${selectedCondominio.id}_${selectedDepartamentoId}_anterior_${Date.now()}${fileExtensionAnterior}`;
          
          const storagePathAnterior = `condominios/${selectedCondominio.id}/lecturas_agua/${currentDepartamento.etapaId}/${currentDepartamento.torreId}/${selectedDepartamentoId}/${fileNameAnterior}`;
          const storageRefAnterior = storageFirebaseRef(storage, storagePathAnterior);
          const uploadTaskAnterior = uploadBytesResumable(storageRefAnterior, selectedFileAnterior);

          await new Promise<void>((resolve, reject) => {
              uploadTaskAnterior.on('state_changed', () => {}, reject, async () => {
                try {
                  dataToSave.url_foto_lectura_anterior = await getDownloadURL(uploadTaskAnterior.snapshot.ref);
                  dataToSave.fecha_foto_lectura_anterior = fechaLecturaAnteriorSeleccionada 
                      ? Timestamp.fromDate(fechaLecturaAnteriorSeleccionada) 
                      : Timestamp.now();
                  resolve();
                } catch (error) { reject(error); }
              });
            });
        }
      } else if (!showLecturaAnterior) { // If section is hidden, ensure fields are cleared in Firestore if they exist
        dataToSave.lectura_anterior_contometro = null as any; // Or use deleteField() if appropriate
        dataToSave.fecha_lectura_anterior = null as any;
        dataToSave.url_foto_lectura_anterior = null as any;
        dataToSave.fecha_foto_lectura_anterior = null as any;
      }
      
      if (Object.keys(dataToSave).length > 0) {
        await updateDoc(departamentoDocRef, dataToSave);
        toast({ title: "Lectura(s) Guardada(s)", description: `Lectura(s) para depto. ${currentDepartamento.numeroDepto} guardada(s).` });
      } else {
        toast({ title: "Sin cambios", description: "No se ingresaron datos nuevos para guardar.", variant: "default" });
      }
      
      setMeterReading("");
      handleRetakeOrReupload();
      if (!showLecturaAnterior) { // Keep anterior fields if section was shown and submitted
        setMeterReadingAnterior("");
        handleRetakeOrReuploadAnterior();
        setFechaLecturaAnteriorSeleccionada(undefined);
      }
      // setShowLecturaAnterior(false); // Optionally hide anterior section after submit
    } catch (error: any) {
      console.error("Error saving reading to Firestore:", error);
      toast({ title: "Error al Guardar Lectura(s)", description: `Error: ${error.message}`, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <FacturacionAguaHeader />
      <Card className="max-w-2xl mx-auto w-full shadow-lg rounded-2xl">
        <CardHeader>
          <CardTitle>Registrar Lectura de Contómetro</CardTitle>
          <CardDescription>
            Selecciona el departamento, ingresa las lecturas (actual y/o anterior) y adjunta las fotos correspondientes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoadingCondominioContext ? (
            <div className="flex items-center justify-center h-32"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
          ) : !selectedCondominio || !selectedCondominio.id ? (
            <CondominioNotSelectedView role={role} />
          ) : (
            <FacturacionAguaForm
              registeredDepartamentos={registeredDepartamentos}
              isLoadingDepartamentos={isLoadingDepartamentos}
              selectedDepartamentoId={selectedDepartamentoId}
              setSelectedDepartamentoId={setSelectedDepartamentoId}
              
              meterReading={meterReading}
              setMeterReading={setMeterReading}
              previewUrl={previewUrl}
              selectedFile={selectedFile}
              handleFileChange={handleFileChange}
              fileInputRef={fileInputRef}
              isCameraActive={isCameraActive}
              handleActivateCamera={handleActivateCamera}
              hasCameraPermission={hasCameraPermission}
              videoRef={videoRef}
              handleTakePhoto={handleTakePhoto}
              handleRetakeOrReupload={handleRetakeOrReupload}
              
              showLecturaAnterior={showLecturaAnterior}
              handleToggleLecturaAnterior={handleToggleLecturaAnterior}
              meterReadingAnterior={meterReadingAnterior}
              setMeterReadingAnterior={setMeterReadingAnterior}
              previewUrlAnterior={previewUrlAnterior}
              selectedFileAnterior={selectedFileAnterior}
              handleFileChangeAnterior={handleFileChangeAnterior}
              fileInputRefAnterior={fileInputRefAnterior}
              handleRetakeOrReuploadAnterior={handleRetakeOrReuploadAnterior}
              fechaLecturaAnteriorSeleccionada={fechaLecturaAnteriorSeleccionada}
              setFechaLecturaAnteriorSeleccionada={setFechaLecturaAnteriorSeleccionada}
              
              handleSubmitReading={handleSubmitReading}
              isSubmitting={isSubmitting}
              condominioNombre={selectedCondominio.nombre}
              condominioId={selectedCondominio.id}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

