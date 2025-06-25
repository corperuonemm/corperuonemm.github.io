
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import * as brevo from '@getbrevo/brevo';

export async function POST(request: NextRequest) {
  const apiInstance = new brevo.TransactionalEmailsApi();
  apiInstance.setApiKey(
    brevo.TransactionalEmailsApiApiKeys.apiKey,
    process.env.BREVO_API_KEY!
  );

  try {
    const { emailDestino, nombreDestino, asunto, cuerpoHtml, pdfUrl, nombreArchivo } = await request.json();

    if (!emailDestino || !asunto || !cuerpoHtml) {
      return NextResponse.json(
        { success: false, message: 'Faltan datos requeridos (emailDestino, asunto, cuerpoHtml).' },
        { status: 400 }
      );
    }

    const sendSmtpEmail = new brevo.SendSmtpEmail();
    
    sendSmtpEmail.subject = asunto;
    sendSmtpEmail.htmlContent = cuerpoHtml;
    sendSmtpEmail.sender = { 
      name: process.env.BREVO_SENDER_NAME!, 
      email: process.env.BREVO_SENDER_EMAIL! 
    };
    sendSmtpEmail.to = [{ 
      email: emailDestino, 
      name: nombreDestino || emailDestino 
    }];

    if (pdfUrl && nombreArchivo) {
      sendSmtpEmail.attachment = [{
        url: pdfUrl,
        name: nombreArchivo,
      }];
    }

    const data = await apiInstance.sendTransacEmail(sendSmtpEmail);
    console.log('Correo enviado exitosamente a través de Brevo. Response:', data);
    return NextResponse.json({ success: true, message: 'Correo enviado con éxito.' });

  } catch (error: any) {
    console.error('Error al enviar correo con Brevo:', error.response?.body || error.message);
    const errorMessage = error.response?.body?.message || 'Error interno del servidor al enviar correo.';
    return NextResponse.json({ success: false, message: errorMessage }, { status: 500 });
  }
}
