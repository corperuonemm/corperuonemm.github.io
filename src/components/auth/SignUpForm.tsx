
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import Link from 'next/link';
import { useRouter } from "next/navigation";
import { Mail, LockKeyhole, Shield, UserCog, Briefcase, ArrowLeft } from "lucide-react"; 
import { useState, useRef } from "react";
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
import { useAuth } from "@/hooks/useAuth";
import type { UserRoleType } from "@/components/auth/AuthProvider"; 

const signUpFormSchema = z.object({
  email: z.string().email({ message: "Dirección de correo electrónico inválida." })
    .refine(email => { // Ensure admin emails follow a specific pattern if desired
      if (email.startsWith('admin@') || email.endsWith('@admin.kosslisoft.com')) {
        return true; 
      }
      // If it's not an admin email based on pattern, it might be a manager or other.
      // This specific refinement is for admin pattern.
      // For general "is this an admin email for purpose of 'admin' role", it's loose.
      // If we strictly want 'admin' role only for these patterns, this refine is fine.
      // Otherwise, role selection dictates more.
      return true; // Let role selection handle non-patterned admin emails
    }, { message: "El email de administrador debe ser admin@example.com o tuemail@admin.kosslisoft.com (ejemplo)."}).optional(),
  password: z.string().min(6, { message: "La contraseña debe tener al menos 6 caracteres." }),
  confirmPassword: z.string().min(6, {message: "La confirmación de contraseña debe tener al menos 6 caracteres."}),
  role: z.enum(["manager", "admin"], { required_error: "Debes seleccionar un rol." }) as z.ZodType<Extract<UserRoleType, "admin" | "manager">>, // Ensure role is 'admin' or 'manager'
  managerKey: z.string().optional(),
})
.refine((data) => data.password === data.confirmPassword, {
  message: "Las contraseñas no coinciden.",
  path: ["confirmPassword"],
})
.refine((data) => {
  if (data.role === "manager" && data.managerKey !== "9898") {
    return false;
  }
  return true;
}, {
  message: "Clave de Gerente incorrecta. La clave es '9898'.",
  path: ["managerKey"],
})
.refine((data) => { // Ensure email is provided if role is admin or manager
  if ((data.role === "admin" || data.role === "manager") && !data.email) {
    return false;
  }
  return true;
}, {
  message: "El correo electrónico es obligatorio para este rol.",
  path: ["email"],
});

export default function SignUpForm() {
  const { signUpUser, loading: authLoading } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();

  const [isEmailFocused, setIsEmailFocused] = useState(false);
  const [isPasswordFocused, setIsPasswordFocused] = useState(false); 
  const [isConfirmPasswordFocused, setIsConfirmPasswordFocused] = useState(false); 
  const emailInputRef = useRef<HTMLInputElement>(null);
  const [emailInputVCenter, setEmailInputVCenter] = useState<number | null>(null);


  const form = useForm<z.infer<typeof signUpFormSchema>>({
    resolver: zodResolver(signUpFormSchema),
    defaultValues: {
      email: "",
      password: "",
      confirmPassword: "",
      role: undefined, 
      managerKey: "",
    },
  });

  const selectedRole = form.watch("role");
  const currentEmailLength = form.watch("email")?.length || 0;
  
  const actualPasswordFocus = isPasswordFocused || isConfirmPasswordFocused;


  async function onSubmit(values: z.infer<typeof signUpFormSchema>) {
    setIsSubmitting(true);
    try {
      // Email must be asserted as non-null due to Zod schema refinement
      const result = await signUpUser(values.email!, values.password, values.role, values.managerKey);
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
            <KossliSoftLogo iconSize={48} textSize="text-3xl" />
          </div>
          <CardTitle className="text-3xl font-headline">Crear Nueva Cuenta</CardTitle>
          <CardDescription>Completa el formulario para registrarte.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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
                        />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="role"
                render={({ field }) => (
                  <FormItem className="space-y-3">
                    <FormLabel>Selecciona tu Rol</FormLabel>
                    <FormControl>
                      <RadioGroup
                        onValueChange={field.onChange}
                        defaultValue={field.value}
                        className="flex flex-col space-y-1 sm:flex-row sm:space-y-0 sm:space-x-4"
                      >
                        <FormItem className="flex items-center space-x-2 space-y-0">
                          <FormControl>
                            <RadioGroupItem value="manager" id="role-manager" />
                          </FormControl>
                          <FormLabel htmlFor="role-manager" className="font-normal flex items-center">
                            <Briefcase className="mr-2 h-4 w-4 text-primary" /> Gerente
                          </FormLabel>
                        </FormItem>
                        <FormItem className="flex items-center space-x-2 space-y-0">
                          <FormControl>
                            <RadioGroupItem value="admin" id="role-admin" />
                          </FormControl>
                          <FormLabel htmlFor="role-admin" className="font-normal flex items-center">
                            <UserCog className="mr-2 h-4 w-4 text-primary" /> Administrador
                          </FormLabel>
                        </FormItem>
                      </RadioGroup>
                    </FormControl>
                    <FormDescription>
                      El rol de administrador requiere aprobación de un gerente.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {selectedRole === "manager" && (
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
                        Necesitas una clave especial para registrarte como gerente. (Pista: 9898)
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
              <div className="pt-4">
                <Button type="submit" className="w-full" disabled={authLoading || isSubmitting}>
                  {authLoading || isSubmitting ? "Creando Cuenta..." : "Crear Cuenta"}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
        <CardFooter className="flex-col items-center gap-2">
            <p className="text-sm text-muted-foreground">
                ¿Ya tienes una cuenta?
            </p>
            <Link href="/login" legacyBehavior passHref>
            <Button variant="link" className="text-sm -mt-2">
                <ArrowLeft className="mr-1 h-4 w-4" /> Volver a Iniciar Sesión
            </Button>
            </Link>
        </CardFooter>
      </Card>
    </>
  );
}
