
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import Link from 'next/link';
import { useRouter } from "next/navigation";
import { Mail, LockKeyhole, UserPlus } from "lucide-react";
import { useState, useRef } from "react";
import KossliSoftLogo from "@/components/KossliSoftLogo";
import CatSVG from "@/components/CatSVG";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { Separator } from "@/components/ui/separator";


const formSchema = z.object({
  email: z.string().email({ message: "Dirección de correo electrónico inválida." }),
  password: z.string().min(6, { message: "La contraseña debe tener al menos 6 caracteres." }),
});

export default function LoginForm() {
  const { signInUser, loading: authLoading } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();
  const [isEmailFocused, setIsEmailFocused] = useState(false);
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const [emailInputVCenter, setEmailInputVCenter] = useState<number | null>(null);


  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const currentEmailLength = form.watch("email")?.length || 0;

  async function onSubmit(values: z.infer<typeof formSchema>) {
    setIsSubmitting(true);
    const user = await signInUser(values.email, values.password);
    
    // Redirection logic is now primarily handled by the AuthProvider and ProtectedRouteClient
    // based on the role fetched from Firestore.
    // However, if a direct redirect is needed here AFTER role is confirmed:
    if (user) {
      // The role is available in AuthContext after signInUser completes and onAuthStateChanged runs
      // For immediate redirect, you might need signInUser to also return the role or trigger a state update
      // that ProtectedRouteClient can pick up.
      // For now, relying on existing ProtectedRouteClient/page-level useEffects for redirection.
      // router.push('/'); // Generic push, specific dashboard pushes are in page.tsx/layout.tsx effects
    } else {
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

  const handleEmailBlur = () => {
    setIsEmailFocused(false);
    setEmailInputVCenter(null);
  };

  return (
    <>
      <div className="flex justify-center">
        <CatSVG
          width="120"
          height="120"
          blinkOnPasswordFocus={isPasswordFocused}
          isEmailFieldFocused={isEmailFocused}
          emailInputLength={currentEmailLength}
          emailInputVCenterPosition={emailInputVCenter}
        />
      </div>
      <Card className="w-full max-w-md shadow-xl -mt-4 relative z-10">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex justify-center">
            <KossliSoftLogo iconSize={48} textSize="text-3xl" iconClassName="stroke-accent" textClassName="[&>span:first-child]:text-primary [&>span:last-child]:text-accent" />
          </div>
          <CardTitle className="text-3xl font-headline">Bienvenido de Nuevo</CardTitle>
          <CardDescription>Inicia sesión para acceder a tu panel</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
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
                          onChange={(e) => {
                            field.onChange(e);
                          }}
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
                          placeholder="Ingresa contraseña"
                          {...field}
                          className="pl-10"
                          onFocus={() => setIsPasswordFocused(true)}
                          onBlur={() => setIsPasswordFocused(false)}
                           onChange={(e) => {
                            field.onChange(e);
                          }}
                        />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" className="w-full" disabled={authLoading || isSubmitting}>
                {authLoading || isSubmitting ? "Iniciando Sesión..." : "Iniciar Sesión"}
              </Button>
            </form>
          </Form>
        </CardContent>
        <CardFooter className="flex flex-col gap-4">
          <Link href="/forgot-password">
            <Button variant="link" className="text-sm">¿Olvidaste tu Contraseña?</Button>
          </Link>
          <div className="w-full flex items-center gap-2">
            <Separator className="flex-1" />
            <span className="text-xs text-muted-foreground">O</span>
            <Separator className="flex-1" />
          </div>
          <Link href="/signup">
            <Button variant="outline" className="w-full">
              <UserPlus className="mr-2 h-4 w-4" />
              Crear Nueva Cuenta
            </Button>
          </Link>
        </CardFooter>
      </Card>
    </>
  );
}
