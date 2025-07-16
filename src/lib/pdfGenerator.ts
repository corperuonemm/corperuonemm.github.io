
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

// HELPER to convert HSL color strings from CSS to RGB arrays for jsPDF.
const hslToRgb = (hslStr: string): [number, number, number] => {
    if (!hslStr || typeof hslStr !== 'string') return [0, 0, 0];
    const parts = hslStr.match(/(\d+(\.?\d+)?)/g);
    if (!parts || parts.length < 3) return [0, 0, 0];
    const h = parseFloat(parts[0]), s = parseFloat(parts[1]) / 100, l = parseFloat(parts[2]) / 100;
    if (isNaN(h) || isNaN(s) || isNaN(l)) return [0, 0, 0];
    let c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, r = 0, g = 0, b = 0;
    if (0 <= h && h < 60) { r = c; g = x; b = 0; } else if (60 <= h && h < 120) { r = x; g = c; b = 0; } else if (120 <= h && h < 180) { r = 0; g = c; b = x; } else if (180 <= h && h < 240) { r = 0; g = x; b = c; } else if (240 <= h && h < 300) { r = x; g = 0; b = c; } else if (300 <= h && h < 360) { r = c; g = 0; b = x; }
    r = Math.round((r + m) * 255); g = Math.round((g + m) * 255); b = Math.round((b + m) * 255);
    return [r, g, b];
};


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
  consumo,
  cargos,
  totalAPagar,
}: {
  condominio: CondominioInfoPDF | null;
  departamento: DepartamentoInfoPDF | undefined;
  receiptDates: CalculatedReceiptDates | null;
  consumo: ConsumoData;
  cargos: CargoItem[];
  totalAPagar: string;
}): Promise<jsPDF | null> {
  if (!condominio || !departamento || !receiptDates?.currentMonthEmissionDate || !receiptDates?.currentMonthDueDate) {
    console.error("PDF Generation: Missing essential data.");
    return null;
  }
  
  const totalArea = (departamento.unidades || []).reduce((s, u) => s + (u.area || 0), 0);


  // --- PDF STYLING ---
  // Dynamically get colors from the current theme
  const computedStyle = typeof window !== 'undefined' ? getComputedStyle(document.documentElement) : null;
  const getThemeColor = (cssVar: string, fallback: string): [number, number, number] => {
    const colorStr = computedStyle?.getPropertyValue(cssVar).trim() || fallback;
    return hslToRgb(colorStr);
  };
  
  const themeColors = {
      primary: getThemeColor('--primary', '222.2 47.4% 11.2%'),
      primaryForeground: getThemeColor('--primary-foreground', '210 40% 98%'),
      secondaryRgb: getThemeColor('--secondary', '210 40% 96.1%'),
      secondaryForeground: getThemeColor('--secondary-foreground', '222.2 47.4% 11.2%'),
      mutedRgb: getThemeColor('--muted', '210 40% 96.1%'),
      mutedForeground: getThemeColor('--muted-foreground', '215.4 16.3% 46.9%'),
      accent: getThemeColor('--accent', '210 40% 96.1%'),
      accentForeground: getThemeColor('--accent-foreground', '222.2 47.4% 11.2%'),
      foregroundRgb: getThemeColor('--foreground', '222.2 84% 4.9%'),
      borderRgb: getThemeColor('--border', '214.3 31.8% 91.4%'),
  };
  const tableLineColor: [number, number, number] = [0, 0, 0]; // Pronounced black borders for tables
  const tableLineWidth = 0.5; // Pronounced border width

  try {
    const doc = new jsPDF({ orientation: 'p', unit: 'pt', format: 'a4' });
    const pageHeight = doc.internal.pageSize.getHeight();
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 30;
    let currentY = margin; 
    const columnGap = 20;
    const mainColumnWidth = (pageWidth - 2 * margin - columnGap) / 2;

    const fontSizeTitle = 18;
    const fontSizeCondoName = 12; // Adjusted for new position
    const fontSizeBrand = 16;
    const fontSizeBrandSub = 10;
    const fontSizeBrandSmall = 8;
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
        doc.text("LOGO", logoX + logoBoxSize / 2, logoY + (logoBoxSize / 2), { align: 'center' });
      }
    } else {
      doc.setTextColor(...themeColors.primaryForeground);
      doc.setFontSize(fontSizeSubtitle).setFont('helvetica', 'bold');
      doc.text("LOGO", logoX + logoBoxSize / 2, logoY + (logoBoxSize / 2), { align: 'center' });
    }

    doc.setTextColor(...themeColors.primaryForeground);
    const brandBlockX = logoX + logoBoxSize + 10;
    let brandY = 24;
    doc.setFontSize(fontSizeBrand).setFont('helvetica', 'bold').text("CORPERUONE", brandBlockX, brandY);
    brandY += fontSizeBrand * 0.7; // Adjust line height
    doc.setFontSize(fontSizeBrandSub).setFont('helvetica', 'bold').text("ADMINISTRACION", brandBlockX, brandY);
    brandY += fontSizeBrandSub * 0.9;
    doc.setFontSize(fontSizeBrandSmall).setFont('helvetica', 'normal').text("EDIFICIOS Y CONDOMINIOS", brandBlockX, brandY);


    let rightHeaderY = 24;
    doc.setFontSize(fontSizeCondoName).setFont('helvetica', 'bold').text(condominio.nombre || "Nombre del Condominio", pageWidth - margin, rightHeaderY, { align: 'right' });
    rightHeaderY += fontSizeCondoName + 4;
    doc.setFontSize(fontSizeTitle).setFont('helvetica', 'bold').text("RECIBO DE SERVICIOS", pageWidth - margin, rightHeaderY, { align: 'right' });

    currentY = 60 + 20;

    // --- INFO CLIENTE Y DETALLES RECIBO ---
    const sectionTopY = currentY;

    // -- Left Column: Cliente --
    let leftColumnY = sectionTopY;
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold');
    doc.setTextColor(...themeColors.primary);
    doc.text("CLIENTE", margin, leftColumnY);
    leftColumnY += 3; // Space between title and line
    doc.setDrawColor(...themeColors.borderRgb).setLineWidth(1).line(margin, leftColumnY, margin + mainColumnWidth, leftColumnY);
    leftColumnY += 10; // Padding after line
    doc.setTextColor(...themeColors.foregroundRgb);
    doc.setFontSize(fontSizeRegular).setFont('helvetica', 'normal');
    doc.text(`Nombre: ${departamento.nombreCliente || "N/A"}`, margin, leftColumnY); leftColumnY += 14;
    let ubicacionString = "";
    if (departamento.etapaNombre && departamento.etapaNombre !== 'N/A') {
      ubicacionString += `${departamento.etapaNombre} `;
    }
    if (departamento.torreNombre && departamento.torreNombre !== 'N/A') {
      ubicacionString += `/ ${departamento.torreNombre} `;
    }
    doc.text(`Ubicación: ${ubicacionString || "N/A"}`, margin, leftColumnY); leftColumnY += 14;
    doc.text(`Dpto: ${departamento.numeroDepto || "N/A"}`, margin, leftColumnY); leftColumnY += 14;

    // -- Right Column: Detalles Recibo --
    let rightColumnY = sectionTopY;
    const rightColumnX = margin + mainColumnWidth + columnGap;
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold');
    doc.setTextColor(...themeColors.primary);
    doc.text("DETALLES DEL RECIBO", pageWidth - margin, rightColumnY, { align: 'right' });
    rightColumnY += 3; // Space between title and line
    doc.setDrawColor(...themeColors.borderRgb).setLineWidth(1).line(rightColumnX, rightColumnY, pageWidth - margin, rightColumnY);
    rightColumnY += 10; // Padding after line
    doc.setTextColor(...themeColors.foregroundRgb);
    doc.setFontSize(fontSizeRegular).setFont('helvetica', 'normal');
    doc.text(`Fecha Emisión: ${receiptDates.currentMonthEmissionDate || "N/A"}`, pageWidth - margin, rightColumnY, { align: 'right' }); rightColumnY += 14;
    doc.text(`Vence: ${receiptDates.currentMonthDueDate || "N/A"}`, pageWidth - margin, rightColumnY, { align: 'right' }); rightColumnY += 14;
    let participacionNum = "0.0000";
    if (departamento.participacion) {
        const num = parseFloat(departamento.participacion);
        if (!isNaN(num)) participacionNum = num.toFixed(4);
    }
    doc.text(`Participación: ${participacionNum}%`, pageWidth - margin, rightColumnY, { align: 'right' }); rightColumnY += 14;

    currentY = Math.max(leftColumnY, rightColumnY) + 20;

    // --- LECTURAS ---
    const imagePlaceholderWidth = mainColumnWidth;
    const imagePlaceholderHeight = imagePlaceholderWidth * (3 / 4);
    const lecturasStartY = currentY;

    const drawImageOrPlaceholder = async (imgBase64Url: string | null | undefined, x: number, y: number, width: number, height: number, placeholderText: string) => {
      const cornerRadius = 10; // Pronounced rounded corners

      if (imgBase64Url) {
        try {
          const imageMimeType = imgBase64Url.substring(imgBase64Url.indexOf(':') + 1, imgBase64Url.indexOf(';'));
          const imageFormat = imageMimeType.split('/')[1]?.toUpperCase() || 'PNG';
          
          // Clip to a rounded rectangle shape before adding image
          doc.saveGraphicsState();
          (doc as any).roundedRect(x, y, width, height, cornerRadius, cornerRadius);
          doc.clip();
          doc.addImage(imgBase64Url, imageFormat, x, y, width, height);
          doc.restoreGraphicsState(); // Restore context to remove clipping for subsequent elements

        } catch (imgError) {
          console.error(`PDF: Error adding image (${placeholderText}):`, imgError);
          // Fallback to rounded placeholder if image fails
          doc.setFillColor(...themeColors.mutedRgb);
          (doc as any).roundedRect(x, y, width, height, cornerRadius, cornerRadius, 'F');
          doc.setTextColor(...themeColors.mutedForeground).setFontSize(fontSizeSmall).text(`IMAGEN ${placeholderText} NO DISPONIBLE`, x + width/2, y + height/2, {align: 'center', baseline: 'middle'});
        }
      } else {
        // Placeholder with rounded corners
        doc.setFillColor(...themeColors.mutedRgb);
        (doc as any).roundedRect(x, y, width, height, cornerRadius, cornerRadius, 'F');
        doc.setTextColor(...themeColors.mutedForeground).setFontSize(fontSizeSmall).text(`FOTO ${placeholderText} NO PROVISTA`, x + width/2, y + height/2, {align: 'center', baseline: 'middle'});
      }
    };


    // -- Left Column: Lectura Anterior --
    let leftLecturaY = lecturasStartY;
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').setTextColor(...themeColors.primary);
    doc.text("LECTURA ANTERIOR", margin, leftLecturaY);
    leftLecturaY += 3;
    doc.setDrawColor(...themeColors.borderRgb).setLineWidth(1).line(margin, leftLecturaY, margin + mainColumnWidth, leftLecturaY);
    leftLecturaY += 10;
    doc.setTextColor(...themeColors.foregroundRgb).setFontSize(fontSizeSmall).setFont('helvetica', 'normal').text("Foto contómetro mes anterior", margin, leftLecturaY);
    leftLecturaY += 12;
    const imgAnteriorBase64 = departamento.url_foto_lectura_anterior ? await getImageAsBase64(departamento.url_foto_lectura_anterior) : null;
    await drawImageOrPlaceholder(imgAnteriorBase64, margin, leftLecturaY, imagePlaceholderWidth, imagePlaceholderHeight, "ANTERIOR");
    const lectAntEndY = leftLecturaY + imagePlaceholderHeight;

    // -- Right Column: Lectura Actual --
    let rightLecturaY = lecturasStartY;
    const rightLecturaX = margin + mainColumnWidth + columnGap;
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').setTextColor(...themeColors.primary);
    doc.text("LECTURA ACTUAL", rightLecturaX, rightLecturaY);
    rightLecturaY += 3;
    doc.setDrawColor(...themeColors.borderRgb).setLineWidth(1).line(rightLecturaX, rightLecturaY, rightLecturaX + mainColumnWidth, rightLecturaY);
    rightLecturaY += 10;
    doc.setTextColor(...themeColors.foregroundRgb).setFontSize(fontSizeSmall).setFont('helvetica', 'normal').text("Foto contómetro mes Actual", rightLecturaX, rightLecturaY);
    rightLecturaY += 12;
    const imgActualBase64 = departamento.url_foto_lectura_actual ? await getImageAsBase64(departamento.url_foto_lectura_actual) : null;
    await drawImageOrPlaceholder(imgActualBase64, rightLecturaX, rightLecturaY, imagePlaceholderWidth, imagePlaceholderHeight, "ACTUAL");
    const lectActEndY = rightLecturaY + imagePlaceholderHeight;
    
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
      styles: { fontSize: fontSizeTable, cellPadding: tableCellPadding, textColor: themeColors.foregroundRgb, halign: 'left', lineColor: tableLineColor, lineWidth: tableLineWidth },
      headStyles: { fillColor: themeColors.secondaryRgb, textColor: themeColors.secondaryForeground, fontStyle: 'bold', halign: 'left', fontSize: fontSizeSectionTitle -1, lineColor: tableLineColor, lineWidth: tableLineWidth },
      columnStyles: { 1: { halign: 'right' } }
    });
    const consumoTableEndY = (doc as any).lastAutoTable.finalY;

    autoTable(doc, {
      startY: tablesStartY,
      head: [['DETALLE DE CARGOS', 'Monto (S/.)']],
      body: cargos.map(cargo => [cargo.concepto, cargo.monto]),
      theme: 'grid', tableWidth: mainColumnWidth,
      margin: { left: margin + mainColumnWidth + columnGap, right: margin },
      styles: { fontSize: fontSizeTable, cellPadding: tableCellPadding, textColor: themeColors.foregroundRgb, halign: 'left', lineColor: tableLineColor, lineWidth: tableLineWidth },
      headStyles: { fillColor: themeColors.secondaryRgb, textColor: themeColors.secondaryForeground, fontStyle: 'bold', halign: 'left', fontSize: fontSizeSectionTitle -1, lineColor: tableLineColor, lineWidth: tableLineWidth },
      columnStyles: { 1: { halign: 'right' } }
    });
    const cargosTableEndY = (doc as any).lastAutoTable.finalY;
    currentY = Math.max(consumoTableEndY, cargosTableEndY) + 15; 

    // --- UNIDADES INMOBILIARIAS ---
    const unidadesTableStartY = consumoTableEndY + 15; 
    const unidadesData = (departamento.unidades || []).map(u => [u.tipo.charAt(0).toUpperCase() + u.tipo.slice(1), u.numero, (u.area || 0).toFixed(2)]);
    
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
      styles: { fontSize: fontSizeTable, cellPadding: tableCellPadding, textColor: themeColors.foregroundRgb, halign: 'left', lineColor: tableLineColor, lineWidth: tableLineWidth },
      headStyles: { fillColor: themeColors.secondaryRgb, textColor: themeColors.secondaryForeground, fontStyle: 'bold', halign: 'left', fontSize: fontSizeSectionTitle -1, lineColor: tableLineColor, lineWidth: tableLineWidth },
      footStyles: { fillColor: themeColors.secondaryRgb, textColor: themeColors.secondaryForeground, fontStyle: 'bold', fontSize: fontSizeTable, lineColor: tableLineColor, lineWidth: tableLineWidth },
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
    const { cobros } = condominio || {};
    const { etapaNombreTitularCuenta, etapaBancoRecaudacion, etapaCuentaRecaudacion, etapaCci, torreNombreTitularCuenta, torreBancoRecaudacion, torreCuentaRecaudacion, torreCci } = departamento || {};
    
    let datosPagoFinales = {
        nombreTitularCuenta: condominio.nombreTitularCuenta,
        bancoRecaudacion: condominio.bancoRecaudacion,
        cuentaRecaudacion: condominio.cuentaRecaudacion,
        cci: condominio.cci,
    };
    if (cobros === 'etapa') {
        datosPagoFinales = {
            nombreTitularCuenta: etapaNombreTitularCuenta,
            bancoRecaudacion: etapaBancoRecaudacion,
            cuentaRecaudacion: etapaCuentaRecaudacion,
            cci: etapaCci,
        };
    } else if (cobros === 'torre') {
        datosPagoFinales = {
            nombreTitularCuenta: torreNombreTitularCuenta,
            bancoRecaudacion: torreBancoRecaudacion,
            cuentaRecaudacion: torreCuentaRecaudacion,
            cci: torreCci,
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
