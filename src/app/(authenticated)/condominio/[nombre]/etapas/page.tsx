
"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Layers, PlusCircle, Building2, Loader2, AlertTriangle, Edit, Trash2, FileUp, FileDown, Download, ShieldAlert, Landmark, Banknote, KeyRound, UserCircle as UserCircleIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { db } from '@/lib/firebase';
import { doc, getDoc, collection, addDoc, getDocs, query, orderBy, Timestamp, setDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import type { CondominioDisplayData } from "@/app/(authenticated)/condominio/page";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import * as XLSX from 'xlsx';
import type { DepartamentoData as FirestoreDepartamentoData, UnidadInmobiliariaAdicional } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import type { TorreData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page";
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
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const NONE_BANK_VALUE = "__NONE_BANK_SELECTION_ETAPA__";

const createEtapaSchema = z.object({
  identificadorEtapa: z.string().min(1, { message: "El identificador de la etapa es obligatorio." }).max(42, { message: "El identificador no puede exceder los 42 caracteres (total 50 con 'Etapa ')." }),
  ingresarDetallesBancariosEtapa: z.boolean().default(false).optional(),
  cuentaRecaudacionEtapa: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  cciEtapa: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  nombreTitularCuentaEtapa: z.string().max(100, "Máximo 100 caracteres.").optional().or(z.literal('')),
  bancoRecaudacionEtapa: z.string().max(50, "Máximo 50 caracteres.").optional().or(z.literal('')).or(z.literal(NONE_BANK_VALUE)),
});
type CreateEtapaFormValues = z.infer<typeof createEtapaSchema>;

export interface EtapaData {
  id: string; 
  nombre: string;
  createdAt?: Timestamp;
  // Campos bancarios
  ingresarDetallesBancariosEtapa?: boolean;
  cuentaRecaudacionEtapa?: string;
  cciEtapa?: string;
  nombreTitularCuentaEtapa?: string;
  bancoRecaudacionEtapa?: string;
}

const excelCellStyle = {
  header: {
    font: { bold: true, color: { rgb: "FFFFFFFF" } }, 
    fill: { fgColor: { rgb: "FF4F81BD" } }, 
    alignment: { horizontal: "center", vertical: "center" },
    border: {
      top: { style: "thin", color: { rgb: "FF000000" } },
      bottom: { style: "thin", color: { rgb: "FF000000" } },
      left: { style: "thin", color: { rgb: "FF000000" } },
      right: { style: "thin", color: { rgb: "FF000000" } },
    },
  },
  data: {
    border: {
      top: { style: "thin", color: { rgb: "FF000000" } },
      bottom: { style: "thin", color: { rgb: "FF000000" } },
      left: { style: "thin", color: { rgb: "FF000000" } },
      right: { style: "thin", color: { rgb: "FF000000" } },
    },
  },
};


export default function GestionarEtapasPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const { role } = useAuth(); 
  const isSupervisor = role === 'supervisor';

  const condominioNombre = React.useMemo(() => {
    const nombreParam = params?.nombre;
    return typeof nombreParam === 'string' ? decodeURIComponent(nombreParam) : null;
  }, [params?.nombre]);

  const [condominio, setCondominio] = React.useState<CondominioDisplayData | null>(null);
  const [isLoadingCondominio, setIsLoadingCondominio] = React.useState(true);
  const [condominioNotFound, setCondominioNotFound] = React.useState(false);
  const [etapasList, setEtapasList] = React.useState<EtapaData[]>([]);
  const [isLoadingEtapas, setIsLoadingEtapas] = React.useState(true);

  const [selectedStructureFile, setSelectedStructureFile] = React.useState<File | null>(null);
  const [isProcessingStructureUpload, setIsProcessingStructureUpload] = React.useState(false);
  const structureFileInputRef = React.useRef<HTMLInputElement>(null);

  const [isDownloadingStructure, setIsDownloadingStructure] = React.useState(false);

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false);
  const [etapaToDelete, setEtapaToDelete] = React.useState<EtapaData | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = React.useState("");
  const [isDeleting, setIsDeleting] = React.useState(false);


  const form = useForm<CreateEtapaFormValues>({
    resolver: zodResolver(createEtapaSchema),
    defaultValues: { 
      identificadorEtapa: "",
      ingresarDetallesBancariosEtapa: false,
      cuentaRecaudacionEtapa: "",
      cciEtapa: "",
      nombreTitularCuentaEtapa: "",
      bancoRecaudacionEtapa: "",
    },
  });

  const watchedIngresarDetallesEtapa = form.watch("ingresarDetallesBancariosEtapa");

  const fetchCondominioData = React.useCallback(async () => {
    if (!condominioNombre) {
      toast({ title: "Error", description: "Nombre de condominio no especificado.", variant: "destructive" });
      router.push("/condominio");
      return;
    }
    setIsLoadingCondominio(true);
    try {
      const condominioDocRef = doc(db, "condominios", condominioNombre);
      const docSnap = await getDoc(condominioDocRef);
      if (docSnap.exists()) {
        setCondominio({ id: docSnap.id, ...docSnap.data() } as CondominioDisplayData);
        setCondominioNotFound(false);
      } else {
        setCondominioNotFound(true);
        toast({ title: "Condominio no Encontrado", description: `No se pudo encontrar el condominio "${condominioNombre}".`, variant: "destructive" });
        router.push("/condominio");
      }
    } catch (error) {
      console.error("Error loading condominio:", error);
      setCondominioNotFound(true);
      toast({ title: "Error al Cargar Condominio", description: "No se pudo cargar la información del condominio.", variant: "destructive" });
      router.push("/condominio");
    } finally {
      setIsLoadingCondominio(false);
    }
  }, [condominioNombre, router, toast]);

  const fetchEtapas = React.useCallback(async () => {
    if (!condominioNombre) return;
    setIsLoadingEtapas(true);
    try {
      const etapasCollectionRef = collection(db, "condominios", condominioNombre, "etapas");
      const q = query(etapasCollectionRef, orderBy("createdAt", "asc"));
      const querySnapshot = await getDocs(q);
      const fetchedEtapas: EtapaData[] = [];
      querySnapshot.forEach((docSnap) => {
        fetchedEtapas.push({ id: docSnap.id, ...docSnap.data() } as EtapaData);
      });
      setEtapasList(fetchedEtapas);
    } catch (error) {
      console.error("Error fetching etapas:", error);
      toast({ title: "Error al Cargar Etapas", description: "No se pudieron cargar las etapas del condominio.", variant: "destructive" });
    } finally {
      setIsLoadingEtapas(false);
    }
  }, [condominioNombre, toast]);

  React.useEffect(() => {
    fetchCondominioData();
  }, [fetchCondominioData]);

  React.useEffect(() => {
    if (condominio && !condominioNotFound) {
      fetchEtapas();
    }
  }, [condominio, condominioNotFound, fetchEtapas]);

  async function onSubmitEtapa(data: CreateEtapaFormValues) {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", description: "Los supervisores no pueden crear etapas.", variant: "destructive"});
      return;
    }
    if (!condominioNombre || !condominio) return;

    const identificador = data.identificadorEtapa.trim();
    if (!identificador) {
        form.setError("identificadorEtapa", { type: "manual", message: "El identificador de la etapa no puede estar vacío."});
        return;
    }
    const fullEtapaName = `Etapa ${identificador}`;

    try {
      const etapaDocRef = doc(db, "condominios", condominioNombre, "etapas", fullEtapaName);
      const etapaDocSnap = await getDoc(etapaDocRef);
      if (etapaDocSnap.exists()) {
        toast({ title: "Etapa Duplicada", description: `La etapa "${fullEtapaName}" ya existe en este condominio. Elige un identificador único.`, variant: "destructive" });
        return;
      }

      const etapaDataToSave: Omit<EtapaData, 'id'> = {
        nombre: fullEtapaName,
        createdAt: Timestamp.fromDate(new Date()),
      };

      if (condominio.nivelCobroBancario === 'etapa' && data.ingresarDetallesBancariosEtapa) {
        etapaDataToSave.ingresarDetallesBancariosEtapa = true;
        etapaDataToSave.cuentaRecaudacionEtapa = data.cuentaRecaudacionEtapa || "";
        etapaDataToSave.cciEtapa = data.cciEtapa || "";
        etapaDataToSave.nombreTitularCuentaEtapa = data.nombreTitularCuentaEtapa || "";
        etapaDataToSave.bancoRecaudacionEtapa = (data.bancoRecaudacionEtapa && data.bancoRecaudacionEtapa !== NONE_BANK_VALUE) ? data.bancoRecaudacionEtapa : "";
      } else {
        etapaDataToSave.ingresarDetallesBancariosEtapa = false;
        etapaDataToSave.cuentaRecaudacionEtapa = "";
        etapaDataToSave.cciEtapa = "";
        etapaDataToSave.nombreTitularCuentaEtapa = "";
        etapaDataToSave.bancoRecaudacionEtapa = "";
      }

      await setDoc(etapaDocRef, etapaDataToSave);
      toast({ title: "Etapa Creada", description: `La etapa "${fullEtapaName}" ha sido creada.` });
      form.reset({
        identificadorEtapa: "",
        ingresarDetallesBancariosEtapa: false,
        cuentaRecaudacionEtapa: "",
        cciEtapa: "",
        nombreTitularCuentaEtapa: "",
        bancoRecaudacionEtapa: "",
      });
      fetchEtapas(); 
    } catch (error) {
      console.error("Error creating etapa:", error);
      toast({ title: "Error al Crear Etapa", description: "No se pudo crear la etapa.", variant: "destructive" });
    }
  }
  
  const openDeleteDialog = (etapa: EtapaData) => {
    if (isSupervisor) return;
    setEtapaToDelete(etapa);
    setDeleteConfirmInput("");
    setIsDeleteDialogOpen(true);
  };

  const confirmDeleteEtapa = async () => {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", description: "Los supervisores no pueden eliminar etapas.", variant: "destructive"});
      return;
    }
    if (!condominioNombre || !etapaToDelete || deleteConfirmInput.toLowerCase() !== "eliminar") {
      toast({
        title: "Confirmación Incorrecta",
        description: "Debes escribir 'eliminar' para confirmar la eliminación.",
        variant: "destructive",
      });
      return;
    }

    setIsDeleting(true);
    toast({ title: "Eliminando Etapa...", description: `La etapa "${etapaToDelete.nombre}" y todos sus contenidos se están eliminando. Esto puede tardar un momento.` });

    try {
      const batch = writeBatch(db);
      const basePath = `condominios/${condominioNombre}/etapas/${etapaToDelete.id}`;

      const torresPath = `${basePath}/torres`;
      const torresQuery = query(collection(db, torresPath));
      const torresSnap = await getDocs(torresQuery);

      for (const torreDoc of torresSnap.docs) {
        const torreId = torreDoc.id;
        const departamentosPath = `${torresPath}/${torreId}/departamentos`;
        const deptosQuery = query(collection(db, departamentosPath));
        const deptosSnap = await getDocs(deptosQuery);

        deptosSnap.forEach((deptoDoc) => {
          batch.delete(deptoDoc.ref);
        });
        batch.delete(torreDoc.ref);
      }

      const etapaDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaToDelete.id);
      batch.delete(etapaDocRef);

      await batch.commit();

      toast({ title: "Etapa Eliminada Exitosamente", description: `La etapa "${etapaToDelete.nombre}" y todo su contenido asociado han sido eliminados.` });
      fetchEtapas(); 
    } catch (error) {
      console.error("Error deleting etapa and its contents:", error);
      toast({ title: "Error al Eliminar Etapa", description: "No se pudo eliminar la etapa y su contenido. Revisa la consola para más detalles.", variant: "destructive" });
    } finally {
      setIsDeleting(false);
      setIsDeleteDialogOpen(false);
      setEtapaToDelete(null);
      setDeleteConfirmInput("");
    }
  };


  const handleDownloadStructureTemplate = () => {
    const worksheetData = [
      [
       "Etapa (Ej: 1, 2, 3, 4, 5)", 
       "Torre (Ej: A, B, C, D, E)", 
       "Numero de departamento (Ej: 101, 102, 103)", 
       "Propietario (Ej: Juan Pérez González)", 
       "Inquilino (Ej: María Luna Vargas)", 
       "Correo electronico (Ej: juan.perez@email.com)", 
       "Celular (Ej: 987654321)",
       "Tipo Unidad 1 (Ej: departamento, estacionamiento, deposito)", 
       "Numero Unidad 1 (Ej: 101A, E-01, D-S1)", 
       "m2 Unidad 1 (Ej: 75.5, 12.0, 5)",
       "Tipo Unidad 2 (Ej: departamento, estacionamiento, deposito)", 
       "Numero Unidad 2 (Ej: 101B, E-02, D-S2)", 
       "m2 Unidad 2 (Ej: 60.0, 12.0, 4.5)",
       "Tipo Unidad 3 (Ej: departamento, estacionamiento, deposito)", 
       "Numero Unidad 3 (Ej: , E-03, D-S3)", 
       "m2 Unidad 3 (Ej: , 12.0, 4.0)"
      ]
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
    worksheet['!cols'] = [
        { wch: 30 }, { wch: 30 }, { wch: 40 }, { wch: 35 }, 
        { wch: 35 }, { wch: 40 }, { wch: 25 },
        { wch: 45 }, { wch: 35 }, { wch: 25 },
        { wch: 45 }, { wch: 35 }, { wch: 25 },
        { wch: 45 }, { wch: 35 }, { wch: 25 },
    ];

    const range = XLSX.utils.decode_range(worksheet['!ref'] || "A1");
    for (let C = range.s.c; C <= range.e.c; ++C) {
        const cell_address = { c: C, r: 0 };
        const cell_ref = XLSX.utils.encode_cell(cell_address);
        if (worksheet[cell_ref]) {
            worksheet[cell_ref].s = excelCellStyle.header;
        }
    }
    for (let R = range.s.r + 1; R <= range.e.r; ++R) {
        for (let C = range.s.c; C <= range.e.c; ++C) {
            const cell_address = { c: C, r: R };
            const cell_ref = XLSX.utils.encode_cell(cell_address);
            if (!worksheet[cell_ref]) worksheet[cell_ref] = { t: 's', v: '' };
             worksheet[cell_ref].s = excelCellStyle.data;
        }
    }

    worksheet['!autofilter'] = { ref: worksheet['!ref'] };
    worksheet['!views'] = [{state: 'frozen', ySplit: 1}];


    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "PlantillaEstructura");
    const fileName = `Plantilla_Estructura_Condominio${condominio ? `_${condominio.nombre.replace(/\s+/g, '_')}` : ''}.xlsx`;
    XLSX.writeFile(workbook, fileName);
    toast({
      title: "Plantilla de Estructura Descargada",
      description: `Se ha descargado el archivo "${fileName}". Rellena con la información de etapas, torres y departamentos. Incluye el área del depto. principal como "Tipo Unidad"='departamento'. Puede incluir hasta 3 unidades adicionales por departamento (ej. estacionamiento, depósito).`
    });
  };

  const handleStructureFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      setSelectedStructureFile(event.target.files[0]);
      toast({ title: "Archivo de Estructura Seleccionado", description: event.target.files[0].name });
    } else {
      setSelectedStructureFile(null);
    }
  };

  const handleProcessStructureUpload = async () => {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", description: "Los supervisores no pueden cargar estructuras masivas.", variant: "destructive"});
      return;
    }
    if (!selectedStructureFile) {
      toast({ title: "Error", description: "No se ha seleccionado ningún archivo.", variant: "destructive" });
      return;
    }
    if (!condominioNombre) {
      toast({ title: "Error", description: "No se ha cargado la información del condominio.", variant: "destructive" });
      return;
    }

    setIsProcessingStructureUpload(true);
    toast({ title: "Procesando Archivo de Estructura...", description: "Por favor espera. Esto puede tardar varios minutos para archivos grandes." });

    const reader = new FileReader();
    reader.onload = async (event) => {
      let etapasCreadas = 0, torresCreadas = 0, deptosCreados = 0;
      let etapasOmitidas = 0, torresOmitidas = 0, deptosOmitidos = 0; 
      let filasConErrores = 0;

      try {
        const data = event.target?.result;
        if (!data) throw new Error("No se pudo leer el archivo.");
        
        const workbook = XLSX.read(data, { type: "array" });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" });

        if (jsonData.length < 1) {
          toast({ title: "Archivo Vacío", description: "El archivo de estructura no contiene datos.", variant: "destructive" });
          setIsProcessingStructureUpload(false);
          return;
        }
        
        const rawHeaders = (jsonData[0] as string[]).map(h => 
          h.toString().trim().toLowerCase().replace(/\s*\(ej:.*\)$/i, '').trim()
        );

        const expectedBaseHeaders = [
            "etapa", "torre", "numero de departamento", "propietario", "inquilino", 
            "correo electronico", "celular",
            "tipo unidad 1", "numero unidad 1", "m2 unidad 1",
            "tipo unidad 2", "numero unidad 2", "m2 unidad 2",
            "tipo unidad 3", "numero unidad 3", "m2 unidad 3"
        ];
        
        const headerIndices: {[key:string]: number} = {};
        let allHeadersPresent = true;
        let missingHeaders: string[] = [];

        expectedBaseHeaders.forEach(eh => {
            const index = rawHeaders.indexOf(eh);
            if (index === -1) {
                allHeadersPresent = false;
                missingHeaders.push(eh);
            }
            headerIndices[eh] = index;
        });
        
        if (!allHeadersPresent) {
           toast({ 
             title: "Encabezados Incorrectos o Faltantes", 
             description: `El archivo no tiene todos los encabezados esperados o están mal escritos (después de quitar ejemplos). Faltan o son incorrectos: ${missingHeaders.join(", ")}. Revisa la plantilla.`, 
             variant: "destructive",
             duration: 15000
           });
           setIsProcessingStructureUpload(false);
           return;
        }

        const rows = jsonData.slice(1).filter(row => (row as any[]).some(cell => cell !== null && cell !== undefined && cell !== ""));
        
        if (rows.length === 0) {
           toast({ title: "Sin Datos", description: "El archivo no contiene filas de datos válidos después de los encabezados.", variant: "destructive" });
           setIsProcessingStructureUpload(false);
           return;
        }

        for (const row of rows) {
          const rowData = row as any[];
          const nombreEtapaRaw = rowData[headerIndices["etapa"]]?.toString().trim();
          const nombreTorreRaw = rowData[headerIndices["torre"]]?.toString().trim(); 
          
          const nombreEtapa = `Etapa ${nombreEtapaRaw}`;
          const nombreTorre = `Torre ${nombreTorreRaw}`; 

          const numeroDeptoFromExcel = rowData[headerIndices["numero de departamento"]]?.toString().trim();
          const propietarioNombre = rowData[headerIndices["propietario"]]?.toString().trim();
          const inquilinoNombre = rowData[headerIndices["inquilino"]]?.toString().trim() || "";
          const correo = rowData[headerIndices["correo electronico"]]?.toString().trim();
          const celular = rowData[headerIndices["celular"]]?.toString().trim();

          if (!nombreEtapaRaw || !nombreTorreRaw || !numeroDeptoFromExcel || !propietarioNombre || !correo || !celular) {
            filasConErrores++;
            continue; 
          }
          
          const unidadesAdicionalesArray: Omit<UnidadInmobiliariaAdicional, 'id'>[] = [];
          for (let i = 1; i <= 3; i++) {
            const tipoUnidad = rowData[headerIndices[`tipo unidad ${i}`]]?.toString().trim().toLowerCase();
            const numeroUnidad = rowData[headerIndices[`numero unidad ${i}`]]?.toString().trim();
            const m2UnidadStr = rowData[headerIndices[`m2 unidad ${i}`]]?.toString().trim();

            if (tipoUnidad && numeroUnidad && m2UnidadStr) {
              const m2Unidad = parseFloat(m2UnidadStr);
              if (!isNaN(m2Unidad) && m2Unidad > 0 && ['departamento', 'estacionamiento', 'deposito'].includes(tipoUnidad)) {
                unidadesAdicionalesArray.push({
                  tipo: tipoUnidad as 'departamento' | 'estacionamiento' | 'deposito',
                  numero: numeroUnidad.toUpperCase(),
                  metrosCuadrados: m2Unidad,
                });
              }
            }
          }
          
          const batch = writeBatch(db);
          let operationsInBatch = 0;

          const etapaDocRef = doc(db, "condominios", condominioNombre, "etapas", nombreEtapa);
          const etapaSnap = await getDoc(etapaDocRef);
          if (!etapaSnap.exists()) {
            batch.set(etapaDocRef, { nombre: nombreEtapa, createdAt: Timestamp.now() });
            etapasCreadas++;
            operationsInBatch++;
          } else {
            etapasOmitidas++;
          }

          const torreDocRef = doc(db, "condominios", condominioNombre, "etapas", nombreEtapa, "torres", nombreTorre);
          const torreSnap = await getDoc(torreDocRef);
          if (!torreSnap.exists()) {
            batch.set(torreDocRef, { nombre: nombreTorre, createdAt: Timestamp.now() });
            torresCreadas++;
            operationsInBatch++;
          } else {
            torresOmitidas++;
          }
          
          const departmentDocumentId = `${nombreTorreRaw.toUpperCase()}-${numeroDeptoFromExcel}`;
          const deptoDocRef = doc(db, "condominios", condominioNombre, "etapas", nombreEtapa, "torres", nombreTorre, "departamentos", departmentDocumentId);
          const deptoSnap = await getDoc(deptoDocRef);

          if (!deptoSnap.exists()) {
            const deptoDataToSave: FirestoreDepartamentoData = { 
              id: departmentDocumentId, 
              numero: numeroDeptoFromExcel, 
              propietarioNombre, 
              inquilinoNombre, 
              correo, 
              celular,
              createdAt: Timestamp.now(),
              unidadesAdicionales: unidadesAdicionalesArray,
              updatedAt: undefined,
              lectura_actual_contometro: undefined,
              fecha_lectura_actual: undefined,
              lectura_anterior_contometro: undefined,
              fecha_lectura_anterior: undefined,
              url_foto_lectura_actual: undefined,
              url_foto_lectura_anterior: undefined,
              fecha_foto_lectura_actual: undefined,
              fecha_foto_lectura_anterior: undefined,
            };
            batch.set(deptoDocRef, deptoDataToSave);
            deptosCreados++;
            operationsInBatch++;
          } else {
            deptosOmitidos++;
          }
          
          if (operationsInBatch > 0) {
            await batch.commit();
          }
        }
        
        let summary = `Procesamiento completo. Etapas: ${etapasCreadas} creadas, ${etapasOmitidas} ya existían. Torres: ${torresCreadas} creadas, ${torresOmitidas} ya existían. Deptos: ${deptosCreados} creados, ${deptosOmitidos} ya existían.`;
        if (filasConErrores > 0) summary += ` ${filasConErrores} filas con datos incompletos o erróneos fueron omitidas.`;

        toast({ 
            title: "Carga Masiva Completada", 
            description: summary,
            duration: 10000
        });
        
        fetchEtapas(); 
        setSelectedStructureFile(null); 
        if (structureFileInputRef.current) structureFileInputRef.current.value = "";

      } catch (parseError: any) {
        console.error("Error processing structure Excel file:", parseError);
        toast({ title: "Error al Procesar Archivo", description: `Hubo un problema: ${parseError.message}`, variant: "destructive" });
      } finally {
        setIsProcessingStructureUpload(false);
      }
    };
    reader.onerror = () => {
      toast({ title: "Error de Lectura", description: "No se pudo leer el archivo seleccionado.", variant: "destructive" });
      setIsProcessingStructureUpload(false);
    };
    reader.readAsArrayBuffer(selectedStructureFile);
  };

  const watchedIdentificadorEtapa = form.watch("identificadorEtapa");
  const previewEtapaText = watchedIdentificadorEtapa ? `Etapa ${watchedIdentificadorEtapa}` : 'Etapa ...';


  if (isLoadingCondominio) {
    return (
      <div className="flex h-full flex-grow flex-col items-center justify-center bg-background">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando información del condominio...</p>
      </div>
    );
  }

  if (condominioNotFound || !condominio) {
    return (
      <div className="flex h-full flex-grow flex-col items-center justify-center bg-background text-center">
        <AlertTriangle className="h-16 w-16 text-destructive mb-4" />
        <h2 className="text-2xl font-semibold mb-2">Condominio no Encontrado</h2>
        <p className="text-muted-foreground mb-6">El condominio para el que intentas gestionar etapas no existe.</p>
        <Link href="/condominio" passHref><Button variant="outline"><ArrowLeft className="mr-2 h-4 w-4" /> Volver a Gestión de Condominios</Button></Link>
      </div>
    );
  }

  return (
    <ProtectedRouteClient expectedRole={role === 'supervisor' ? "supervisor" : "gerente"}>
      <div className="flex flex-col gap-3 sm:gap-4 md:gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
          <div className="bg-secondary p-1.5 sm:p-2 md:p-3 rounded-lg shadow-md flex-grow min-w-0 w-full">
            <div className="flex items-center gap-1 sm:gap-2">
              <Layers className="h-5 w-5 sm:h-6 md:h-7 text-primary flex-shrink-0" />
              <h1 className="text-lg sm:text-xl md:text-2xl font-bold text-foreground whitespace-normal" title={`Gestionar Etapas: ${condominio.nombre}`}>Gestionar Etapas: {condominio.nombre}</h1>
            </div>
          </div>
          <Link href="/condominio" passHref className="flex-shrink-0 w-full sm:w-auto">
            <Button variant="outline" className="w-full sm:w-auto" disabled={isDeleting}><ArrowLeft className="mr-2 h-4 w-4" /> Volver</Button>
          </Link>
        </div>

        <Card className="shadow-lg w-full">
          <CardHeader>
            <CardTitle>Añadir Nueva Etapa Manualmente</CardTitle>
            <CardDescription className="whitespace-normal">Ingresa el identificador para una nueva etapa en {condominio.nombre}. El nombre final será "Etapa [identificador]".
              {condominio.nivelCobroBancario === 'etapa' && (
                <span className="block mt-1 text-primary font-medium">Este condominio tiene los cobros configurados por etapa. Puedes añadir detalles bancarios.</span>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <fieldset disabled={isSupervisor}>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmitEtapa)} className="space-y-4">
                  <div className="flex flex-col sm:flex-row gap-4 sm:items-end">
                    <FormField
                      control={form.control}
                      name="identificadorEtapa"
                      render={({ field }) => (
                        <FormItem className="flex-grow w-full">
                          <FormLabel htmlFor="identificadorEtapa" className="sr-only">Identificador de la Etapa</FormLabel>
                          <div className="flex items-stretch gap-0 border border-input rounded-md overflow-hidden focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
                            <span className="px-3 py-2 bg-muted text-sm text-muted-foreground whitespace-nowrap flex items-center border-r">
                              Etapa&nbsp;
                            </span>
                            <FormControl className="flex-grow">
                              <Input
                                id="identificadorEtapa"
                                placeholder="Ej: 1, 2, 3, Alpha"
                                {...field}
                                className="border-0 shadow-none focus-visible:ring-0 rounded-none h-full py-2"
                                autoComplete="off"
                                disabled={isSupervisor || isDeleting || isProcessingStructureUpload || isDownloadingStructure}
                              />
                            </FormControl>
                            <span className="px-3 py-2 bg-muted text-sm text-foreground whitespace-nowrap flex items-center border-l min-w-[120px] justify-center">
                              {previewEtapaText}
                            </span>
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button type="submit" disabled={isSupervisor || form.formState.isSubmitting || isProcessingStructureUpload || isDownloadingStructure || isDeleting} className="w-full sm:w-auto flex-shrink-0 mt-4 sm:mt-0">
                      {form.formState.isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4" />}
                      Añadir Etapa
                    </Button>
                  </div>

                  {condominio.nivelCobroBancario === 'etapa' && (
                    <div className="space-y-4 pt-4 border-t mt-4">
                       <FormField
                        control={form.control}
                        name="ingresarDetallesBancariosEtapa"
                        render={({ field }) => (
                            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm bg-muted/30">
                                <div className="space-y-0.5">
                                    <FormLabel className="text-sm">Ingresar Detalles Bancarios para esta Etapa</FormLabel>
                                </div>
                                <FormControl>
                                    <Switch
                                        checked={field.value}
                                        onCheckedChange={field.onChange}
                                        disabled={isSupervisor || isDeleting}
                                    />
                                </FormControl>
                            </FormItem>
                        )}
                        />
                      {watchedIngresarDetallesEtapa && (
                        <>
                          <FormField control={form.control} name="cuentaRecaudacionEtapa" render={({ field }) => (<FormItem><FormLabel>Cta. Recaudación Etapa</FormLabel><FormControl><div className="relative"><Landmark className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input placeholder="Ej: 002-123-ETAPA" {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={form.control} name="cciEtapa" render={({ field }) => (<FormItem><FormLabel>CCI Etapa</FormLabel><FormControl><div className="relative"><KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input placeholder="Ej: 002123ETAPA..." {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={form.control} name="nombreTitularCuentaEtapa" render={({ field }) => (<FormItem><FormLabel>Titular Cta. Etapa</FormLabel><FormControl><div className="relative"><UserCircleIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input placeholder="Ej: Etapa Las Flores SAC" {...field} className="pl-10" disabled={isSupervisor || isDeleting}/></div></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={form.control} name="bancoRecaudacionEtapa" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Banco Recaudación Etapa</FormLabel>
                                <div className="relative">
                                <Banknote className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                <FormControl>
                                    <Select onValueChange={field.onChange} value={field.value || ""} defaultValue={field.value || ""} disabled={isSupervisor || isDeleting}>
                                    <SelectTrigger className="pl-10"><SelectValue placeholder="Seleccionar banco" /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="BCP">BCP</SelectItem><SelectItem value="BBVA">BBVA</SelectItem><SelectItem value="Interbank">Interbank</SelectItem>
                                        <SelectItem value="MiBanco">MiBanco</SelectItem><SelectItem value="Scotiabank">Scotiabank</SelectItem><SelectItem value="Banco de la Nacion">Banco de la Nación</SelectItem>
                                        <SelectItem value={NONE_BANK_VALUE}>Ninguno/Otro</SelectItem>
                                    </SelectContent>
                                    </Select>
                                </FormControl>
                                </div><FormMessage />
                            </FormItem>
                          )} />
                        </>
                      )}
                    </div>
                  )}
                </form>
              </Form>
            </fieldset>
            {isSupervisor && (
                <p className="text-xs text-destructive mt-2">Los supervisores no pueden añadir etapas.</p>
            )}
          </CardContent>
        </Card>
        
        <Card className="shadow-lg w-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FileUp className="h-5 w-5 text-primary"/>Carga Masiva de Estructura (Etapas, Torres, Departamentos)</CardTitle>
            <CardDescription className="text-justify whitespace-normal">
              Sube un archivo Excel (.xlsx, .xls) con la lista completa de etapas, torres y departamentos para el condominio: <span className="font-semibold">{condominio.nombre}</span>. 
              Usa la plantilla descargada para asegurar el formato correcto. Los elementos duplicados (por nombre/número) serán omitidos. El área del departamento principal debe registrarse como una unidad adicional de tipo 'departamento'.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <fieldset disabled={isSupervisor}>
              <div className="flex flex-col sm:flex-row gap-4 items-center">
                  <Button variant="outline" className="w-full sm:w-auto" onClick={handleDownloadStructureTemplate} disabled={isSupervisor || isProcessingStructureUpload || isDownloadingStructure || isDeleting}>
                      <FileDown className="mr-2 h-4 w-4" /> Descargar Plantilla Excel (Estructura Completa)
                  </Button>
                  <div className="w-full sm:flex-1">
                      <Label htmlFor="excel-file-structure" className="sr-only">Seleccionar archivo Excel para Estructura</Label>
                      <Input 
                        id="excel-file-structure" 
                        ref={structureFileInputRef}
                        type="file" 
                        accept=".xlsx, .xls" 
                        onChange={handleStructureFileChange}
                        disabled={isSupervisor || isProcessingStructureUpload || isDownloadingStructure || isDeleting}
                      />
                  </div>
              </div>
              <Button onClick={handleProcessStructureUpload} disabled={isSupervisor || isProcessingStructureUpload || !selectedStructureFile || form.formState.isSubmitting || isDownloadingStructure || isDeleting} className="w-full mt-4">
                  {isProcessingStructureUpload ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileUp className="mr-2 h-4 w-4" />}
                  {isProcessingStructureUpload ? "Procesando Estructura..." : "Subir y Procesar Archivo de Estructura"}
              </Button>
            </fieldset>
            {isSupervisor && (
                <p className="text-xs text-destructive mt-2 text-center">Los supervisores no pueden realizar cargas masivas.</p>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-lg w-full mt-4 sm:mt-6">
          <CardHeader>
            <CardTitle>Etapas Existentes en {condominio.nombre}</CardTitle>
            <CardDescription className="whitespace-normal">
              Listado de etapas creadas para el condominio. Desde aquí puedes gestionar las torres de cada etapa. La lista se actualizará después de una carga masiva exitosa.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoadingEtapas ? (
              <div className="flex justify-center items-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="ml-3 text-muted-foreground">Cargando etapas...</p>
              </div>
            ) : etapasList.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                No hay etapas creadas para este condominio aún.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {etapasList.map((etapa) => (
                  <Card key={etapa.id} className="shadow-md flex flex-col">
                    <CardHeader className="flex-grow">
                      <CardTitle className="flex items-center gap-2">
                        <Layers className="h-5 w-5 text-primary flex-shrink-0" />
                        <span title={etapa.nombre} className="whitespace-normal">{etapa.nombre}</span>
                      </CardTitle>
                      {condominio.nivelCobroBancario === 'etapa' && etapa.ingresarDetallesBancariosEtapa && (
                        <CardDescription className="text-xs text-green-600 flex items-center gap-1 mt-1">
                            <Landmark className="h-3 w-3"/> Detalles bancarios definidos
                        </CardDescription>
                      )}
                    </CardHeader>
                    <CardFooter className="flex flex-col gap-2 pt-4 mt-auto">
                       <Link href={`/condominio/${encodeURIComponent(condominioNombre!)}/etapas/${encodeURIComponent(etapa.id)}/torres`} passHref className="w-full">
                        <Button 
                            variant="outline" 
                            size="sm" 
                            className="w-full h-auto py-1.5 text-xs flex items-center justify-center whitespace-normal text-center leading-tight"
                            disabled={isDeleting}
                        >
                           <Building2 className="mr-2 h-4 w-4" /> Gestionar Torres
                        </Button>
                      </Link>
                      <Button 
                        variant="destructive" 
                        size="sm"
                        onClick={() => openDeleteDialog(etapa)} 
                        className="w-full h-auto py-1.5 text-xs flex items-center justify-center whitespace-normal text-center leading-tight"
                        disabled={isSupervisor || isProcessingStructureUpload || form.formState.isSubmitting || isDownloadingStructure || isDeleting}
                      >
                        <Trash2 className="mr-2 h-4 w-4" /> Eliminar Etapa
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
                <ShieldAlert className="h-6 w-6 text-destructive"/>
                ¿Confirmar Eliminación de Etapa?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="text-justify space-y-2">
                <div>
                  Estás a punto de eliminar la etapa <strong className="text-foreground">{etapaToDelete?.nombre}</strong>. Esta acción{" "}
                  <strong className="text-destructive">no se puede deshacer</strong> y eliminará permanentemente:
                </div>
                <ul className="list-disc list-inside my-2 text-sm text-muted-foreground bg-destructive/10 p-3 rounded-md">
                  <li>La etapa misma y sus datos bancarios (si los tiene).</li>
                  <li>Todas las torres dentro de esta etapa y sus datos bancarios (si los tienen).</li>
                  <li>Todos los departamentos y sus datos asociados dentro de esas torres.</li>
                </ul>
                <div>
                  Para confirmar esta acción, por favor escribe la palabra <strong className="text-foreground">eliminar</strong> en el campo de abajo.
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-2">
            <Label htmlFor="delete-confirm-input" className="sr-only">Confirmar eliminación escribiendo "eliminar"</Label>
            <Input
              id="delete-confirm-input"
              placeholder='Escribe "eliminar" aquí'
              value={deleteConfirmInput}
              onChange={(e) => setDeleteConfirmInput(e.target.value)}
              disabled={isDeleting}
              className="border-destructive focus:ring-destructive/50"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setIsDeleteDialogOpen(false)} disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteEtapa}
              disabled={deleteConfirmInput.toLowerCase() !== "eliminar" || isDeleting}
              className={buttonVariants({ variant: "destructive" })}
            >
              {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
              Eliminar Etapa Permanentemente
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </ProtectedRouteClient>
  );
}
