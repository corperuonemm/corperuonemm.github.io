
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  CondominioInfoPDF,
  DepartamentoInfoPDF,
  CalculatedReceiptDates,
  ConsumoData,
  CargoItem,
} from '@/app/(authenticated)/recibo-usuario/page';

// Nueva interfaz para los colores del tema
export interface ThemeColorsPDF {
  primary: [number, number, number];
  primaryForeground: [number, number, number];
  accent: [number, number, number];
  accentForeground: [number, number, number];
  foregroundRgb: [number, number, number];
  borderRgb: [number, number, number];
  mutedRgb: [number, number, number];
  secondaryRgb: [number, number, number];
}

async function getImageAsBase64(url: string): Promise<string | null> {
  if (!url) return null;
  try {
    const response = await fetch(`/api/image-proxy?url=${encodeURIComponent(url)}`);
    if (!response.ok) {
      console.error(`PDF Generator: Proxy error for ${url}, status: ${response.status}`);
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

interface GenerateReciboPDFParams {
  condominio: CondominioInfoPDF | null;
  departamento: DepartamentoInfoPDF | undefined;
  receiptDates: CalculatedReceiptDates | null;
  totalArea: number;
  consumo: ConsumoData;
  cargos: CargoItem[];
  totalAPagar: string;
  themeColors: ThemeColorsPDF; // Nuevo parámetro para los colores del tema
}

export async function generateReciboPDF({
  condominio,
  departamento,
  receiptDates,
  totalArea,
  consumo,
  cargos,
  totalAPagar,
  themeColors, // Usar los colores del tema
}: GenerateReciboPDFParams): Promise<jsPDF | null> {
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

    // --- COLORES DEL TEMA ---
    const headerBgColor = themeColors.primary;
    const headerTextColor = themeColors.primaryForeground;
    const sectionTitleBgColor = themeColors.accent;
    const sectionTitleTextColor = themeColors.accentForeground;
    const totalBarBgColor = themeColors.primary;
    const totalBarTextColor = themeColors.primaryForeground;
    const paymentBoxBgColor = themeColors.secondaryRgb; 
    const paymentBoxTextColor = themeColors.foregroundRgb; // O themeColors.secondaryForeground
    const textOnLightColor = themeColors.foregroundRgb;
    const lineColor = themeColors.borderRgb;
    const placeholderBgColor = themeColors.mutedRgb;
    const placeholderTextColor = themeColors.foregroundRgb; // o themeColors.mutedForeground

    // --- FUENTES (pt) ---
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

    // --- CABECERA ---
    doc.setFillColor(headerBgColor[0], headerBgColor[1], headerBgColor[2]);
    doc.rect(0, 0, pageWidth, 60, 'F');

    const logoBase64 = condominio.logoReciboUrl ? await getImageAsBase64(condominio.logoReciboUrl) : null;
    const logoBoxSize = 40;
    const logoX = margin;
    const logoY = margin / 2 + (60 - logoBoxSize) / 2;
    if (logoBase64) {
      try {
        const imageMimeType = logoBase64.substring(logoBase64.indexOf(':') + 1, logoBase64.indexOf(';'));
        const imageFormat = imageMimeType.split('/')[1]?.toUpperCase() || 'PNG';
        const img = new Image();
        img.src = logoBase64;
        await new Promise(resolve => { img.onload = resolve; });
        const aspectRatio = img.naturalWidth / img.naturalHeight;
        let logoWidth = logoBoxSize, logoHeight = logoBoxSize;
        if (aspectRatio > 1) logoHeight = logoBoxSize / aspectRatio; else logoWidth = logoBoxSize * aspectRatio;
        const logoRenderX = logoX + (logoBoxSize - logoWidth) / 2;
        const logoRenderY = logoY + (logoBoxSize - logoHeight) / 2;
        doc.addImage(logoBase64, imageFormat, logoRenderX, logoRenderY, logoWidth, logoHeight);
      } catch (imgError) {
        console.error("PDF: Error adding logo image:", imgError);
        doc.setTextColor(headerTextColor[0], headerTextColor[1], headerTextColor[2]); // Usar color de texto de cabecera
        doc.setFontSize(fontSizeSubtitle).setFont('helvetica', 'bold').text("LOGO", logoX + logoBoxSize/2 , logoY + logoBoxSize/2, {align: 'center', baseline: 'middle'});
      }
    } else {
      doc.setTextColor(headerTextColor[0], headerTextColor[1], headerTextColor[2]); // Usar color de texto de cabecera
      doc.setFontSize(fontSizeSubtitle).setFont('helvetica', 'bold').text("Peru", logoX + logoBoxSize/2 - doc.getTextWidth("Peru")/2 , logoY + logoBoxSize/2 - 5, {align: 'center'});
      doc.setFontSize(fontSizeSubtitle).setFont('helvetica', 'bold').text("One", logoX + logoBoxSize/2 - doc.getTextWidth("One")/2 , logoY + logoBoxSize/2 + 5, {align: 'center'});
    }

    doc.setTextColor(headerTextColor[0], headerTextColor[1], headerTextColor[2]);
    doc.setFontSize(fontSizeCondoName).setFont('helvetica', 'bold').text(condominio.nombre || "Condominio", logoX + logoBoxSize + 10, logoY + 18);
    doc.setFontSize(fontSizeSubtitle).setFont('helvetica', 'normal').text("Corperuone Servicios Generales S.a.C.S.", logoX + logoBoxSize + 10, logoY + 30);

    doc.setFontSize(fontSizeTitle).setFont('helvetica', 'bold').text("RECIBO DE SERVICIOS", pageWidth - margin, logoY + 25, { align: 'right' });
    currentY = 60 + 15;

    // --- INFO CLIENTE Y DETALLES RECIBO ---
    const clientDetailsStartY = currentY;
    doc.setFillColor(sectionTitleBgColor[0], sectionTitleBgColor[1], sectionTitleBgColor[2]);
    doc.rect(margin, currentY, mainColumnWidth, 18, 'F');
    doc.setTextColor(sectionTitleTextColor[0], sectionTitleTextColor[1], sectionTitleTextColor[2]);
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("CLIENTE", margin + 5, currentY + 12.5);
    currentY += 18 + 7;
    doc.setTextColor(textOnLightColor[0], textOnLightColor[1], textOnLightColor[2]);
    doc.setFontSize(fontSizeRegular).setFont('helvetica', 'normal');
    doc.text(`Nombre: ${departamento.nombreCliente || "N/A"}`, margin, currentY); currentY += 14;
    let ubicacionString = "";
    if (departamento.etapaNombre && departamento.etapaNombre !== 'N/A') ubicacionString += `Etapa - ${departamento.etapaNombre} `;
    if (departamento.torreNombre && departamento.torreNombre !== 'N/A') ubicacionString += `/ Torre - ${departamento.torreNombre} `;
    doc.text(`Ubicación: ${ubicacionString || "N/A"}`, margin, currentY); currentY += 14;
    doc.text(`Dpto: ${departamento.numeroDepto || "N/A"}`, margin, currentY);
    const leftColumnEndY = currentY;
    currentY = clientDetailsStartY;

    doc.setFillColor(sectionTitleBgColor[0], sectionTitleBgColor[1], sectionTitleBgColor[2]);
    doc.rect(margin + mainColumnWidth + columnGap, currentY, mainColumnWidth, 18, 'F');
    doc.setTextColor(sectionTitleTextColor[0], sectionTitleTextColor[1], sectionTitleTextColor[2]);
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("DETALLES DEL RECIBO", margin + mainColumnWidth + columnGap + 5, currentY + 12.5);
    currentY += 18 + 7;
    doc.setTextColor(textOnLightColor[0], textOnLightColor[1], textOnLightColor[2]);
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
          doc.setFillColor(placeholderBgColor[0], placeholderBgColor[1], placeholderBgColor[2]).rect(x, y, width, height, 'F');
          doc.setTextColor(placeholderTextColor[0], placeholderTextColor[1], placeholderTextColor[2]).setFontSize(fontSizeSmall).text(`IMAGEN ${placeholderText} NO DISPONIBLE`, x + width/2, y + height/2, {align: 'center', baseline: 'middle'});
        }
      } else {
        doc.setFillColor(placeholderBgColor[0], placeholderBgColor[1], placeholderBgColor[2]).rect(x, y, width, height, 'F');
        doc.setTextColor(placeholderTextColor[0], placeholderTextColor[1], placeholderTextColor[2]).setFontSize(fontSizeSmall).text(`FOTO ${placeholderText} NO PROVISTA`, x + width/2, y + height/2, {align: 'center', baseline: 'middle'});
      }
    };

    doc.setFillColor(sectionTitleBgColor[0], sectionTitleBgColor[1], sectionTitleBgColor[2]);
    doc.rect(margin, currentY, imagePlaceholderWidth, 18, 'F');
    doc.setTextColor(sectionTitleTextColor[0], sectionTitleTextColor[1], sectionTitleTextColor[2]);
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("LECTURA ANTERIOR", margin + 5, currentY + 12.5);
    currentY += 18 + 4;
    doc.setTextColor(textOnLightColor[0], textOnLightColor[1], textOnLightColor[2]);
    doc.setFontSize(fontSizeSmall).setFont('helvetica', 'normal').text("Foto contómetro mes anterior", margin, currentY);
    currentY += 12;
    const imgAnteriorBase64 = departamento.url_foto_lectura_anterior ? await getImageAsBase64(departamento.url_foto_lectura_anterior) : null;
    await drawImageOrPlaceholder(imgAnteriorBase64, margin, currentY, imagePlaceholderWidth, imagePlaceholderHeight, "ANTERIOR");
    const lectAntEndY = currentY + imagePlaceholderHeight;
    currentY = lecturasStartY; 

    doc.setFillColor(sectionTitleBgColor[0], sectionTitleBgColor[1], sectionTitleBgColor[2]);
    doc.rect(margin + mainColumnWidth + columnGap, currentY, imagePlaceholderWidth, 18, 'F');
    doc.setTextColor(sectionTitleTextColor[0], sectionTitleTextColor[1], sectionTitleTextColor[2]);
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("LECTURA ACTUAL", margin + mainColumnWidth + columnGap + 5, currentY + 12.5);
    currentY += 18 + 4;
    doc.setTextColor(textOnLightColor[0], textOnLightColor[1], textOnLightColor[2]);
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
      styles: { fontSize: fontSizeTable, cellPadding: tableCellPadding, textColor: textOnLightColor, halign: 'left', lineColor: lineColor, lineWidth: 0.5 },
      headStyles: { fillColor: sectionTitleBgColor, textColor: sectionTitleTextColor, fontStyle: 'bold', halign: 'left', fontSize: fontSizeSectionTitle -1 },
      columnStyles: { 1: { halign: 'right' } }
    });
    const consumoTableEndY = (doc as any).lastAutoTable.finalY;

    autoTable(doc, {
      startY: tablesStartY,
      head: [['DETALLE DE CARGOS', 'Monto (S/.)']],
      body: cargos.map(cargo => [cargo.concepto, cargo.monto]),
      theme: 'grid', tableWidth: mainColumnWidth,
      margin: { left: margin + mainColumnWidth + columnGap, right: margin },
      styles: { fontSize: fontSizeTable, cellPadding: tableCellPadding, textColor: textOnLightColor, halign: 'left', lineColor: lineColor, lineWidth: 0.5 },
      headStyles: { fillColor: sectionTitleBgColor, textColor: sectionTitleTextColor, fontStyle: 'bold', halign: 'left', fontSize: fontSizeSectionTitle -1 },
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
      {content: 'TOTAL ÁREA PROPIEDADES:', styles: {fontStyle: 'bold' as 'bold', halign: 'left' as 'left'}}, 
      {content: '', styles: {}}, 
      {content: totalArea.toFixed(2) + ' m²', styles: {halign: 'right' as 'right', fontStyle: 'bold' as 'bold'}}
    ];
    const participacionFooterRow = [
      {content: 'PORCENTAJE DE PARTICIPACIÓN:', styles: {fontStyle: 'bold' as 'bold', halign: 'left' as 'left'}}, 
      {content: '', styles: {}}, 
      {content: `${participacionDisplayUnidades}%`, styles: {halign: 'right' as 'right', fontStyle: 'bold' as 'bold'}}
    ];
    
    autoTable(doc, {
      startY: unidadesTableStartY,
      head: [['UNIDADES INMOBILIARIAS', 'Número', 'Área (m²)']],
      body: unidadesData,
      foot: [totalAreaFooterRow, participacionFooterRow],
      theme: 'grid', tableWidth: mainColumnWidth,
      margin: { left: margin, right: pageWidth - margin - mainColumnWidth },
      styles: { fontSize: fontSizeTable, cellPadding: tableCellPadding, textColor: textOnLightColor, halign: 'left', lineColor: lineColor, lineWidth: 0.5 },
      headStyles: { fillColor: sectionTitleBgColor, textColor: sectionTitleTextColor, fontStyle: 'bold', halign: 'left', fontSize: fontSizeSectionTitle -1 },
      footStyles: { fillColor: sectionTitleBgColor, textColor: sectionTitleTextColor, fontStyle: 'bold', fontSize: fontSizeTable },
      columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' } },
    });
    currentY = Math.max((doc as any).lastAutoTable.finalY, cargosTableEndY) + 25;

    // --- BARRA TOTAL A PAGAR ---
    doc.setFillColor(totalBarBgColor[0], totalBarBgColor[1], totalBarBgColor[2]);
    doc.rect(margin, currentY, pageWidth - 2 * margin, 30, 'F');
    doc.setTextColor(totalBarTextColor[0], totalBarTextColor[1], totalBarTextColor[2]);
    doc.setFontSize(fontSizeTotal).setFont('helvetica', 'bold').text("TOTAL A PAGAR", margin + 10, currentY + 20);
    doc.text(`S/. ${totalAPagar}`, pageWidth - margin - 10, currentY + 20, { align: 'right' });
    currentY += 30 + 20;

    // --- LUGARES DE PAGO Y DATOS PARA PAGO ---
    const paymentInfoStartY = currentY;
    doc.setFillColor(sectionTitleBgColor[0], sectionTitleBgColor[1], sectionTitleBgColor[2]);
    doc.rect(margin, currentY, mainColumnWidth, 18, 'F');
    doc.setTextColor(sectionTitleTextColor[0], sectionTitleTextColor[1], sectionTitleTextColor[2]);
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("LUGARES DE PAGO", margin + 5, currentY + 12.5);
    currentY += 18 + 7;
    doc.setTextColor(textOnLightColor[0], textOnLightColor[1], textOnLightColor[2]);
    doc.setFontSize(fontSizeSmall).setFont('helvetica', 'normal');
    doc.text("- Administración del Condominio", margin + 5, currentY); currentY += 11;
    doc.text("- Banca por Internet (BCP, Interbank, etc.)", margin + 5, currentY); currentY += 13;
    doc.text("Conserva este recibo para cualquier reclamo.", margin + 5, currentY);
    const paymentPlacesEndY = currentY;
    currentY = paymentInfoStartY;

    doc.setFillColor(paymentBoxBgColor[0], paymentBoxBgColor[1], paymentBoxBgColor[2]);
    const datosPagoBoxX = margin + mainColumnWidth + columnGap;
    const datosPagoBoxY = currentY;
    const datosPagoBoxHeight = 70;
    doc.rect(datosPagoBoxX, datosPagoBoxY, mainColumnWidth, datosPagoBoxHeight, 'F');
    doc.setTextColor(paymentBoxTextColor[0], paymentBoxTextColor[1], paymentBoxTextColor[2]); // Usar color de texto sobre payment box
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("DATOS PARA PAGO", datosPagoBoxX + 5, datosPagoBoxY + 14);
    currentY = datosPagoBoxY + 14 + 7;
    doc.setFontSize(fontSizeSmall).setFont('helvetica', 'normal');
    doc.text(`Titular: ${condominio.nombreTitularCuenta || "N/A"}`, datosPagoBoxX + 5, currentY); currentY += 10;
    doc.text(`Banco: ${condominio.bancoRecaudacion || "N/A"}`, datosPagoBoxX + 5, currentY); currentY += 10;
    doc.text(`Cuenta: ${condominio.cuentaRecaudacion || "N/A"}`, datosPagoBoxX + 5, currentY); currentY += 10;
    doc.text(`CCI: ${condominio.cci || "N/A"}`, datosPagoBoxX + 5, currentY);
    currentY = Math.max(paymentPlacesEndY, datosPagoBoxY + datosPagoBoxHeight) + 25;

    // --- FOOTER ---
    doc.setTextColor(lineColor[0], lineColor[1], lineColor[2]);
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
