
"use client";

import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormField, FormControl, FormLabel, FormItem, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building as BuildingIcon, Loader2, Landmark, Briefcase, Layers, Users as UsersIcon, Settings2 } from "lucide-react"; // Changed Bank to Landmark
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, FormProvider } from "react-hook-form"; 
import * as z from "zod";
import * as React from "react";
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, setDoc, getDoc, Timestamp } from 'firebase/firestore';

import CondominioDetailsFormSection from '@/components/condominio/crear/CondominioDetailsFormSection';
import BankingDetailsFormSection from '@/components/condominio/crear/BankingDetailsFormSection';
import AdminEmailSelectorFormSection from '@/components/condominio/crear/AdminEmailSelectorFormSection';
import AdditionalOptionsFormSection from '@/components/condominio/crear/AdditionalOptionsFormSection';
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";

export const NONE_BANK_VALUE = "__NONE_BANK_SELECTION__"; 

const createCondominioSchema = z.object({
  nombre: z.string().min(3, { message: "El nombre debe tener al menos 3 caracteres." }).max(100, { message: "El nombre no puede exceder los 100 caracteres." }),
  direccion: z.string().min(5, { message: "La dirección debe tener al menos 5 caracteres." }).max(200, { message: "La dirección no puede exceder los 200 caracteres." }),
  
  nivelCobroBancario: z.enum(["condominio", "etapa", "torre"], { required_error: "Debes seleccionar el nivel de cobro bancario."}).default("condominio"),
  ingresarDetallesBancariosCondominio: z.boolean().default(false).optional(), // Para el Switch
  
  cuentaRecaudacion: z.string().max(100, "Máximo 100 caracteres para la cuenta.").optional().or(z.literal('')),
  cci: z.string().max(100, "Máximo 100 caracteres para el CCI.").optional().or(z.literal('')),
  nombreTitularCuenta: z.string().max(100, "Máximo 100 caracteres para el titular de la cuenta.").optional().or(z.literal('')),
  bancoRecaudacion: z.string().max(50, "Máximo 50 caracteres para el banco.").optional().or(z.literal('')).or(z.literal(NONE_BANK_VALUE)),
  
  adminEmail: z.string().email({ message: "Email de administrador inválido." }).optional().or(z.literal('')),
  porcentaje: z.boolean().default(false).optional(),
  mancomunado: z.boolean().default(false).optional(),
  metrajeCondominio: z.string().optional().or(z.literal('')), 
})
.refine(data => {
  if (data.porcentaje) {
    if (!data.metrajeCondominio || data.metrajeCondominio.trim() === "") return false; 
    const num = parseFloat(data.metrajeCondominio);
    if (isNaN(num) || num <= 0) return false; 
  }
  return true;
}, {
  message: "Si 'Cálculo por Porcentaje' está activo, el metraje del condominio es obligatorio y debe ser un número positivo mayor que cero.",
  path: ["metrajeCondominio"],
})
.refine(data => {
  if (data.nivelCobroBancario === "condominio" && data.ingresarDetallesBancariosCondominio) {
    if (!data.cuentaRecaudacion?.trim() && !data.cci?.trim() && !data.nombreTitularCuenta?.trim() && (!data.bancoRecaudacion?.trim() || data.bancoRecaudacion === NONE_BANK_VALUE)) {
      // Si se eligió ingresar datos y todos están vacíos, no es error per se (son opcionales)
      // Pero si alguno se intenta ingresar, debería ser válido.
      // La validación individual de los campos bancarios maneja esto.
    }
  }
  return true;
});

export type CreateCondominioFormValues = z.infer<typeof createCondominioSchema>;

export interface AvailableAdmin {
  uid: string;
  email: string;
  name?: string;
}

export default function CreateCondominioPage() {
  const { toast } = useToast();
  const router = useRouter();
  const [availableAdmins, setAvailableAdmins] = React.useState<AvailableAdmin[]>([]);
  const [isLoadingAdmins, setIsLoadingAdmins] = React.useState(true);
  
  const methods = useForm<CreateCondominioFormValues>({ 
    resolver: zodResolver(createCondominioSchema),
    defaultValues: {
      nombre: "",
      direccion: "",
      nivelCobroBancario: "condominio",
      ingresarDetallesBancariosCondominio: false,
      cuentaRecaudacion: "",
      cci: "",
      nombreTitularCuenta: "",
      bancoRecaudacion: "", 
      adminEmail: "",
      porcentaje: false,
      mancomunado: false,
      metrajeCondominio: "",
    },
  });
  
  const watchedNivelCobro = methods.watch("nivelCobroBancario");
  const watchedIngresarDetallesBancariosCondominio = methods.watch("ingresarDetallesBancariosCondominio");

  React.useEffect(() => {
    if (watchedNivelCobro !== "condominio") {
      methods.setValue("ingresarDetallesBancariosCondominio", false);
    }
  }, [watchedNivelCobro, methods]);

  React.useEffect(() => {
    const fetchAdmins = async () => {
      setIsLoadingAdmins(true);
      try {
        const q = query(collection(db, "users"), where("role", "==", "administrador")); 
        const querySnapshot = await getDocs(q);
        const fetchedAdmins: AvailableAdmin[] = [];
        querySnapshot.forEach((doc) => {
          const data = doc.data();
          fetchedAdmins.push({
            uid: doc.id,
            email: data.email,
            name: data.name || data.email.split('@')[0],
          });
        });
        setAvailableAdmins(fetchedAdmins);
      } catch (error) {
        console.error("Error fetching admins from Firestore:", error);
        toast({
          title: "Error al Cargar Administradores",
          description: "No se pudieron cargar los administradores disponibles desde Firestore.",
          variant: "destructive",
        });
        setAvailableAdmins([]);
      } finally {
        setIsLoadingAdmins(false);
      }
    };

    fetchAdmins();
  }, [toast]);

  async function onSubmit(data: CreateCondominioFormValues) {
    methods.formState.isSubmitting;
    
    try {
      const condominioDocRef = doc(db, "condominios", data.nombre);
      const condominioDocSnap = await getDoc(condominioDocRef);
      if (condominioDocSnap.exists()) {
        toast({
          title: "Nombre de Condominio Duplicado",
          description: `El condominio con el nombre "${data.nombre}" ya existe. Por favor, elige un nombre único.`,
          variant: "destructive",
        });
        return;
      }

      if (data.adminEmail) {
        const adminEmailQuery = query(collection(db, "condominios"), where("adminEmail", "==", data.adminEmail));
        const adminEmailQuerySnapshot = await getDocs(adminEmailQuery);
        if (!adminEmailQuerySnapshot.empty) {
          toast({
            title: "Administrador ya Asignado",
            description: `El email "${data.adminEmail}" ya está asignado a otro condominio. Por favor, elige otro administrador o déjalo vacío.`,
            variant: "destructive",
          });
          return;
        }
      }
      
      const condominioDataToSave: Omit<CreateCondominioFormValues, 'ingresarDetallesBancariosCondominio'> & {
        numeroEtapas: number;
        numeroTorres: number;
        numeroUnidades: number;
        createdAt: Timestamp;
        updatedAt: Timestamp;
        metrajeCondominio: number | null;
        // Los campos bancarios se manejarán directamente de `data` si se ingresaron
      } = {
        nombre: data.nombre,
        direccion: data.direccion,
        nivelCobroBancario: data.nivelCobroBancario,
        cuentaRecaudacion: (data.nivelCobroBancario === "condominio" && data.ingresarDetallesBancariosCondominio) ? (data.cuentaRecaudacion || "") : "",
        cci: (data.nivelCobroBancario === "condominio" && data.ingresarDetallesBancariosCondominio) ? (data.cci || "") : "",
        nombreTitularCuenta: (data.nivelCobroBancario === "condominio" && data.ingresarDetallesBancariosCondominio) ? (data.nombreTitularCuenta || "") : "",
        bancoRecaudacion: (data.nivelCobroBancario === "condominio" && data.ingresarDetallesBancariosCondominio && data.bancoRecaudacion !== NONE_BANK_VALUE) ? (data.bancoRecaudacion || "") : "",
        adminEmail: data.adminEmail || "",
        porcentaje: data.porcentaje || false,
        mancomunado: data.mancomunado || false,
        metrajeCondominio: data.porcentaje && data.metrajeCondominio ? parseFloat(data.metrajeCondominio) : null, 
        numeroEtapas: 0, 
        numeroTorres: 0, 
        numeroUnidades: 0, 
        createdAt: Timestamp.fromDate(new Date()),
        updatedAt: Timestamp.fromDate(new Date()),
      };

      await setDoc(condominioDocRef, condominioDataToSave);
      
      toast({
        title: "Condominio Creado en Firestore",
        description: (
          <pre className="mt-2 w-[340px] rounded-md bg-card p-4 border">
            <code className="text-card-foreground">{JSON.stringify(condominioDataToSave, null, 2)}</code>
          </pre>
        ),
      });
      router.push('/condominio');
    } catch (error) {
      console.error("Error saving condominio to Firestore:", error);
      toast({
        title: "Error al Guardar en Firestore",
        description: "No se pudo guardar el condominio en la base de datos.",
        variant: "destructive",
      });
    }
  }

  return (
    <ProtectedRouteClient expectedRole="gerente"> 
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-lg shadow-md">
          <div className="flex items-center gap-3">
            <BuildingIcon className="h-7 w-7 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Crear Nuevo Condominio</h1>
          </div>
        </div>

        <Card className="shadow-lg max-w-2xl mx-auto w-full">
          <CardHeader>
            <CardTitle>Detalles del Condominio</CardTitle>
            <CardDescription className="text-justify">
              Ingresa la información para registrar un nuevo condominio en el sistema.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FormProvider {...methods}> 
              <Form {...methods}> 
                <form onSubmit={methods.handleSubmit(onSubmit)} className="space-y-6">
                  <CondominioDetailsFormSection />
                  
                  <div className="space-y-4 border-t border-border pt-6 mt-6">
                    <h3 className="text-lg font-medium text-foreground flex items-center gap-2">
                        <Landmark className="h-5 w-5 text-primary"/>
                        Configuración de Cobros y Detalles Bancarios
                    </h3>
                    <FormField
                        control={methods.control}
                        name="nivelCobroBancario"
                        render={({ field }) => (
                            <FormItem className="space-y-3">
                            <FormLabel className="text-base">¿A qué nivel se asociarán los detalles bancarios principales para los cobros?</FormLabel>
                            <FormControl>
                                <RadioGroup
                                onValueChange={field.onChange}
                                value={field.value}
                                className="flex flex-col space-y-1"
                                >
                                <FormItem className="flex items-center space-x-3 space-y-0">
                                    <FormControl><RadioGroupItem value="condominio" /></FormControl>
                                    <FormLabel className="font-normal flex items-center gap-1"><BuildingIcon className="h-4 w-4"/> A Nivel Condominio</FormLabel>
                                </FormItem>
                                <FormItem className="flex items-center space-x-3 space-y-0">
                                    <FormControl><RadioGroupItem value="etapa" /></FormControl>
                                    <FormLabel className="font-normal flex items-center gap-1"><Layers className="h-4 w-4"/> Por Etapas</FormLabel>
                                </FormItem>
                                <FormItem className="flex items-center space-x-3 space-y-0">
                                    <FormControl><RadioGroupItem value="torre" /></FormControl>
                                    <FormLabel className="font-normal flex items-center gap-1"><UsersIcon className="h-4 w-4"/> Por Torres</FormLabel>
                                </FormItem>
                                </RadioGroup>
                            </FormControl>
                            <FormMessage />
                            </FormItem>
                        )}
                    />
                    {watchedNivelCobro === "condominio" && (
                        <FormField
                            control={methods.control}
                            name="ingresarDetallesBancariosCondominio"
                            render={({ field }) => (
                                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                                    <div className="space-y-0.5">
                                        <FormLabel className="text-sm">Ingresar Detalles Bancarios para este Condominio</FormLabel>
                                        <FormDescription className="text-xs">
                                            Activa para añadir la cuenta, CCI, etc., a nivel de condominio.
                                        </FormDescription>
                                    </div>
                                    <FormControl>
                                        <Switch
                                            checked={field.value}
                                            onCheckedChange={field.onChange}
                                        />
                                    </FormControl>
                                </FormItem>
                            )}
                        />
                    )}
                  </div>
                  
                  {watchedNivelCobro === "condominio" && watchedIngresarDetallesBancariosCondominio && (
                    <BankingDetailsFormSection />
                  )}
                  
                  <AdminEmailSelectorFormSection
                    availableAdmins={availableAdmins}
                    isLoadingAdmins={isLoadingAdmins}
                  />
                  <AdditionalOptionsFormSection />

                  <div className="flex justify-end gap-2 pt-4">
                    <Link href="/condominio" passHref>
                       <Button type="button" variant="outline">Cancelar</Button>
                    </Link>
                    <Button type="submit" disabled={methods.formState.isSubmitting}>
                      {methods.formState.isSubmitting ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />Creando...</>) : "Crear Condominio"}
                    </Button>
                  </div>
                </form>
              </Form>
            </FormProvider>
          </CardContent>
        </Card>
      </div>
    </ProtectedRouteClient>
  );
}
