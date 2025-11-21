/**
 * Core PDF processing function
 * Handles PDF generation using pre-aggregated procedures from mobile app
 * Used by both production (index.js) and local testing (test-pdf-local.js)
 * 
 * Modified: 2025-11-19 21:30 CET - Initial implementation
 * - Extracted from index.js processPdfData() to ensure identical behavior
 * - Ensures local testing uses exact same code path as production
 * 
 * Modified: 2025-11-20 11:15 CET - Simplified to trust mobile-aggregated procedures
 * - Removed Firestore template aggregation logic (moved to mobile app)
 * - Now directly uses pdfData.proceduresFromTemplates (pre-populated by mobile app)
 * - Added normalizeProcedures() to handle various input formats and ensure deduplication
 * - Backend no longer queries Firestore templates - relies on mobile app to provide final list
 * 
 * Modified: 2025-11-20 11:30 CET - Enhanced normalization logging
 * - Added detailed logging in normalizeProcedures() to track input format and conversion
 * - Logs each item type (array vs object) and conversion process
 * - Tracks deduplication and final normalized count for debugging
 * Modified: 2025-11-20 15:00 CET - Performance optimization: removed verbose logging
 * - Removed all normalization debug logs (keep only warnings for invalid input)
 * - Removed intermediate processing logs
 */

import { generatePdf } from '../pdfGenerator.js';
import { loadAllImages } from './imageLoader.js';
import path from 'path';
import fs from 'fs';

/**
 * Core PDF processing function
 * @param {Firestore} firestore - Firestore instance
 * @param {Object} pdfData - PDF data from Firestore document
 * @param {string} orderId - Order document ID
 * @param {Object} options - Processing options
 * @param {boolean} options.skipFirestoreUpdates - Skip updating Firestore document with template refs
 * @param {string|null} options.outputPath - Custom output path (if null, uses default)
 * @param {DocumentReference|null} options.docRef - Firestore document reference (required if skipFirestoreUpdates is false)
 * @returns {Promise<{pdfData: Object, proceduresFromTemplates: Array, outputPath: string, images: Object, language: string}>}
 */
export async function processPdfCore(firestore, pdfData, orderId, options = {}) {
  const {
    skipFirestoreUpdates = false,
    outputPath: customOutputPath = null,
    docRef = null
  } = options;

  // Get language from metadata
  const language = pdfData.pdfMetadata?.customMetadata?.language || 'pl';

  const proceduresFromTemplates = normalizeProcedures(
    pdfData.proceduresFromTemplates,
  );
  pdfData.proceduresFromTemplates = proceduresFromTemplates;

  if (proceduresFromTemplates.length === 0) {
    console.warn(
      `[PDF Processing] ⚠ ordersPdfData.proceduresFromTemplates missing or empty`,
    );
  }

  // Load images
  const signatureUrl = pdfData.userData?.signatureUrl || '';
  const images = await loadAllImages(signatureUrl);

  // Generate PDF
  const fileName = `${pdfData.pdfConfig?.fileNamePrefix || 'output'}.pdf`;
  const outputPath = customOutputPath || path.join(process.cwd(), 'output', fileName);

  // Ensure output directory exists
  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  await generatePdf(pdfData, images, outputPath, language);

  return {
    pdfData,
    proceduresFromTemplates,
    outputPath,
    images,
    language
  };
}

function normalizeProcedures(rawProcedures) {
  if (!Array.isArray(rawProcedures)) {
    console.warn(`[Normalize Procedures] ⚠ Input is not an array, returning empty array`);
    return [];
  }

  const normalized = [];

  for (const item of rawProcedures) {
    let section = '';
    let specification = '';

    if (Array.isArray(item)) {
      section = (item[0] ?? '').toString().trim();
      specification = (item[1] ?? '').toString().trim();
    } else if (item && typeof item === 'object') {
      const candidateSection = item.section ?? item[0];
      const candidateSpecification =
        item.specification ?? item.spec ?? item.procedure ?? item[1];

      if (typeof candidateSection === 'string') {
        section = candidateSection.trim();
      }
      if (typeof candidateSpecification === 'string') {
        specification = candidateSpecification.trim();
      }
    } else {
      console.warn(`[Normalize Procedures] ⚠ Skipping invalid item type: ${typeof item}`);
    }

    if (section && specification) {
      normalized.push([section, specification]);
    } else {
      console.warn(`[Normalize Procedures] ⚠ Skipping item with missing section or specification`);
    }
  }

  const seen = new Set();
  const deduplicated = normalized.filter(([section, specification]) => {
    const key = `${section.toLowerCase()}|${specification.toLowerCase()}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });

  return deduplicated;
}


