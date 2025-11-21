/**
 * PDF Generator using pdfkit
 * Generates PDF documents from Firestore ordersPdfData
 * Matches exact layout from Flutter PDF generation
 * 
 * Modified: 2025-11-14 09:10:09
 * - Updated header generation to use translations based on orderServiceType and language
 * - Removed dependency on hardcoded Polish text from customTexts.header
 * - Header is now dynamically generated from locale files (pl.json, en.json, it.json)
 * - Supports SERVICE, ACCEPTANCE, REPAIR, WARRANTY service types with multi-language support
 * 
 * Modified: 2025-11-14 10:30:00
 * - Fixed hardcoded Polish text "Data następnego przeglądu:" to use translations
 * - Implemented acceptance status formatting with colors (matching Flutter _getAcceptanceLabelText/_getAcceptanceLabelColor)
 * - Added image container borders (1px black border matching Flutter implementation)
 * - Added helper functions getAcceptanceLabelText() and getAcceptanceLabelColor()
 * - Added translation keys: systems.nextReviewDate and systems.acceptance.* to all locale files
 * 
 * Modified: 2025-11-14 11:00:00
 * - Changed photo layout from vertical (one per row) to horizontal grid (3 photos per row)
 * - Reduced photo container size from 400x140px to 180x120px
 * - Photos are now arranged in rows with proper spacing and automatically wrap to new rows
 * - Photos are centered on the page with equal spacing between them
 * 
 * Modified: 2025-11-14 11:30:00
 * - Fixed system title overlap issue by calculating actual text height (text can wrap when multiple system IDs are listed)
 * - Added system address display above each system table
 * - System address is taken from system.systemAddress (from Firestore systems_address field) with fallback to client address
 * - Proper spacing between system title, address, and table to prevent overlap
 * 
 * Modified: 2025-11-14 12:30:00
 * - Restructured system table: title, address, review dates, email, and contact person are now first rows of the table
 * - Row 1: System title as single column ("System Eximio nr 1") - no internal borders
 * - Row 2: System address as single column ("Adres systemu: [cleaned address]") - no internal borders
 * - Row 3: Report email and Contact person as single column ("E-mail raportu: [email]  Osoba kontaktowa: [name]") - no internal borders
 * - Row 4: Last review date as single column ("Data ostatniego przeglądu: [date]") - no internal borders
 * - Row 5: Next review date as single column ("Data następnego przeglądu: [date]") - no internal borders
 * - Added lastReviewDate, reportEmail, and contactPerson fields to SystemInspectionData
 * - Address cleaning: removes newlines, carriage returns, extra whitespace to fit in one line
 * - Added addressLabel, lastReviewDate, reportEmailLabel, and contactPersonLabel translation keys to all locale files (pl/en/it)
 * - Header row and data rows below maintain 3-column structure with borders
 * 
 * Modified: 2025-11-14 23:30:00
 * - Fixed procedures table layout: proper row height calculation based on text content (allowing wrapping)
 * - Fixed text positioning with proper padding (8px) and vertical alignment
 * - Simplified column width calculation (fixed section column at 150px, specification column uses remaining width)
 * - Fixed border drawing to properly align with row heights
 * - Added rounded corners to photo borders (PHOTO_BORDER_RADIUS = 3px)
 * 
 * Modified: 2025-11-17 14:30 CET - System Validation for Monitoring
 * - Added validateSystemsData() function to detect when systemsData is incomplete
 * - Compares unique systemIds in systemsData vs inspectionPositions to identify missing systems
 * - Added detailed logging to show system counts and missing systemIds for debugging
 * - Note: Root cause fixed in Flutter app (PdfDataService.dart) - now uses systemRef (DocumentReference)
 *   instead of string matching to ensure all systems are properly extracted. Validation is kept for
 *   monitoring purposes only to detect any data inconsistencies.
 * 
 * Modified: 2025-11-17 - Fixed Address Overflow on Cover Page
 * Reason: Client address was overflowing onto next line and overlapping with "Osoba kontaktowa:" field
 * What: Added width constraints and proper text wrapping calculation for address, contact person, and email fields
 * 
 * Modified: 2025-11-17 - Fixed Inspection Positions Matching
 * Reason: Inspection positions were not appearing in PDF tables because systemId formats differ between
 *   systemsData (from systems_number) and inspectionPositions (from insp_position_system_number)
 *   Example: systemsData has "101 17812, 102 17813-PRZYKONA" but inspectionPositions has "PRZYKONA - 101 17812, 102 17813"
 * What: Changed matching logic to use systemRef (DocumentReference path) instead of systemId for reliable matching
 *   - Match by systemRef first (preferred method), fallback to systemId for backward compatibility
 *   - Added detailed logging for debugging when matching fails or succeeds
 *   - All inspection positions now correctly appear in their respective system tables
 * 
 * Modified: 2025-11-20 12:00 CET - Removed Default Procedures Fallback
 * Reason: Mobile app now aggregates template procedures into proceduresFromTemplates field
 *   Backend should never inject default procedures - must rely solely on mobile-provided data
 * What: Removed getDefaultProcedures() usage and fallback logic
 *   - Procedures table now uses only proceduresFromTemplates (empty array if none available)
 *   - Empty table will be rendered if no template procedures are present
 *   - Ensures PDFs always match what mobile app prepared in ordersPdfData document
 * Modified: 2025-11-20 15:00 CET - Performance optimization: removed verbose logging
 *   - Removed all [Procedures Page] debug logs (keep only warnings for critical issues)
 *   - Removed system validation/matching verbose logs (keep only warnings)
 * 
 */

import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';
import axios from 'axios';
import { formatDate } from './utils/dateFormatter.js';
import { loadTranslations, getTranslation } from './utils/translations.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// A4 dimensions in points (72 DPI)
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;

// Orange color from Flutter: PdfColor.fromInt(0xf78e1e)
const ORANGE_COLOR = '#f78e1e';

// Table border settings
const TABLE_BORDER_COLOR = '#808080'; // Gray for outer border
const TABLE_INTERNAL_BORDER_COLOR = '#E0E0E0'; // Very light gray for internal borders
const TABLE_BORDER_WIDTH = 0.3; // Thinner thickness for internal borders
const TABLE_OUTER_BORDER_WIDTH = 1.5; // Thicker border for outer table border
const TABLE_HEADER_BORDER_WIDTH = 1.5; // Thicker border above header row
const TABLE_BORDER_RADIUS = 4; // Rounded corner radius for table border

// Photo border settings (very light)
const PHOTO_BORDER_COLOR = '#E0E0E0'; // Very light gray
const PHOTO_BORDER_WIDTH = 0.1; // Very thin
const PHOTO_BORDER_RADIUS = 3; // Slightly rounded corners for photo borders

// Acceptance status colors matching Flutter implementation
const ACCEPTANCE_COLORS = {
  conditional: '#f78e1e', // Orange
  rejected: '#FFCF2521',    // Red
  accepted: '#000000',       // Black
  unknown: '#808080'        // Grey
};

/**
 * Generates a PDF document from Firestore data
 * @param {Object} pdfData - PDF data from Firestore
 * @param {Object} images - Image buffers
 * @param {string} outputPath - Output file path
 * @param {string} language - Language code (pl, en, it)
 */
export async function generatePdf(pdfData, images, outputPath, language = 'pl') {
  return new Promise(async (resolve, reject) => {
    try {
      // Load translations for the specified language
      const translations = loadTranslations(language);

      const doc = new PDFDocument({
        size: [A4_WIDTH, A4_HEIGHT],
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
      });

      // Load OpenSans fonts only
      const fontPath = path.join(__dirname, '../assets/fonts');
      const openSansRegular = path.join(fontPath, 'OpenSans-Regular.ttf');
      const openSansSemiBold = path.join(fontPath, 'OpenSans-SemiBold.ttf');
      const openSansBold = path.join(fontPath, 'OpenSans-Bold.ttf');

      const hasOpenSansRegular = fs.existsSync(openSansRegular);
      const hasOpenSansSemiBold = fs.existsSync(openSansSemiBold);
      const hasOpenSansBold = fs.existsSync(openSansBold);

      if (!hasOpenSansRegular || !hasOpenSansSemiBold) {
        console.warn('OpenSans fonts not found, using default fonts');
      } else {
        console.log('✓ OpenSans fonts loaded');
      }

      const outputDir = path.dirname(outputPath);
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }

      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      // Register OpenSans fonts with pdfkit for proper character support
      if (hasOpenSansRegular) {
        try {
          doc.registerFont('OpenSans', openSansRegular);
          console.log('✓ OpenSans Regular font registered');
        } catch (error) {
          console.warn('Failed to register OpenSans font:', error.message);
        }
      }
      if (hasOpenSansSemiBold) {
        try {
          doc.registerFont('OpenSansSemiBold', openSansSemiBold);
          console.log('✓ OpenSans SemiBold font registered');
        } catch (error) {
          console.warn('Failed to register OpenSansSemiBold font:', error.message);
        }
      }
      if (hasOpenSansBold) {
        try {
          doc.registerFont('OpenSansBold', openSansBold);
          console.log('✓ OpenSans Bold font registered');
        } catch (error) {
          console.warn('Failed to register OpenSansBold font:', error.message);
        }
      }

      // Use registered font names if available, otherwise fall back to default fonts
      const fontConfig = {
        regular: hasOpenSansRegular ? 'OpenSans' : 'Helvetica',
        semiBold: hasOpenSansSemiBold ? 'OpenSansSemiBold' : 'Helvetica-Bold',
        bold: hasOpenSansBold ? 'OpenSansBold' : 'Helvetica-Bold',
        family: 'openSans'
      };

      // Generate all 4 pages with translations
      await generateCoverPage(doc, pdfData, images, fontConfig, translations, language);
      generateProceduresPage(doc, pdfData, images, fontConfig, translations);
      await generateSystemsPage(doc, pdfData, images, fontConfig, translations);
      await generateSignaturesPage(doc, pdfData, images, fontConfig, translations);

      doc.end();

      stream.on('finish', () => {
        console.log(`PDF generated successfully: ${outputPath}`);
        resolve(outputPath);
      });

      stream.on('error', (error) => {
        reject(error);
      });
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Get acceptance label text based on status type (matching Flutter _getAcceptanceLabelText)
 */
function getAcceptanceLabelText(statusType, translations) {
  switch (statusType) {
    case 'Warunkowy':
    case 'Conditional':
      return getTranslation('systems.acceptance.conditional', translations);
    case 'Niedopuszczony':
    case 'Rejected':
      return getTranslation('systems.acceptance.rejected', translations);
    case 'Dopuszczony':
    case 'Accepted':
      return getTranslation('systems.acceptance.accepted', translations);
    default:
      return getTranslation('systems.acceptance.unknown', translations);
  }
}

/**
 * Get acceptance label color based on status type (matching Flutter _getAcceptanceLabelColor)
 */
function getAcceptanceLabelColor(statusType) {
  switch (statusType) {
    case 'Warunkowy':
    case 'Conditional':
      return ACCEPTANCE_COLORS.conditional;
    case 'Niedopuszczony':
    case 'Rejected':
      return ACCEPTANCE_COLORS.rejected;
    case 'Dopuszczony':
    case 'Accepted':
      return ACCEPTANCE_COLORS.accepted;
    default:
      return ACCEPTANCE_COLORS.unknown;
  }
}

/**
 * Page 1: Cover page
 */
async function generateCoverPage(doc, pdfData, images, fonts, translations, language = 'pl') {
  let y = 20;

  // Logo
  if (images.logo) {
    try {
      // Preserve aspect ratio: set width only
      doc.image(images.logo, 20, y, { width: 120 });
    } catch {}
  }
  y += 60 + 30; // Logo height + spacer

  // Title (centered)
  // Priority: translation based on orderServiceType (respects language) > customTexts.header (only if Polish) > defaultTitle fallback
  let title;
  const customHeader = pdfData.pdfConfig?.customTexts?.header;
  const orderServiceType = pdfData.orderData?.orderServiceType;
  
  // Always use translations for non-Polish languages, or if orderServiceType is available
  // Only use customTexts.header for Polish language when no orderServiceType is available
  if (orderServiceType) {
    // Map orderServiceType to translation key
    const translationKeyMap = {
      'SERVICE': 'cover.title.service',
      'ACCEPTANCE': 'cover.title.acceptance',
      'REPAIR': 'cover.title.repair',
      'WARRANTY': 'cover.title.warranty'
    };
    
    const translationKey = translationKeyMap[orderServiceType];
    if (translationKey) {
      title = getTranslation(translationKey, translations);
    } else {
      // Unknown service type, use default
      title = getTranslation('cover.defaultTitle', translations);
    }
  } else if (customHeader && language === 'pl') {
    // Only use custom header for Polish (since it contains Polish text)
    // This maintains backward compatibility for Polish documents without orderServiceType
    title = customHeader;
  } else {
    // Fallback to default title
    title = getTranslation('cover.defaultTitle', translations);
  }
  
  doc.font(fonts.semiBold).fontSize(18).fillColor('black');
  const titleWidth = doc.widthOfString(title, { font: fonts.semiBold, fontSize: 18 });
  doc.text(title, (A4_WIDTH - titleWidth) / 2, y);
  y += 18 + 60; // Text height + spacer

  // Client name (larger font - 14px)
  const clientName = pdfData.clientData?.clientName || 'N/A';
  doc.font(fonts.regular).fontSize(14).fillColor('black');
  doc.text(getTranslation('cover.clientName', translations), 30, y, { continued: true });
  doc.text(clientName);
  y += 14 + 8; // Text height + spacer

  // Order ID (smaller font - 10px)
  const orderId = pdfData.orderData?.orderId || 'N/A';
  doc.font(fonts.regular).fontSize(10).fillColor('black');
  doc.text(getTranslation('cover.reportNumber', translations), 30, y, { continued: true });
  doc.text(orderId);
  y += 12 + 4; // Text height + spacer

  // Client address (smaller font - 10px)
  // Modified: 2025-11-17 - Fixed address overflow by adding width constraints and proper height calculation
  // Modified: 2025-11-19 14:00 CET - Fixed text duplication by combining label and value into single text call
  const clientAddress = pdfData.clientData?.clientAddress || '';
  if (clientAddress) {
    doc.font(fonts.regular).fontSize(10).fillColor('black');
    const leftMargin = 30;
    const rightMargin = 30;
    
    // Combine label and value into single string to prevent duplication
    const labelText = getTranslation('cover.clientAddress', translations);
    const fullText = labelText + ' ' + clientAddress;
    const availableWidth = A4_WIDTH - leftMargin - rightMargin;
    
    // Calculate actual height of wrapped text (label + value)
    const addressHeight = doc.heightOfString(fullText, { width: availableWidth }) || 10;
    
    // Render combined text with width constraint (enables wrapping)
    doc.text(fullText, leftMargin, y, { width: availableWidth });
    
    // Adjust Y based on actual wrapped height instead of fixed 12px
    y += addressHeight + 4; // Add spacing
  }

  // Contact person full name (smaller font - 10px)
  // Modified: 2025-11-17 - Added width constraints to prevent overflow (consistency fix)
  // Modified: 2025-11-19 14:00 CET - Fixed text duplication by combining label and value into single text call
  const contactPersonFullName = pdfData.clientData?.contactPersonFullName || '';
  if (contactPersonFullName) {
    doc.font(fonts.regular).fontSize(10).fillColor('black');
    const leftMargin = 30;
    const rightMargin = 30;
    
    // Combine label and value into single string to prevent duplication
    const labelText = getTranslation('cover.contactPerson', translations);
    const fullText = labelText + ' ' + contactPersonFullName;
    const availableWidth = A4_WIDTH - leftMargin - rightMargin;
    
    // Calculate actual height of wrapped text (label + value)
    const textHeight = doc.heightOfString(fullText, { width: availableWidth }) || 10;
    
    // Render combined text with width constraint (enables wrapping)
    doc.text(fullText, leftMargin, y, { width: availableWidth });
    
    // Adjust Y based on actual wrapped height
    y += textHeight + 4; // Add spacing
  }

  // Contact person email (smaller font - 10px)
  // Modified: 2025-11-17 - Added width constraints to prevent overflow (consistency fix)
  // Modified: 2025-11-19 14:00 CET - Fixed text duplication by combining label and value into single text call
  const contactPersonEmail = pdfData.clientData?.clientEmail || '';
  if (contactPersonEmail) {
    doc.font(fonts.regular).fontSize(10).fillColor('black');
    const leftMargin = 30;
    const rightMargin = 30;
    
    // Combine label and value into single string to prevent duplication
    const labelText = getTranslation('cover.contactEmail', translations);
    const fullText = labelText + ' ' + contactPersonEmail;
    const availableWidth = A4_WIDTH - leftMargin - rightMargin;
    
    // Calculate actual height of wrapped text (label + value)
    const textHeight = doc.heightOfString(fullText, { width: availableWidth }) || 10;
    
    // Render combined text with width constraint (enables wrapping)
    doc.text(fullText, leftMargin, y, { width: availableWidth });
    
    // Adjust Y based on actual wrapped height
    y += textHeight + 4; // Add spacing
  }

  // Date (smaller font - 10px)
  const actualEndDate = pdfData.orderData?.actualEndDate 
  ? formatDate(pdfData.orderData.actualEndDate)
  : 'N/A';
    doc.font(fonts.regular).fontSize(10).fillColor('black');
    doc.text(getTranslation('cover.workDate', translations), 30, y, { continued: true });
    doc.text(actualEndDate);
    y += 12 + 4; // Text height + spacer  

  y += 50; // Additional spacer before background image

  // Background image
  const footerY = A4_HEIGHT - 100;
  const spacerAfterBackground = 90;
  const availableHeight = footerY - y - spacerAfterBackground;
  
  if (images.background) {
    try {
      // Optimized: Use limitInputPixels to speed up metadata extraction for large images
      const metadata = await sharp(images.background, { limitInputPixels: false }).metadata();
      const imgWidth = metadata.width || A4_WIDTH;
      const imgHeight = metadata.height || 400;
      const scale = A4_WIDTH / imgWidth;
      const scaledHeight = imgHeight * scale;
      const finalHeight = Math.min(scaledHeight, availableHeight);
      const finalWidth = (finalHeight / imgHeight) * imgWidth;
      const xOffset = (A4_WIDTH - finalWidth) / 2;
      
      doc.image(images.background, xOffset, y, {
        width: finalWidth,
        height: finalHeight,
      });
    } catch (error) {
      console.warn('Failed to add background image:', error.message);
    }
  }

  // Footer
  const footerHeight = 100;
  const totalFlex = 1 + 20 + 1;
  const leftBarWidth = (A4_WIDTH / totalFlex) * 1;
  const contentWidth = (A4_WIDTH / totalFlex) * 20;
  const rightBarWidth = (A4_WIDTH / totalFlex) * 1;

  // Left orange bar
  doc.rect(0, footerY, leftBarWidth, footerHeight)
     .fillColor(ORANGE_COLOR)
     .fill();

  // Content
  const rightMargin = 10;
  const textWidth = contentWidth - rightMargin;
  const textStartX = leftBarWidth;
  let textY = footerY + 10;

  const customTexts = pdfData.pdfConfig?.customTexts || {};
  const companyName = 'Firefly AB';
  const contactInfo = customTexts.contactInfo || 'Phone +46(0)844 925 00, Fax +46(0)844 925 01';
  const address = customTexts.footer || 'Heliosgatan 3, SE-120 30 Stockholm, Sweden';
  const website = customTexts.website || 'www.firefly.se';

  doc.font(fonts.semiBold).fontSize(8).fillColor('black');
  doc.text(companyName, textStartX, textY, { width: textWidth, align: 'right' });
  textY += 10;

  doc.font(fonts.regular).fontSize(8).fillColor('black');
  doc.text(contactInfo, textStartX, textY, { width: textWidth, align: 'right' });
  textY += 10;

  doc.text(address, textStartX, textY, { width: textWidth, align: 'right' });
  textY += 10;

  doc.font(fonts.regular).fontSize(10).fillColor('blue');
  doc.text(website, textStartX, textY, { width: textWidth, align: 'right', underline: true });

  // Right orange bar
  doc.rect(leftBarWidth + contentWidth, footerY, rightBarWidth, footerHeight)
     .fillColor(ORANGE_COLOR)
     .fill();
}

/**
 * Page 2: Procedures table
 * 
 * Modified: 2025-11-19 10:30 CET - Updated to use templates from inspection positions
 * - Uses proceduresFromTemplates if available (from templates collection via inspection positions)
 * - Falls back to default procedures from translations if no template data
 * - Templates are deduplicated (same template ref = same entry) and sorted by section
 */
function generateProceduresPage(doc, pdfData, images, fonts, translations) {
  doc.addPage({ size: [A4_WIDTH, A4_HEIGHT], margins: { top: 0, bottom: 20, left: 0, right: 0 } });

  let y = 20;

  // Logo
  if (images.logo) {
    try {
      doc.image(images.logo, 20, y, { width: 120 });
    } catch {}
  }
  y += 60 + 10; // Logo + spacer

  // Title
  doc.font(fonts.semiBold).fontSize(16).fillColor('black');
  const title = getTranslation('procedures.title', translations);
  const titleWidth = doc.widthOfString(title, { font: fonts.semiBold, fontSize: 16 });
  doc.text(title, (A4_WIDTH - titleWidth) / 2, y);
  y += 16 + 10; // Text height + spacer

  // Table setup
  const left = 30;
  const right = 30;
  const tableLeft = left;
  const availableWidth = A4_WIDTH - left - right;
  
  // Column widths (proportional) - section column narrower to give more space to specification
  const col1Width = 120; // Section column (narrow to maximize space for specification text)
  const col2Width = availableWidth - col1Width; // Specification column (remaining width - wider for longer text)
  
  const cellPadding = 8; // Padding inside cells
  const defaultRowHeight = 20; // Minimum row height
  
  // Use only template procedures (mobile-side aggregation)
  // Modified: 2025-11-20 12:00 CET - Removed default procedures fallback; use only template procedures
  let proceduresFromTemplates = pdfData.proceduresFromTemplates;
  
  // Convert objects to arrays if needed (silent conversion)
  if (Array.isArray(proceduresFromTemplates) && proceduresFromTemplates.length > 0) {
    const firstItem = proceduresFromTemplates[0];
    if (typeof firstItem === 'object' && !Array.isArray(firstItem)) {
      // Convert objects to arrays if needed
      proceduresFromTemplates = proceduresFromTemplates.map(p => {
        if (p && typeof p === 'object' && !Array.isArray(p)) {
          return [p.section || '', p.specification || ''];
        }
        return p;
      });
    }
  }
  
  // Defensive check: Ensure proceduresFromTemplates is always an array
  if (!Array.isArray(proceduresFromTemplates)) {
    console.warn(`[Procedures Page] ⚠ proceduresFromTemplates is not an array (type: ${typeof proceduresFromTemplates}), using empty array`);
    proceduresFromTemplates = [];
  }
  
  // Use only template procedures (mobile-side aggregation).
  // If none are present, we render an empty table.
  let procedures = Array.isArray(proceduresFromTemplates)
    ? proceduresFromTemplates
    : [];
  
  // Set font for measurements
  doc.font(fonts.regular).fontSize(10);
  
  const sectionHeader = getTranslation('procedures.section', translations);
  const specHeader = getTranslation('procedures.specification', translations);
  
  // Store table start position for rounded border
  const tableStartY = y;
  const totalTableWidth = col1Width + col2Width;
  
  // Header row with light grey background and bold text
  const headerRowHeight = 24;
  const headerBgColor = '#F5F5F5'; // Light grey background
  
  // Fill header row with light grey background
  doc.rect(tableLeft, y, col1Width + col2Width, headerRowHeight)
     .fillColor(headerBgColor)
     .fill();
  
  // Draw header row borders
  doc.strokeColor(TABLE_INTERNAL_BORDER_COLOR).lineWidth(TABLE_BORDER_WIDTH);
  doc.rect(tableLeft, y, col1Width, headerRowHeight).stroke();
  doc.rect(tableLeft + col1Width, y, col2Width, headerRowHeight).stroke();
  
  // Draw bold header text
  doc.font(fonts.semiBold).fontSize(12).fillColor('black');
  doc.text(sectionHeader, tableLeft + cellPadding, y + (headerRowHeight - 12) / 2, { 
    width: col1Width - cellPadding * 2, 
    align: 'left' 
  });
  doc.text(specHeader, tableLeft + col1Width + cellPadding, y + (headerRowHeight - 12) / 2, { 
    width: col2Width - cellPadding * 2, 
    align: 'left' 
  });
  y += headerRowHeight;

  // Procedure rows - calculate dynamic row heights
  procedures.forEach((procedure) => {
    const section = procedure[0] || '';
    const spec = procedure[1] || '';
    
    // Set font for measurements
    doc.font(fonts.regular).fontSize(10);
    
    // Calculate actual text height for both columns (allowing wrapping)
    const sectionTextWidth = col1Width - cellPadding * 2;
    const specTextWidth = col2Width - cellPadding * 2;
    
    const sectionHeight = doc.heightOfString(section, { width: sectionTextWidth }) || 10;
    const specHeight = doc.heightOfString(spec, { width: specTextWidth }) || 10;
    
    // Use maximum height of both columns, plus padding
    const contentHeight = Math.max(sectionHeight, specHeight);
    const currentRowHeight = Math.max(defaultRowHeight, contentHeight + cellPadding * 2);

    // Draw cell borders
    doc.strokeColor(TABLE_INTERNAL_BORDER_COLOR).lineWidth(TABLE_BORDER_WIDTH);
    doc.rect(tableLeft, y, col1Width, currentRowHeight).stroke();
    doc.rect(tableLeft + col1Width, y, col2Width, currentRowHeight).stroke();

    // Position text with proper padding
    const textY = y + cellPadding;
    doc.font(fonts.regular).fontSize(10).fillColor('black');
    
    // Draw text in each column
    doc.text(section, tableLeft + cellPadding, textY, { 
      width: sectionTextWidth
    });
    doc.text(spec, tableLeft + col1Width + cellPadding, textY, { 
      width: specTextWidth
    });

    y += currentRowHeight;
  });
  
  // Draw outer table border (thicker, rounded) around the entire table
  const tableEndY = y;
  const tableTotalHeight = tableEndY - tableStartY;
  const radius = TABLE_BORDER_RADIUS;
  
  doc.strokeColor(TABLE_BORDER_COLOR).lineWidth(TABLE_OUTER_BORDER_WIDTH);
  
  // Draw rounded rectangle for outer border - using proper rounded rect method
  const drawRoundedRect = (x, y, width, height, r) => {
    doc.moveTo(x + r, y)
       .lineTo(x + width - r, y)
       .quadraticCurveTo(x + width, y, x + width, y + r)
       .lineTo(x + width, y + height - r)
       .quadraticCurveTo(x + width, y + height, x + width - r, y + height)
       .lineTo(x + r, y + height)
       .quadraticCurveTo(x, y + height, x, y + height - r)
       .lineTo(x, y + r)
       .quadraticCurveTo(x, y, x + r, y)
       .closePath();
  };
  
  drawRoundedRect(tableLeft, tableStartY, totalTableWidth, tableTotalHeight, radius);
  doc.stroke();

  // Legend placement - original version
  // Modified: 2025-11-19 13:05 CET - Reverted to original legend sizing
  // Modified: 2025-11-19 13:10 CET - Reduced font size slightly
  const legendIconSize = 25;
  const legendFontSize = 7;
  const legendTextOffsetX = 33; // Icon width (25) + spacing (8)
  const legendTextOffsetY = 6;
  const legendRows = 2;
  const legendCols = 2;
  const legendDividerTopSpacing = 8;
  const legendDividerBottomSpacing = 8;
  const legendDividerHeight = 2;
  const legendBottomMargin = 18;
  const legendTextWidth = 180;
  const legendItemWidth = legendIconSize + legendTextOffsetX + legendTextWidth;
  const legendColumnGap = 30;
  const legendTotalGridWidth = (legendItemWidth * legendCols) + legendColumnGap;
  const legendGridStartX = (A4_WIDTH - legendTotalGridWidth) / 2; // Center the grid
  const legendRowHeight = legendIconSize + 10;
  const legendVerticalGap = 12;
  const legendTotalHeight = (legendRows * legendRowHeight) + ((legendRows - 1) * legendVerticalGap);
  
  // Position legend at bottom of page 2
  const legendStartY = A4_HEIGHT - legendBottomMargin - legendTotalHeight;

  // Orange divider directly above the legend
  const dividerY = legendStartY - legendDividerBottomSpacing;
  doc.rect(20, dividerY, A4_WIDTH - 40, legendDividerHeight)
     .fillColor(ORANGE_COLOR)
     .fill();

  // Calculate X positions for centered columns
  const legendCol1X = legendGridStartX;
  const legendCol2X = legendGridStartX + legendItemWidth + legendColumnGap;
  
  // Row 1: Green and Yellow
  let legendY = legendStartY;
  
  if (images.thumbGreen) {
    try {
      doc.image(images.thumbGreen, legendCol1X, legendY, { width: legendIconSize, height: legendIconSize });
    } catch {}
  }
  doc.font(fonts.regular).fontSize(legendFontSize).fillColor('black');
  doc.text(getTranslation('legend.green', translations), legendCol1X + legendTextOffsetX, legendY + legendTextOffsetY, { width: legendItemWidth - legendTextOffsetX });

  if (images.thumbYellow) {
    try {
      doc.image(images.thumbYellow, legendCol2X, legendY, { width: legendIconSize, height: legendIconSize });
    } catch {}
  }
  doc.text(getTranslation('legend.yellow', translations), 
           legendCol2X + legendTextOffsetX, legendY + legendTextOffsetY, { width: legendItemWidth - legendTextOffsetX });
  
  // Row 2: Red and Blue
  legendY += legendRowHeight + legendVerticalGap;

  if (images.thumbRed) {
    try {
      doc.image(images.thumbRed, legendCol1X, legendY, { width: legendIconSize, height: legendIconSize });
    } catch {}
  }
  doc.text(getTranslation('legend.red', translations), 
           legendCol1X + legendTextOffsetX, legendY + legendTextOffsetY, { width: legendItemWidth - legendTextOffsetX });

  if (images.thumbBlue) {
    try {
      doc.image(images.thumbBlue, legendCol2X, legendY, { width: legendIconSize, height: legendIconSize });
    } catch {}
  }
  doc.text(getTranslation('legend.blue', translations), 
           legendCol2X + legendTextOffsetX, legendY + legendTextOffsetY, { width: legendItemWidth - legendTextOffsetX });
}

/**
 * Validates systemsData completeness by comparing with inspectionPositions
 * 
 * Modified: 2025-11-17 14:30 CET - Added system validation and fallback mechanism
 * - Detects when systemsData is incomplete (fewer systems than unique systemIds in inspectionPositions)
 * - Logs warnings when mismatches are detected
 * - Returns validation result with missing systemIds
 * 
 * @param {Array} systemsData - Array of system data from Firestore
 * @param {Array} inspectionPositions - Array of inspection positions from Firestore
 * @returns {Object} Validation result with isValid flag, missingSystemIds array, and stats
 */
function validateSystemsData(systemsData, inspectionPositions) {
  const systems = Array.isArray(systemsData) ? systemsData : [];
  const positions = Array.isArray(inspectionPositions) ? inspectionPositions : [];
  
  // Extract unique systemIds from systemsData
  const systemsDataSystemIds = new Set(
    systems
      .map(s => s.systemId)
      .filter(id => id && id !== 'N/A')
  );
  
  // Extract unique systemIds from inspectionPositions
  const positionsSystemIds = new Set(
    positions
      .map(pos => pos.systemId)
      .filter(id => id && id !== 'N/A')
  );
  
  // Find missing systemIds (in positions but not in systemsData)
  const missingSystemIds = Array.from(positionsSystemIds).filter(
    id => !systemsDataSystemIds.has(id)
  );
  
  const isValid = missingSystemIds.length === 0;
  
  return {
    isValid,
    missingSystemIds,
    systemsDataCount: systemsDataSystemIds.size,
    positionsSystemIdsCount: positionsSystemIds.size,
    systemsDataSystemIds: Array.from(systemsDataSystemIds),
    positionsSystemIds: Array.from(positionsSystemIds)
  };
}

/**
 * Page 3: Systems overview
 * 
 * Modified: 2025-11-17 14:30 CET - Added system validation for monitoring
 * - Validates systemsData completeness against inspectionPositions
 * - Logs detailed information about system counts and missing systems for debugging
 * - Note: Root cause fixed in Flutter app (PdfDataService.dart) - validation is for monitoring only
 */
async function generateSystemsPage(doc, pdfData, images, fonts, translations) {
  doc.addPage({ size: [A4_WIDTH, A4_HEIGHT], margins: { top: 0, bottom: 20, left: 0, right: 0 } });

  let y = 20;

  // Logo
  if (images.logo) {
    try {
      // Preserve aspect ratio: set width only
      doc.image(images.logo, 20, y, { width: 120 });
    } catch {}
  }
  y += 60 + 20;

  // Title
  doc.font(fonts.semiBold).fontSize(16).fillColor('black');
  const title = getTranslation('systems.title', translations);
  const titleWidth = doc.widthOfString(title, { font: fonts.semiBold, fontSize: 16 });
  doc.text(title, (A4_WIDTH - titleWidth) / 2, y);
  y += 16 + 20;

  // Work description removed - moved to signatures page

  // Systems - with validation for monitoring
  const systems = Array.isArray(pdfData.systemsData) ? pdfData.systemsData : [];
  const positions = Array.isArray(pdfData.inspectionPositions) ? pdfData.inspectionPositions : [];
  
  // Validate systemsData completeness (for monitoring/debugging only)
  const validation = validateSystemsData(systems, positions);
  
  // Log only warnings for missing systems
  if (!validation.isValid) {
    console.warn(`[System Validation] ⚠️  Missing ${validation.missingSystemIds.length} system(s) in systemsData: [${validation.missingSystemIds.join(', ')}]`);
  }

  // Create a map of systems by systemRef for efficient lookup
  // Modified: 2025-11-17 - Match by systemRef instead of systemId for reliable matching
  const systemsByRef = new Map();
  const systemsById = new Map();
  systems.forEach(system => {
    // systemRef is stored as path string in Firestore (e.g., "clients/xxx/systems/yyy")
    const systemRefPath = system.systemRef || null;
    const systemId = system.systemId || 'N/A';
    
    if (systemRefPath) {
      systemsByRef.set(systemRefPath, system);
    }
    if (systemId !== 'N/A') {
      systemsById.set(systemId, system);
    }
  });

  for (const system of systems) {
    // Check page break
    if (y > A4_HEIGHT - 300) {
      doc.addPage({ size: [A4_WIDTH, A4_HEIGHT], margins: { top: 0, bottom: 20, left: 0, right: 0 } });
      y = 60;
    }

    // Get system info
    const systemId = system.systemId || 'N/A';
    const systemType = system.systemType || 'N/A';
    const systemRef = system.systemRef || null;
    
    // Normalize systemRef to path string for comparison
    // Modified: 2025-11-19 20:30 CET - Fix systemRef comparison
    // Reason: DocumentReference objects need to be compared by path, not as objects
    // What: Normalize both systemRef and pos.systemRef to path strings before comparing
    const systemRefPath = systemRef 
      ? (typeof systemRef === 'string' ? systemRef : (systemRef.path || systemRef))
      : null;
    
    // Helper function to normalize systemRef to path string
    const getSystemRefPath = (ref) => {
      if (!ref) return null;
      if (typeof ref === 'string') return ref;
      return ref.path || ref;
    };
    
    // Filter positions for this system - match by systemRef (preferred) or systemId (fallback)
    // Modified: 2025-11-17 - Fixed inspection positions matching
    // Modified: 2025-11-19 20:30 CET - Fixed systemRef comparison to use path strings
    // Reason: systemId formats differ between systemsData and inspectionPositions, causing empty tables
    // What: Use systemRef (DocumentReference path) for reliable matching, fallback to systemId for backward compatibility
    const systemPositions = positions.filter(pos => {
      // Try matching by systemRef first (most reliable)
      if (systemRefPath && pos.systemRef) {
        const posSystemRefPath = getSystemRefPath(pos.systemRef);
        return posSystemRefPath === systemRefPath;
      }
      // Fallback to systemId matching (for backward compatibility)
      return pos.systemId === systemId;
    });
    
    // Log only warnings for missing positions
    if (systemPositions.length === 0) {
      console.warn(`[System Matching] ⚠️  No positions found for system: ${systemId} (systemRef: ${systemRefPath || 'N/A'})`);
    }

    // Table
    const tableLeft = 30;
    const col1Width = (A4_WIDTH - tableLeft * 2) * 2 / 8;
    const col2Width = (A4_WIDTH - tableLeft * 2) * 1 / 8;
    const col3Width = (A4_WIDTH - tableLeft * 2) * 5 / 8;
    const tableRowHeight = 24;
    const totalTableWidth = col1Width + col2Width + col3Width;
    
    // System title and address will be part of the table
    // Get the translation template to split it into two parts
    const systemTitleTemplate = getTranslation('systems.systemNumber', translations, {
      name: '{name}',
      number: '{number}'
    });
    
    // Split the title: Column 1 = "System {name} nr", Column 2 = "{number}"
    // Pattern: "System {name} nr: {number}" -> ["System {name} nr:", "{number}"]
    // Works for: "System {name} nr:", "System {name} no:", "Sistema {name} n:"
    let systemTitleCol1 = systemTitleTemplate;
    let systemTitleCol2 = systemId;
    
    // Find where the number label starts (nr:, no:, n:) and extract just the label part
    const numberLabelMatch = systemTitleTemplate.match(/(nr:|no:|n:)\s*\{number\}/i);
    if (numberLabelMatch) {
      const splitIndex = systemTitleTemplate.indexOf(numberLabelMatch[0]);
      // Column 1: Everything up to and including the label without colon (e.g., "System {name} nr")
      // Extract the label text (nr, no, or n) without the colon
      const labelText = numberLabelMatch[1].replace(':', ''); // Remove colon from "nr:", "no:", or "n:"
      systemTitleCol1 = systemTitleTemplate.substring(0, splitIndex).trim() + ' ' + labelText;
      // Column 2: Just the number
      systemTitleCol2 = systemId;
    } else {
      // Fallback: try to split by {number}
      const numberIndex = systemTitleTemplate.indexOf('{number}');
      if (numberIndex > 0) {
        systemTitleCol1 = systemTitleTemplate.substring(0, numberIndex).trim();
        systemTitleCol2 = systemId;
      }
    }
    
    // Replace {name} in first column
    systemTitleCol1 = systemTitleCol1.replace('{name}', systemType);
    
    const systemAddress = system.systemAddress || pdfData.clientData?.clientAddress || '';
    
    // Row 1: System title - single column with "System Eximio nr" and "1" in same row
    const titleRowPadding = 4;
    const titleRowHeight = Math.max(tableRowHeight, 11 + titleRowPadding * 2);
    
    // Store the starting Y position for the outer border
    const tableStartY = y;
    
    // Combine title and number into single text
    const fullTitle = systemTitleCol1 + ' ' + systemTitleCol2;
    
    // Fill title row with light grey background (matching procedures table header)
    const headerBgColor = '#F5F5F5'; // Light grey background
    doc.rect(tableLeft, y, totalTableWidth, titleRowHeight)
       .fillColor(headerBgColor)
       .fill();
    
    // Draw border for title row (single column, no internal borders)
    doc.strokeColor(TABLE_INTERNAL_BORDER_COLOR).lineWidth(TABLE_BORDER_WIDTH);
    doc.rect(tableLeft, y, totalTableWidth, titleRowHeight).stroke();
    
    // Position title text (left-aligned, single column) - set font and color after background fill
    doc.font(fonts.regular).fontSize(11).fillColor('black');
    doc.text(fullTitle, tableLeft + titleRowPadding, y + titleRowPadding, { width: totalTableWidth - titleRowPadding * 2 });
    
    y += titleRowHeight;
    
    // Row 2: System address - single column with "Adres systemu:" and address
    if (systemAddress) {
      const addressRowPadding = 4;
      doc.font(fonts.regular).fontSize(10).fillColor('black');
      const addressRowHeight = Math.max(tableRowHeight, 10 + addressRowPadding * 2);
      
      // Clean up address: remove newlines, carriage returns, and extra whitespace
      let cleanedAddress = systemAddress
        .replace(/\r\n/g, ' ')  // Replace Windows line breaks
        .replace(/\n/g, ' ')     // Replace Unix line breaks
        .replace(/\r/g, ' ')     // Replace old Mac line breaks
        .replace(/\s+/g, ' ')    // Replace multiple spaces with single space
        .trim();                  // Remove leading/trailing whitespace
      
      // Get address label translation
      const addressLabel = getTranslation('systems.addressLabel', translations) || 'Adres systemu:';
      
      // Combine label and address into single text
      const fullAddress = addressLabel + ' ' + cleanedAddress;
      
      // Address row - no border (transparent)
      
      // Position address text (left-aligned, single column, truncate if needed)
      const maxAddressWidth = totalTableWidth - addressRowPadding * 2;
      let displayAddress = fullAddress;
      const addressTextWidth = doc.widthOfString(fullAddress);
      if (addressTextWidth > maxAddressWidth) {
        // Truncate with ellipsis if too long
        while (doc.widthOfString(displayAddress + '...') > maxAddressWidth && displayAddress.length > 0) {
          displayAddress = displayAddress.slice(0, -1);
        }
        displayAddress = displayAddress + '...';
      }
      
      doc.text(displayAddress, tableLeft + addressRowPadding, y + addressRowPadding, { width: maxAddressWidth });
      y += addressRowHeight;
    }

    // Row 3: Contact person - single column with "Osoba kontaktowa: [name]"
    const contactPerson = system.contactPerson || '';
    
    if (contactPerson) {
      const contactRowPadding = 4;
      doc.font(fonts.regular).fontSize(10).fillColor('black');
      const contactRowHeight = Math.max(tableRowHeight, 10 + contactRowPadding * 2);
      
      // Get contact person label translation
      const contactLabel = getTranslation('systems.contactPersonLabel', translations) || 'Osoba kontaktowa:';
      const contactText = contactLabel + ' ' + contactPerson;
      
      // Contact row - no border (transparent)
      
      // Position contact text (left-aligned, single column)
      doc.text(contactText, tableLeft + contactRowPadding, y + contactRowPadding, { 
        width: totalTableWidth - contactRowPadding * 2 
      });
      
      y += contactRowHeight;
    }

    // Row 4: Report email - single column with "E-mail raportu: [email]"
    const reportEmail = system.reportEmail || '';
    
    if (reportEmail) {
      const emailRowPadding = 4;
      doc.font(fonts.regular).fontSize(10).fillColor('black');
      const emailRowHeight = Math.max(tableRowHeight, 10 + emailRowPadding * 2);
      
      // Get email label translation
      const emailLabel = getTranslation('systems.reportEmailLabel', translations) || 'E-mail raportu:';
      const emailText = emailLabel + ' ' + reportEmail;
      
      // Email row - no border (transparent)
      
      // Position email text (left-aligned, single column)
      doc.text(emailText, tableLeft + emailRowPadding, y + emailRowPadding, { 
        width: totalTableWidth - emailRowPadding * 2 
      });
      
      y += emailRowHeight;
    }

    // Row 5: Last review date - single column with "Data ostatniego przeglądu: [date]"
    const lastReviewDate = system.lastReviewDate 
      ? formatDate(system.lastReviewDate)
      : null;
    
    if (lastReviewDate) {
      const lastDateRowPadding = 4;
      doc.font(fonts.regular).fontSize(10).fillColor('black');
      const lastDateRowHeight = Math.max(tableRowHeight, 10 + lastDateRowPadding * 2);
      
      // Get last review date label translation
      const lastReviewDateText = getTranslation('systems.lastReviewDate', translations, { date: lastReviewDate });
      
      // Last review date row - no border (transparent)
      
      // Position date text (left-aligned, single column)
      doc.text(lastReviewDateText, tableLeft + lastDateRowPadding, y + lastDateRowPadding, { width: totalTableWidth - lastDateRowPadding * 2 });
      y += lastDateRowHeight;
    }

    // Row 6: Next review date - single column with "Data następnego przeglądu: [date]"
    const nextReviewDate = system.nextReviewDate 
      ? formatDate(system.nextReviewDate)
      : null;
    
    if (nextReviewDate) {
      const dateRowPadding = 4;
      doc.font(fonts.regular).fontSize(10).fillColor('black');
      const dateRowHeight = Math.max(tableRowHeight, 10 + dateRowPadding * 2);
      
      // Get next review date label translation
      const nextReviewDateText = getTranslation('systems.nextReviewDate', translations, { date: nextReviewDate });
      
      // Next review date row - no border (transparent)
      
      // Position date text (left-aligned, single column)
      doc.text(nextReviewDateText, tableLeft + dateRowPadding, y + dateRowPadding, { width: totalTableWidth - dateRowPadding * 2 });
      y += dateRowHeight;
    }

    // Header row - calculate height dynamically to handle text wrapping (especially for Italian)
    const headerPadding = 8; // 8px padding on all sides
    doc.font(fonts.regular).fontSize(12);
    
    // Store the Y position before header for the thicker border around header row
    const headerStartY = y;
    
    // Calculate height for each header text (they can wrap in longer languages like Italian)
    const componentHeader = getTranslation('systems.tableHeaders.component', translations);
    const scoreHeader = getTranslation('systems.tableHeaders.score', translations);
    const nextReviewHeader = getTranslation('systems.tableHeaders.nextReview', translations);
    
    const componentHeaderHeight = doc.heightOfString(componentHeader || ' ', { width: col1Width - headerPadding * 2 }) || 12;
    const scoreHeaderHeight = doc.heightOfString(scoreHeader || ' ', { width: col2Width - headerPadding * 2 }) || 12;
    const nextReviewHeaderHeight = doc.heightOfString(nextReviewHeader || ' ', { width: col3Width - headerPadding * 2 }) || 12;
    
    // Use maximum height of all headers, plus padding (8px top + 8px bottom = 16px total)
    const headerContentHeight = Math.max(componentHeaderHeight, scoreHeaderHeight, nextReviewHeaderHeight);
    const headerRowHeight = Math.max(tableRowHeight, headerContentHeight + headerPadding * 2);
    
    // Draw thicker border around entire header row
    doc.strokeColor(TABLE_BORDER_COLOR).lineWidth(TABLE_HEADER_BORDER_WIDTH);
    // Top border
    doc.moveTo(tableLeft, headerStartY).lineTo(tableLeft + totalTableWidth, headerStartY).stroke();
    // Bottom border
    doc.moveTo(tableLeft, headerStartY + headerRowHeight).lineTo(tableLeft + totalTableWidth, headerStartY + headerRowHeight).stroke();
    // Left border
    doc.moveTo(tableLeft, headerStartY).lineTo(tableLeft, headerStartY + headerRowHeight).stroke();
    // Right border
    doc.moveTo(tableLeft + totalTableWidth, headerStartY).lineTo(tableLeft + totalTableWidth, headerStartY + headerRowHeight).stroke();
    
    // Draw header cell borders (internal borders remain thin)
    doc.strokeColor(TABLE_INTERNAL_BORDER_COLOR).lineWidth(TABLE_BORDER_WIDTH);
    doc.rect(tableLeft, y, col1Width, headerRowHeight).stroke();
    doc.rect(tableLeft + col1Width, y, col2Width, headerRowHeight).stroke();
    doc.rect(tableLeft + col1Width + col2Width, y, col3Width, headerRowHeight).stroke();
    
    // Position header text with proper padding (centered vertically)
    const headerTextY = y + headerPadding;
    doc.font(fonts.regular).fontSize(12).fillColor('black');
    doc.text(componentHeader, tableLeft + headerPadding, headerTextY, { width: col1Width - headerPadding * 2, align: 'center' });
    doc.text(scoreHeader, tableLeft + col1Width + headerPadding, headerTextY, { width: col2Width - headerPadding * 2, align: 'center' });
    doc.text(nextReviewHeader, tableLeft + col1Width + col2Width + headerPadding, headerTextY, { width: col3Width - headerPadding * 2, align: 'center' });
    y += headerRowHeight;

    // Rows
    systemPositions.forEach((position) => {
      const component = position.component || 'N/A';
      const score = position.finalScore || 0;
      const notes = position.finalNotes || '';
      
      // Get score image (matching Flutter _getScoreImage)
      let scoreImage = images.thumbGrey;
      if (score === 0) scoreImage = images.thumbGreen;
      else if (score === 1) scoreImage = images.thumbRed;
      else if (score === 2) scoreImage = images.thumbYellow;
      else if (score === 3) scoreImage = images.thumbBlue;

      // Calculate row height with proper padding
      // Set font first before measuring (required for accurate height calculation)
      doc.font(fonts.regular).fontSize(10);
      const cellPadding = 8; // 8px padding on all sides (matching Flutter EdgeInsets.only(left: 8, right: 8, top: 8, bottom: 8))
      
      // Calculate height for all text columns (component and notes can both wrap)
      const componentHeight = doc.heightOfString(component || ' ', { width: col1Width - cellPadding * 2 }) || 10;
      const notesHeight = doc.heightOfString(notes || ' ', { width: col3Width - cellPadding * 2 }) || 10;
      
      // Use maximum height of all content columns, plus padding (8px top + 8px bottom = 16px total)
      const contentHeight = Math.max(componentHeight, notesHeight);
      const currentRowHeight = Math.max(tableRowHeight, contentHeight + cellPadding * 2);

      // Draw cell borders
      doc.strokeColor(TABLE_INTERNAL_BORDER_COLOR).lineWidth(TABLE_BORDER_WIDTH);
      doc.rect(tableLeft, y, col1Width, currentRowHeight).stroke();
      doc.rect(tableLeft + col1Width, y, col2Width, currentRowHeight).stroke();
      doc.rect(tableLeft + col1Width + col2Width, y, col3Width, currentRowHeight).stroke();

      // Column 1: Component name (with proper padding)
      doc.font(fonts.regular).fontSize(10).fillColor('black');
      const textY = y + cellPadding;
      doc.text(component, tableLeft + cellPadding, textY, { width: col1Width - cellPadding * 2 });

      // Column 2: Score image (centered vertically in row)
      if (scoreImage) {
        try {
          const imageY = y + (currentRowHeight - 25) / 2;
          doc.image(scoreImage, tableLeft + col1Width + (col2Width - 25) / 2, imageY, 
                   { width: 25, height: 25 });
        } catch {}
      }

      // Column 3: Notes (with proper padding, aligned with component text)
      doc.text(notes, tableLeft + col1Width + col2Width + cellPadding, textY, { width: col3Width - cellPadding * 2 });

      y += currentRowHeight;
    });

    // Draw outer table border (thicker, rounded) around the entire table
    const tableEndY = y;
    const tableTotalHeight = tableEndY - tableStartY;
    const radius = TABLE_BORDER_RADIUS;
    
    doc.strokeColor(TABLE_BORDER_COLOR).lineWidth(TABLE_OUTER_BORDER_WIDTH);
    
    // Draw rounded rectangle for outer border - using proper rounded rect method
    // Helper function to draw rounded rectangle
    const drawRoundedRect = (x, y, width, height, r) => {
      doc.moveTo(x + r, y)
         .lineTo(x + width - r, y)
         .quadraticCurveTo(x + width, y, x + width, y + r)
         .lineTo(x + width, y + height - r)
         .quadraticCurveTo(x + width, y + height, x + width - r, y + height)
         .lineTo(x + r, y + height)
         .quadraticCurveTo(x, y + height, x, y + height - r)
         .lineTo(x, y + r)
         .quadraticCurveTo(x, y, x + r, y)
         .closePath();
    };
    
    drawRoundedRect(tableLeft, tableStartY, totalTableWidth, tableTotalHeight, radius);
    doc.stroke();

    // Next review date removed - now displayed as Row 3 in the table above

    // Acceptance status (for ACCEPTANCE orders)
    if (pdfData.orderData?.orderServiceType === 'ACCEPTANCE') {
      const statusType = system.statusType || 'N/A';
      const acceptanceComment = system.acceptanceComment || '';
      
      // Get formatted acceptance text and color (matching Flutter implementation)
      const acceptanceText = getAcceptanceLabelText(statusType, translations);
      const acceptanceColor = getAcceptanceLabelColor(statusType);
      
      y += 10;
      doc.font(fonts.semiBold).fontSize(12).fillColor(acceptanceColor);
      doc.text(acceptanceText, 30, y, { width: A4_WIDTH - 60 });
      y += 15;
      if (acceptanceComment) {
        doc.font(fonts.semiBold).fontSize(12).fillColor(acceptanceColor);
        doc.text(acceptanceComment, 30, y, { width: A4_WIDTH - 60 });
        y += 15;
      }
    }

    // System images - arranged in rows of 3
    if (system.imageUrls && Array.isArray(system.imageUrls) && system.imageUrls.length > 0) {
      // Add more spacing between table and photos
      y += 30;
      
      const photosPerRow = 2;
      const containerWidth = 180;
      const containerHeight = 120;
      const spacingBetweenPhotos = 15;
      const spacingBetweenRows = 30;
      
      // Calculate total width needed for 3 photos with spacing
      const totalPhotosWidth = (photosPerRow * containerWidth) + ((photosPerRow - 1) * spacingBetweenPhotos);
      const startX = (A4_WIDTH - totalPhotosWidth) / 2; // Center the row
      
      // Load all images in parallel instead of sequentially
      // Modified: 2025-11-19 20:50 CET - Parallelize image loading for better performance
      // Reason: Sequential loading with 10s timeout per image causes very slow PDF generation
      // What: Load all images in parallel using Promise.all, then sort by index to maintain order
      const imagePromises = system.imageUrls.map(async (imageUrl, i) => {
        try {
          const response = await axios.get(imageUrl, { responseType: 'arraybuffer', timeout: 10000 });
          const imageBuffer = Buffer.from(response.data);
          const pngBuffer = await sharp(imageBuffer).png().toBuffer();
          return { index: i, buffer: pngBuffer };
        } catch (error) {
          console.warn(`Failed to load system image ${i + 1}:`, error.message);
          return { index: i, buffer: null };
        }
      });

      const imageResults = await Promise.all(imagePromises);
      const imageBuffers = imageResults.sort((a, b) => a.index - b.index).map(r => r.buffer);
      
      // Render photos in rows of 3
      const rowHeight = containerHeight + 20 + spacingBetweenRows; // container + label + spacing
      let rowStartY = y;
      
      for (let i = 0; i < imageBuffers.length; i++) {
        const rowIndex = Math.floor(i / photosPerRow);
        const colIndex = i % photosPerRow;
        
        // Check if we need a new page (at the start of each row)
        if (colIndex === 0) {
          const newRowY = rowStartY + (rowIndex * rowHeight);
          
          // Check if this row would fit on current page
          if (newRowY + rowHeight > A4_HEIGHT - 50) {
            doc.addPage({ size: [A4_WIDTH, A4_HEIGHT], margins: { top: 0, bottom: 20, left: 0, right: 0 } });
            rowStartY = 60;
            y = 60;
          } else {
            y = newRowY;
          }
        }
        
        if (imageBuffers[i] === null) continue;
        
        // Calculate X position for this photo
        const photoX = startX + (colIndex * (containerWidth + spacingBetweenPhotos));
        
        // Photo label
        const labelY = y;
        doc.font(fonts.semiBold).fontSize(9).fillColor('black');
        const labelText = getTranslation('systems.photoLabel', translations, { number: i + 1 });
        const labelWidth = doc.widthOfString(labelText);
        doc.text(labelText, photoX + (containerWidth - labelWidth) / 2, labelY);
        
        // Image container Y position (below label)
        const containerY = y + 20;
        
        // Draw rounded border rectangle (very light border with slightly rounded corners)
        const photoRadius = PHOTO_BORDER_RADIUS;
        doc.strokeColor(PHOTO_BORDER_COLOR).lineWidth(PHOTO_BORDER_WIDTH);
        doc.moveTo(photoX + photoRadius, containerY)
           .lineTo(photoX + containerWidth - photoRadius, containerY)
           .quadraticCurveTo(photoX + containerWidth, containerY, photoX + containerWidth, containerY + photoRadius)
           .lineTo(photoX + containerWidth, containerY + containerHeight - photoRadius)
           .quadraticCurveTo(photoX + containerWidth, containerY + containerHeight, photoX + containerWidth - photoRadius, containerY + containerHeight)
           .lineTo(photoX + photoRadius, containerY + containerHeight)
           .quadraticCurveTo(photoX, containerY + containerHeight, photoX, containerY + containerHeight - photoRadius)
           .lineTo(photoX, containerY + photoRadius)
           .quadraticCurveTo(photoX, containerY, photoX + photoRadius, containerY)
           .closePath()
           .stroke();
        
        // Compute scaled image size to fit within container while preserving aspect ratio
        const meta = await sharp(imageBuffers[i]).metadata();
        const originalW = Math.max(1, meta.width || containerWidth);
        const originalH = Math.max(1, meta.height || containerHeight);
        const scale = Math.min(containerWidth / originalW, containerHeight / originalH);
        const drawW = Math.round(originalW * scale);
        const drawH = Math.round(originalH * scale);
        
        // Center inside the container
        const drawX = photoX + Math.round((containerWidth - drawW) / 2);
        const drawY = containerY + Math.round((containerHeight - drawH) / 2);
        
        // Draw image inside bordered container
        doc.image(imageBuffers[i], drawX, drawY, { width: drawW, height: drawH });
      }
      
      // Update Y position after all photos (for next system)
      const totalRows = Math.ceil(imageBuffers.length / photosPerRow);
      y = rowStartY + (totalRows * rowHeight);
    }

    y += 20; // Spacer between systems
  }

  // Footer content removed - moved to signatures page
}

/**
 * Page 4: Signatures
 * 
 * Modified: 2025-11-14 10:30:00
 * - Moved contact information (report date, contact details) from systems page footer to top of signatures page
 * - Contact info now appears after logo, before signatures
 * 
 * Modified: 2025-11-14 11:15:00
 * - Moved work description text from systems page to signatures page
 * - Work description now appears right after report date, before contact information
 */
async function generateSignaturesPage(doc, pdfData, images, fonts, translations) {
  doc.addPage({ size: [A4_WIDTH, A4_HEIGHT], margins: { top: 0, bottom: 0, left: 0, right: 0 } });

  // Logo at top left
  let y = 20;
  if (images.logo) {
    try {
      doc.image(images.logo, 20, y, { width: 120 });
    } catch {}
  }
  y += 60 + 20; // Logo height + spacer

  // Contact information at top of page (moved from systems page footer)
  const reportCreationDate = pdfData.orderData?.reportCreationDate 
    ? formatDate(pdfData.orderData.reportCreationDate)
    : 'N/A';

      doc.font(fonts.regular).fontSize(10).fillColor('black');
  doc.text(getTranslation('systems.reportDate', translations, { date: reportCreationDate }), 
           30, y, { width: A4_WIDTH - 60 });
  y += 20;

  // Work description (moved from systems page)
  const workActualEndDate = pdfData.orderData?.actualEndDate 
    ? formatDate(pdfData.orderData.actualEndDate)
    : 'N/A';
  const workResponsibleName = pdfData.orderData?.responsibleFullName || 'N/A';
  
  const workDescription = getTranslation('systems.workDescription', translations, {
    date: workActualEndDate,
    name: workResponsibleName
  });
  
  // Calculate text height to ensure proper spacing (text can wrap to multiple lines)
      doc.font(fonts.regular).fontSize(10).fillColor('black');
  const workDescriptionHeight = doc.heightOfString(workDescription, { width: A4_WIDTH - 60 }) || 12;
  doc.text(workDescription, 30, y, { width: A4_WIDTH - 60, align: 'left' });
  y += workDescriptionHeight + 20; // Add actual text height plus spacing

  y += 60;

  doc.text(getTranslation('systems.contact', translations), 30, y, { width: A4_WIDTH - 60 });
  y += 15;

  doc.fontSize(10).fillColor('gray');
  doc.text(getTranslation('systems.contactMobile', translations), 30, y, { width: A4_WIDTH - 60 });
  y += 12;

  doc.fontSize(8).fillColor('gray');
  doc.text(getTranslation('systems.contactEmail', translations), 30, y, { width: A4_WIDTH - 60 });
  y += 12;

  doc.fontSize(10).fillColor('gray');
  doc.text(getTranslation('systems.contactCompany', translations), 30, y, { width: A4_WIDTH - 60 });
  y += 12;

  doc.text(getTranslation('systems.contactAddress', translations), 30, y, { width: A4_WIDTH - 60 });
  y += 12;

  doc.text(getTranslation('systems.contactCity', translations), 30, y, { width: A4_WIDTH - 60 });
  y += 12;

  doc.fontSize(10).fillColor('gray');
  doc.text(getTranslation('systems.contactWeb', translations), 30, y, { continued: true });
  doc.fillColor('blue');
  doc.text('www.firefly.se', { underline: true });

  // Signatures positioned at y=400, matching Flutter layout exactly
  const signatureY = 400;
  const leftSignatureX = 40;
  const signatureWidth = 120;
  const signatureHeight = 60;
  const spacingBetweenSignatures = 150; // SizedBox width: 150

  // Stamp and signature position - signature will be centered inside the stamp
  const stampX = leftSignatureX + 12; // Stamp is positioned with left margin of 12
  const stampY = signatureY; // Stamp Y position
  
  // Make stamp slightly smaller than signature (90% of signature size)
  const stampScale = 0.9; // 90% of signature size
  const stampWidth = signatureWidth * stampScale;
  
  // Get stamp dimensions for positioning
  let stampDrawHeight = signatureHeight * stampScale; // Default to scaled signature height
  if (images.stamp) {
    try {
      const stampMetadata = await sharp(images.stamp).metadata();
      const stampAspectRatio = (stampMetadata.height || 60) / (stampMetadata.width || 120);
      stampDrawHeight = stampWidth * stampAspectRatio;
    } catch {}
  }
  
  // Calculate stamp position to center it behind the signature
  // Center stamp horizontally: signature is at stampX, so stamp should be centered at stampX + (signatureWidth - stampWidth) / 2
  const stampXCentered = stampX + (signatureWidth - stampWidth) / 2;
  // Center stamp vertically: signature is at signatureY, so stamp should be centered at signatureY + (signatureHeight - stampHeight) / 2
  const stampYCentered = signatureY + (signatureHeight - stampDrawHeight) / 2;
  
  // Calculate signature position (signature stays at original position)
  const signatureYCentered = signatureY; // Signature stays at original Y position
  
  // Stamp - drawn first (behind signature) with reduced opacity to make it lighter
  if (images.stamp) {
    try {
      // Draw stamp with reduced opacity (0.3 = 30% opacity makes it lighter)
      doc.save();
      doc.opacity(0.3);
      doc.image(images.stamp, stampXCentered, stampYCentered, { 
        width: stampWidth,
        height: stampDrawHeight
      });
      doc.restore();
    } catch {}
  }
  
  // Left signature (user) - positioned centered inside the stamp
  if (images.signature) {
    try {
      doc.image(images.signature, stampX, signatureYCentered, { 
        width: signatureWidth, 
        height: signatureHeight 
      });
    } catch {}
  }

  // Right signature placeholder (client) - positioned after spacing with left margin of 12
  // Border is transparent (no stroke) to match Flutter implementation
  const rightSignatureX = leftSignatureX + 32 + signatureWidth + spacingBetweenSignatures;
  // No border drawn - placeholder is transparent

  // Signature lines below signature/stamp
  // Left divider: margin left: 0, right: 30, width: 200
  // Right divider: margin left: 30, right: 30, width: 200
  // SizedBox between dividers: 30
  // Lines are positioned below the signature/stamp (which overlap at the same Y position)
  const lineY = stampY + Math.max(signatureHeight, stampDrawHeight); // Directly below signature/stamp
  
  // Left line (under left signature/stamp) - starts at leftSignatureX (margin left: 0)
  const leftLineWidth = 200;
  doc.strokeColor(PHOTO_BORDER_COLOR).lineWidth(PHOTO_BORDER_WIDTH);
  doc.moveTo(leftSignatureX, lineY)
     .lineTo(leftSignatureX + leftLineWidth, lineY)
     .stroke();
  
  // Right line (under right signature) - positioned with left margin of 30 from rightSignatureX + 12
  const rightLineX = rightSignatureX + 12 + 30; // left margin 30
  const rightLineWidth = 200;
  doc.moveTo(rightLineX, lineY)
     .lineTo(rightLineX + rightLineWidth, lineY)
     .stroke();

  // Labels below lines - matching Flutter padding (left: 10)
  const responsibleName = pdfData.orderData?.responsibleFullName || 'N/A';
  const clientName = pdfData.clientData?.contactPersonFullName || 'N/A';
  const clientCompany = pdfData.clientData?.clientName || 'N/A';
  
  const labelY = lineY + 10; // Small spacing below line
  
  // Left column: responsible name and Firefly AB (padding left: 10)
      doc.font(fonts.regular).fontSize(10).fillColor('black');
  const serviceEngineerText = getTranslation('signatures.serviceEngineer', translations);
  doc.text(`${responsibleName}, ${serviceEngineerText},`, leftSignatureX + 10, labelY, { width: 200 });
  doc.font(fonts.semiBold).fontSize(10).fillColor('black');
  doc.text('Firefly AB', leftSignatureX + 10, labelY + 12, { width: 200 });
  
  // Right column: client name and company (padding left: 10, positioned after SizedBox 150)
  const rightTextX = rightLineX + 10; // padding left: 10
      doc.font(fonts.regular).fontSize(10).fillColor('black');
  doc.text(clientName, rightTextX, labelY, { width: 200 });
  doc.font(fonts.semiBold).fontSize(10).fillColor('black');
  doc.text(clientCompany, rightTextX, labelY + 12, { width: 200 });

  // Orange footer bar at bottom of page
  const footerBarY = A4_HEIGHT - 200;
  doc.rect(0, footerBarY, A4_WIDTH, 200)
     .fillColor(ORANGE_COLOR)
     .fill();

  // Footer text (white on orange, right-aligned, vertically centered)
  // Flutter uses padding right: 30, so text box starts at 0 and ends at A4_WIDTH - 30
  const footerTextWidth = A4_WIDTH - 30; // Width of text area (with 30px right padding)
  const footerTextX = 0; // Start from left edge
  // Total text height: 4 lines * 12px spacing = ~48px, center it in 200px footer
  const footerTextStartY = footerBarY + (200 - (4 * 12)) / 2; // Center vertically
  let footerY = footerTextStartY;
  
  // Ensure font is set before each text - use regular font for "Firefly AB" to match Flutter
  doc.font(fonts.regular).fontSize(8).fillColor('black');
  doc.text('Firefly AB ', footerTextX, footerY, { width: footerTextWidth, align: 'right' });
  footerY += 12;

  doc.font(fonts.regular).fontSize(8).fillColor('white');
  doc.text('Heliosgatan 3 | SE-120 30 Stockholm | Sweden', footerTextX, footerY, 
           { width: footerTextWidth, align: 'right' });
  footerY += 12;

  doc.font(fonts.regular).fontSize(8).fillColor('white');
  doc.text('Phone +46 (0)8 449 25 00, Fax +46 (0)8 449 25 01 | info@firefly.se | www.firefly.se ', 
           footerTextX, footerY, { width: footerTextWidth, align: 'right' });
  footerY += 12;

  doc.font(fonts.regular).fontSize(8).fillColor('white');
  doc.text('Reg No 556108-6892 | VAT No SE556108689201 | Registered in Stockholm', 
           footerTextX, footerY, { width: footerTextWidth, align: 'right' });
}
