
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import Link from 'next/link';
import { useRouter } from "next/navigation";
import { Mail, LockKeyhole, Shield, UserCog, Briefcase, ArrowLeft, Eye, User, KeySquare, Building } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import KossliSoftLogo from "@/components/KossliSoftLogo";
import CatSVG from "@/components/CatSVG";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
import { useAuth } from "@/hooks/useAuth";
import { useCondominio } from "@/contexts/CondominioContext";
import type { UserRoleType } from "@/components/auth/AuthProvider";
import { cn } from "@/lib/utils";

const signUpFormSchema = z.object({
  condominioId: z.string().optional(),
  email: z.string().email({ message: "Dirección de correo electrónico inválida." }).optional(),
  password: z.string().min(6, { message: "La contraseña debe tener al menos 6 caracteres." }),
  confirmPassword: z.string().min(6, {message: "La confirmación de contraseña debe tener al menos 6 caracteres."}),
  role: z.enum(["gerente", "administrador", "supervisor", "agente_lecturas", "propietario"], { required_error: "Debes seleccionar un rol." }) as z.ZodType<Extract<UserRoleType, "gerente" | "administrador" | "supervisor" | "agente_lecturas" | "propietario">>,
  managerKey: z.string().optional(),
})
.refine((data) => data.password === data.confirmPassword, {
  message: "Las contraseñas no coinciden.",
  path: ["confirmPassword"],
})
.refine((data) => {
  if (data.role === "gerente" && data.managerKey !== "9898") {
    return false;
  }
  return true;
}, {
  message: "Clave de Gerente incorrecta.",
  path: ["managerKey"],
})
.refine((data) => {
  if (data.role === 'propietario' && !data.condominioId) {
    return false;
  }
  return true;
}, {
  message: "Debes seleccionar un condominio.",
  path: ["condominioId"],
})
.refine((data) => {
  if (!data.email) {
    return false;
  }
  return true;
}, {
  message: "El correo electrónico es obligatorio.",
  path: ["email"],
});

const INTERNAL_ACCESS_KEY = "9898";

export default function SignUpForm() {
  const { signUpUser, loading: authLoading } = useAuth();
  const { allCondominios, isLoadingCondominio } = useCondominio();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();

  const [isEmailFocused, setIsEmailFocused] = useState(false);
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);
  const [isConfirmPasswordFocused, setIsConfirmPasswordFocused] = useState(false);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const [emailInputVCenter, setEmailInputVCenter] = useState<number | null>(null);

  const [showInternalRolesOptions, setShowInternalRolesOptions] = useState(false);
  const [isKeyPromptOpen, setIsKeyPromptOpen] = useState(false);
  const [unlockKeyValue, setUnlockKeyValue] = useState("");
  const [unlockKeyError, setUnlockKeyError] = useState<string | null>(null);

  const form = useForm<z.infer<typeof signUpFormSchema>>({
    resolver: zodResolver(signUpFormSchema),
    defaultValues: {
      email: "",
      password: "",
      confirmPassword: "",
      role: "propietario",
      managerKey: "",
      condominioId: undefined,
    },
  });

  const selectedRole = form.watch("role");
  const selectedCondominioId = form.watch("condominioId");
  const currentEmailLength = form.watch("email")?.length || 0;
  const actualPasswordFocus = isPasswordFocused || isConfirmPasswordFocused;

  // Now, the button will be disabled if role is 'propietario'
  const isFormDisabled = authLoading || isSubmitting || selectedRole === 'propietario';


  async function onSubmit(values: z.infer<typeof signUpFormSchema>) {
    if (!showInternalRolesOptions && values.role !== "propietario") {
        form.setError("role", { type: "manual", message: "Selecciona un rol válido o activa las opciones internas."});
        return;
    }
    setIsSubmitting(true);
    try {
      const condominioSeleccionado = allCondominios.find(c => c.id === values.condominioId);
      const result = await signUpUser(
        values.email!, 
        values.password, 
        values.role, 
        values.managerKey, 
        values.condominioId,
        condominioSeleccionado?.nombre
      );
      if (result?.success) {
        router.push("/login");
      }
    } catch (error) {
      console.error("Sign up submission error:", error);
    } finally {
      setIsSubmitting(false);
    }
  }

  const handleEmailFocus = () => {
    setIsEmailFocused(true);
    if (emailInputRef.current) {
      const rect = emailInputRef.current.getBoundingClientRect();
      setEmailInputVCenter(rect.top + rect.height / 2);
    }
  };
  const handleEmailBlur = () => setIsEmailFocused(false);

  const roleOptions: { value: Extract<UserRoleType, "gerente" | "administrador" | "supervisor" | "agente_lecturas" | "propietario">, label: string, icon: React.ElementType, disabled?: boolean, internal?: boolean }[] = [
    { value: "gerente", label: "Gerente", icon: Briefcase, internal: true },
    { value: "administrador", label: "Administrador", icon: UserCog, internal: true },
    { value: "supervisor", label: "Supervisor", icon: Eye, internal: true },
    { value: "agente_lecturas", label: "Agente de Lecturas", icon: User, internal: true },
    { value: "propietario", label: "Propietario", icon: User, disabled: false, internal: false },
  ];

  const handleInternalRolesSwitchChange = (checked: boolean) => {
    if (checked) {
      setIsKeyPromptOpen(true);
      setUnlockKeyValue("");
      setUnlockKeyError(null);
    } else {
      setShowInternalRolesOptions(false);
      setIsKeyPromptOpen(false); 
      setUnlockKeyValue("");
      setUnlockKeyError(null);
      if (form.getValues("role") !== "propietario") {
          form.setValue("role", "propietario", { shouldValidate: true });
      }
    }
  };

  const handleUnlockKeySubmit = () => {
    if (unlockKeyValue === INTERNAL_ACCESS_KEY) {
      setShowInternalRolesOptions(true); 
      setIsKeyPromptOpen(false);      
      setUnlockKeyValue("");
      setUnlockKeyError(null);
      if (form.getValues("role") === "propietario") {
          form.setValue("role", "gerente"); 
      }
    } else {
      setUnlockKeyError("Clave de acceso incorrecta.");
    }
  };

  const handleCancelKeyPrompt = () => {
    setIsKeyPromptOpen(false);      
    setShowInternalRolesOptions(false); 
    setUnlockKeyValue("");
    setUnlockKeyError(null);
    if (form.getValues("role") !== "propietario") {
       form.setValue("role", "propietario", { shouldValidate: true });
    }
  };


  useEffect(() => {
    if (!showInternalRolesOptions && form.getValues("role") !== "propietario") {
    }
  }, [showInternalRolesOptions, form]);

  return (
    <>
      <div className="flex justify-center">
         <CatSVG
          width="120"
          height="120"
          blinkOnPasswordFocus={actualPasswordFocus}
          isEmailFieldFocused={isEmailFocused}
          emailInputLength={currentEmailLength}
          emailInputVCenterPosition={emailInputVCenter}
        />
      </div>
      <Card className="w-full max-w-lg shadow-xl -mt-4 relative z-10">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex justify-center">
            <KossliSoftLogo textSize="text-3xl" />
          </div>
          <CardTitle className="text-3xl font-headline">Crear Nueva Cuenta</CardTitle>
          <CardDescription>Completa el formulario para registrarte.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
               <div className="space-y-2 pt-2">
                 <div className="flex items-center space-x-2">
                    <Switch
                        id="internal-roles-switch"
                        checked={showInternalRolesOptions}
                        onCheckedChange={handleInternalRolesSwitchChange}
                    />
                    <Label htmlFor="internal-roles-switch" className="text-sm font-medium">
                        Registrar como Personal Interno (requiere clave)
                    </Label>
                 </div>
                  {showInternalRolesOptions ? (
                    <FormField
                        control={form.control}
                        name="role"
                        render={({ field }) => (
                        <FormItem className="space-y-3 pt-2">
                            <FormLabel className="font-semibold">Selecciona tu Rol Interno</FormLabel>
                            <FormControl>
                            <RadioGroup
                                onValueChange={field.onChange}
                                value={field.value}
                                className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                            >
                                {roleOptions.filter(opt => opt.internal).map(option => (
                                <FormItem
                                    key={option.value}
                                    className={cn(
                                    "flex items-center space-x-2 space-y-0 p-3 border rounded-md transition-colors",
                                    option.disabled ? "opacity-50 cursor-not-allowed bg-muted/50" : "hover:bg-muted/20 cursor-pointer",
                                    field.value === option.value && !option.disabled && "bg-primary/10 border-primary"
                                    )}
                                >
                                    <FormControl>
                                    <RadioGroupItem value={option.value} id={`role-${option.value}`} disabled={option.disabled} />
                                    </FormControl>
                                    <FormLabel
                                    htmlFor={`role-${option.value}`}
                                    className={cn("font-normal flex items-center w-full", option.disabled ? "cursor-not-allowed" : "cursor-pointer")}
                                    >
                                    <option.icon className={cn("mr-2 h-4 w-4", option.disabled ? "text-muted-foreground" : "text-primary")} /> {option.label}
                                    </FormLabel>
                                </FormItem>
                                ))}
                            </RadioGroup>
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                  ) : (
                     <FormField
                        control={form.control}
                        name="role"
                        render={({ field }) => (
                        <FormItem className="space-y-3 pt-2">
                            <FormLabel className="font-semibold">Rol a Registrar</FormLabel>
                            <FormControl>
                            <RadioGroup
                                onValueChange={field.onChange}
                                value={field.value}
                                className="grid grid-cols-1 gap-2"
                            >
                                {roleOptions.filter(opt => !opt.internal).map(option => (
                                <FormItem
                                    key={option.value}
                                    className={cn(
                                    "flex items-center space-x-2 space-y-0 p-3 border rounded-md transition-colors",
                                    option.disabled ? "opacity-50 cursor-not-allowed bg-muted/50" : "hover:bg-muted/20 cursor-pointer",
                                    field.value === option.value && !option.disabled && "bg-primary/10 border-primary"
                                    )}
                                >
                                    <FormControl>
                                    <RadioGroupItem value={option.value} id={`role-${option.value}`} disabled={option.disabled} />
                                    </FormControl>
                                    <FormLabel
                                    htmlFor={`role-${option.value}`}
                                    className={cn("font-normal flex items-center w-full", option.disabled ? "cursor-not-allowed" : "cursor-pointer")}
                                    >
                                    <option.icon className={cn("mr-2 h-4 w-4", option.disabled ? "text-muted-foreground" : "text-primary")} /> {option.label}
                                    </FormLabel>
                                </FormItem>
                                ))}
                            </RadioGroup>
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                )}
                 <FormDescription className="text-xs pt-1">
                    El rol de administrador, supervisor y agente de lecturas requiere aprobación de un gerente.
                 </FormDescription>
              </div>

              {selectedRole === 'propietario' && (
                <FormField
                  control={form.control}
                  name="condominioId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Seleccionar Condominio</FormLabel>
                       <Select onValueChange={field.onChange} value={field.value} disabled={isLoadingCondominio}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder={isLoadingCondominio ? "Cargando condominios..." : "Elige tu condominio"} />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {allCondominios.map(condo => (
                              <SelectItem key={condo.id} value={condo.id!}>
                                {condo.nombre}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Correo Electrónico</FormLabel>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <FormControl>
                        <Input
                          placeholder="tu@correo.com"
                          {...field}
                          ref={emailInputRef}
                          className="pl-10"
                          onFocus={handleEmailFocus}
                          onBlur={handleEmailBlur}
                          disabled={selectedRole === 'propietario'}
                        />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Contraseña</FormLabel>
                    <div className="relative">
                      <LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <FormControl>
                        <Input
                          type="password"
                          placeholder="••••••••"
                          {...field}
                          className="pl-10"
                          onFocus={() => setIsPasswordFocused(true)}
                          onBlur={() => setIsPasswordFocused(false)}
                           disabled={selectedRole === 'propietario'}
                        />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="confirmPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Confirmar Contraseña</FormLabel>
                    <div className="relative">
                      <LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <FormControl>
                        <Input
                          type="password"
                          placeholder="••••••••"
                          {...field}
                          className="pl-10"
                           onFocus={() => setIsConfirmPasswordFocused(true)}
                           onBlur={() => setIsConfirmPasswordFocused(false)}
                           disabled={selectedRole === 'propietario'}
                        />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {showInternalRolesOptions && selectedRole === "gerente" && (
                <FormField
                  control={form.control}
                  name="managerKey"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Clave de Gerente</FormLabel>
                      <div className="relative">
                        <Shield className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <FormControl>
                          <Input
                            type="password"
                            placeholder="Clave secreta de gerente"
                            {...field}
                            className="pl-10"
                          />
                        </FormControl>
                      </div>
                      <FormDescription>
                        Necesitas una clave especial para registrarte como gerente.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
              <div className="pt-4">
                <Button type="submit" className="w-full" disabled={isFormDisabled}>
                  {authLoading || isSubmitting ? "Creando Cuenta..." : "Crear Cuenta"}
                </Button>
                 {selectedRole === 'propietario' && (
                    <p className="text-xs text-center mt-2 text-destructive">El registro de propietarios está temporalmente deshabilitado.</p>
                )}
              </div>
            </form>
          </Form>
        </CardContent>
        <CardFooter className="flex-col items-center gap-2">
            <p className="text-sm text-muted-foreground">
                ¿Ya tienes una cuenta?
            </p>
            <Link href="/login">
              <Button variant="link" className="text-sm -mt-2">
                  <ArrowLeft className="mr-1 h-4 w-4" /> Volver a Iniciar Sesión
              </Button>
            </Link>
        </CardFooter>
      </Card>

      <AlertDialog open={isKeyPromptOpen} onOpenChange={setIsKeyPromptOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desbloquear Roles Internos</AlertDialogTitle>
            <AlertDialogDescription>
              Ingresa la clave de acceso para mostrar las opciones de registro de personal interno.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="unlock-key-input">Clave de Acceso</Label>
            <div className="relative">
                <KeySquare className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                id="unlock-key-input"
                type="password"
                placeholder="Ingresa la clave"
                value={unlockKeyValue}
                onChange={(e) => setUnlockKeyValue(e.target.value)}
                className="pl-10"
                />
            </div>
            {unlockKeyError && <p className="text-sm text-destructive">{unlockKeyError}</p>}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleCancelKeyPrompt}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleUnlockKeySubmit}>Desbloquear</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

    