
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
// PrecioM3ManagementCard import is no longer needed here if the component is removed
// import PrecioM3ManagementCard from '@/components/facturacion-agua/PrecioM3ManagementCard'; 
import type { DatosReciboAgua } from '@/components/facturacion-agua/PrecioM3ManagementCard';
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
  // Campos de Firestore para el consumo registrado
  lectura_actual_contometro?: number | null;
  lectura_anterior_contometro?: number | null;
  fecha_lectura_actual?: Timestamp | null;
  fecha_lectura_anterior?: Timestamp | null;
  url_foto_lectura_actual?: string | null;
  url_foto_lectura_anterior?: string | null;
  fecha_foto_lectura_actual?: Timestamp | null;
  fecha_foto_lectura_anterior?: Timestamp | null;
}

// Interfaz para el documento del mes que almacena los datos del recibo y el precio/m3 calculado
interface DocumentoMesDatosReciboAgua {
  fechaReciboAgua?: Timestamp | null;
  lecturaMedidorGeneralAnterior?: number | null;
  lecturaMedidorGeneralActual?: number | null;
  consumoMedidorGeneral?: number | null; // Calculado: Actual - Anterior
  montoTotalReciboAgua?: number | null;
  precioAguaM3Calculado?: number | null; // El precio final calculado y guardado
  datosReciboAguaUpdatedAt?: Timestamp; // Para saber cuándo se actualizaron estos datos
}


export default function RegistroContometroPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio: isLoadingCondominioContext } = useCondominio();
  const { toast } = useToast();
  const isMobile = useIsMobile(); 

  const [registeredDepartamentos, setRegisteredDepartamentos] = React.useState<DepartamentoInfo[]>([]);
  const [isLoadingDepartamentos, setIsLoadingDepartamentos] = React.useState(true);
  const [selectedDepartamentoId, setSelectedDepartamentoId] = React.useState<string | undefined>();
  
  // Estado para los datos del recibo de agua del condominio
  const [datosReciboAguaGuardados, setDatosReciboAguaGuardados] = React.useState<DatosReciboAgua | null>(null);
  const [isLoadingDatosReciboAgua, setIsLoadingDatosReciboAgua] = React.useState<boolean>(true);
  const [isEditingDatosReciboAgua, setIsEditingDatosReciboAgua] = React.useState<boolean>(false);
  const [isProcessingDatosRecibo, setIsProcessingDatosRecibo] = React.useState<boolean>(false);

  // Estados para los inputs del formulario de datos del recibo
  const [fechaReciboInput, setFechaReciboInput] = React.useState<Date | undefined>();
  const [lecturaAnteriorGeneralInput, setLecturaAnteriorGeneralInput] = React.useState<string>("");
  const [lecturaActualGeneralInput, setLecturaActualGeneralInput] = React.useState<string>("");
  const [montoReciboInput, setMontoReciboInput] = React.useState<string>("");

  // Estados para el formulario de lectura individual del departamento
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

  const fetchDatosReciboAgua = React.useCallback(async () => {
    if (!selectedCondominio?.id) {
      setDatosReciboAguaGuardados(null); setIsLoadingDatosReciboAgua(false); setIsEditingDatosReciboAgua(true);
      setFechaReciboInput(undefined); setLecturaAnteriorGeneralInput(""); setLecturaActualGeneralInput(""); setMontoReciboInput("");
      return;
    }
    setIsLoadingDatosReciboAgua(true);
    const today = new Date(); const year = today.getFullYear(); const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    const docPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}`;

    try {
      const docRef = doc(db, docPath);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data() as DocumentoMesDatosReciboAgua;
        if (data.precioAguaM3Calculado !== undefined && data.precioAguaM3Calculado !== null) {
          setDatosReciboAguaGuardados({
            fechaReciboAgua: data.fechaReciboAgua?.toDate(),
            lecturaMedidorGeneralAnterior: data.lecturaMedidorGeneralAnterior,
            lecturaMedidorGeneralActual: data.lecturaMedidorGeneralActual,
            montoTotalReciboAgua: data.montoTotalReciboAgua,
            precioAguaM3Calculado: data.precioAguaM3Calculado,
          });
          setIsEditingDatosReciboAgua(false);
          // Sincronizar inputs del form con datos guardados para edición
          setFechaReciboInput(data.fechaReciboAgua?.toDate());
          setLecturaAnteriorGeneralInput(data.lecturaMedidorGeneralAnterior?.toString() || "");
          setLecturaActualGeneralInput(data.lecturaMedidorGeneralActual?.toString() || "");
          setMontoReciboInput(data.montoTotalReciboAgua?.toString() || "");

        } else { // Hay documento del mes pero no datos completos del recibo de agua
          setDatosReciboAguaGuardados(null); setIsEditingDatosReciboAgua(true);
          setFechaReciboInput(undefined); setLecturaAnteriorGeneralInput(""); setLecturaActualGeneralInput(""); setMontoReciboInput("");
        }
      } else { // No hay documento del mes
        setDatosReciboAguaGuardados(null); setIsEditingDatosReciboAgua(true);
        setFechaReciboInput(undefined); setLecturaAnteriorGeneralInput(""); setLecturaActualGeneralInput(""); setMontoReciboInput("");
      }
    } catch (error) {
      console.error("Error fetching datos del recibo de agua:", error);
      toast({ title: "Error al Cargar Datos del Recibo", variant: "destructive" });
      setDatosReciboAguaGuardados(null); setIsEditingDatosReciboAgua(true);
    } finally {
      setIsLoadingDatosReciboAgua(false);
    }
  }, [selectedCondominio?.id, toast]);

  React.useEffect(() => {
    fetchDatosReciboAgua();
  }, [fetchDatosReciboAgua]);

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
                // Lecturas de Firestore
                lectura_actual_contometro: data.lectura_actual_contometro,
                lectura_anterior_contometro: data.lectura_anterior_contometro,
                fecha_lectura_actual: data.fecha_lectura_actual,
                fecha_lectura_anterior: data.fecha_lectura_anterior,
                url_foto_lectura_actual: data.url_foto_lectura_actual,
                url_foto_lectura_anterior: data.url_foto_lectura_anterior,
                fecha_foto_lectura_actual: data.fecha_foto_lectura_actual,
                fecha_foto_lectura_anterior: data.fecha_foto_lectura_anterior,
                // Indicadores para UI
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

  const handleGuardarDatosRecibo = async () => {
    if (!selectedCondominio?.id) { toast({ title: "Error", description: "Selecciona un condominio.", variant: "destructive" }); return; }
    
    const lectAnt = parseFloat(lecturaAnteriorGeneralInput);
    const lectAct = parseFloat(lecturaActualGeneralInput);
    const montoRec = parseFloat(montoReciboInput);

    if (isNaN(lectAnt) || isNaN(lectAct) || isNaN(montoRec) || !fechaReciboInput) {
      toast({ title: "Datos Inválidos", description: "Por favor, completa todos los campos del recibo con valores válidos.", variant: "destructive" }); return;
    }
    if (lectAct < lectAnt) {
      toast({ title: "Lecturas Inválidas", description: "La lectura actual no puede ser menor que la anterior.", variant: "destructive" }); return;
    }
    if (montoRec <= 0) {
      toast({ title: "Monto Inválido", description: "El monto del recibo debe ser positivo.", variant: "destructive" }); return;
    }

    const consumoTotal = lectAct - lectAnt;
    if (consumoTotal <= 0) {
      toast({ title: "Consumo Cero o Negativo", description: "El consumo total del condominio debe ser mayor a cero para calcular el precio.", variant: "destructive" }); return;
    }
    const precioCalculado = parseFloat((montoRec / consumoTotal).toFixed(3));

    setIsProcessingDatosRecibo(true);
    const today = new Date(); const year = today.getFullYear(); const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    const docPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}`;
    
    try {
      const dataToSave: DocumentoMesDatosReciboAgua = {
        fechaReciboAgua: Timestamp.fromDate(fechaReciboInput),
        lecturaMedidorGeneralAnterior: lectAnt,
        lecturaMedidorGeneralActual: lectAct,
        consumoMedidorGeneral: consumoTotal,
        montoTotalReciboAgua: montoRec,
        precioAguaM3Calculado: precioCalculado,
        datosReciboAguaUpdatedAt: Timestamp.now(),
      };
      await setDoc(doc(db, docPath), dataToSave, { merge: true });
      
      setDatosReciboAguaGuardados({
        fechaReciboAgua: fechaReciboInput,
        lecturaMedidorGeneralAnterior: lectAnt,
        lecturaMedidorGeneralActual: lectAct,
        montoTotalReciboAgua: montoRec,
        precioAguaM3Calculado: precioCalculado,
      });
      setIsEditingDatosReciboAgua(false);
      toast({ title: "Datos del Recibo Guardados", description: `Precio calculado: S/ ${precioCalculado.toString()} por m³` }); 
    } catch (error: any) {
      console.error("Error guardando datos del recibo:", error);
      toast({ title: "Error al Guardar Datos", description: error.message, variant: "destructive" });
    } finally {
      setIsProcessingDatosRecibo(false);
    }
  };

  const handleEditDatosRecibo = () => {
    setIsEditingDatosReciboAgua(true);
    if (datosReciboAguaGuardados) {
        setFechaReciboInput(datosReciboAguaGuardados.fechaReciboAgua ? new Date(datosReciboAguaGuardados.fechaReciboAgua) : undefined);
        setLecturaAnteriorGeneralInput(datosReciboAguaGuardados.lecturaMedidorGeneralAnterior?.toString() || "");
        setLecturaActualGeneralInput(datosReciboAguaGuardados.lecturaMedidorGeneralActual?.toString() || "");
        setMontoReciboInput(datosReciboAguaGuardados.montoTotalReciboAgua?.toString() || "");
    }
  };
  
  const handleCancelEditDatosRecibo = () => {
    setIsEditingDatosReciboAgua(false);
    if (datosReciboAguaGuardados) {
        setFechaReciboInput(datosReciboAguaGuardados.fechaReciboAgua ? new Date(datosReciboAguaGuardados.fechaReciboAgua) : undefined);
        setLecturaAnteriorGeneralInput(datosReciboAguaGuardados.lecturaMedidorGeneralAnterior?.toString() || "");
        setLecturaActualGeneralInput(datosReciboAguaGuardados.lecturaMedidorGeneralActual?.toString() || "");
        setMontoReciboInput(datosReciboAguaGuardados.montoTotalReciboAgua?.toString() || "");
    } else {
        setFechaReciboInput(undefined); setLecturaAnteriorGeneralInput(""); setLecturaActualGeneralInput(""); setMontoReciboInput("");
    }
  };

  const handleEliminarDatosRecibo = async () => {
    if (!selectedCondominio?.id) return;
    setIsProcessingDatosRecibo(true); 
    const today = new Date(); const year = today.getFullYear(); const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    const docPath = `condominios/${selectedCondominio.id}/conceptos_gasto/${currentYearMonth}`;
    try {
      await updateDoc(doc(db, docPath), {
        fechaReciboAgua: null,
        lecturaMedidorGeneralAnterior: null,
        lecturaMedidorGeneralActual: null,
        consumoMedidorGeneral: null,
        montoTotalReciboAgua: null,
        precioAguaM3Calculado: null,
        datosReciboAguaUpdatedAt: Timestamp.now(),
      });
      setDatosReciboAguaGuardados(null);
      setFechaReciboInput(undefined); setLecturaAnteriorGeneralInput(""); setLecturaActualGeneralInput(""); setMontoReciboInput("");
      setIsEditingDatosReciboAgua(true); 
      toast({ title: "Datos del Recibo Eliminados", description: "Puedes ingresar nuevos datos para el mes." });
    } catch (error: any) {
      console.error("Error eliminando datos del recibo:", error);
      toast({ title: "Error al Eliminar Datos", description: error.message, variant: "destructive" });
    } finally {
      setIsProcessingDatosRecibo(false);
    }
  };
  
  const isFormularioLecturasHabilitado = !!datosReciboAguaGuardados?.precioAguaM3Calculado && !isEditingDatosReciboAgua && !isLoadingDatosReciboAgua;

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => { if (event.target.files && event.target.files[0]) { const file = event.target.files[0]; setSelectedFile(file); setPreviewUrl(URL.createObjectURL(file)); } };
  const handleFileChangeAnterior = (event: React.ChangeEvent<HTMLInputElement>) => { if (event.target.files && event.target.files[0]) { const file = event.target.files[0]; setSelectedFileAnterior(file); setPreviewUrlAnterior(URL.createObjectURL(file)); } };
  const handleRetakeOrReupload = () => { setPreviewUrl(null); setSelectedFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; if (fileInputCaptureRef.current) fileInputCaptureRef.current.value = ""; };
  const handleRetakeOrReuploadAnterior = () => { setPreviewUrlAnterior(null); setSelectedFileAnterior(null); if (fileInputRefAnterior.current) fileInputRefAnterior.current.value = ""; if (fileInputCaptureRefAnterior.current) fileInputCaptureRefAnterior.current.value = ""; };
  const handleToggleLecturaAnterior = () => { setShowLecturaAnterior(prev => { const newState = !prev; if (!newState) { setMeterReadingAnterior(""); handleRetakeOrReuploadAnterior(); setFechaLecturaAnteriorSeleccionada(undefined); } return newState; }); };

  const handleSubmitLecturaDepto = async () => {
    if (!selectedDepartamentoId || !currentDepartamento || !selectedCondominio?.id) { toast({ title: "Error", description: "Selecciona condominio y depto.", variant: "destructive" }); return; }
    if (!isFormularioLecturasHabilitado) { toast({ title: "Error", description: "Establece los datos del recibo de agua del condominio primero.", variant: "destructive" }); return; }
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
                  lectura_actual_contometro: actualReadingWasSavedInThisOperation ? parseFloat(meterReading) : dep.lectura_actual_contometro,
                  fecha_lectura_actual: actualReadingWasSavedInThisOperation ? Timestamp.now() : dep.fecha_lectura_actual,
                  url_foto_lectura_actual: actualReadingWasSavedInThisOperation && dataToSave.url_foto_lectura_actual ? dataToSave.url_foto_lectura_actual : dep.url_foto_lectura_actual,
                  fecha_foto_lectura_actual: actualReadingWasSavedInThisOperation && dataToSave.fecha_foto_lectura_actual ? dataToSave.fecha_foto_lectura_actual : dep.fecha_foto_lectura_actual,
                  
                  lectura_anterior_contometro: anteriorReadingWasSavedInThisOperation ? parseFloat(meterReadingAnterior) : (!showLecturaAnterior ? null : dep.lectura_anterior_contometro),
                  fecha_lectura_anterior: anteriorReadingWasSavedInThisOperation ? (fechaLecturaAnteriorSeleccionada ? Timestamp.fromDate(fechaLecturaAnteriorSeleccionada) : Timestamp.now()) : (!showLecturaAnterior ? null : dep.fecha_lectura_anterior),
                  url_foto_lectura_anterior: anteriorReadingWasSavedInThisOperation && dataToSave.url_foto_lectura_anterior ? dataToSave.url_foto_lectura_anterior : (!showLecturaAnterior ? null : dep.url_foto_lectura_anterior),
                  fecha_foto_lectura_anterior: anteriorReadingWasSavedInThisOperation && dataToSave.fecha_foto_lectura_anterior ? dataToSave.fecha_foto_lectura_anterior : (!showLecturaAnterior ? null : dep.fecha_foto_lectura_anterior),
                  
                  tieneLecturaActual: actualReadingWasSavedInThisOperation ? true : dep.tieneLecturaActual,
                  tieneLecturaAnterior: anteriorReadingWasSavedInThisOperation ? true : (!showLecturaAnterior ? false : dep.tieneLecturaAnterior),
                } 
              : dep
        ));

      } else { 
        toast({ title: "Sin cambios", description: "No se ingresaron datos nuevos.", variant: "default" }); 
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
                  <Building2 className="h-6 w-6 text-primary"/>
                  Condominio Activo: {selectedCondominio.nombre}
                </CardTitle>
                <CardDescription>
                  {selectedCondominio.direccion}
                </CardDescription>
              </CardHeader>
            </Card>

            {/* PrecioM3ManagementCard removed */}

            <Card className={cn("max-w-2xl mx-auto w-full shadow-lg rounded-2xl transition-opacity duration-300", {
              'opacity-100': isFormularioLecturasHabilitado,
              'opacity-50 pointer-events-none': !isFormularioLecturasHabilitado || isLoadingDatosReciboAgua
            })}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">Registrar Lectura de Contómetro Departamental</CardTitle>
                <CardDescription className="text-sm">
                  {!datosReciboAguaGuardados?.precioAguaM3Calculado && !isLoadingDatosReciboAgua ? "Debes establecer los datos del recibo de agua del condominio antes de registrar lecturas departamentales." :
                  isEditingDatosReciboAgua && !isLoadingDatosReciboAgua ? "Guarda o cancela la edición de los datos del recibo para registrar lecturas departamentales." :
                    "Selecciona el departamento, ingresa las lecturas y adjunta las fotos."
                  }
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FacturacionAguaForm
                  registeredDepartamentos={registeredDepartamentos} isLoadingDepartamentos={isLoadingDepartamentos}
                  selectedDepartamentoId={selectedDepartamentoId} setSelectedDepartamentoId={setSelectedDepartamentoId}
                  currentDepartamento={currentDepartamento}
                  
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
                  
                  handleSubmitReading={handleSubmitLecturaDepto} isSubmitting={isSubmittingLecturaDepto}
                  condominioNombre={selectedCondominio.nombre} condominioId={selectedCondominio.id}
                  isFormularioHabilitado={isFormularioLecturasHabilitado && !isLoadingDatosReciboAgua}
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

