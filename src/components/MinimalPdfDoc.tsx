// src/components/MinimalPdfDoc.tsx
import React from 'react';
import { Page, Text, View, Document, StyleSheet } from '@react-pdf/renderer';

// Styles
const styles = StyleSheet.create({
  page: {
    padding: 30,
    fontFamily: 'Helvetica', // Using a safe default font
  },
  title: {
    fontSize: 18,
    textAlign: 'center',
    marginBottom: 20,
    // fontWeight: 'bold', // fontWeight 'bold' can be tricky with default Helvetica; use default or numeric values if issues persist
  },
  header: {
    fontSize: 14,
    marginBottom: 10,
    // fontWeight: 'bold',
  },
  section: {
    marginBottom: 15,
  },
  item: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 10,
    marginBottom: 5, // Increased spacing for readability
    paddingBottom: 5, // Increased spacing for readability
    borderBottomWidth: 1,
    borderBottomColor: '#cccccc',
  },
  itemDescription: {
    flexGrow: 1, // Allow description to take available space
  },
  itemAmount: {
    width: 80, // Fixed width for amount for alignment
    textAlign: 'right',
  },
  totalSection: {
    marginTop: 20, // Increased spacing
    paddingTop: 10,
    borderTopWidth: 1, // Changed to 1 for a slightly less heavy line
    borderTopColor: '#666666', // Darker line for total
  },
  totalText: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 12,
    // fontWeight: 'bold',
  },
  footer: {
    position: 'absolute',
    bottom: 30,
    left: 30,
    right: 30,
    textAlign: 'center',
    fontSize: 8,
    color: 'grey',
  },
  textSmall: {
    fontSize: 10,
    marginBottom: 2,
  }
});

export const MinimalPdfDoc: React.FC = () => (
  <Document>
    <Page size="A4" style={styles.page}>
      <View>
        <Text style={styles.title}>Recibo de Prueba</Text>

        <View style={styles.section}>
          <Text style={styles.header}>Cliente:</Text>
          <Text style={styles.textSmall}>Juan Pérez</Text>
          <Text style={styles.textSmall}>Departamento: 101</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.header}>Detalles del Recibo:</Text>
          <Text style={styles.textSmall}>Fecha: 01/07/2024</Text>
          <Text style={styles.textSmall}>Periodo: Junio 2024</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.header}>Conceptos:</Text>
          <View style={styles.item}>
            <Text style={styles.itemDescription}>Servicio de Administración</Text>
            <Text style={styles.itemAmount}>S/ 80.00</Text>
          </View>
          <View style={styles.item}>
            <Text style={styles.itemDescription}>Consumo de Agua</Text>
            <Text style={styles.itemAmount}>S/ 50.00</Text>
          </View>
          <View style={styles.item}>
            <Text style={styles.itemDescription}>Mantenimiento</Text>
            <Text style={styles.itemAmount}>S/ 30.00</Text>
          </View>
           <View style={[styles.item, { borderBottomWidth: 0 }]}> {/* Last item, no border bottom */}
            <Text style={styles.itemDescription}>Cargo Extra</Text>
            <Text style={styles.itemAmount}>S/ 15.00</Text>
          </View>
        </View>

        <View style={styles.totalSection}>
          <View style={styles.totalText}>
            <Text>TOTAL A PAGAR:</Text>
            <Text>S/ 175.00</Text>
          </View>
        </View>
      </View>
      <Text style={styles.footer}>
        Este es un recibo de prueba generado por KossliSoft.
      </Text>
    </Page>
  </Document>
);
