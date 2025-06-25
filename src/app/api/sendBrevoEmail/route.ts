
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import * as brevo from '@getbrevo/brevo';

interface EmailData {
  nombreCondominio: string;
  nombreCliente: string;
  numeroDepto: string;
  montoTotal: number;
  conceptos: { nombre: string; monto: number }[];
}

function generateDetailedHtmlBody(data: EmailData): string {
    const conceptosHtml = data.conceptos.map(c => `
      <tr style="border-bottom: 1px solid #eaeaea;">
        <td style="padding: 8px;">${c.nombre}</td>
        <td style="padding: 8px; text-align: right;">S/. ${c.monto.toFixed(2)}</td>
      </tr>
    `).join('');

    return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #e1e1e1; border-radius: 8px; overflow: hidden;">
      <div style="background-color: #005a9c; color: white; padding: 20px; text-align: center;">
        <h2 style="margin: 0; font-size: 24px;">Notificación de Recibo - Condominio ${data.nombreCondominio}</h2>
      </div>
      <div style="padding: 20px;">
        <p>Estimado(a) ${data.nombreCliente},</p>
        <p>Le informamos que su recibo de servicios para el departamento <strong>${data.numeroDepto}</strong> ya se encuentra disponible.</p>
        <p>A continuación, le presentamos el detalle de los cargos correspondientes a este periodo:</p>
        
        <table style="width: 100%; border-collapse: collapse; margin-top: 20px; margin-bottom: 20px; font-size: 14px;">
          <thead style="background-color: #f7f7f7;">
            <tr>
              <th style="padding: 10px; border: 1px solid #ddd; text-align: left;">Concepto</th>
              <th style="padding: 10px; border: 1px solid #ddd; text-align: right;">Monto (S/.)</th>
            </tr>
          </thead>
          <tbody>
            ${conceptosHtml}
          </tbody>
          <tfoot>
            <tr style="background-color: #f0f0f0; font-weight: bold; font-size: 16px;">
              <td style="padding: 10px; border: 1px solid #ddd; text-align: right;">TOTAL A PAGAR</td>
              <td style="padding: 10px; border: 1px solid #ddd; text-align: right;">S/. ${data.montoTotal.toFixed(2)}</td>
            </tr>
          </tfoot>
        </table>
        
        <p>Para su conveniencia, hemos adjuntado el recibo completo en formato PDF (si fue generado).</p>
        <p>Saludos cordiales,</p>
        <p><strong>La Administración del Condominio ${data.nombreCondominio}</strong></p>
      </div>
      <div style="background-color: #f7f7f7; color: #888; padding: 10px; text-align: center; font-size: 12px;">
        Este es un correo electrónico generado automáticamente. Por favor, no responda a este mensaje.
      </div>
    </div>
    `;
}


export async function POST(request: NextRequest) {
  // --- DEBUGGING CONSOLE LOGS ---
  // These logs will appear in your server console (the terminal where you run `npm run dev`)
  console.log("\n--- [DEBUG] Brevo Email API Route Triggered ---");
  // Mask the API key for security in logs
  console.log(`[DEBUG] BREVO_API_KEY loaded: ${process.env.BREVO_API_KEY ? `******${process.env.BREVO_API_KEY.slice(-4)}` : 'NOT FOUND or EMPTY'}`);
  console.log(`[DEBUG] BREVO_SENDER_NAME loaded: ${process.env.BREVO_SENDER_NAME || 'NOT FOUND or EMPTY'}`);
  console.log(`[DEBUG] BREVO_SENDER_EMAIL loaded: ${process.env.BREVO_SENDER_EMAIL || 'NOT FOUND or EMPTY'}`);
  // --- END DEBUGGING ---

  const brevoApiKey = process.env.BREVO_API_KEY;
  const senderName = process.env.BREVO_SENDER_NAME;
  const senderEmail = process.env.BREVO_SENDER_EMAIL;

  const missingKeys = [];
  if (!brevoApiKey || brevoApiKey.trim() === '') missingKeys.push("BREVO_API_KEY");
  if (!senderName || senderName.trim() === '') missingKeys.push("BREVO_SENDER_NAME");
  if (!senderEmail || senderEmail.trim() === '') missingKeys.push("BREVO_SENDER_EMAIL");

  if (missingKeys.length > 0) {
    const errorMsg = `El servicio de correo no está configurado. Las siguientes variables de entorno faltan o están vacías: ${missingKeys.join(', ')}. Asegúrate de que estén en tu archivo .env.local y reinicia el servidor.`;
    console.error(errorMsg);
    return NextResponse.json(
      { success: false, message: errorMsg },
      { status: 500 }
    );
  }

  const apiInstance = new brevo.TransactionalEmailsApi();
  apiInstance.setApiKey(
    brevo.TransactionalEmailsApiApiKeys.apiKey,
    brevoApiKey
  );

  try {
    const { emailDestino, nombreDestino, pdfUrl, nombreArchivo, emailData } = await request.json();

    // --- DEBUGGING CONSOLE LOGS ---
    console.log('[DEBUG] Request body received:', { emailDestino, nombreDestino, pdfUrlExists: !!pdfUrl, nombreArchivo, emailDataExists: !!emailData });
    // --- END DEBUGGING ---

    if (!emailDestino || !emailData) {
      return NextResponse.json(
        { success: false, message: 'Faltan datos requeridos (emailDestino, emailData).' },
        { status: 400 }
      );
    }
    
    const cuerpoHtml = generateDetailedHtmlBody(emailData as EmailData);
    const asunto = `Tu recibo del condominio ${emailData.nombreCondominio} está listo`;


    const sendSmtpEmail = new brevo.SendSmtpEmail();
    
    sendSmtpEmail.subject = asunto;
    sendSmtpEmail.htmlContent = cuerpoHtml;
    sendSmtpEmail.sender = { 
      name: senderName, 
      email: senderEmail 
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
    console.error('--- [ERROR] Brevo API ---');
    console.error('Error al enviar correo con Brevo:', error.response?.body || error.message);
    const errorMessage = error.response?.body?.message || 'Error interno del servidor al enviar correo.';
    return NextResponse.json({ success: false, message: errorMessage }, { status: 500 });
  }
}
