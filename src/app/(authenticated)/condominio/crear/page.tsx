
"use client";

import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, FormProvider } from "react-hook-form"; 
import * as z from "zod";
import * as React from "react";
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, setDoc, getDoc, Timestamp } from 'firebase/firestore';

// Import new modular components
import CondominioDetailsFormSection from '@/components/condominio/crear/CondominioDetailsFormSection';
import BankingDetailsFormSection from '@/components/condominio/crear/BankingDetailsFormSection';
import AdminEmailSelectorFormSection from '@/components/condominio/crear/AdminEmailSelectorFormSection';
import AdditionalOptionsFormSection from '@/components/condominio/crear/AdditionalOptionsFormSection';

export const NONE_BANK_VALUE = "__NONE_BANK_SELECTION__"; 

const createCondominioSchema = z.object({
  nombre: z.string().min(3, { message: "El nombre debe tener al menos 3 caracteres." }).max(100, { message: "El nombre no puede exceder los 100 caracteres." }),
  direccion: z.string().min(5, { message: "La dirección debe tener al menos 5 caracteres." }).max(200, { message: "La dirección no puede exceder los 200 caracteres." }),
  cuentaRecaudacion: z.string().max(100, "Máximo 100 caracteres para la cuenta.").optional().or(z.literal('')),
  cci: z.string().max(100, "Máximo 100 caracteres para el CCI.").optional().or(z.literal('')),
  nombreTitularCuenta: z.string().max(100, "Máximo 100 caracteres para el titular de la cuenta.").optional().or(z.literal('')),
  bancoRecaudacion: z.string().max(50, "Máximo 50 caracteres para el banco.").optional().or(z.literal('')).or(z.literal(NONE_BANK_VALUE)),
  adminEmail: z.string().email({ message: "Email de administrador inválido." }).optional().or(z.literal('')),
  porcentaje: z.boolean().default(false).optional(),
  mancomunado: z.boolean().default(false).optional(),
  metrajeCondominio: z.string().optional().or(z.literal('')), // Será string del input, luego se parsea
})
.refine(data => {
  if (data.porcentaje) {
    if (!data.metrajeCondominio || data.metrajeCondominio.trim() === "") {
      return false; // Required if porcentaje is true
    }
    const num = parseFloat(data.metrajeCondominio);
    if (isNaN(num) || num <= 0) {
      return false; // Must be a positive number
    }
  }
  return true;
}, {
  message: "Si 'Cálculo por Porcentaje' está activo, el metraje del condominio es obligatorio y debe ser un número positivo mayor que cero.",
  path: ["metrajeCondominio"],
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

  React.useEffect(() => {
    const fetchAdmins = async () => {
      setIsLoadingAdmins(true);
      try {
        const q = query(collection(db, "users"), where("role", "==", "admin"));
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
      
      const condominioDataToSave = {
        nombre: data.nombre,
        direccion: data.direccion,
        cuentaRecaudacion: data.cuentaRecaudacion || "",
        cci: data.cci || "",
        nombreTitularCuenta: data.nombreTitularCuenta || "",
        bancoRecaudacion: data.bancoRecaudacion === NONE_BANK_VALUE ? "" : (data.bancoRecaudacion || ""),
        adminEmail: data.adminEmail || "",
        porcentaje: data.porcentaje || false,
        mancomunado: data.mancomunado || false,
        metrajeCondominio: data.porcentaje && data.metrajeCondominio ? parseFloat(data.metrajeCondominio) : null, // Use null for undefined
        numeroEtapas: 0, // Initialized to 0
        numeroTorres: 0, // Initialized to 0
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
    <ProtectedRouteClient expectedRole="manager">
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-lg shadow-md">
          <div className="flex items-center gap-3">
            <Building className="h-7 w-7 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Crear Nuevo Condominio</h1>
          </div>
        </div>

        <Card className="shadow-lg max-w-2xl mx-auto w-full">
          <CardHeader>
            <CardTitle>Detalles del Condominio</CardTitle>
            <CardDescription className="text-justify">
              Ingresa la información para registrar un nuevo condominio en el sistema. Se guardará en Firestore.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FormProvider {...methods}> 
              <Form {...methods}> 
                <form onSubmit={methods.handleSubmit(onSubmit)} className="space-y-6">
                  <CondominioDetailsFormSection />
                  <BankingDetailsFormSection />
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
