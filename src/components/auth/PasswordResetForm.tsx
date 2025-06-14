
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import Link from 'next/link';
import { MailQuestion } from "lucide-react"; 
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
import { useState } from "react";

const formSchema = z.object({
  email: z.string().email({ message: "Dirección de correo electrónico inválida." }),
});

export default function PasswordResetForm() {
  const { sendPasswordReset } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: "",
    },
  });

  async function onSubmit(values: z.infer<typeof formSchema>) {
    setIsSubmitting(true);
    try {
      await sendPasswordReset(values.email);
      setSubmitted(true);
    } catch (error) {
      // Error is handled by toast in AuthProvider
    } finally {
      setIsSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <>
        <div className="flex justify-center">
          <CatSVG width="120" height="120" />
        </div>
        <Card className="w-full max-w-md shadow-xl -mt-4">
          <CardHeader className="text-center">
             <div className="mx-auto mb-4 flex justify-center">
               <KossliSoftLogo iconSize={48} textSize="text-3xl" />
             </div>
            <CardTitle className="text-3xl font-headline">Revisa tu Correo Electrónico</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-center text-muted-foreground">
              Si existe una cuenta para el correo que ingresaste, recibirás un enlace para restablecer tu contraseña en breve.
            </p>
          </CardContent>
          <CardFooter className="flex justify-center">
            <Link href="/login">
              <Button variant="link">Volver al Inicio de Sesión</Button>
            </Link>
          </CardFooter>
        </Card>
      </>
    );
  }

  return (
    <>
      <div className="flex justify-center">
        <CatSVG width="120" height="120" />
      </div>
      <Card className="w-full max-w-md shadow-xl -mt-4">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex justify-center">
            <KossliSoftLogo iconSize={48} textSize="text-3xl" />
          </div>
          <CardTitle className="text-3xl font-headline">¿Olvidaste tu Contraseña?</CardTitle>
          <CardDescription>Ingresa tu correo para recibir un enlace de restablecimiento</CardDescription>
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
                      <MailQuestion className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <FormControl>
                        <Input placeholder="tu@correo.com" {...field} className="pl-10" />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? "Enviando..." : "Enviar Enlace de Restablecimiento"}
              </Button>
            </form>
          </Form>
        </CardContent>
        <CardFooter className="flex justify-center">
          <Link href="/login">
            <Button variant="link" className="text-sm">Volver al Inicio de Sesión</Button>
          </Link>
        </CardFooter>
      </Card>
    </>
  );
}
