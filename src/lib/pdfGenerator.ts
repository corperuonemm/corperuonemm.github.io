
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
import { db } from '@/lib/firebase';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import type { SuministroAguaDataFirestore } from '@/app/(authenticated)/facturacion-individual/page';
import imageCompression from 'browser-image-compression';


// HELPER to convert HSL color strings from CSS to RGB arrays for jsPDF.
const hslToRgb = (hslStr: string): [number, number, number] => {
    if (!hslStr || typeof hslStr !== 'string') return [0, 0, 0]; // Fallback to black
    const parts = hslStr.match(/(\d+(\.?\d+)?)/g);
    if (!parts || parts.length < 3) return [0, 0, 0]; // Fallback
    const h = parseFloat(parts[0]), s = parseFloat(parts[1]) / 100, l = parseFloat(parts[2]) / 100;
    if (isNaN(h) || isNaN(s) || isNaN(l)) return [0, 0, 0]; // Fallback
    let c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, r = 0, g = 0, b = 0;
    if (0 <= h && h < 60) { r = c; g = x; b = 0; } else if (60 <= h && h < 120) { r = x; g = c; b = 0; } else if (120 <= h && h < 180) { r = 0; g = c; b = x; } else if (180 <= h && h < 240) { r = 0; g = x; b = c; } else if (240 <= h && h < 300) { r = x; g = 0; b = c; } else if (300 <= h && h < 360) { r = c; g = 0; b = x; }
    r = Math.round((r + m) * 255); g = Math.round((g + m) * 255); b = Math.round((b + m) * 255);
    return [r, g, b];
};


async function getImageAsBase64(url: string): Promise<{dataUrl: string, width: number, height: number} | null> {
  if (!url) return null;
  try {
    const response = await fetch(`/api/image-proxy?url=${encodeURIComponent(url)}`);
    if (!response.ok) {
      const errorBody = await response.text();
      console.error(`PDF Generator: Proxy error for ${url}, status: ${response.status}, body: ${errorBody}`);
      return null;
    }
    const { dataUrl: originalDataUrl } = await response.json();
    if (!originalDataUrl) {
       console.error(`PDF Generator: Proxy for ${url} did not return a dataUrl.`);
       return null;
    }

    const imageFile = await imageCompression.getFilefromDataUrl(originalDataUrl, 'image.jpg');

    const options = {
      maxSizeMB: 0.5,          // Max size in MB
      maxWidthOrHeight: 1024,  // Max width or height
      useWebWorker: true,
      exifOrientation: true,   // This is the key to fix rotation
    };

    const compressedFile = await imageCompression(imageFile, options);
    const compressedDataUrl = await imageCompression.getDataUrlFromFile(compressedFile);

    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ dataUrl: compressedDataUrl, width: img.width, height: img.height });
        img.onerror = () => resolve(null); // Resolve with null if the data URL is invalid
        img.src = compressedDataUrl;
    });

  } catch (error: any) {
    console.error(`PDF Generator: Error processing image ${url} with browser-image-compression:`, error.message);
    return null;
  }
}

// Reusable function to draw a receipt on a jsPDF document instance
export async function appendReceiptToDocument(
  doc: jsPDF,
  {
    condominio,
    departamento,
    receiptDates,
    consumo,
    cargosDelMes,
    subtotalMes,
    deudaAnterior,
    saldoAFavor,
    totalAPagar,
    precioAguaM3,
    isHistorical = false,
    lugaresDePago,
  }: {
    condominio: CondominioInfoPDF | null;
    departamento: DepartamentoInfoPDF | undefined;
    receiptDates: CalculatedReceiptDates | null;
    consumo: ConsumoData;
    cargosDelMes: CargoItem[];
    subtotalMes: number;
    deudaAnterior: number;
    saldoAFavor: number;
    totalAPagar: string;
    precioAguaM3: number | null;
    isHistorical?: boolean;
    lugaresDePago?: string[];
  },
  cancellationRef?: React.MutableRefObject<boolean> // Optional cancellation ref
): Promise<void> {
    if (cancellationRef?.current) return;
    if (!condominio || !departamento || !receiptDates?.currentMonthEmissionDate || !receiptDates?.currentMonthDueDate) {
      console.error("PDF Appending: Missing essential data for a receipt.");
      doc.setFontSize(12).text("Error: Faltan datos para generar este recibo.", 30, 30);
      return;
    }
    
    // --- ASYNCHRONOUS DATA FETCHING ---
    const [logoBase64Data, imgAnteriorData, imgActualData] = await Promise.all([
        condominio.logoReciboUrl ? getImageAsBase64(condominio.logoReciboUrl) : Promise.resolve(null),
        departamento.url_foto_lectura_anterior ? getImageAsBase64(departamento.url_foto_lectura_anterior) : Promise.resolve(null),
        departamento.url_foto_lectura_actual ? getImageAsBase64(departamento.url_foto_lectura_actual) : Promise.resolve(null)
    ]);
    
    if (cancellationRef?.current) return;
    
    const totalArea = (departamento.unidades || []).reduce((s, u) => s + (u.area || 0), 0);

    const themeColors = {
        primary: hslToRgb('210 80% 55%'),         // Night Blue
        foregroundRgb: hslToRgb('210 50% 20%'),   // Darker foreground text
        mutedRgb: hslToRgb('210 40% 90%'),        // Light blue-gray for backgrounds
        mutedForeground: hslToRgb('210 50% 40%'), // Muted text color
        borderRgb: hslToRgb('210 35% 88%'),       // Light border color
        destructive: hslToRgb('0 80% 55%'),
        card: hslToRgb('0 0% 100%'),
    };

    const tableLineColor: [number, number, number] = [226, 232, 240];
    const tableLineWidth = 0.5;
    const roundedCornerRadius = 10;
    const tableCellPadding = 4;

    const pageHeight = doc.internal.pageSize.getHeight();
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 30;
    let currentY = 0;
    const columnGap = 20;
    const availableWidth = pageWidth - 2 * margin - columnGap;
    const leftColumnWidth = availableWidth * 0.45;  // Left column gets 45%
    const rightColumnWidth = availableWidth * 0.55; // Right column gets 55%


    const fontSizeTitle = 10, fontSizeCondoName = 12, fontSizeBrand = 14, fontSizeBrandSub = 9, fontSizeBrandSmall = 7,
          fontSizeSectionTitle = 10, fontSizeRegular = 9, fontSizeSmall = 8, fontSizeTable = 8,
          fontSizeTotal = 12, fontSizeFooter = 8;

    doc.setFont('helvetica', 'normal');

    // --- HEADER ---
    const headerHeight = 65;
    const headerBoxY = margin;
    doc.setDrawColor(...themeColors.primary);
    doc.setLineWidth(2);
    doc.roundedRect(margin, headerBoxY, pageWidth - 2 * margin, headerHeight, roundedCornerRadius, roundedCornerRadius, 'S');
    currentY = headerBoxY + 15;
    
    const logoBoxWidth = 65; 
    const logoBoxHeight = 56;
    const logoX = margin + 15;
    const logoY = headerBoxY + (headerHeight - logoBoxHeight) / 2;
    
    if (logoBase64Data?.dataUrl) {
      const imageMimeType = logoBase64Data.dataUrl.substring(logoBase64Data.dataUrl.indexOf(':') + 1, logoBase64Data.dataUrl.indexOf(';'));
      const imageFormat = imageMimeType.split('/')[1]?.toUpperCase() || 'PNG';
      doc.addImage(logoBase64Data.dataUrl, imageFormat, logoX, logoY, logoBoxWidth, logoBoxHeight);
    } else {
      doc.setTextColor(...themeColors.primary).setFontSize(12).setFont('helvetica', 'bold').text("LOGO", logoX + logoBoxWidth / 2, logoY + (logoBoxHeight / 2), { align: 'center', baseline: 'middle' });
    }

    const brandBlockX = logoX + logoBoxWidth + 15;
    let brandY = headerBoxY + (headerHeight / 2) - (fontSizeBrand * 0.7 + fontSizeBrandSub * 0.9 + fontSizeBrandSmall * 0.9)/2 + 5;
    doc.setTextColor(...themeColors.primary).setFontSize(fontSizeBrand).setFont('helvetica', 'bold').text("CORPERUONE", brandBlockX, brandY);
    brandY += fontSizeBrand * 0.9;
    doc.setTextColor(...themeColors.foregroundRgb).setFontSize(fontSizeBrandSub).setFont('helvetica', 'bold').text("ADMINISTRACION", brandBlockX, brandY);
    brandY += fontSizeBrandSub * 1.1;
    doc.setFontSize(fontSizeBrandSmall).setFont('helvetica', 'normal').text("EDIFICIOS Y CONDOMINIOS", brandBlockX, brandY);

    const rightEdgeX = pageWidth - margin - 15;
    let rightHeaderY = headerBoxY + (headerHeight / 2) - (fontSizeTitle + 4 + fontSizeCondoName) / 2 + (fontSizeTitle/2) + 5;
    doc.setTextColor(...themeColors.primary).setFontSize(fontSizeTitle).setFont('helvetica', 'bold').text("RECIBO DE SERVICIOS", rightEdgeX, rightHeaderY, { align: 'right' });
    rightHeaderY += fontSizeTitle + 4;
    doc.setTextColor(...themeColors.foregroundRgb).setFontSize(fontSizeCondoName).setFont('helvetica', 'bold').text(condominio.nombre || "Nombre del Condominio", rightEdgeX, rightHeaderY, { align: 'right' });

    currentY = headerBoxY + headerHeight + 20;

    // --- INFO & DETALLES ---
    let leftColumnY = currentY, rightColumnY = currentY;
    const rightColumnX = margin + leftColumnWidth + columnGap;
    
    // --- CLIENTE ---
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').setTextColor(...themeColors.primary).text("CLIENTE", margin, leftColumnY);
    doc.setDrawColor(...themeColors.primary).setLineWidth(0.5).line(margin, leftColumnY + 3, margin + 80, leftColumnY + 3);
    leftColumnY += 15;
    doc.setTextColor(...themeColors.foregroundRgb).setFontSize(fontSizeRegular).setFont('helvetica', 'normal');
    doc.text(`Nombre: ${departamento.nombreCliente || "N/A"}`, margin, leftColumnY); leftColumnY += 14;
    const ubicacionString = `${departamento.etapaNombre || ""}${departamento.torreNombre ? ` / ${departamento.torreNombre}` : ""}` || "N/A";
    doc.text(`Ubicación: ${ubicacionString}`, margin, leftColumnY); leftColumnY += 14;
    doc.text(`Dpto: ${departamento.numeroDepto || "N/A"}`, margin, leftColumnY);
    
    // --- DETALLES ---
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').setTextColor(...themeColors.primary).text("DETALLES DEL RECIBO", rightEdgeX, rightColumnY, { align: 'right' });
    doc.setDrawColor(...themeColors.primary).setLineWidth(0.5).line(rightEdgeX - 80, rightColumnY + 3, rightEdgeX, rightColumnY + 3);
    rightColumnY += 15;
    doc.setFont('helvetica', 'normal').setTextColor(...themeColors.foregroundRgb).setFontSize(fontSizeRegular);
    doc.text(`Fecha Emisión: ${receiptDates.currentMonthEmissionDate || "N/A"}`, rightEdgeX, rightColumnY, { align: 'right' }); rightColumnY += 14;
    doc.setFont('helvetica', 'bold').setTextColor(...themeColors.destructive);
    doc.text(`Vence: ${receiptDates.currentMonthDueDate || "N/A"}`, rightEdgeX, rightColumnY, { align: 'right' }); rightColumnY += 14;
    doc.setFont('helvetica', 'normal').setTextColor(...themeColors.foregroundRgb);
    
    currentY = Math.max(leftColumnY, rightColumnY) + 25;
    
    if (!isHistorical) {
      const photoBoxWidth = leftColumnWidth;
      const photoBoxHeight = photoBoxWidth * (3 / 4);

      // Function to draw image centered
      const drawCenteredImage = (imageData: {dataUrl: string, width: number, height: number} | null, x: number, y: number, boxWidth: number, boxHeight: number, text: string) => {
        doc.setDrawColor(...themeColors.borderRgb).setLineWidth(1).setLineDashPattern([3, 3], 0).roundedRect(x, y, boxWidth, boxHeight, 5, 5, 'S').setLineDashPattern([], 0);
        if (imageData) {
            const aspectRatio = imageData.width / imageData.height;
            let imgWidth = boxWidth;
            let imgHeight = boxWidth / aspectRatio;
            if (imgHeight > boxHeight) {
                imgHeight = boxHeight;
                imgWidth = boxHeight * aspectRatio;
            }
            const imgX = x + (boxWidth - imgWidth) / 2;
            const imgY = y + (boxHeight - imgHeight) / 2;
            doc.addImage(imageData.dataUrl, 'JPEG', imgX, imgY, imgWidth, imgHeight);
        } else {
            doc.setFontSize(24).setFont('helvetica', 'normal').setTextColor(200, 200, 200).text(text, x + boxWidth / 2, y + boxHeight / 2, { align: 'center', baseline: 'middle'});
        }
      };

      // LECTURA ANTERIOR
      doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').setTextColor(...themeColors.primary).text("LECTURA ANTERIOR", margin, currentY);
      drawCenteredImage(imgAnteriorData, margin, currentY + 10, photoBoxWidth, photoBoxHeight, 'FOTO ANTERIOR');

      // LECTURA ACTUAL
      doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').setTextColor(...themeColors.primary).text("LECTURA ACTUAL", rightColumnX, currentY);
      drawCenteredImage(imgActualData, rightColumnX, currentY + 10, rightColumnWidth, photoBoxHeight, 'FOTO ACTUAL');

      currentY += photoBoxHeight + 25;
    }

    const tablesStartY = currentY;
    let leftTableEndY = tablesStartY;
    
    const displayPrecioAguaM3 = precioAguaM3 !== null && precioAguaM3 > 0 
        ? `S/. ${precioAguaM3.toFixed(3)} / m³` 
        : 'N/A';
        
    autoTable(doc, {
      startY: leftTableEndY,
      head: [['DETALLE DE CONSUMO (AGUA)', 'Valor']],
      body: [['LECT. ANTERIOR', consumo.anterior], ['LECT. ACTUAL', consumo.actual]],
      foot: [
          [{content: 'CONSUMO TOTAL', styles: {halign: 'left', fontStyle: 'bold'}}, {content: consumo.total, styles: {fontStyle: 'bold', halign: 'right'}}],
          [{content: 'PRECIO POR M³', styles: {halign: 'left', fontStyle: 'bold'}}, {content: displayPrecioAguaM3, styles: {fontStyle: 'bold', halign: 'right'}}],
      ],
      theme: 'grid', tableWidth: leftColumnWidth,
      margin: { left: margin },
      styles: { fontSize: fontSizeTable, cellPadding: tableCellPadding, valign: 'middle', lineColor: tableLineColor, lineWidth: tableLineWidth },
      headStyles: { fillColor: themeColors.mutedRgb, textColor: themeColors.mutedForeground, fontStyle: 'bold', fontSize: fontSizeSmall, valign: 'middle' },
      footStyles: { fillColor: themeColors.mutedRgb, textColor: themeColors.primary, fontStyle: 'bold', valign: 'middle' },
      columnStyles: { 0: { halign: 'left' }, 1: { halign: 'right' } }
    });
    leftTableEndY = (doc as any).lastAutoTable.finalY + 15;

    if (!condominio.mancomunado && departamento.unidades && departamento.unidades.length > 0) {
      const unitFooterRows = [
        [{ content: 'TOTAL ÁREA PROPIEDADES', colSpan: 2, styles: { halign: 'right', fontStyle: 'bold' } }, { content: `${totalArea.toFixed(2)} m²`, styles: { halign: 'right', fontStyle: 'bold' } }]
      ];
      
      const formatPercent = (val: number | null | undefined) => (val !== null && val !== undefined && val !== 0) ? `${parseFloat(val.toFixed(4))}%` : null;
      
      const pCondo = formatPercent(departamento.participacionCondominio);
      const pEtapa = formatPercent(departamento.participacionEtapa);
      const pTorre = formatPercent(departamento.participacionTorre);
      
      if (pCondo) unitFooterRows.push([{ content: 'PORCENTAJE CONDOMINIO', colSpan: 2, styles: { halign: 'right', fontStyle: 'bold' } }, { content: pCondo, styles: { halign: 'right', fontStyle: 'bold' } }]);
      if (pEtapa) unitFooterRows.push([{ content: 'PORCENTAJE ETAPA', colSpan: 2, styles: { halign: 'right', fontStyle: 'bold' } }, { content: pEtapa, styles: { halign: 'right', fontStyle: 'bold' } }]);
      if (pTorre) unitFooterRows.push([{ content: 'PORCENTAJE TORRE', colSpan: 2, styles: { halign: 'right', fontStyle: 'bold' } }, { content: pTorre, styles: { halign: 'right', fontStyle: 'bold' } }]);

      autoTable(doc, {
        startY: leftTableEndY,
        head: [['UNIDADES INMOBILIARIAS', 'Número', 'Área (m²)']],
        body: departamento.unidades.map(u => [u.tipo.charAt(0).toUpperCase() + u.tipo.slice(1), u.numero, (u.area || 0).toFixed(2)]),
        foot: unitFooterRows,
        theme: 'grid', tableWidth: leftColumnWidth,
        margin: { left: margin },
        styles: { fontSize: fontSizeTable, cellPadding: tableCellPadding, valign: 'middle', lineColor: tableLineColor, lineWidth: tableLineWidth },
        headStyles: { fillColor: themeColors.mutedRgb, textColor: themeColors.mutedForeground, fontStyle: 'bold', fontSize: fontSizeSmall, valign: 'middle' },
        footStyles: { fillColor: themeColors.mutedRgb, textColor: themeColors.primary, fontStyle: 'bold' },
        columnStyles: { 2: { halign: 'right' } }
      });
      leftTableEndY = (doc as any).lastAutoTable.finalY;
    }

    const tableBody = (cargosDelMes || []).map(cargo => [cargo.concepto, (Number(cargo.monto) || 0).toFixed(2)]);
    
    autoTable(doc, {
      startY: tablesStartY,
      head: [['DETALLE DE CARGOS', 'Monto (S/.)']],
      body: tableBody,
      foot: [[
          { content: 'SUBTOTAL MES ACTUAL', styles: { halign: 'right', fontStyle: 'bold' } },
          { content: subtotalMes.toFixed(2), styles: { halign: 'right', fontStyle: 'bold' } }
      ]],
      theme: 'grid', tableWidth: rightColumnWidth,
      margin: { left: rightColumnX },
      styles: { fontSize: fontSizeTable, cellPadding: tableCellPadding, valign: 'middle', lineColor: tableLineColor, lineWidth: tableLineWidth },
      headStyles: { fillColor: themeColors.mutedRgb, textColor: themeColors.mutedForeground, fontStyle: 'bold', fontSize: fontSizeSmall, valign: 'middle' },
      footStyles: { fillColor: themeColors.mutedRgb, textColor: themeColors.primary, fontStyle: 'bold' },
      columnStyles: { 1: { halign: 'right' } },
      didDrawCell: (data) => {
        // This hook draws the "S/." symbol manually before the amount in the footer.
        if (data.section === 'foot' && data.column.index === 1) {
          // Check if the raw cell object and its properties exist
          const cellRect = data.cell.raw;
          if (typeof cellRect === 'object' && cellRect !== null && 'x' in cellRect && 'y' in cellRect && 'width' in cellRect && 'height' in cellRect) {
            // Get the text content, ensuring it's a string
            const textContent = Array.isArray(data.cell.text) ? data.cell.text[0] : String(data.cell.text);
            const textWidth = doc.getTextWidth(textContent);
            
            const symbol = 'S/.';
            const symbolWidth = doc.getTextWidth(symbol);
            const padding = 3; // Space between symbol and number

            // Calculate the position for the 'S/.' symbol
            // Start from the right edge of the cell, subtract the number's width, the padding, and the symbol's width
            const symbolX = cellRect.x + cellRect.width - textWidth - padding - symbolWidth;
            // Vertically center the symbol in the cell
            const symbolY = cellRect.y + data.row.height / 2;

            // Set text color and draw the symbol
            doc.setTextColor(...themeColors.primary);
            doc.text(symbol, symbolX, symbolY, { baseline: 'middle' });
          }
        }
      }
    });
    let rightTableEndY = (doc as any).lastAutoTable.finalY;
    
    const summaryBody = [];
    if (deudaAnterior > 0.001) {
      summaryBody.push([
        { content: 'DEUDA ANTERIOR', styles: { fontStyle: 'bold', textColor: themeColors.destructive } },
        { content: `S/. ${deudaAnterior.toFixed(2)}`, styles: { halign: 'right', fontStyle: 'bold', textColor: themeColors.destructive } }
      ]);
    }
    if (saldoAFavor > 0.001) {
      summaryBody.push([
        { content: 'SALDO A FAVOR', styles: { fontStyle: 'bold', textColor: [0, 128, 0] } },
        { content: `- S/. ${saldoAFavor.toFixed(2)}`, styles: { halign: 'right', fontStyle: 'bold', textColor: [0, 128, 0] } }
      ]);
    }

    if(summaryBody.length > 0) {
      autoTable(doc, {
        startY: rightTableEndY + 5,
        body: summaryBody,
        theme: 'plain',
        tableWidth: rightColumnWidth,
        margin: { left: rightColumnX },
        styles: { fontSize: fontSizeTable, cellPadding: {top: 2, right: 4, bottom: 2, left: 4} },
        didDrawPage: (data) => {
          if (data.cursor && typeof data.cursor.y === 'number' && typeof data.table.startY === 'number') {
            doc.setDrawColor(...themeColors.borderRgb);
            doc.setLineWidth(1);
            const height = data.cursor.y - data.table.startY + 10;
            doc.roundedRect(data.settings.margin.left || 0, data.table.startY - 5, rightColumnWidth, height, 5, 5, 'S');
          }
        }
      });
      rightTableEndY = (doc as any).lastAutoTable.finalY + 5;
    }


    currentY = Math.max(leftTableEndY, rightTableEndY) + 15;
    
    doc.setDrawColor(...themeColors.primary);
    doc.setLineWidth(4);
    doc.setFillColor(...themeColors.primary.map(c => Math.min(255, c + (255-c) * 0.95)) as [number, number, number]);
    doc.roundedRect(margin, currentY, pageWidth - 2 * margin, 35, roundedCornerRadius, roundedCornerRadius, 'FD');
    doc.setTextColor(...themeColors.primary);
    doc.setFontSize(fontSizeTotal).setFont('helvetica', 'bold');
    doc.text("TOTAL A PAGAR", margin + 15, currentY + 22);
    doc.text(`S/. ${totalAPagar}`, pageWidth - margin - 15, currentY + 22, { align: 'right' });
    
    currentY += 35 + 25;

    const datosPago = (() => {
        if (!condominio || !departamento) return null;
        const nivel = condominio.cobros;
        if (nivel === 'etapa') {
            return { titular: departamento.etapaNombreTitularCuenta, banco: departamento.etapaBancoRecaudacion, cuenta: departamento.etapaCuentaRecaudacion, cci: departamento.etapaCci };
        }
        if (nivel === 'torre') {
            return { titular: departamento.torreNombreTitularCuenta, banco: departamento.torreBancoRecaudacion, cuenta: departamento.torreCuentaRecaudacion, cci: departamento.torreCci };
        }
        return { titular: condominio.nombreTitularCuenta, banco: condominio.bancoRecaudacion, cuenta: condominio.cuentaRecaudacion, cci: condominio.cci };
    })();
    
    let leftPayY = currentY;
    doc.setFontSize(fontSizeSectionTitle).setFont('helvetica', 'bold').setTextColor(...themeColors.primary).text("NOTA:", margin, leftPayY);
    doc.setDrawColor(...themeColors.primary).setLineWidth(0.5).line(margin, leftPayY + 3, margin + 40, leftPayY + 3);
    leftPayY += 15;
    doc.setTextColor(...themeColors.foregroundRgb).setFontSize(fontSizeRegular).setFont('helvetica', 'normal');
    
    const lugaresDePagoTexto = (lugaresDePago && lugaresDePago.length > 0) ? lugaresDePago.join('\n') : 'No especificado';
    const textLines = doc.splitTextToSize(lugaresDePagoTexto, leftColumnWidth); 
    doc.text(textLines, margin, leftPayY);
    
    const rightPayYStart = currentY;
    const paymentBoxX = rightColumnX;
    const paymentBoxCenter = paymentBoxX + rightColumnWidth / 2;
    
    const titularText = `Titular: ${datosPago?.titular || 'N/A'}`;
    const bancoText = `Banco: ${datosPago?.banco || 'N/A'}`;
    const cuentaText = `Cuenta: ${datosPago?.cuenta || 'N/A'}`;
    const cciText = `CCI: ${datosPago?.cci || 'N/A'}`;
    
    const paymentInfoTexts = [titularText, bancoText, cuentaText, cciText];
    const lineHeight = 12;
    const textBlockPadding = 20; // Increased padding
    let requiredTextHeight = 0;
    
    paymentInfoTexts.forEach(text => {
        const lines = doc.splitTextToSize(text, rightColumnWidth - 20);
        requiredTextHeight += lines.length * lineHeight;
    });

    const titleHeight = 12;
    const paymentBoxHeight = titleHeight + requiredTextHeight + textBlockPadding; 
    
    doc.setDrawColor(...themeColors.borderRgb).setLineWidth(1).setFillColor(...themeColors.card).roundedRect(paymentBoxX, currentY - 8, rightColumnWidth, paymentBoxHeight, roundedCornerRadius, roundedCornerRadius, 'S');

    const contentBlockHeight = titleHeight + requiredTextHeight;
    let textStartY = (rightPayYStart - 8) + (paymentBoxHeight - contentBlockHeight) / 2;

    doc.setFontSize(fontSizeSectionTitle - 1).setFont('helvetica', 'bold').setTextColor(...themeColors.primary).text("DATOS PARA PAGO", paymentBoxCenter, textStartY, { align: 'center' });
    textStartY += titleHeight + 4; // Add a small extra gap after the title

    doc.setFontSize(fontSizeSmall).setFont('helvetica', 'normal').setTextColor(...themeColors.foregroundRgb);
    paymentInfoTexts.forEach(text => {
        const lines = doc.splitTextToSize(text, rightColumnWidth - 20);
        doc.text(lines, paymentBoxCenter, textStartY, { align: 'center' });
        textStartY += lines.length * lineHeight;
    });

    currentY = pageHeight - margin - 10;
    doc.setDrawColor(...themeColors.foregroundRgb).setLineWidth(1).line(margin, currentY, pageWidth - margin, currentY);
    currentY += 12;
    doc.setFontSize(fontSizeFooter).setTextColor(...themeColors.mutedForeground);
    doc.text("Corperuone Servicios Generales S.a.C.S. - Todos los derechos reservados.", pageWidth / 2, currentY, { align: 'center' });
}


export async function generateReciboPDF(options: Parameters<typeof appendReceiptToDocument>[1]): Promise<jsPDF | null> {
  try {
    const doc = new jsPDF({ orientation: 'p', unit: 'pt', format: 'a4' });
    
    let finalPrecioAguaM3 = options.precioAguaM3;

    if (options.isHistorical && (!finalPrecioAguaM3 || finalPrecioAguaM3 <= 0) && options.condominio?.id && options.departamento?.etapaId) {
        const suministrosAguaQuery = query(collection(db, `condominios/${options.condominio.id}/Agua`), orderBy("datosReciboAguaUpdatedAt", "desc"));
        const suministrosSnapshot = await getDocs(suministrosAguaQuery);
        const suministroCorrecto = suministrosSnapshot.docs.find(doc => {
            const data = doc.data() as SuministroAguaDataFirestore;
            return data.lecturasEtapas?.some(etapaLectura => etapaLectura.etapaId === options.departamento?.etapaId);
        });

        if (suministroCorrecto) {
            const data = suministroCorrecto.data() as SuministroAguaDataFirestore;
            if (data.precioAguaM3Calculado) {
                finalPrecioAguaM3 = data.precioAguaM3Calculado;
            }
        }
    }
    
    await appendReceiptToDocument(doc, {...options, precioAguaM3: finalPrecioAguaM3});
    return doc;
  } catch (error) {
    console.error("Error creating initial PDF document:", error);
    return null;
  }
}
