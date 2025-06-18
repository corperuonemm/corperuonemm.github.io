
"use client";
import * as React from 'react';
import { Loader2, Building2 } from "lucide-react"; 
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db, storage } from '@/lib/firebase'; 
import { collection, getDocs, query as firestoreQuery, doc, updateDoc, Timestamp, setDoc, getDoc } from 'firebase/firestore';
import { ref as storageFirebaseRef, uploadBytesResumable, getDownloadURL } from 'firebase/storage'; 
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import { useIsMobile } from '@/hooks/use-mobile'; 

import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import CondominioNotSelectedView from '@/components/facturacion-agua/CondominioNotSelectedView';
import PrecioM3ManagementCard from '@/components/facturacion-agua/PrecioM3ManagementCard';
import FacturacionAguaForm from '@/components/facturacion-agua/FacturacionAguaForm';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { cn } from '@/lib/utils';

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
}

interface DocumentoMesConceptos {
  precioAguaM3?: number | null;
  precioAguaUpdatedAt?: Timestamp;
}


export default function RegistroContometroPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio: isLoadingCondominioContext } = useCondominio();
  const { toast } = useToast();
  const isMobile = useIsMobile(); 

  const [registeredDepartamentos, setRegisteredDepartamentos] = React.useState<DepartamentoInfo[]>([]);
  const [isLoadingDepartamentos, setIsLoadingDepartamentos] = React.useState(true);
  const [selectedDepartamentoId, setSelectedDepartamentoId] = React.useState<string | undefined>();
  
  const [precioM3, setPrecioM3] = React.useState<number | null>(null); 
  const [inputPrecioM3, setInputPrecioM3] = React.useState<string>(""); 
  const [isPrecioM3Establecido, setIsPrecioM3Establecido] = React.useState<boolean>(false);
  const [isLoadingPrecioM3, setIsLoadingPrecioM3] = React.useState<boolean>(true);
  const [isGuardandoPrecioM3, setIsGuardandoPrecioM3] = React.useState<boolean>(false);
  const [isEditingPrecioM3, setIsEditingPrecioM3] = React.useState<boolean>(false);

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

  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false);

  const currentDepartamento = React.useMemo(() =>
    registeredDepartamentos.find(d => d.id === selectedDepartamentoId),
    [selectedDepartamentoId, registeredDepartamentos]
  );

  const fetchPrecioAgua = React.useCallback(async () => {
    if (!selectedCondominio?.id) {
      setPrecioM3(null); setInputPrecioM3(""); setIsPrecioM3Establecido(false); setIsLoadingPrecioM3(false); setIsEditingPrecioM3(true); 
      return;
    }
    setIsLoadingPrecioM3(true);
    const today = new Date();
    const year = today.getFullYear();
    const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    const precioDocPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}`;

    try {
      const docRef = doc(db, precioDocPath);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data() as DocumentoMesConceptos;
        if (data.precioAguaM3 !== undefined && data.precioAguaM3 !== null && !isNaN(data.precioAguaM3)) {
          setPrecioM3(data.precioAguaM3);
          setInputPrecioM3(data.precioAguaM3.toString()); 
          setIsPrecioM3Establecido(true);
          setIsEditingPrecioM3(false);
        } else {
          setPrecioM3(null); setInputPrecioM3(""); setIsPrecioM3Establecido(false); setIsEditingPrecioM3(true);
        }
      } else {
        setPrecioM3(null); setInputPrecioM3(""); setIsPrecioM3Establecido(false); setIsEditingPrecioM3(true);
      }
    } catch (error) {
      console.error("Error fetching precio del agua:", error);
      toast({ title: "Error al Cargar Precio del Agua", variant: "destructive" });
      setPrecioM3(null); setInputPrecioM3(""); setIsPrecioM3Establecido(false); setIsEditingPrecioM3(true);
    } finally {
      setIsLoadingPrecioM3(false);
    }
  }, [selectedCondominio?.id, toast]);

  React.useEffect(() => {
    fetchPrecioAgua();
  }, [fetchPrecioAgua]);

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
                id: deptoDocSnap.id, etapaId: etapaDoc.id, torreId: torreDoc.id, etapaNombre: etapaDisplay, torreNombre: torreDisplay,
                numeroDepto: data.numero, propietarioNombre: data.propietarioNombre,
                nombreCompleto: `Etapa ${etapaDisplay} - Torre ${torreDisplay} - Depto ${data.numero} (${data.propietarioNombre})`,
                tieneLecturaActual: data.lectura_actual_contometro !== undefined && data.lectura_actual_contometro !== null,
                tieneLecturaAnterior: data.lectura_anterior_contometro !== undefined && data.lectura_anterior_contometro !== null,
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

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      const file = event.target.files[0]; setSelectedFile(file); setPreviewUrl(URL.createObjectURL(file));
    }
  };
  
  const handleFileChangeAnterior = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      const file = event.target.files[0]; setSelectedFileAnterior(file); setPreviewUrlAnterior(URL.createObjectURL(file));
    }
  };

  const handleRetakeOrReupload = () => {
    setPreviewUrl(null); setSelectedFile(null); 
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (fileInputCaptureRef.current) fileInputCaptureRef.current.value = "";
  };

  const handleRetakeOrReuploadAnterior = () => {
    setPreviewUrlAnterior(null); setSelectedFileAnterior(null); 
    if (fileInputRefAnterior.current) fileInputRefAnterior.current.value = "";
    if (fileInputCaptureRefAnterior.current) fileInputCaptureRefAnterior.current.value = "";
  };

  const handleToggleLecturaAnterior = () => {
    setShowLecturaAnterior(prev => {
      const newState = !prev; if (!newState) { setMeterReadingAnterior(""); handleRetakeOrReuploadAnterior(); setFechaLecturaAnteriorSeleccionada(undefined); } return newState;
    });
  };

  const handleGuardarPrecioM3 = async () => {
    if (!selectedCondominio?.id) { toast({ title: "Error", description: "Selecciona un condominio.", variant: "destructive" }); return; }
    const precioNum = parseFloat(inputPrecioM3); 
    if (isNaN(precioNum) || precioNum <= 0) { toast({ title: "Precio Inválido", description: "El precio por m³ debe ser un número positivo.", variant: "destructive" }); return; }

    setIsGuardandoPrecioM3(true);
    const today = new Date(); const year = today.getFullYear(); const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    const precioDocPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}`;
    
    try {
      await setDoc(doc(db, precioDocPath), { precioAguaM3: precioNum, precioAguaUpdatedAt: Timestamp.now() }, { merge: true });
      setPrecioM3(precioNum); 
      setIsPrecioM3Establecido(true); 
      setIsEditingPrecioM3(false);
      toast({ title: "Precio Guardado", description: `Precio por m³: S/ ${precioNum.toString()} por m³` }); 
    } catch (error: any) {
      console.error("Error guardando precio del agua:", error);
      toast({ title: "Error al Guardar Precio", description: error.message, variant: "destructive" });
    } finally {
      setIsGuardandoPrecioM3(false);
    }
  };

  const handleEditPrecio = () => {
    setIsEditingPrecioM3(true);
    setInputPrecioM3(precioM3 ? precioM3.toString() : ""); 
  };

  const handleCancelEditPrecio = () => {
    setIsEditingPrecioM3(false);
    setInputPrecioM3(precioM3 ? precioM3.toString() : ""); 
  };

  const handleEliminarPrecioM3 = async () => {
    if (!selectedCondominio?.id) return;
    setIsGuardandoPrecioM3(true); 
    const today = new Date(); const year = today.getFullYear(); const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    const precioDocPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}`;
    try {
      await setDoc(doc(db, precioDocPath), { precioAguaM3: null, precioAguaUpdatedAt: Timestamp.now() }, { merge: true });
      setPrecioM3(null); setInputPrecioM3(""); setIsPrecioM3Establecido(false); setIsEditingPrecioM3(true); 
      toast({ title: "Precio Eliminado", description: "El precio por m³ ha sido eliminado. Puedes ingresar uno nuevo." });
    } catch (error: any) {
      console.error("Error eliminando precio del agua:", error);
      toast({ title: "Error al Eliminar Precio", description: error.message, variant: "destructive" });
    } finally {
      setIsGuardandoPrecioM3(false);
    }
  };
  
  const isFormularioLecturasHabilitado = isPrecioM3Establecido && !isEditingPrecioM3 && !isLoadingPrecioM3;

  const handleSubmitReading = async () => {
    if (!selectedDepartamentoId || !currentDepartamento || !selectedCondominio?.id) { toast({ title: "Error", description: "Selecciona condominio y depto.", variant: "destructive" }); return; }
    if (!isPrecioM3Establecido) { toast({ title: "Error", description: "Establece precio por m³.", variant: "destructive" }); return; }
    if (!meterReading.trim() && (!showLecturaAnterior || !meterReadingAnterior.trim())) { toast({ title: "Error", description: "Ingresa lectura actual o anterior.", variant: "destructive" }); return; }

    setIsSubmitting(true);
    try {
      const departamentoDocRef = doc(db, "condominios", selectedCondominio.id, "etapas", currentDepartamento.etapaId, "torres", currentDepartamento.torreId, "departamentos", selectedDepartamentoId);
      const dataToSave: Partial<FirestoreDepartamentoData> = {};
      let actualReadingWasSavedInThisOperation = false;
      let anteriorReadingWasSavedInThisOperation = false;

      if (meterReading.trim()) {
        dataToSave.lectura_actual_contometro = parseFloat(meterReading); dataToSave.fecha_lectura_actual = Timestamp.now();
        actualReadingWasSavedInThisOperation = true;
        if (selectedFile) { 
          let fileNameActual = ''; let fileExtensionActual = '.jpg'; const nameParts = selectedFile.name.split('.');
          if (nameParts.length > 1) { const ext = nameParts.pop()?.toLowerCase(); if (ext && ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) fileExtensionActual = `.${ext}`; }
          fileNameActual = `${selectedCondominio.id}_${selectedDepartamentoId}_actual_${Date.now()}${fileExtensionActual}`;
          const storagePath = `condominios/${selectedCondominio.id}/lecturas_agua/${currentDepartamento.etapaId}/${currentDepartamento.torreId}/${selectedDepartamentoId}/${fileNameActual}`;
          const storageRef = storageFirebaseRef(storage, storagePath); const uploadTask = uploadBytesResumable(storageRef, selectedFile);
          await new Promise<void>((resolve, reject) => { uploadTask.on('state_changed', () => {}, reject, async () => { try { dataToSave.url_foto_lectura_actual = await getDownloadURL(uploadTask.snapshot.ref); dataToSave.fecha_foto_lectura_actual = Timestamp.now(); resolve(); } catch (error) { reject(error); } }); });
        }
      }

      if (showLecturaAnterior && meterReadingAnterior.trim()) {
        dataToSave.lectura_anterior_contometro = parseFloat(meterReadingAnterior); dataToSave.fecha_lectura_anterior = fechaLecturaAnteriorSeleccionada ? Timestamp.fromDate(fechaLecturaAnteriorSeleccionada) : Timestamp.now(); 
        anteriorReadingWasSavedInThisOperation = true;
        if (selectedFileAnterior) { 
          let fileNameAnterior = ''; let fileExtensionAnterior = '.jpg'; const namePartsAnterior = selectedFileAnterior.name.split('.');
          if (namePartsAnterior.length > 1) { const ext = namePartsAnterior.pop()?.toLowerCase(); if (ext && ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) fileExtensionAnterior = `.${ext}`; }
          fileNameAnterior = `${selectedCondominio.id}_${selectedDepartamentoId}_anterior_${Date.now()}${fileExtensionAnterior}`;
          const storagePathAnterior = `condominios/${selectedCondominio.id}/lecturas_agua/${currentDepartamento.etapaId}/${currentDepartamento.torreId}/${selectedDepartamentoId}/${fileNameAnterior}`;
          const storageRefAnterior = storageFirebaseRef(storage, storagePathAnterior); const uploadTaskAnterior = uploadBytesResumable(storageRefAnterior, selectedFileAnterior);
          await new Promise<void>((resolve, reject) => { uploadTaskAnterior.on('state_changed', () => {}, reject, async () => { try { dataToSave.url_foto_lectura_anterior = await getDownloadURL(uploadTaskAnterior.snapshot.ref); dataToSave.fecha_foto_lectura_anterior = fechaLecturaAnteriorSeleccionada ? Timestamp.fromDate(fechaLecturaAnteriorSeleccionada) : Timestamp.now(); resolve(); } catch (error) { reject(error); } }); });
        }
      } else if (!showLecturaAnterior) { 
        dataToSave.lectura_anterior_contometro = null as any; dataToSave.fecha_lectura_anterior = null as any;
        dataToSave.url_foto_lectura_anterior = null as any; dataToSave.fecha_foto_lectura_anterior = null as any;
        anteriorReadingWasSavedInThisOperation = false; 
      }
      
      if (Object.keys(dataToSave).length > 0) { 
        await updateDoc(departamentoDocRef, dataToSave); 
        toast({ title: "Lectura(s) Guardada(s)", description: `Lectura(s) para depto. ${currentDepartamento.numeroDepto} guardada(s).` });
        
        setMeterReading(""); 
        handleRetakeOrReupload();
        setMeterReadingAnterior(""); 
        handleRetakeOrReuploadAnterior(); 
        setFechaLecturaAnteriorSeleccionada(undefined);

        setRegisteredDepartamentos(prev => prev.map(dep => 
            dep.id === selectedDepartamentoId 
              ? { 
                  ...dep, 
                  tieneLecturaActual: actualReadingWasSavedInThisOperation ? true : dep.tieneLecturaActual,
                  tieneLecturaAnterior: anteriorReadingWasSavedInThisOperation ? true : dep.tieneLecturaAnterior,
                } 
              : dep
        ));

      } else { 
        toast({ title: "Sin cambios", description: "No se ingresaron datos nuevos.", variant: "default" }); 
      }
    } catch (error: any) {
      console.error("Error saving reading:", error); toast({ title: "Error al Guardar Lectura(s)", description: `Error: ${error.message}`, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const allowedRolesForPage: ("gerente" | "supervisor" | "administrador" | "agente_lecturas")[] = ['gerente', 'supervisor', 'administrador', 'agente_lecturas'];


  return (
    <ProtectedRouteClient allowedRoles={allowedRolesForPage}>
      <div className="flex flex-col gap-6">
        {isLoadingCondominioContext ? (
          <div className="flex flex-col items-center justify-center h-64"><Loader2 className="h-12 w-12 animate-spin text-primary mb-4" /><p className="text-muted-foreground">Cargando...</p></div>
        ) : !selectedCondominio || !selectedCondominio.id ? (
          <Card className="max-w-2xl mx-auto w-full shadow-lg rounded-2xl"><CardContent className="pt-6"><CondominioNotSelectedView role={role} /></CardContent></Card>
        ) : (
          <>
            <Card className="max-w-2xl mx-auto w-full shadow-lg rounded-2xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-6 w-6 text-primary"/>
                  Condominio Activo: {selectedCondominio.nombre}
                </CardTitle>
                <CardDescription>
                  {selectedCondominio.direccion}
                </CardDescription>
              </CardHeader>
            </Card>

            <PrecioM3ManagementCard
              selectedCondominioName={selectedCondominio.nombre}
              isLoadingPrecioM3={isLoadingPrecioM3}
              isPrecioM3Establecido={isPrecioM3Establecido}
              isEditingPrecioM3={isEditingPrecioM3}
              precioM3={precioM3}
              inputPrecioM3={inputPrecioM3}
              onInputPrecioM3Change={setInputPrecioM3}
              isGuardandoPrecioM3={isGuardandoPrecioM3}
              onGuardarPrecioM3={handleGuardarPrecioM3}
              onEditPrecio={handleEditPrecio}
              onCancelEditPrecio={handleCancelEditPrecio}
              onEliminarPrecioM3={handleEliminarPrecioM3}
            />

            <Card className={cn("max-w-2xl mx-auto w-full shadow-lg rounded-2xl transition-opacity duration-300", {
              'opacity-100': isFormularioLecturasHabilitado,
              'opacity-50 pointer-events-none': !isFormularioLecturasHabilitado || isLoadingPrecioM3
            })}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">Registrar Lectura de Contómetro</CardTitle>
                <CardDescription className="text-sm">
                  {!isPrecioM3Establecido && !isLoadingPrecioM3 ? "Debes establecer el precio por m³ antes de registrar lecturas." :
                  isEditingPrecioM3 && !isLoadingPrecioM3 ? "Guarda o cancela la edición del precio para registrar lecturas." :
                    "Selecciona el departamento, ingresa las lecturas y adjunta las fotos."
                  }
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FacturacionAguaForm
                  registeredDepartamentos={registeredDepartamentos} isLoadingDepartamentos={isLoadingDepartamentos}
                  selectedDepartamentoId={selectedDepartamentoId} setSelectedDepartamentoId={setSelectedDepartamentoId}
                  
                  meterReading={meterReading} setMeterReading={setMeterReading} previewUrl={previewUrl} 
                  handleFileChange={handleFileChange} 
                  fileInputRef={fileInputRef} 
                  fileInputCaptureRef={fileInputCaptureRef} 
                  handleRetakeOrReupload={handleRetakeOrReupload}
                  
                  showLecturaAnterior={showLecturaAnterior} handleToggleLecturaAnterior={handleToggleLecturaAnterior}
                  meterReadingAnterior={meterReadingAnterior} setMeterReadingAnterior={setMeterReadingAnterior}
                  previewUrlAnterior={previewUrlAnterior} 
                  handleFileChangeAnterior={handleFileChangeAnterior} 
                  fileInputRefAnterior={fileInputRefAnterior} 
                  fileInputCaptureRefAnterior={fileInputCaptureRefAnterior} 
                  handleRetakeOrReuploadAnterior={handleRetakeOrReuploadAnterior}
                  fechaLecturaAnteriorSeleccionada={fechaLecturaAnteriorSeleccionada}
                  setFechaLecturaAnteriorSeleccionada={setFechaLecturaAnteriorSeleccionada}
                  
                  handleSubmitReading={handleSubmitReading} isSubmitting={isSubmitting}
                  condominioNombre={selectedCondominio.nombre} condominioId={selectedCondominio.id}
                  isFormularioHabilitado={isFormularioLecturasHabilitado && !isLoadingPrecioM3}
                  isMobile={isMobile} 
                />
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </ProtectedRouteClient>
  );
}
