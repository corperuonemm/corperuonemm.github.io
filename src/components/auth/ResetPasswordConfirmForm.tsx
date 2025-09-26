"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import Link from 'next/link';
import { useRouter } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import { LockKeyhole, Mail, ShieldCheck, Loader2 } from "lucide-react";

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
import { useToast } from "@/hooks/use-toast";
import { auth } from '@/lib/firebase';
import { verifyPasswordResetCode, confirmPasswordReset, type AuthError } from 'firebase/auth';

const formSchema = z.object({
  password: z.string().min(6, { message: "La contraseña debe tener al menos 6 caracteres." }),
  confirmPassword: z.string().min(6, {message: "La confirmación de contraseña debe tener al menos 6 caracteres."}),
})
.refine((data) => data.password === data.confirmPassword, {
  message: "Las contraseñas no coinciden.",
  path: ["confirmPassword"],
});


interface ResetPasswordConfirmFormProps {
    actionCode: string;
}

export default function ResetPasswordConfirmForm({ actionCode }: ResetPasswordConfirmFormProps) {
  const { toast } = useToast();
  const router = useRouter();
  const [isVerifying, setIsVerifying] = useState(true);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);

  useEffect(() => {
    const verifyCode = async () => {
      if (!actionCode) {
        setVerificationError("No se proporcionó un código de restablecimiento.");
        setIsVerifying(false);
        return;
      }
      try {
        const email = await verifyPasswordResetCode(auth, actionCode);
        setVerifiedEmail(email);
      } catch (error) {
        const authError = error as AuthError;
        switch (authError.code) {
          case 'auth/expired-action-code':
            setVerificationError("El código ha expirado. Por favor, solicita un nuevo enlace de restablecimiento.");
            break;
          case 'auth/invalid-action-code':
            setVerificationError("El código es inválido. Puede que ya se haya usado o que esté malformado.");
            break;
          default:
            setVerificationError("Error al verificar el código. Por favor, inténtalo de nuevo.");
            break;
        }
        console.error("Password reset code verification error:", authError);
      } finally {
        setIsVerifying(false);
      }
    };
    verifyCode();
  }, [actionCode]);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
  });

  async function onSubmit(values: z.infer<typeof formSchema>) {
    if (!actionCode) {
      toast({ title: "Error", description: "Falta el código de acción.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    try {
      await confirmPasswordReset(auth, actionCode, values.password);
      setResetSuccess(true);
      toast({ title: "Éxito", description: "Tu contraseña ha sido cambiada. Ya puedes iniciar sesión." });
    } catch (error) {
       const authError = error as AuthError;
       toast({ title: "Error al Cambiar Contraseña", description: authError.message, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isVerifying) {
    return (
        <div className="flex flex-col items-center gap-2 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin"/>
            <p>Verificando enlace...</p>
        </div>
    );
  }

  if (verificationError) {
    return (
        <div className="text-center">
            <h2 className="text-xl font-semibold text-destructive mb-2">Enlace no válido</h2>
            <p className="text-muted-foreground">{verificationError}</p>
            <Button asChild variant="link" className="mt-4">
                <Link href="/forgot-password">Solicitar un nuevo enlace</Link>
            </Button>
        </div>
    );
  }

  if (resetSuccess) {
    return (
      <div className="text-center">
        <ShieldCheck className="h-12 w-12 text-green-500 mx-auto mb-4" />
        <h2 className="text-xl font-semibold mb-2">Contraseña Actualizada</h2>
        <p className="text-muted-foreground">Tu contraseña ha sido cambiada exitosamente.</p>
        <Button asChild className="mt-4">
          <Link href="/login">Ir a Iniciar Sesión</Link>
        </Button>
      </div>
    );
  }

  return (
    <Form {...form}>
      <p className="text-sm text-center text-muted-foreground mb-4">
        Estás cambiando la contraseña para: <strong className="text-foreground">{verifiedEmail}</strong>
      </p>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nueva Contraseña</FormLabel>
              <div className="relative">
                <LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <FormControl>
                  <Input type="password" placeholder="••••••••" {...field} className="pl-10" />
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
              <FormLabel>Confirmar Nueva Contraseña</FormLabel>
              <div className="relative">
                <LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <FormControl>
                  <Input type="password" placeholder="••••••••" {...field} className="pl-10" />
                </FormControl>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}
          {isSubmitting ? "Cambiando Contraseña..." : "Cambiar Contraseña"}
        </Button>
      </form>
    </Form>
  );
}
