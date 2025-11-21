/**
 * Image loading utilities for PDF generation
 * Loads images from local assets folder and user signature from URL
 */

import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Fetches an image from a URL and returns it as a PNG buffer
 * @param {string} url - Image URL
 * @param {boolean} removeWhiteBackground - If true, removes white/light background to make it transparent (for signatures)
 * @returns {Promise<Buffer>} Image buffer (PNG format)
 */
export async function fetchImageFromUrl(url, removeWhiteBackground = false) {
  try {
    if (!url || url === 'empty' || url.trim() === '') {
      return null;
    }

    const response = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 10000, // 10 second timeout
    });

    let imageBuffer = Buffer.from(response.data);

    // Remove white background if requested (for signature images)
    if (removeWhiteBackground) {
      // Create a mask for white/light pixels (RGB > 240)
      // This will make white pixels transparent while preserving the signature strokes
      const image = sharp(imageBuffer);
      const { data, info } = await image
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      // Process pixels: make white/light pixels (RGB > 240) transparent
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        
        // If pixel is very light/white (all RGB channels > 240), make it transparent
        if (r > 240 && g > 240 && b > 240) {
          data[i + 3] = 0; // Set alpha to 0 (transparent)
        }
      }

      // Convert back to PNG with transparency
      imageBuffer = await sharp(data, {
        raw: {
          width: info.width,
          height: info.height,
          channels: 4
        }
      })
        .png()
        .toBuffer();
    }

    // Convert to PNG using sharp (if not already processed)
    const pngBuffer = removeWhiteBackground 
      ? imageBuffer 
      : await sharp(imageBuffer).png().toBuffer();

    return pngBuffer;
  } catch (error) {
    console.warn(`Failed to fetch image from URL: ${url}`, error.message);
    return null;
  }
}

/**
 * Loads an image from local assets folder
 * @param {string} imagePath - Path to image file relative to assets/imges folder
 * @returns {Promise<Buffer|null>} Image buffer (PNG format) or null if not found
 */
async function loadLocalImage(imagePath) {
  try {
    const assetsPath = path.join(__dirname, '../../assets/imges');
    const fullPath = path.join(assetsPath, imagePath);

    if (!fs.existsSync(fullPath)) {
      console.warn(`Local image not found: ${fullPath}`);
      return null;
    }

    // Read file and convert to PNG using sharp (handles JPG, PNG, etc.)
    const imageBuffer = fs.readFileSync(fullPath);
    const pngBuffer = await sharp(imageBuffer)
      .png()
      .toBuffer();

    return pngBuffer;
  } catch (error) {
    console.warn(`Failed to load local image: ${imagePath}`, error.message);
    return null;
  }
}

/**
 * Loads all required images for PDF generation
 * @param {string} signatureUrl - User signature URL (from Firestore)
 * @returns {Promise<Object>} Object containing all image buffers
 */
export async function loadAllImages(signatureUrl) {
  const images = {};

  // Map of image keys to local file names
  const localImages = {
    logo: 'logo.png',
    background: 'background.png',
    thumbGreen: 'thumb_green.png',
    thumbGrey: 'grey.png',
    thumbRed: 'thumb_red.png',
    thumbYellow: 'thumb_yellow.png',
    thumbBlue: 'thumb_blue.png',
    stamp: 'stamp.png',
  };

  // Load all local images
  const imagePromises = Object.entries(localImages).map(async ([key, filename]) => {
    const buffer = await loadLocalImage(filename);
    if (buffer) {
      images[key] = buffer;
    } else {
      console.warn(`✗ Failed to load ${key} image (${filename})`);
    }
  });

  await Promise.all(imagePromises);

  // Load user signature from URL (still from Firebase Storage)
  // Remove white background so signature appears transparent over stamp
  if (signatureUrl) {
    const signatureBuffer = await fetchImageFromUrl(signatureUrl, true); // true = remove white background
    if (signatureBuffer) {
      images.signature = signatureBuffer;
    } else {
      console.warn('✗ Failed to load signature image');
    }
  }

  return images;
}
