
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
import FacturacionAguaHeader from '@/components/facturacion-agua/FacturacionAguaHeader';
import CondominioNotSelectedView from '@/components/facturacion-agua/CondominioNotSelectedView';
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

  const currentDepartamento = React.useMemo(() =>
    registeredDepartamentos.find(d => d.id === selectedDepartamentoId),
    [selectedDepartamentoId, registeredDepartamentos]
  );

  // Logic for PrecioM3ManagementCard (now removed) is not needed here anymore.
  // The isFormularioLecturasHabilitado can be simplified or removed if the pre-condition
  // of setting general receipt data is handled elsewhere or assumed to be true.
  // For now, assuming it's always enabled if a condominio is selected.
  const isFormularioLecturasHabilitado = !!selectedCondominio;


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
        allDepts.sort((a, b) => a.nombreCompleto.localeCompare(b.nombreCompleto));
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
  const handleRetakeOrReuploadAnterior = () => { setPreviewUrlAnterior(null); setSelectedFileAnterior(null); if (fileInputRefAnterior.current) fileInputRefAnterior.current.value = ""; if (fileInputCaptureRefAnterior.current) fileInputCaptureRefAnterior.current.value = ""; };

  const handleSubmitLecturaDepto = async () => {
    if (!selectedDepartamentoId || !currentDepartamento || !selectedCondominio?.id) { toast({ title: "Error", description: "Selecciona condominio y depto.", variant: "destructive" }); return; }
    if (!isFormularioLecturasHabilitado) { toast({ title: "Error", description: "El formulario no está habilitado (puede que falte configurar datos generales del recibo).", variant: "destructive" }); return; }
    if (!meterReading.trim() && (!showLecturaAnterior || !meterReadingAnterior.trim())) { toast({ title: "Error", description: "Ingresa lectura actual o anterior.", variant: "destructive" }); return; }

    setIsSubmittingLecturaDepto(true);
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
          await new Promise<void>((resolve, reject) => { uploadTask.on('state_changed', () => { }, reject, async () => { try { dataToSave.url_foto_lectura_actual = await getDownloadURL(uploadTask.snapshot.ref); dataToSave.fecha_foto_lectura_actual = Timestamp.now(); resolve(); } catch (error) { reject(error); } }); });
        } else if (!dataToSave.url_foto_lectura_actual && currentDepartamento.url_foto_lectura_actual && meterReading === currentDepartamento.lectura_actual_contometro?.toString()) {
          // Keep existing photo if reading hasn't changed and no new file is selected
          dataToSave.url_foto_lectura_actual = currentDepartamento.url_foto_lectura_actual;
          dataToSave.fecha_foto_lectura_actual = currentDepartamento.fecha_foto_lectura_actual;
        } else if (!selectedFile && dataToSave.url_foto_lectura_actual === undefined) { // Explicitly clear if no file and not keeping old
           dataToSave.url_foto_lectura_actual = null;
           dataToSave.fecha_foto_lectura_actual = null;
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
          await new Promise<void>((resolve, reject) => { uploadTaskAnterior.on('state_changed', () => { }, reject, async () => { try { dataToSave.url_foto_lectura_anterior = await getDownloadURL(uploadTaskAnterior.snapshot.ref); dataToSave.fecha_foto_lectura_anterior = fechaLecturaAnteriorSeleccionada ? Timestamp.fromDate(fechaLecturaAnteriorSeleccionada) : Timestamp.now(); resolve(); } catch (error) { reject(error); } }); });
        } else if (!dataToSave.url_foto_lectura_anterior && currentDepartamento.url_foto_lectura_anterior && meterReadingAnterior === currentDepartamento.lectura_anterior_contometro?.toString()) {
            dataToSave.url_foto_lectura_anterior = currentDepartamento.url_foto_lectura_anterior;
            dataToSave.fecha_foto_lectura_anterior = currentDepartamento.fecha_foto_lectura_anterior;
        } else if (!selectedFileAnterior && dataToSave.url_foto_lectura_anterior === undefined) {
            dataToSave.url_foto_lectura_anterior = null;
            dataToSave.fecha_foto_lectura_anterior = null;
        }

      } else if (!showLecturaAnterior) {
        dataToSave.lectura_anterior_contometro = null as any; dataToSave.fecha_lectura_anterior = null as any;
        dataToSave.url_foto_lectura_anterior = null as any; dataToSave.fecha_foto_lectura_anterior = null as any;
        anteriorReadingWasSavedInThisOperation = false; // Ensure this reflects the intention to clear
      }

      if (Object.keys(dataToSave).length > 0) {
        await updateDoc(departamentoDocRef, dataToSave);
        toast({ title: "Lectura(s) Guardada(s)", description: `Lectura(s) para depto. ${currentDepartamento.numeroDepto} guardada(s).` });

        // Update local state for immediate UI feedback
        setRegisteredDepartamentos(prev => prev.map(dep =>
          dep.id === selectedDepartamentoId
            ? {
              ...dep,
              lectura_actual_contometro: actualReadingWasSavedInThisOperation ? parseFloat(meterReading) : dep.lectura_actual_contometro,
              fecha_lectura_actual: actualReadingWasSavedInThisOperation ? Timestamp.now() : dep.fecha_lectura_actual,
              url_foto_lectura_actual: dataToSave.url_foto_lectura_actual !== undefined ? dataToSave.url_foto_lectura_actual : dep.url_foto_lectura_actual,
              fecha_foto_lectura_actual: dataToSave.fecha_foto_lectura_actual !== undefined ? dataToSave.fecha_foto_lectura_actual : dep.fecha_foto_lectura_actual,

              lectura_anterior_contometro: showLecturaAnterior && anteriorReadingWasSavedInThisOperation ? parseFloat(meterReadingAnterior) : (!showLecturaAnterior ? null : dep.lectura_anterior_contometro),
              fecha_lectura_anterior: showLecturaAnterior && anteriorReadingWasSavedInThisOperation ? (fechaLecturaAnteriorSeleccionada ? Timestamp.fromDate(fechaLecturaAnteriorSeleccionada) : Timestamp.now()) : (!showLecturaAnterior ? null : dep.fecha_lectura_anterior),
              url_foto_lectura_anterior: showLecturaAnterior && dataToSave.url_foto_lectura_anterior !== undefined ? dataToSave.url_foto_lectura_anterior : (!showLecturaAnterior ? null : dep.url_foto_lectura_anterior),
              fecha_foto_lectura_anterior: showLecturaAnterior && dataToSave.fecha_foto_lectura_anterior !== undefined ? dataToSave.fecha_foto_lectura_anterior : (!showLecturaAnterior ? null : dep.fecha_foto_lectura_anterior),

              tieneLecturaActual: actualReadingWasSavedInThisOperation ? true : dep.tieneLecturaActual,
              tieneLecturaAnterior: showLecturaAnterior && anteriorReadingWasSavedInThisOperation ? true : (!showLecturaAnterior ? false : dep.tieneLecturaAnterior),
            }
            : dep
        ));
        // Clear form fields AFTER successful save and local state update
        // setMeterReading(""); handleRetakeOrReupload();
        // setMeterReadingAnterior(""); handleRetakeOrReuploadAnterior(); setFechaLecturaAnteriorSeleccionada(undefined);
        // setShowLecturaAnterior(false); // Optionally reset this
        // Consider not resetting if user might want to immediately see the saved values or make another quick edit.
        // For now, the useEffect that listens to currentDepartamento will repopulate with the (now updated) Firestore data.

      } else {
        toast({ title: "Sin cambios", description: "No se ingresaron datos nuevos para guardar.", variant: "default" });
      }
    } catch (error: any) {
      console.error("Error saving reading:", error); toast({ title: "Error al Guardar Lectura(s)", description: `Error: ${error.message}`, variant: "destructive" });
    } finally {
      setIsSubmittingLecturaDepto(false);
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
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-6 w-6 text-primary" />
                  Condominio Activo: {selectedCondominio.nombre}
                </CardTitle>
                <CardDescription>
                  {selectedCondominio.direccion}
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className={cn("max-w-2xl mx-auto w-full shadow-lg rounded-2xl transition-opacity duration-300", {
              'opacity-100': isFormularioLecturasHabilitado,
              'opacity-50 pointer-events-none': !isFormularioLecturasHabilitado
            })}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">Registrar Lectura de Contómetro Departamental</CardTitle>
                <CardDescription className="text-sm">
                  {!isFormularioLecturasHabilitado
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
                  isFormularioHabilitado={isFormularioLecturasHabilitado}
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

