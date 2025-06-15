// src/components/ReciboDocument.tsx
import React from 'react';
import { Page, Text, View, Document, StyleSheet, Image, Font } from '@react-pdf/renderer';
import type { CondominioInfoPDF, DepartamentoInfoPDF, CalculatedReceiptDates, ConsumoData, CargoItem } from '@/app/(authenticated)/recibo-usuario/page';

// It's good practice to register fonts used in the PDF.
// Ensure these font files are available in your public/fonts directory or a similar accessible path.
// Font.register({
//   family: 'Inter', // Example font family
//   fonts: [
//     { src: '/fonts/Inter-Regular.ttf', fontWeight: 400 },
//     { src: '/fonts/Inter-SemiBold.ttf', fontWeight: 600 },
//     { src: '/fonts/Inter-Bold.ttf', fontWeight: 700 },
//   ],
// });
// For now, we'll stick to default Helvetica to avoid path issues.

const styles = StyleSheet.create({
  page: {
    fontFamily: 'Helvetica', // Default safe font
    fontSize: 9,
    paddingTop: 25,
    paddingBottom: 40, // Enough space for page number
    paddingHorizontal: 30,
    lineHeight: 1.4,
    color: '#333333',
  },
  // Header Section
  headerSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#c0c0c0',
  },
  logoContainer: {
    width: 60,
    height: 60,
    justifyContent: 'center',
    alignItems: 'center',
    // borderWidth: 0.5, borderColor: '#e0e0e0', // Optional border for logo placeholder
  },
  logoImage: {
    maxWidth: '100%',
    maxHeight: '100%',
    objectFit: 'contain',
  },
  condominioName: {
    fontSize: 14,
    fontWeight: 'bold', // Use string for default fonts, or number for registered fonts
    maxWidth: '60%', // Prevent overflow if name is too long
  },
  receiptTitleContainer: {
    textAlign: 'right',
  },
  receiptMainTitle: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  receiptSubTitle: {
    fontSize: 7,
    color: '#555555',
  },

  // Two Column Layout
  twoColumnLayout: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  column: {
    width: '48%',
  },
  columnFull: {
    width: '100%',
  },
  
  // General Section Styling
  section: {
    marginBottom: 8,
    padding: 8,
    borderWidth: 0.5,
    borderColor: '#e0e0e0',
    borderRadius: 3,
  },
  sectionTitle: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#1E88E5', // Primary color, adjust as needed
    borderBottomWidth: 0.5,
    borderBottomColor: '#1E88E5',
    paddingBottom: 2,
    marginBottom: 5,
    textTransform: 'uppercase',
  },
  
  // Text and Label Styling
  text: {
    marginBottom: 2,
    fontSize: 8,
  },
  label: {
    fontWeight: 'bold',
  },
  value: {
    // Normal weight, can be overridden if needed
  },
  importantValue: {
    fontWeight: 'bold',
    color: '#D32F2F', // Destructive color, adjust as needed
  },

  // Table Styling
  table: {
    display: "flex", // Using flex for @react-pdf/renderer table-like layout
    width: "auto",
    borderStyle: "solid",
    borderWidth: 0.5,
    borderColor: '#cccccc',
    marginBottom: 5,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomColor: '#cccccc',
    borderBottomWidth: 0.5,
    alignItems: 'stretch', // Ensure columns have same height
  },
  tableColHeader: {
    backgroundColor: '#f2f2f2',
    padding: 4,
    fontWeight: 'bold',
    fontSize: 8,
    borderRightColor: '#cccccc',
    borderRightWidth: 0.5,
  },
  tableCol: {
    padding: 4,
    fontSize: 8,
    borderRightColor: '#cccccc',
    borderRightWidth: 0.5,
  },
  tableColLast: { // No right border for the last column
    borderRightWidth: 0,
  },
  textRight: {
    textAlign: 'right',
  },
  
  // Specific Sections
  unidadesTableColTipo: { width: '35%' },
  unidadesTableColNumero: { width: '35%' },
  unidadesTableColArea: { width: '30%' },
  
  consumoTableColConcepto: { width: '70%' },
  consumoTableColValor: { width: '30%' },

  cargosTableColConcepto: { width: '70%' },
  cargosTableColMonto: { width: '30%' },

  totalSection: {
    marginTop: 10,
    paddingVertical: 5,
    borderTopWidth: 1,
    borderTopColor: '#888888',
    borderBottomWidth: 1,
    borderBottomColor: '#888888',
    backgroundColor: '#f0f0f0',
  },
  totalText: {
    fontSize: 11,
    fontWeight: 'bold',
    textAlign: 'right',
    paddingHorizontal: 5,
  },
  totalLabel: {
    textAlign: 'left',
  },

  // Footer
  pageNumber: {
    position: 'absolute',
    fontSize: 7,
    bottom: 20,
    left: 0,
    right: 0,
    textAlign: 'center',
    color: 'grey',
  },
});

interface ReciboDocumentProps {
  condominio: CondominioInfoPDF | null;
  departamento: DepartamentoInfoPDF | undefined;
  receiptDates: CalculatedReceiptDates | null;
  totalArea: number;
  consumo: ConsumoData;
  cargos: CargoItem[];
  totalAPagar: string;
}

export const ReciboDocument: React.FC<ReciboDocumentProps> = ({
  condominio,
  departamento,
  receiptDates,
  totalArea,
  consumo,
  cargos,
  totalAPagar,
}) => {
  const logoSrc = condominio?.logoReciboUrl;
  const ubicacionParts: string[] = [];
  if (departamento?.etapaNombre && departamento.etapaNombre !== 'N/A') ubicacionParts.push(`Etapa ${departamento.etapaNombre}`);
  if (departamento?.torreNombre && departamento.torreNombre !== 'N/A') ubicacionParts.push(`Torre ${departamento.torreNombre}`);
  const ubicacionString = ubicacionParts.join(' / ');

  return (
    <Document title={`Recibo - ${condominio?.nombre} - Depto ${departamento?.numeroDepto}`}>
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <View style={styles.headerSection}>
          <View style={styles.logoContainer}>
            {logoSrc ? (
              <Image style={styles.logoImage} src={{ uri: logoSrc, method: 'GET', headers: {}, body: '' }} />
            ) : (
              <Text style={{ fontSize: 8, color: '#999' }}>LOGO</Text>
            )}
          </View>
          <Text style={styles.condominioName}>{condominio?.nombre || "Nombre del Condominio"}</Text>
          <View style={styles.receiptTitleContainer}>
            <Text style={styles.receiptMainTitle}>RECIBO DE SERVICIOS</Text>
            <Text style={styles.receiptSubTitle}>Corperuone Servicios Generales S.a.C.S.</Text>
          </View>
        </View>

        {/* Client and Receipt Details */}
        <View style={styles.twoColumnLayout}>
          <View style={styles.column}>
            <Text style={styles.sectionTitle}>CLIENTE</Text>
            <Text style={styles.text}><Text style={styles.label}>Nombre:</Text> <Text style={styles.value}>{departamento?.nombreCliente || "N/A"}</Text></Text>
            {ubicacionString && <Text style={styles.text}><Text style={styles.label}>Ubicación:</Text> <Text style={styles.value}>{ubicacionString}</Text></Text>}
            <Text style={styles.text}><Text style={styles.label}>Dpto:</Text> <Text style={styles.value}>{departamento?.numeroDepto || "N/A"}</Text></Text>
          </View>
          <View style={[styles.column, { textAlign: 'right' }]}>
            <Text style={styles.sectionTitle}>DETALLES DEL RECIBO</Text>
            <Text style={styles.text}><Text style={styles.label}>Fecha Emisión:</Text> <Text style={styles.value}>{receiptDates?.currentMonthEmissionDate || "N/A"}</Text></Text>
            <Text style={styles.text}><Text style={styles.label}>Vence:</Text> <Text style={styles.importantValue}>{receiptDates?.currentMonthDueDate || "N/A"}</Text></Text>
            <Text style={styles.text}><Text style={styles.label}>Participación:</Text> <Text style={styles.value}>{departamento?.participacion || "N/A (Ej: 1.23%)"}</Text></Text>
          </View>
        </View>

        {/* Unidades Inmobiliarias and Consumo (Side by Side if space allows, or stacked) */}
         <View style={styles.twoColumnLayout}>
            <View style={styles.column}>
                {departamento?.unidades && departamento.unidades.length > 0 && (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Unidades Inmobiliarias</Text>
                        <View style={styles.table}>
                            <View style={styles.tableRow}>
                                <Text style={[styles.tableColHeader, styles.unidadesTableColTipo]}>Tipo</Text>
                                <Text style={[styles.tableColHeader, styles.unidadesTableColNumero]}>Número</Text>
                                <Text style={[styles.tableColHeader, styles.unidadesTableColArea, styles.textRight, styles.tableColLast]}>Área (m²)</Text>
                            </View>
                            {departamento.unidades.map((unidad, index) => (
                            <View style={styles.tableRow} key={index}>
                                <Text style={[styles.tableCol, styles.unidadesTableColTipo]}>{unidad.tipo}</Text>
                                <Text style={[styles.tableCol, styles.unidadesTableColNumero]}>{unidad.numero}</Text>
                                <Text style={[styles.tableCol, styles.unidadesTableColArea, styles.textRight, styles.tableColLast]}>{Number(unidad.area).toFixed(2)}</Text>
                            </View>
                            ))}
                            <View style={styles.tableRow}>
                                <Text style={[styles.tableColHeader, styles.unidadesTableColTipo, {width: '70%'}]}>TOTAL ÁREA:</Text>
                                <Text style={[styles.tableColHeader, styles.unidadesTableColArea, styles.textRight, styles.tableColLast]}>{totalArea.toFixed(2)} m²</Text>
                            </View>
                        </View>
                    </View>
                )}
                 <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Detalle de Consumo (Agua)</Text>
                    <View style={styles.table}>
                        <View style={styles.tableRow}>
                        <Text style={[styles.tableColHeader, styles.consumoTableColConcepto]}>Concepto</Text>
                        <Text style={[styles.tableColHeader, styles.consumoTableColValor, styles.textRight, styles.tableColLast]}>Valor</Text>
                        </View>
                        <View style={styles.tableRow}><Text style={[styles.tableCol, styles.consumoTableColConcepto]}>LECT. ANTERIOR</Text><Text style={[styles.tableCol, styles.consumoTableColValor, styles.textRight, styles.tableColLast]}>{consumo.anterior}</Text></View>
                        <View style={styles.tableRow}><Text style={[styles.tableCol, styles.consumoTableColConcepto]}>LECT. ACTUAL</Text><Text style={[styles.tableCol, styles.consumoTableColValor, styles.textRight, styles.tableColLast]}>{consumo.actual}</Text></View>
                        <View style={styles.tableRow}>
                            <Text style={[styles.tableColHeader, styles.consumoTableColConcepto]}>CONSUMO TOTAL</Text>
                            <Text style={[styles.tableColHeader, styles.consumoTableColValor, styles.textRight, styles.tableColLast]}>{consumo.total}</Text>
                        </View>
                    </View>
                </View>
            </View>

            <View style={styles.column}>
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Detalle de Cargos</Text>
                    <View style={styles.table}>
                        <View style={styles.tableRow}>
                        <Text style={[styles.tableColHeader, styles.cargosTableColConcepto]}>Concepto</Text>
                        <Text style={[styles.tableColHeader, styles.cargosTableColMonto, styles.textRight, styles.tableColLast]}>Monto (S/.)</Text>
                        </View>
                        {cargos.map((cargo, index) => (
                        <View style={styles.tableRow} key={index}>
                            <Text style={[styles.tableCol, styles.cargosTableColConcepto]}>{cargo.concepto}</Text>
                            <Text style={[styles.tableCol, styles.cargosTableColMonto, styles.textRight, styles.tableColLast]}>{cargo.monto}</Text>
                        </View>
                        ))}
                    </View>
                </View>
            </View>
        </View>

        {/* Total a Pagar */}
        <View style={styles.totalSection}>
            <Text style={styles.totalText}><Text style={styles.totalLabel}>TOTAL A PAGAR:</Text> {totalAPagar}</Text>
        </View>

        {/* Payment Information */}
        <View style={[styles.twoColumnLayout, { marginTop: 15 }]}>
            <View style={styles.column}>
                <Text style={styles.sectionTitle}>LUGARES DE PAGO</Text>
                <Text style={styles.text}>- Administración del Condominio</Text>
                <Text style={styles.text}>- Banca por Internet (BCP, Interbank, etc.)</Text>
                <Text style={[styles.text, {fontSize: 7, marginTop: 5}]}>Conserve este recibo para cualquier reclamo.</Text>
            </View>
            <View style={[styles.column, styles.section, {padding: 5, backgroundColor: '#f9f9f9'}]}>
                 <Text style={[styles.sectionTitle, {fontSize: 9, marginBottom: 3}]}>DATOS PARA PAGO</Text>
                 <Text style={styles.text}><Text style={styles.label}>Titular:</Text> <Text style={styles.value}>{condominio?.nombreTitularCuenta || "N/A"}</Text></Text>
                 <Text style={styles.text}><Text style={styles.label}>Banco:</Text> <Text style={styles.value}>{condominio?.bancoRecaudacion || "N/A"}</Text></Text>
                 <Text style={styles.text}><Text style={styles.label}>Cuenta:</Text> <Text style={styles.value}>{condominio?.cuentaRecaudacion || "N/A"}</Text></Text>
                 <Text style={styles.text}><Text style={styles.label}>CCI:</Text> <Text style={styles.value}>{condominio?.cci || "N/A"}</Text></Text>
            </View>
        </View>

        <Text style={styles.pageNumber} render={({ pageNumber, totalPages }) => (
          `${pageNumber} / ${totalPages}`
        )} fixed />
      </Page>
    </Document>
  );
}
