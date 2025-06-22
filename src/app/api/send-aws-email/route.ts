
import { SESClient, SendEmailCommand } from "@aws-sdk/client-ses";
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Configura el cliente de SES usando las variables de entorno
const sesClient = new SESClient({
  region: process.env.AWS_SES_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
});

export async function POST(request: NextRequest) {
  try {
    const { emailDestino, asunto, cuerpoHtml } = await request.json();
    const emailRemitente = process.env.AWS_SES_VERIFIED_SENDER;

    if (!emailDestino || !asunto || !cuerpoHtml || !emailRemitente) {
      return NextResponse.json(
        { success: false, error: 'Faltan parámetros requeridos: emailDestino, asunto, cuerpoHtml o AWS_SES_VERIFIED_SENDER no está configurado.' },
        { status: 400 }
      );
    }

    const sendEmailCommand = new SendEmailCommand({
      Destination: { ToAddresses: [emailDestino] },
      Message: {
        Body: { Html: { Charset: "UTF-8", Data: cuerpoHtml } },
        Subject: { Charset: "UTF-8", Data: asunto },
      },
      Source: emailRemitente,
    });

    const result = await sesClient.send(sendEmailCommand);
    return NextResponse.json({ success: true, messageId: result.MessageId });

  } catch (error: any) {
    console.error("Error al enviar correo con AWS SES:", error);
    const errorMessage = error.message || "Error desconocido al enviar el correo con SES.";
    // Propagate a more specific error message from the AWS SDK
    return NextResponse.json(
      { success: false, error: `Error de AWS SES: ${errorMessage}` },
      { status: 500 }
    );
  }
}
