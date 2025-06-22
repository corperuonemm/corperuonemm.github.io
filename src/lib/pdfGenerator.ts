
'use client'; 

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  CondominioInfoPDF,
  DepartamentoInfoPDF,
  CalculatedReceiptDates,
  ConsumoData,
  CargoItem,
} from '@/app/(authenticated)/recibo-usuario/page';

export interface ThemeColorsPDF {
  primary: [number, number, number];
  primaryForeground: [number, number, number];
  secondaryRgb: [number, number, number];
  secondaryForeground: [number, number, number];
  mutedRgb: [number, number, number];
  mutedForeground: [number, number, number];
  accent: [number, number, number];
  accentForeground: [number, number, number];
  foregroundRgb: [number, number, number];
  borderRgb: [number, number, number];
}

async function getImageAsBase64(url: string): Promise<string | null> {
  if (!url) return null;
  try {
    const response = await fetch(`/api/image-proxy?url=${encodeURIComponent(url)}`);
    if (!response.ok) {
      console.error(`PDF Generator: Proxy error for ${url}, status: ${response.status}`);
      const errorBody = await response.text();
      console.error(`PDF Generator: Proxy error body for ${url}: ${errorBody}`);
      return null;
    }
    const data = await response.json();
    if (data.dataUrl) {
      return data.dataUrl;
    } else {
      console.error(`PDF Generator: Proxy for ${url} did not return dataUrl. Response:`, data);
      return null;
    }
  } catch (error: any) {
    console.error(`PDF Generator: Error fetching/converting image ${url} via proxy:`, error.message);
    return null;
  }
}

export async function generateReciboPDF({
  condominio,
  departamento,
  receiptDates,
  totalArea,
  consumo,
  cargos,
  totalAPagar,
  themeColors,
}: {
  condominio: CondominioInfoPDF | null;
  departamento: DepartamentoInfoPDF | undefined;
  receiptDates: CalculatedReceiptDates | null;
  totalArea: number;
  consumo: ConsumoData;
  cargos: CargoItem[];
  totalAPagar: string;
  themeColors: ThemeColorsPDF;
}): Promise<jsPDF | null> {
  if (!condominio || !departamento || !receiptDates?.currentMonthEmissionDate || !receiptDates?.currentMonthDueDate) {
    console.error("PDF Generation: Missing essential data.");
    return null;
  }

  try {
    const doc = new jsPDF({ orientation: 'p', unit: 'pt', format: 'a4' });
    const pageHeight = doc.internal.pageSize.getHeight();
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 30;
    let currentY = margin; 
    const columnGap = 20;
    const mainColumnWidth = (pageWidth - 2 * margin - columnGap) / 2;

    const fontSizeTitle = 18;
    const fontSizeCondoName = 16;
    const fontSizeSubtitle = 9;
    const fontSizeSectionTitle = 11;
    const fontSizeRegular = 10;
    const fontSizeSmall = 9;
    const fontSizeTable = 9.5;
    const fontSizeTotal = 13;
    const fontSizeFooter = 8;
    const tableCellPadding = 4;

    doc.setFont('helvetica', 'normal');

    // --- HEADER (60pt height) ---
    doc.setFillColor(...themeColors.primary);
    doc.rect(0, 0, pageWidth, 60, 'F');

    const logoBase64 = condominio.logoReciboUrl ? await getImageAsBase64(condominio.logoReciboUrl) : null;
    const logoBoxSize = 40;
    const logoX = margin;
    const logoY = (60 - logoBoxSize) / 2;

    if (logoBase64) {
      try {
        const imageMimeType = logoBase64.substring(logoBase64.indexOf(':') + 1, logoBase64.indexOf(';'));
        const imageFormat = imageMimeType.split('/')[1]?.toUpperCase() || 'PNG';
        doc.addImage(logoBase64, imageFormat, logoX, logoY, logoBoxSize, logoBoxSize);
      } catch (imgError) {
        console.error("PDF: Error adding logo image:", imgError);
        doc.setTextColor(...themeColors.primaryForeground);
        doc.setFontSize(fontSizeSubtitle).setFont('helvetica', 'bold');
        doc.text("Corperu", logoX + logoBoxSize / 2, logoY + (logoBoxSize / 2) - (fontSizeSubtitle / 2) + 2, { align: 'center' });
        doc.text("One", logoX + logoBoxSize / 2, logoY + (logoBoxSize / 2) + (fontSizeSubtitle / 2) + 2, { align: 'center' });
      }
    } else {
      doc.setTextColor(...themeColors.primaryForeground);
      doc.setFontSize(fontSizeSubtitle).setFont('helvetica', 'bold');
      doc.text("Corperu", logoX + logoBoxSize / 2, logoY + (logoBoxSize / 2) - (fontSizeSubtitle / 2) + 2, { align: 'center' });
      doc.text("One", logoX + logoBoxSize / 2, logoY + (logoBoxSize / 2) + (fontSizeSubtitle / 2) + 2, { align: 'center' });
    }

    doc.setTextColor(...themeColors.primaryForeground);
    const textBlockX = logoX + logoBoxSize + 10;
    doc.setFontSize(fontSizeCondoName).setFont('helvetica', 'bold').text(condominio.nombre || "Condominio", textBlockX, 26);
    doc.setFontSize(fontSizeSubtitle).setFont('helvetica', 'normal').text("Corperuone Servicios Generales S.a.C.S.", textBlockX, 39);
    doc.setFontSize(fontSizeTitle).setFont('helvetica', 'bold').text("RECIBO DE SERVICIOS", pageWidth - margin, 30, { align: 'right', baseline: 'middle' });

    currentY = 60 + 15;

    // --- INFO CLIENTE Y DETALLES RECIBO ---
    const clientDetailsStartY = currentY;
    doc.setFillColor(...themeColors.accent);
    doc.rect(margin, currentY, mainColumnWidth, 18, 'F');
    doc.setTextColor(...themeColors.accentForeground);
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("CLIENTE", margin + 5, currentY + 12.5);
    currentY += 18 + 7;
    doc.setTextColor(...themeColors.foregroundRgb);
    doc.setFontSize(fontSizeRegular).setFont('helvetica', 'normal');
    doc.text(`Nombre: ${departamento.nombreCliente || "N/A"}`, margin, currentY); currentY += 14;
    let ubicacionString = "";
    if (departamento.etapaNombre && departamento.etapaNombre !== 'N/A') ubicacionString += `Etapa - ${departamento.etapaNombre} `;
    if (departamento.torreNombre && departamento.torreNombre !== 'N/A') ubicacionString += `/ Torre - ${departamento.torreNombre} `;
    doc.text(`Ubicación: ${ubicacionString || "N/A"}`, margin, currentY); currentY += 14;
    doc.text(`Dpto: ${departamento.numeroDepto || "N/A"}`, margin, currentY);
    const leftColumnEndY = currentY;
    currentY = clientDetailsStartY;

    doc.setFillColor(...themeColors.accent);
    doc.rect(margin + mainColumnWidth + columnGap, currentY, mainColumnWidth, 18, 'F');
    doc.setTextColor(...themeColors.accentForeground);
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("DETALLES DEL RECIBO", margin + mainColumnWidth + columnGap + 5, currentY + 12.5);
    currentY += 18 + 7;
    doc.setTextColor(...themeColors.foregroundRgb);
    doc.setFontSize(fontSizeRegular).setFont('helvetica', 'normal');
    doc.text(`Fecha Emisión: ${receiptDates.currentMonthEmissionDate || "N/A"}`, margin + mainColumnWidth + columnGap, currentY); currentY += 14;
    doc.text(`Vence: ${receiptDates.currentMonthDueDate || "N/A"}`, margin + mainColumnWidth + columnGap, currentY); currentY += 14;
    let participacionNum = "0.0000";
    if (departamento.participacion) {
        const num = parseFloat(departamento.participacion);
        if (!isNaN(num)) participacionNum = num.toFixed(4);
    }
    doc.text(`Participación: ${participacionNum}%`, margin + mainColumnWidth + columnGap, currentY);
    currentY = Math.max(leftColumnEndY, currentY) + 25;

    // --- LECTURAS ---
    const imagePlaceholderWidth = mainColumnWidth;
    const imagePlaceholderHeight = imagePlaceholderWidth * (3 / 4);
    const lecturasStartY = currentY;

    const drawImageOrPlaceholder = async (imgBase64Url: string | null | undefined, x: number, y: number, width: number, height: number, placeholderText: string) => {
      if (imgBase64Url) {
        try {
          const imageMimeType = imgBase64Url.substring(imgBase64Url.indexOf(':') + 1, imgBase64Url.indexOf(';'));
          const imageFormat = imageMimeType.split('/')[1]?.toUpperCase() || 'PNG';
          doc.addImage(imgBase64Url, imageFormat, x, y, width, height);
        } catch (imgError) {
          console.error(`PDF: Error adding image (${placeholderText}):`, imgError);
          doc.setFillColor(...themeColors.mutedRgb).rect(x, y, width, height, 'F');
          doc.setTextColor(...themeColors.mutedForeground).setFontSize(fontSizeSmall).text(`IMAGEN ${placeholderText} NO DISPONIBLE`, x + width/2, y + height/2, {align: 'center', baseline: 'middle'});
        }
      } else {
        doc.setFillColor(...themeColors.mutedRgb).rect(x, y, width, height, 'F');
        doc.setTextColor(...themeColors.mutedForeground).setFontSize(fontSizeSmall).text(`FOTO ${placeholderText} NO PROVISTA`, x + width/2, y + height/2, {align: 'center', baseline: 'middle'});
      }
    };

    doc.setFillColor(...themeColors.accent);
    doc.rect(margin, currentY, imagePlaceholderWidth, 18, 'F');
    doc.setTextColor(...themeColors.accentForeground);
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("LECTURA ANTERIOR", margin + 5, currentY + 12.5);
    currentY += 18 + 4;
    doc.setTextColor(...themeColors.foregroundRgb);
    doc.setFontSize(fontSizeSmall).setFont('helvetica', 'normal').text("Foto contómetro mes anterior", margin, currentY);
    currentY += 12;
    const imgAnteriorBase64 = departamento.url_foto_lectura_anterior ? await getImageAsBase64(departamento.url_foto_lectura_anterior) : null;
    await drawImageOrPlaceholder(imgAnteriorBase64, margin, currentY, imagePlaceholderWidth, imagePlaceholderHeight, "ANTERIOR");
    const lectAntEndY = currentY + imagePlaceholderHeight;
    currentY = lecturasStartY; 

    doc.setFillColor(...themeColors.accent);
    doc.rect(margin + mainColumnWidth + columnGap, currentY, imagePlaceholderWidth, 18, 'F');
    doc.setTextColor(...themeColors.accentForeground);
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("LECTURA ACTUAL", margin + mainColumnWidth + columnGap + 5, currentY + 12.5);
    currentY += 18 + 4;
    doc.setTextColor(...themeColors.foregroundRgb);
    doc.setFontSize(fontSizeSmall).setFont('helvetica', 'normal').text("Foto contómetro mes Actual", margin + mainColumnWidth + columnGap, currentY);
    currentY += 12;
    const imgActualBase64 = departamento.url_foto_lectura_actual ? await getImageAsBase64(departamento.url_foto_lectura_actual) : null;
    await drawImageOrPlaceholder(imgActualBase64, margin + mainColumnWidth + columnGap, currentY, imagePlaceholderWidth, imagePlaceholderHeight, "ACTUAL");
    const lectActEndY = currentY + imagePlaceholderHeight;
    currentY = Math.max(lectAntEndY, lectActEndY) + 25;

    // --- DETALLE CONSUMO Y DETALLE CARGOS ---
    const tablesStartY = currentY;
    autoTable(doc, {
      startY: tablesStartY,
      head: [['DETALLE DE CONSUMO (AGUA)', 'Valor']],
      body: [
        ['LECT. ANTERIOR', consumo.anterior],
        ['LECT. ACTUAL', consumo.actual],
        [{content: 'CONSUMO TOTAL', styles: {fontStyle: 'bold' as 'bold'}}, {content: consumo.total, styles: {fontStyle: 'bold' as 'bold'}}],
      ],
      theme: 'grid', tableWidth: mainColumnWidth,
      margin: { left: margin, right: pageWidth - margin - mainColumnWidth },
      styles: { fontSize: fontSizeTable, cellPadding: tableCellPadding, textColor: themeColors.foregroundRgb, halign: 'left', lineColor: themeColors.borderRgb, lineWidth: 0.5 },
      headStyles: { fillColor: themeColors.secondaryRgb, textColor: themeColors.secondaryForeground, fontStyle: 'bold', halign: 'left', fontSize: fontSizeSectionTitle -1 },
      columnStyles: { 1: { halign: 'right' } }
    });
    const consumoTableEndY = (doc as any).lastAutoTable.finalY;

    autoTable(doc, {
      startY: tablesStartY,
      head: [['DETALLE DE CARGOS', 'Monto (S/.)']],
      body: cargos.map(cargo => [cargo.concepto, cargo.monto]),
      theme: 'grid', tableWidth: mainColumnWidth,
      margin: { left: margin + mainColumnWidth + columnGap, right: margin },
      styles: { fontSize: fontSizeTable, cellPadding: tableCellPadding, textColor: themeColors.foregroundRgb, halign: 'left', lineColor: themeColors.borderRgb, lineWidth: 0.5 },
      headStyles: { fillColor: themeColors.secondaryRgb, textColor: themeColors.secondaryForeground, fontStyle: 'bold', halign: 'left', fontSize: fontSizeSectionTitle -1 },
      columnStyles: { 1: { halign: 'right' } }
    });
    const cargosTableEndY = (doc as any).lastAutoTable.finalY;
    currentY = Math.max(consumoTableEndY, cargosTableEndY) + 15; 

    // --- UNIDADES INMOBILIARIAS ---
    const unidadesTableStartY = consumoTableEndY + 15; 
    const unidadesData = departamento.unidades.map(u => [u.tipo.charAt(0).toUpperCase() + u.tipo.slice(1), u.numero, u.area.toFixed(2)]);
    
    let participacionDisplayUnidades = "0.0000";
    if (departamento.participacion) {
        const numPart = parseFloat(departamento.participacion);
        if (!isNaN(numPart)) participacionDisplayUnidades = numPart.toFixed(4);
    }

    const totalAreaFooterRow = [
      {content: 'TOTAL ÁREA PROPIEDADES:', styles: {fontStyle: 'bold' as 'bold', halign: 'left' as 'left', fillColor: themeColors.secondaryRgb, textColor: themeColors.secondaryForeground}}, 
      {content: '', styles: {fillColor: themeColors.secondaryRgb}}, 
      {content: totalArea.toFixed(2) + ' m²', styles: {halign: 'right' as 'right', fontStyle: 'bold' as 'bold', fillColor: themeColors.secondaryRgb, textColor: themeColors.secondaryForeground}}
    ];
    const participacionFooterRow = [
      {content: 'PORCENTAJE DE PARTICIPACIÓN:', styles: {fontStyle: 'bold' as 'bold', halign: 'left' as 'left', fillColor: themeColors.secondaryRgb, textColor: themeColors.secondaryForeground}}, 
      {content: '', styles: {fillColor: themeColors.secondaryRgb}}, 
      {content: `${participacionDisplayUnidades}%`, styles: {halign: 'right' as 'right', fontStyle: 'bold' as 'bold', fillColor: themeColors.secondaryRgb, textColor: themeColors.secondaryForeground}}
    ];
    
    autoTable(doc, {
      startY: unidadesTableStartY,
      head: [['UNIDADES INMOBILIARIAS', 'Número', 'Área (m²)']],
      body: unidadesData,
      foot: [totalAreaFooterRow, participacionFooterRow],
      theme: 'grid', tableWidth: mainColumnWidth,
      margin: { left: margin, right: pageWidth - margin - mainColumnWidth },
      styles: { fontSize: fontSizeTable, cellPadding: tableCellPadding, textColor: themeColors.foregroundRgb, halign: 'left', lineColor: themeColors.borderRgb, lineWidth: 0.5 },
      headStyles: { fillColor: themeColors.secondaryRgb, textColor: themeColors.secondaryForeground, fontStyle: 'bold', halign: 'left', fontSize: fontSizeSectionTitle -1 },
      footStyles: { fillColor: themeColors.secondaryRgb, textColor: themeColors.secondaryForeground, fontStyle: 'bold', fontSize: fontSizeTable },
      columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' } },
    });
    currentY = Math.max((doc as any).lastAutoTable.finalY, cargosTableEndY) + 25;

    // --- BARRA TOTAL A PAGAR ---
    const totalBarHeight = 30;
    doc.setFillColor(...themeColors.primary);
    doc.rect(margin, currentY, pageWidth - 2 * margin, totalBarHeight, 'F');
    doc.setTextColor(...themeColors.primaryForeground);
    doc.setFontSize(fontSizeTotal).setFont('helvetica', 'bold');
    doc.text("TOTAL A PAGAR", margin + 10, currentY + totalBarHeight / 2, { baseline: 'middle' });
    doc.text(`S/. ${totalAPagar}`, pageWidth - margin - 10, currentY + totalBarHeight / 2, { align: 'right', baseline: 'middle' });
    currentY += totalBarHeight + 20;

    // --- LUGARES DE PAGO Y DATOS PARA PAGO ---
    const paymentInfoStartY = currentY;

    // Determine correct payment details
    let datosPagoFinales = {
        nombreTitularCuenta: condominio.nombreTitularCuenta,
        bancoRecaudacion: condominio.bancoRecaudacion,
        cuentaRecaudacion: condominio.cuentaRecaudacion,
        cci: condominio.cci,
    };
    if (condominio.cobros === 'etapa') {
        datosPagoFinales = {
            nombreTitularCuenta: departamento.etapaNombreTitularCuenta,
            bancoRecaudacion: departamento.etapaBancoRecaudacion,
            cuentaRecaudacion: departamento.etapaCuentaRecaudacion,
            cci: departamento.etapaCci,
        };
    } else if (condominio.cobros === 'torre') {
        datosPagoFinales = {
            nombreTitularCuenta: departamento.torreNombreTitularCuenta,
            bancoRecaudacion: departamento.torreBancoRecaudacion,
            cuentaRecaudacion: departamento.torreCuentaRecaudacion,
            cci: departamento.torreCci,
        };
    }

    doc.setFillColor(...themeColors.accent);
    doc.rect(margin, currentY, mainColumnWidth, 18, 'F');
    doc.setTextColor(...themeColors.accentForeground);
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("LUGARES DE PAGO", margin + 5, currentY + 12.5);
    currentY += 18 + 7;
    doc.setTextColor(...themeColors.foregroundRgb);
    doc.setFontSize(fontSizeSmall).setFont('helvetica', 'normal');
    doc.text("- Administración del Condominio", margin + 5, currentY); currentY += 11;
    doc.text("- Banca por Internet (BCP, Interbank, etc.)", margin + 5, currentY); currentY += 13;
    doc.text("Conserva este recibo para cualquier reclamo.", margin + 5, currentY);
    const paymentPlacesEndY = currentY;
    currentY = paymentInfoStartY;

    const datosPagoBoxX = margin + mainColumnWidth + columnGap;
    const datosPagoBoxY = currentY;
    const datosPagoBoxHeight = 70;
    doc.setFillColor(...themeColors.mutedRgb);
    doc.rect(datosPagoBoxX, datosPagoBoxY, mainColumnWidth, datosPagoBoxHeight, 'F');
    doc.setTextColor(...themeColors.mutedForeground);
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("DATOS PARA PAGO", datosPagoBoxX + 5, datosPagoBoxY + 14);
    currentY = datosPagoBoxY + 14 + 7;
    doc.setFontSize(fontSizeSmall).setFont('helvetica', 'normal');
    doc.text(`Titular: ${datosPagoFinales.nombreTitularCuenta || "N/A"}`, datosPagoBoxX + 5, currentY); currentY += 10;
    doc.text(`Banco: ${datosPagoFinales.bancoRecaudacion || "N/A"}`, datosPagoBoxX + 5, currentY); currentY += 10;
    doc.text(`Cuenta: ${datosPagoFinales.cuentaRecaudacion || "N/A"}`, datosPagoBoxX + 5, currentY); currentY += 10;
    doc.text(`CCI: ${datosPagoFinales.cci || "N/A"}`, datosPagoBoxX + 5, currentY);
    currentY = Math.max(paymentPlacesEndY, datosPagoBoxY + datosPagoBoxHeight) + 25;

    // --- FOOTER ---
    doc.setTextColor(...themeColors.mutedForeground);
    doc.setFontSize(fontSizeFooter).setFont('helvetica', 'normal');
    const footerText1 = "Corperuone Servicios Generales S.a.C.S. - Todos los derechos reservados.";
    const footerText2 = "Este es un recibo. Los montos y conceptos son para el periodo indicado.";
    doc.text(footerText1, pageWidth / 2, pageHeight - margin + 12, { align: 'center' });
    doc.text(footerText2, pageWidth / 2, pageHeight - margin + 12 + fontSizeFooter + 3, { align: 'center' });

    return doc;

  } catch (error) {
    console.error("Error during PDF generation:", error);
    return null;
  }
}
