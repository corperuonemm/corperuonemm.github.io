// src/components/ReciboDocument.tsx
import React from 'react';
import { Page, Text, View, Document, StyleSheet, Font } from '@react-pdf/renderer';
import type { CondominioDisplayData } from '@/app/(authenticated)/condominio/page'; // Assuming this path is correct for the type

// Define interfaces for props based on usage in ReciboUsuarioPage
interface UnidadInmobiliariaPDF {
  tipo: string;
  numero: string;
  area: number;
}
interface DepartamentoInfoPDF {
  nombreCliente: string;
  numeroDepto: string;
  unidades: UnidadInmobiliariaPDF[];
  etapaNombre?: string;
  torreNombre?: string;
}
interface CondominioInfoPDF {
  nombre: string;
  bancoRecaudacion?: string;
  cuentaRecaudacion?: string;
}

interface ReciboDocumentProps {
  condominio: CondominioInfoPDF;
  departamento: DepartamentoInfoPDF;
  totalArea: number;
  receiptEmissionDate?: string;
  receiptDueDate?: string;
}

// Register Inter font (paths need to be relative to where PDF generation happens, or use absolute URLs if hosted)
// For simplicity, we'll assume fonts are available or use default Helvetica.
// Font.register({
//   family: 'Inter',
//   fonts: [
//     { src: '/fonts/Inter-Regular.ttf', fontWeight: 400 },
//     { src: '/fonts/Inter-SemiBold.ttf', fontWeight: 600 },
//     { src: '/fonts/Inter-Bold.ttf', fontWeight: 700 },
//   ],
// });

const styles = StyleSheet.create({
  page: {
    fontFamily: 'Helvetica', // Using Helvetica as a safe default
    fontSize: 10,
    paddingTop: 35,
    paddingBottom: 65,
    paddingHorizontal: 35,
    lineHeight: 1.5,
  },
  header: {
    fontSize: 16,
    marginBottom: 20,
    textAlign: 'center',
    color: '#333333',
    // fontWeight: 'bold', // Use numeric for non-standard fonts or ensure font supports it
  },
  section: {
    marginBottom: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 3,
  },
  sectionTitle: {
    fontSize: 12,
    marginBottom: 8,
    // fontWeight: 'bold',
    color: '#29ABE2', // Primary color
    borderBottomWidth: 1,
    borderBottomColor: '#29ABE2',
    paddingBottom: 3,
  },
  text: {
    marginBottom: 3,
  },
  label: {
    // fontWeight: 'bold', // Using default weight
  },
  totalSection: {
    marginTop: 20,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#aaaaaa',
  },
  totalText: {
    fontSize: 12,
    // fontWeight: 'bold',
    textAlign: 'right',
  },
  table: {
    display: "flex", // Changed from 'table' to 'flex' for web-like layout
    width: "auto",
    borderStyle: "solid",
    borderWidth: 1,
    borderColor: '#bfbfbf',
    marginBottom: 10,
  },
  tableRow: {
    margin: "auto",
    flexDirection: "row",
  },
  tableColHeader: {
    width: "33.33%", // Adjust as needed
    borderStyle: "solid",
    borderWidth: 1,
    borderColor: '#bfbfbf',
    backgroundColor: '#f0f0f0',
    padding: 5,
    // fontWeight: 'bold',
  },
  tableCol: {
    width: "33.33%", // Adjust as needed
    borderStyle: "solid",
    borderWidth: 1,
    borderColor: '#bfbfbf',
    padding: 5,
  },
  footer: {
    position: 'absolute',
    fontSize: 8,
    bottom: 30,
    left: 35,
    right: 35,
    textAlign: 'center',
    color: 'grey',
  },
});

export const ReciboDocument: React.FC<ReciboDocumentProps> = ({
  condominio,
  departamento,
  totalArea,
  receiptEmissionDate,
  receiptDueDate,
}) => (
  <Document>
    <Page size="A4" style={styles.page}>
      <Text style={styles.header}>RECIBO DE SERVICIOS - {condominio.nombre}</Text>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Información del Cliente</Text>
        <Text style={styles.text}><Text style={styles.label}>Nombre:</Text> {departamento.nombreCliente}</Text>
        {departamento.etapaNombre && departamento.etapaNombre !== 'N/A' && (
            <Text style={styles.text}><Text style={styles.label}>Etapa:</Text> {departamento.etapaNombre}</Text>
        )}
        {departamento.torreNombre && departamento.torreNombre !== 'N/A' && (
            <Text style={styles.text}><Text style={styles.label}>Torre:</Text> {departamento.torreNombre}</Text>
        )}
        <Text style={styles.text}><Text style={styles.label}>Departamento:</Text> {departamento.numeroDepto}</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Detalles del Recibo</Text>
        <Text style={styles.text}><Text style={styles.label}>Fecha Emisión:</Text> {receiptEmissionDate || 'N/A'}</Text>
        <Text style={styles.text}><Text style={styles.label}>Fecha Vencimiento:</Text> {receiptDueDate || 'N/A'}</Text>
        {/* Periodo eliminado según solicitud anterior */}
      </View>

      {departamento.unidades && departamento.unidades.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Unidades Inmobiliarias</Text>
          <View style={styles.table}>
            <View style={styles.tableRow}>
              <Text style={styles.tableColHeader}>Tipo</Text>
              <Text style={styles.tableColHeader}>Número</Text>
              <Text style={[styles.tableColHeader, {textAlign: 'right'}]}>Área (m²)</Text>
            </View>
            {departamento.unidades.map((unidad, index) => (
              <View style={styles.tableRow} key={index}>
                <Text style={styles.tableCol}>{unidad.tipo}</Text>
                <Text style={styles.tableCol}>{unidad.numero}</Text>
                <Text style={[styles.tableCol, {textAlign: 'right'}]}>{Number(unidad.area).toFixed(2)}</Text>
              </View>
            ))}
            <View style={styles.tableRow}>
                <Text style={[styles.tableCol, { /*fontWeight: 'bold'*/ }]}>TOTAL ÁREA:</Text>
                <Text style={styles.tableCol}></Text>
                <Text style={[styles.tableCol, {textAlign: 'right', /*fontWeight: 'bold'*/ }]}>{totalArea.toFixed(2)} m²</Text>
            </View>
          </View>
        </View>
      )}
      
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Detalle de Cargos (Ejemplo)</Text>
         <View style={styles.table}>
            <View style={styles.tableRow}>
              <Text style={styles.tableColHeader}>Concepto</Text>
              <Text style={[styles.tableColHeader, {width: "33.34%", textAlign: 'right'}]}>Monto (S/.)</Text>
            </View>
            <View style={styles.tableRow}><Text style={styles.tableCol}>Servicios de administración</Text><Text style={[styles.tableCol, {width: "33.34%", textAlign: 'right'}]}>80.00</Text></View>
            <View style={styles.tableRow}><Text style={styles.tableCol}>Consumo de agua (15 m³ @ S/. 3.50)</Text><Text style={[styles.tableCol, {width: "33.34%", textAlign: 'right'}]}>52.50</Text></View>
            <View style={styles.tableRow}><Text style={styles.tableCol}>Cuota mantenimiento</Text><Text style={[styles.tableCol, {width: "33.34%", textAlign: 'right'}]}>30.00</Text></View>
        </View>
      </View>

      <View style={styles.totalSection}>
        <Text style={styles.totalText}><Text style={styles.label}>TOTAL A PAGAR (Ejemplo):</Text> S/ 162.50</Text>
      </View>

      <View style={[styles.section, {marginTop: 15}]}>
        <Text style={styles.sectionTitle}>Información de Pago</Text>
        <Text style={styles.text}><Text style={styles.label}>Banco:</Text> {condominio.bancoRecaudacion || 'BCP (Ejemplo)'}</Text>
        <Text style={styles.text}><Text style={styles.label}>Cuenta:</Text> {condominio.cuentaRecaudacion || '123-4567890-0-00 (Ejemplo)'}</Text>
      </View>

      <Text style={styles.footer}>
        Corperuone Servicios Generales S.a.C.S. - Este es un recibo de ejemplo.
      </Text>
    </Page>
  </Document>
);
