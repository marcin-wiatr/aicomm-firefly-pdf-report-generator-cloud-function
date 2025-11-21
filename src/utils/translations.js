/**
 * Translation utility for PDF generation
 * Loads and provides translations for different languages
 * 
 * Modified: 2025-11-20 12:00 CET - Deprecated getDefaultProcedures function
 * Reason: Mobile app now aggregates template procedures into proceduresFromTemplates field
 *   Backend should never inject default procedures - must rely solely on mobile-provided data
 * What: Marked getDefaultProcedures() as deprecated with warning
 *   - Function kept for reference but should not be used
 *   - PDF generation now uses only proceduresFromTemplates (empty table if none available)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Supported languages
const SUPPORTED_LANGUAGES = ['pl', 'en', 'it'];
const DEFAULT_LANGUAGE = 'pl';

// Cache for loaded translations
const translationCache = {};

/**
 * Loads translations for a specific language
 * @param {string} language - Language code (pl, en, it)
 * @returns {Object} Translation object
 */
export function loadTranslations(language) {
  // Validate and normalize language
  const lang = language && SUPPORTED_LANGUAGES.includes(language) 
    ? language 
    : DEFAULT_LANGUAGE;

  // Return cached translations if available
  if (translationCache[lang]) {
    return translationCache[lang];
  }

  // Load translation file
  const translationPath = path.join(__dirname, '../locales', `${lang}.json`);
  
  try {
    if (!fs.existsSync(translationPath)) {
      console.warn(`Translation file not found: ${translationPath}, using default (pl)`);
      return loadTranslations(DEFAULT_LANGUAGE);
    }

    const translationData = fs.readFileSync(translationPath, 'utf8');
    const translations = JSON.parse(translationData);
    
    // Cache translations
    translationCache[lang] = translations;
    
    console.log(`✓ Loaded translations for language: ${lang}`);
    return translations;
  } catch (error) {
    console.warn(`Failed to load translations for ${lang}:`, error.message);
    // Fallback to default language
    if (lang !== DEFAULT_LANGUAGE) {
      return loadTranslations(DEFAULT_LANGUAGE);
    }
    // If default also fails, return empty object
    return {};
  }
}

/**
 * Gets a translation value by key path (e.g., 'procedures.title')
 * Supports placeholder replacement using {key} syntax
 * @param {string} keyPath - Dot-separated key path (e.g., 'procedures.title')
 * @param {Object} translations - Translation object
 * @param {Object} placeholders - Object with placeholder values to replace
 * @returns {string} Translated string
 */
export function getTranslation(keyPath, translations, placeholders = {}) {
  if (!translations || !keyPath) {
    return keyPath || '';
  }

  // Navigate through nested object using dot notation
  const keys = keyPath.split('.');
  let value = translations;
  
  for (const key of keys) {
    if (value && typeof value === 'object' && key in value) {
      value = value[key];
    } else {
      // Key not found, return the key path as fallback
      console.warn(`Translation key not found: ${keyPath}`);
      return keyPath;
    }
  }

  // If value is not a string, return key path
  if (typeof value !== 'string') {
    console.warn(`Translation value is not a string for key: ${keyPath}`);
    return keyPath;
  }

  // Replace placeholders {key} with actual values
  let result = value;
  for (const [placeholder, replacement] of Object.entries(placeholders)) {
    result = result.replace(new RegExp(`\\{${placeholder}\\}`, 'g'), replacement);
  }

  return result;
}

/**
 * Gets the default procedures array in the specified language
 * @deprecated 2025-11-20 - No longer used. PDF generation now relies solely on proceduresFromTemplates
 *   aggregated by the mobile app. This function is kept for reference but should not be called.
 * @param {Object} translations - Translation object
 * @returns {Array} Array of [name, description] pairs
 */
export function getDefaultProcedures(translations) {
  // Deprecated: This function is no longer used in PDF generation.
  // All procedures now come from proceduresFromTemplates (mobile-side aggregation).
  console.warn('[DEPRECATED] getDefaultProcedures() is deprecated and should not be used. Use proceduresFromTemplates instead.');
  const procedures = translations.defaultProcedures;
  if (!procedures) {
    return [];
  }

  return [
    [procedures.centralSystem?.name || '', procedures.centralSystem?.description || ''],
    [procedures.pumpSystem?.name || '', procedures.pumpSystem?.description || ''],
    [procedures.detectionZones?.name || '', procedures.detectionZones?.description || ''],
    [procedures.extinguishingZones?.name || '', procedures.extinguishingZones?.description || ''],
    [procedures.heatingSystem?.name || '', procedures.heatingSystem?.description || ''],
    [procedures.processStop?.name || '', procedures.processStop?.description || ''],
  ];
}

