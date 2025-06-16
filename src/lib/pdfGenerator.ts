
"use server"; // Potentially, if used in server components/actions in future. For now, client-side.

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  CondominioInfoPDF,
  DepartamentoInfoPDF,
  CalculatedReceiptDates,
  ConsumoData,
  CargoItem,
} from '@/app/(authenticated)/recibo-usuario/page'; // Assuming types are exported here

// Helper function to fetch and convert image to base64 (moved here)
async function getImageAsBase64(url: string): Promise<string | null> {
  if (!url) return null;
  try {
    // Use the existing proxy API route
    const response = await fetch(`/api/image-proxy?url=${encodeURIComponent(url)}`);
    if (!response.ok) {
      console.error(`PDF Generator: Proxy error for ${url}, status: ${response.status}`);
      // Consider throwing an error or returning a specific error object if more granular handling is needed.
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
}

export async function generateReciboPDF({
  condominio,
  departamento,
  receiptDates,
  totalArea,
  consumo,
  cargos,
  totalAPagar,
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

    // --- COLORES ---
    const headerBgColor = [75, 55, 40]; // Dark Brownish
    const sectionTitleBgColor = [50, 50, 50]; // Dark Gray
    const totalBarBgColor = [75, 55, 40];
    const paymentBoxBgColor = [65, 65, 65];
    const textOnDarkColor = [255, 255, 255];
    const textOnLightColor = [30, 30, 30];
    const lineColor = [100, 100, 100];
    const placeholderBgColor = [230, 230, 230];
    const placeholderTextColor = [150, 150, 150];

    // --- FUENTES (pt) ---
    const fontSizeTitle = 16;
    const fontSizeCondoName = 14;
    const fontSizeSubtitle = 8;
    const fontSizeSectionTitle = 10;
    const fontSizeRegular = 9;
    const fontSizeSmall = 8;
    const fontSizeTable = 8;
    const fontSizeTotal = 12;
    const fontSizeFooter = 7;
    
    doc.setFont('helvetica', 'normal'); // Set default font

    // --- CABECERA ---
    doc.setFillColor(headerBgColor[0], headerBgColor[1], headerBgColor[2]);
    doc.rect(0, 0, pageWidth, 60, 'F');

    const logoBase64 = condominio.logoReciboUrl ? await getImageAsBase64(condominio.logoReciboUrl) : null;
    const logoBoxSize = 40;
    const logoX = margin;
    const logoY = margin / 2 + (60 - logoBoxSize) / 2;
    if (logoBase64) {
      try {
        const imgProps = doc.getImageProperties(logoBase64);
        const aspectRatio = imgProps.width / imgProps.height;
        let logoWidth = logoBoxSize, logoHeight = logoBoxSize;
        if (aspectRatio > 1) logoHeight = logoBoxSize / aspectRatio; else logoWidth = logoBoxSize * aspectRatio;
        const logoRenderX = logoX + (logoBoxSize - logoWidth) / 2;
        const logoRenderY = logoY + (logoBoxSize - logoHeight) / 2;
        doc.addImage(logoBase64, imgProps.fileType, logoRenderX, logoRenderY, logoWidth, logoHeight);
      } catch (imgError) {
        console.error("PDF: Error adding logo image:", imgError);
        doc.setFillColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
        doc.setFontSize(fontSizeSubtitle).setFont('helvetica', 'bold').text("LOGO", logoX + logoBoxSize/2 , logoY + logoBoxSize/2, {align: 'center', baseline: 'middle'});
      }
    } else {
      doc.setFillColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
      doc.setFontSize(fontSizeSubtitle).setFont('helvetica', 'bold').text("Peru", logoX + logoBoxSize/2 - doc.getTextWidth("Peru")/2 , logoY + logoBoxSize/2 - 5, {align: 'center'});
      doc.setFontSize(fontSizeSubtitle).setFont('helvetica', 'bold').text("One", logoX + logoBoxSize/2 - doc.getTextWidth("One")/2 , logoY + logoBoxSize/2 + 5, {align: 'center'});
    }

    doc.setTextColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
    doc.setFontSize(fontSizeCondoName).setFont('helvetica', 'bold').text(condominio.nombre || "Condominio", logoX + logoBoxSize + 10, logoY + 18);
    doc.setFontSize(fontSizeSubtitle).setFont('helvetica', 'normal').text("Corperuone Servicios Generales S.a.C.S.", logoX + logoBoxSize + 10, logoY + 30);

    doc.setFontSize(fontSizeTitle).setFont('helvetica', 'bold').text("RECIBO DE SERVICIOS", pageWidth - margin, logoY + 25, { align: 'right' });
    currentY = 60 + 10;

    // --- INFO CLIENTE Y DETALLES RECIBO ---
    const clientDetailsStartY = currentY;
    doc.setFillColor(sectionTitleBgColor[0], sectionTitleBgColor[1], sectionTitleBgColor[2]);
    doc.rect(margin, currentY, mainColumnWidth, 15, 'F');
    doc.setTextColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("CLIENTE", margin + 5, currentY + 10.5);
    currentY += 15 + 5;
    doc.setTextColor(textOnLightColor[0], textOnLightColor[1], textOnLightColor[2]);
    doc.setFontSize(fontSizeRegular).setFont('helvetica', 'normal');
    doc.text(`Nombre: ${departamento.nombreCliente || "N/A"}`, margin, currentY); currentY += 12;
    let ubicacionString = "";
    if (departamento.etapaNombre && departamento.etapaNombre !== 'N/A') ubicacionString += `Etapa - ${departamento.etapaNombre} `;
    if (departamento.torreNombre && departamento.torreNombre !== 'N/A') ubicacionString += `/ Torre - ${departamento.torreNombre} `;
    doc.text(`Ubicación: ${ubicacionString || "N/A"}`, margin, currentY); currentY += 12;
    doc.text(`Dpto: ${departamento.numeroDepto || "N/A"}`, margin, currentY);
    const leftColumnEndY = currentY;
    currentY = clientDetailsStartY;

    doc.setFillColor(sectionTitleBgColor[0], sectionTitleBgColor[1], sectionTitleBgColor[2]);
    doc.rect(margin + mainColumnWidth + columnGap, currentY, mainColumnWidth, 15, 'F');
    doc.setTextColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("DETALLES DEL RECIBO", margin + mainColumnWidth + columnGap + 5, currentY + 10.5);
    currentY += 15 + 5;
    doc.setTextColor(textOnLightColor[0], textOnLightColor[1], textOnLightColor[2]);
    doc.setFontSize(fontSizeRegular).setFont('helvetica', 'normal');
    doc.text(`Fecha Emisión: ${receiptDates.currentMonthEmissionDate || "N/A"}`, margin + mainColumnWidth + columnGap, currentY); currentY += 12;
    doc.text(`Vence: ${receiptDates.currentMonthDueDate || "N/A"}`, margin + mainColumnWidth + columnGap, currentY); currentY += 12;
    let participacionNum = "0.0000";
    if (departamento.participacion) {
        const num = parseFloat(departamento.participacion);
        if (!isNaN(num)) participacionNum = num.toFixed(4);
    }
    doc.text(`Participación: ${participacionNum}%`, margin + mainColumnWidth + columnGap, currentY);
    currentY = Math.max(leftColumnEndY, currentY) + 20;

    // --- LECTURAS ---
    const imagePlaceholderWidth = mainColumnWidth;
    const imagePlaceholderHeight = imagePlaceholderWidth * (3 / 4);
    const lecturasStartY = currentY;

    // Lectura Anterior
    doc.setFillColor(sectionTitleBgColor[0], sectionTitleBgColor[1], sectionTitleBgColor[2]);
    doc.rect(margin, currentY, imagePlaceholderWidth, 15, 'F');
    doc.setTextColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("LECTURA ANTERIOR", margin + 5, currentY + 10.5);
    currentY += 15 + 3;
    doc.setTextColor(textOnLightColor[0], textOnLightColor[1], textOnLightColor[2]);
    doc.setFontSize(fontSizeSmall).setFont('helvetica', 'normal').text("Foto contómetro mes anterior", margin, currentY);
    currentY += 10;
    if (departamento.url_foto_lectura_anterior) {
      const imgAnteriorBase64 = await getImageAsBase64(departamento.url_foto_lectura_anterior);
      if (imgAnteriorBase64) {
        try {
          doc.addImage(imgAnteriorBase64, 'JPEG', margin, currentY, imagePlaceholderWidth, imagePlaceholderHeight); // Assuming JPEG, might need type detection
        } catch (imgError) {
          console.error("PDF: Error adding anterior image:", imgError);
          doc.setFillColor(placeholderBgColor[0], placeholderBgColor[1], placeholderBgColor[2]).rect(margin, currentY, imagePlaceholderWidth, imagePlaceholderHeight, 'F');
          doc.setTextColor(placeholderTextColor[0], placeholderTextColor[1], placeholderTextColor[2]).setFontSize(fontSizeSmall).text("IMAGEN ANTERIOR NO DISPONIBLE", margin + imagePlaceholderWidth/2, currentY + imagePlaceholderHeight/2, {align: 'center', baseline: 'middle'});
        }
      } else {
        doc.setFillColor(placeholderBgColor[0], placeholderBgColor[1], placeholderBgColor[2]).rect(margin, currentY, imagePlaceholderWidth, imagePlaceholderHeight, 'F');
        doc.setTextColor(placeholderTextColor[0], placeholderTextColor[1], placeholderTextColor[2]).setFontSize(fontSizeSmall).text("FOTO ANTERIOR NO DISPONIBLE", margin + imagePlaceholderWidth/2, currentY + imagePlaceholderHeight/2, {align: 'center', baseline: 'middle'});
      }
    } else {
      doc.setFillColor(placeholderBgColor[0], placeholderBgColor[1], placeholderBgColor[2]).rect(margin, currentY, imagePlaceholderWidth, imagePlaceholderHeight, 'F');
      doc.setTextColor(placeholderTextColor[0], placeholderTextColor[1], placeholderTextColor[2]).setFontSize(fontSizeSmall).text("FOTO ANTERIOR NO PROVISTA", margin + imagePlaceholderWidth/2, currentY + imagePlaceholderHeight/2, {align: 'center', baseline: 'middle'});
    }
    const lectAntEndY = currentY + imagePlaceholderHeight;
    currentY = lecturasStartY; // Reset Y for right column

    // Lectura Actual
    doc.setFillColor(sectionTitleBgColor[0], sectionTitleBgColor[1], sectionTitleBgColor[2]);
    doc.rect(margin + mainColumnWidth + columnGap, currentY, imagePlaceholderWidth, 15, 'F');
    doc.setTextColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("LECTURA ACTUAL", margin + mainColumnWidth + columnGap + 5, currentY + 10.5);
    currentY += 15 + 3;
    doc.setTextColor(textOnLightColor[0], textOnLightColor[1], textOnLightColor[2]);
    doc.setFontSize(fontSizeSmall).setFont('helvetica', 'normal').text("Foto contómetro mes Actual", margin + mainColumnWidth + columnGap, currentY);
    currentY += 10;
    if (departamento.url_foto_lectura_actual) {
      const imgActualBase64 = await getImageAsBase64(departamento.url_foto_lectura_actual);
      if (imgActualBase64) {
        try {
            doc.addImage(imgActualBase64, 'JPEG', margin + mainColumnWidth + columnGap, currentY, imagePlaceholderWidth, imagePlaceholderHeight);
        } catch (imgError) {
          console.error("PDF: Error adding actual image:", imgError);
          doc.setFillColor(placeholderBgColor[0], placeholderBgColor[1], placeholderBgColor[2]).rect(margin + mainColumnWidth + columnGap, currentY, imagePlaceholderWidth, imagePlaceholderHeight, 'F');
          doc.setTextColor(placeholderTextColor[0], placeholderTextColor[1], placeholderTextColor[2]).setFontSize(fontSizeSmall).text("IMAGEN ACTUAL NO DISPONIBLE", margin + mainColumnWidth + columnGap + imagePlaceholderWidth/2, currentY + imagePlaceholderHeight/2, {align: 'center', baseline: 'middle'});
        }
      } else {
        doc.setFillColor(placeholderBgColor[0], placeholderBgColor[1], placeholderBgColor[2]).rect(margin + mainColumnWidth + columnGap, currentY, imagePlaceholderWidth, imagePlaceholderHeight, 'F');
        doc.setTextColor(placeholderTextColor[0], placeholderTextColor[1], placeholderTextColor[2]).setFontSize(fontSizeSmall).text("FOTO ACTUAL NO DISPONIBLE", margin + mainColumnWidth + columnGap + imagePlaceholderWidth/2, currentY + imagePlaceholderHeight/2, {align: 'center', baseline: 'middle'});
      }
    } else {
      doc.setFillColor(placeholderBgColor[0], placeholderBgColor[1], placeholderBgColor[2]).rect(margin + mainColumnWidth + columnGap, currentY, imagePlaceholderWidth, imagePlaceholderHeight, 'F');
      doc.setTextColor(placeholderTextColor[0], placeholderTextColor[1], placeholderTextColor[2]).setFontSize(fontSizeSmall).text("FOTO ACTUAL NO PROVISTA", margin + mainColumnWidth + columnGap + imagePlaceholderWidth/2, currentY + imagePlaceholderHeight/2, {align: 'center', baseline: 'middle'});
    }
    const lectActEndY = currentY + imagePlaceholderHeight;
    currentY = Math.max(lectAntEndY, lectActEndY) + 20;

    // --- DETALLE CONSUMO Y DETALLE CARGOS ---
    const tablesStartY = currentY;
    autoTable(doc, {
      startY: tablesStartY,
      head: [['DETALLE DE CONSUMO (AGUA)', 'Valor']],
      body: [
        ['LECT. ANTERIOR', consumo.anterior],
        ['LECT. ACTUAL', consumo.actual],
        ['CONSUMO TOTAL', consumo.total],
      ],
      theme: 'grid', tableWidth: mainColumnWidth,
      margin: { left: margin, right: pageWidth - margin - mainColumnWidth },
      styles: { fontSize: fontSizeTable, cellPadding: 3, textColor: textOnLightColor, halign: 'left', lineColor: lineColor, lineWidth: 0.5 },
      headStyles: { fillColor: sectionTitleBgColor, textColor: textOnDarkColor, fontStyle: 'bold', halign: 'left' },
      columnStyles: { 1: { halign: 'right' } }
    });
    const consumoTableEndY = (doc as any).lastAutoTable.finalY;

    autoTable(doc, {
      startY: tablesStartY,
      head: [['DETALLE DE CARGOS', 'Monto (S/.)']],
      body: cargos.map(cargo => [cargo.concepto, cargo.monto]),
      theme: 'grid', tableWidth: mainColumnWidth,
      margin: { left: margin + mainColumnWidth + columnGap, right: margin },
      styles: { fontSize: fontSizeTable, cellPadding: 3, textColor: textOnLightColor, halign: 'left', lineColor: lineColor, lineWidth: 0.5 },
      headStyles: { fillColor: sectionTitleBgColor, textColor: textOnDarkColor, fontStyle: 'bold', halign: 'left' },
      columnStyles: { 1: { halign: 'right' } }
    });
    const cargosTableEndY = (doc as any).lastAutoTable.finalY;
    currentY = Math.max(consumoTableEndY, cargosTableEndY);

    // --- UNIDADES INMOBILIARIAS ---
    currentY = consumoTableEndY + 10;
    const unidadesData = departamento.unidades.map(u => [u.tipo.charAt(0).toUpperCase() + u.tipo.slice(1), u.numero, u.area.toFixed(2)]);
    unidadesData.push([{content: 'TOTAL ÁREA PROPIEDADES:', styles: {fontStyle: 'bold' as 'bold'}}, '', {content: totalArea.toFixed(2) + ' m²', styles: {halign: 'right' as 'right', fontStyle: 'bold' as 'bold'}}]);
    
    let participacionDisplay = "0.0000";
    if (departamento.participacion) {
        const numParticipacion = parseFloat(departamento.participacion);
        if (!isNaN(numParticipacion)) participacionDisplay = numParticipacion.toFixed(4);
    }
    unidadesData.push([{content: 'PORCENTAJE DE PARTICIPACIÓN:', styles: {fontStyle: 'bold' as 'bold'}}, '', {content: `${participacionDisplay}%`, styles: {halign: 'right' as 'right', fontStyle: 'bold' as 'bold'}}]);

    autoTable(doc, {
      startY: currentY,
      head: [['UNIDADES INMOBILIARIAS', 'Número', 'Área (m²)']],
      body: unidadesData,
      theme: 'grid', tableWidth: mainColumnWidth,
      margin: { left: margin, right: pageWidth - margin - mainColumnWidth },
      styles: { fontSize: fontSizeTable, cellPadding: 3, textColor: textOnLightColor, halign: 'left', lineColor: lineColor, lineWidth: 0.5 },
      headStyles: { fillColor: sectionTitleBgColor, textColor: textOnDarkColor, fontStyle: 'bold', halign: 'left' },
      columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' } },
      didParseCell: (data: any) => { // Cast to any to access cell styles
          if ((data.row.index === departamento.unidades.length || data.row.index === departamento.unidades.length + 1) && data.cell.raw) {
              if(typeof data.cell.raw === 'object' && data.cell.raw !== null && 'styles' in data.cell.raw){ /* Already handled */ } 
              else { (data.cell.styles as any).fontStyle = 'bold'; }
          }
      }
    });
    currentY = Math.max((doc as any).lastAutoTable.finalY, cargosTableEndY) + 20;

    // --- BARRA TOTAL A PAGAR ---
    doc.setFillColor(totalBarBgColor[0], totalBarBgColor[1], totalBarBgColor[2]);
    doc.rect(margin, currentY, pageWidth - 2 * margin, 25, 'F');
    doc.setTextColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
    doc.setFontSize(fontSizeTotal).setFont('helvetica', 'bold').text("TOTAL A PAGAR", margin + 10, currentY + 17);
    doc.text(`S/. ${totalAPagar}`, pageWidth - margin - 10, currentY + 17, { align: 'right' });
    currentY += 25 + 15;

    // --- LUGARES DE PAGO Y DATOS PARA PAGO ---
    const paymentInfoStartY = currentY;
    doc.setFillColor(sectionTitleBgColor[0], sectionTitleBgColor[1], sectionTitleBgColor[2]);
    doc.rect(margin, currentY, mainColumnWidth, 15, 'F');
    doc.setTextColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("LUGARES DE PAGO", margin + 5, currentY + 10.5);
    currentY += 15 + 5;
    doc.setTextColor(textOnLightColor[0], textOnLightColor[1], textOnLightColor[2]);
    doc.setFontSize(fontSizeSmall).setFont('helvetica', 'normal');
    doc.text("- Administración del Condominio", margin + 5, currentY); currentY += 10;
    doc.text("- Banca por Internet (BCP, Interbank, etc.)", margin + 5, currentY); currentY += 12;
    doc.text("Conserva este recibo para cualquier reclamo.", margin + 5, currentY);
    const paymentPlacesEndY = currentY;
    currentY = paymentInfoStartY;

    doc.setFillColor(paymentBoxBgColor[0], paymentBoxBgColor[1], paymentBoxBgColor[2]);
    const datosPagoBoxX = margin + mainColumnWidth + columnGap;
    const datosPagoBoxY = currentY;
    const datosPagoBoxHeight = 60; 
    doc.rect(datosPagoBoxX, datosPagoBoxY, mainColumnWidth, datosPagoBoxHeight, 'F');
    doc.setTextColor(textOnDarkColor[0], textOnDarkColor[1], textOnDarkColor[2]);
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').text("DATOS PARA PAGO", datosPagoBoxX + 5, datosPagoBoxY + 12);
    currentY = datosPagoBoxY + 12 + 5; // Adjust currentY after title for content
    doc.setFontSize(fontSizeSmall).setFont('helvetica', 'normal');
    doc.text(`Titular: ${condominio.nombreTitularCuenta || "N/A"}`, datosPagoBoxX + 5, currentY); currentY += 9;
    doc.text(`Banco: ${condominio.bancoRecaudacion || "N/A"}`, datosPagoBoxX + 5, currentY); currentY += 9;
    doc.text(`Cuenta: ${condominio.cuentaRecaudacion || "N/A"}`, datosPagoBoxX + 5, currentY); currentY += 9;
    doc.text(`CCI: ${condominio.cci || "N/A"}`, datosPagoBoxX + 5, currentY);
    currentY = Math.max(paymentPlacesEndY, datosPagoBoxY + datosPagoBoxHeight) + 20;

    // --- FOOTER ---
    doc.setTextColor(lineColor[0], lineColor[1], lineColor[2]);
    doc.setFontSize(fontSizeFooter).setFont('helvetica', 'normal');
    const footerText1 = "Corperuone Servicios Generales S.a.C.S. - Todos los derechos reservados.";
    const footerText2 = "Este es un recibo. Los montos y conceptos son para el periodo indicado.";
    doc.text(footerText1, pageWidth / 2, pageHeight - margin + 10, { align: 'center' });
    doc.text(footerText2, pageWidth / 2, pageHeight - margin + 10 + fontSizeFooter + 2, { align: 'center' });

    return doc;

  } catch (error) {
    console.error("Error during PDF generation:", error);
    return null;
  }
}
