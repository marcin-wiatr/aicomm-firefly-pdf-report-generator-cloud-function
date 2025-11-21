/**
 * Firestore service for updating documents
 * 
 * Modified: 2025-11-14 - Initial implementation
 */

import admin from 'firebase-admin';

/**
 * Update orders document with PDF URL
 * @param {Firestore} firestore - Firestore instance
 * @param {string} orderId - Order document ID
 * @param {string} pdfUrl - PDF download URL
 * @param {string} fileName - PDF file name
 */
export async function updateOrderPdfUrl(firestore, orderId, pdfUrl, fileName) {
  try {
    const orderRef = firestore.doc(`orders/${orderId}`);
    await orderRef.update({
      orders_pdf_url: pdfUrl,
      orders_pdf_filename: fileName,
    });
    console.log(`✓ Updated orders document: ${orderId}`);
  } catch (error) {
    console.error(`Failed to update orders document:`, error.message);
    throw error;
  }
}

/**
 * Update ordersPdfData document status
 * @param {Firestore} firestore - Firestore instance
 * @param {string} orderId - Order document ID
 * @param {string} pdfDataId - PDF data document ID
 * @param {string} status - New status ('GENERATED' or 'ERROR')
 */
export async function updatePdfDataStatus(firestore, orderId, pdfDataId, status) {
  try {
    const pdfDataRef = firestore.doc(`orders/${orderId}/ordersPdfData/${pdfDataId}`);
    await pdfDataRef.update({
      status: status,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    console.log(`✓ Updated ordersPdfData status: ${pdfDataId} -> ${status}`);
  } catch (error) {
    console.error(`Failed to update ordersPdfData status:`, error.message);
    throw error;
  }
}

