/**
 * Firebase Storage service for uploading PDFs
 * 
 * Modified: 2025-11-14 - Initial implementation
 */

import admin from 'firebase-admin';
import { getStorage } from 'firebase-admin/storage';
import fs from 'fs';

/**
 * Upload PDF file to Firebase Storage
 * @param {string} localFilePath - Path to local PDF file
 * @param {string} storagePath - Path in Firebase Storage (e.g., 'pdftest/filename.pdf')
 * @returns {Promise<string>} - Storage path
 */
export async function uploadPdfToStorage(localFilePath, storagePath) {
  try {
    const bucket = getStorage().bucket();
    const file = bucket.file(storagePath);

    // Upload file
    await bucket.upload(localFilePath, {
      destination: storagePath,
      metadata: {
        contentType: 'application/pdf',
        cacheControl: 'public, max-age=31536000',
      },
    });

    // Make file publicly readable
    await file.makePublic();

    console.log(`✓ PDF uploaded to: ${storagePath}`);
    return storagePath;
  } catch (error) {
    console.error(`Failed to upload PDF to storage:`, error.message);
    throw error;
  }
}

/**
 * Get public URL for a file in Firebase Storage
 * @param {string} storagePath - Path in Firebase Storage
 * @returns {Promise<string>} - Public URL
 */
export async function getStorageUrl(storagePath) {
  try {
    const bucket = getStorage().bucket();
    const file = bucket.file(storagePath);

    // Get signed URL (public files)
    const [url] = await file.getSignedUrl({
      action: 'read',
      expires: '03-09-2491', // Far future date
    });

    return url;
  } catch (error) {
    console.error(`Failed to get storage URL:`, error.message);
    throw error;
  }
}

