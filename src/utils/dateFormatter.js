/**
 * Date formatting utilities for PDF generation
 */

/**
 * Converts a Firestore Timestamp to a formatted date string
 * @param {Object} timestamp - Firestore Timestamp object with seconds and nanoseconds
 * @returns {string} Formatted date as dd.MM.yyyy
 */
export function formatDate(timestamp) {
  if (!timestamp) {
    return 'N/A';
  }

  let date;
  
  // Handle Firestore Timestamp object
  if (timestamp.seconds !== undefined) {
    date = new Date(timestamp.seconds * 1000);
  } 
  // Handle Firestore Timestamp class instance (has toDate method)
  else if (typeof timestamp.toDate === 'function') {
    date = timestamp.toDate();
  }
  // Handle JavaScript Date object
  else if (timestamp instanceof Date) {
    date = timestamp;
  }
  // Handle string or number
  else {
    date = new Date(timestamp);
  }

  // Check if date is valid
  if (isNaN(date.getTime())) {
    return 'N/A';
  }

  // Format as dd.MM.yyyy
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();

  return `${day}.${month}.${year}`;
}

/**
 * Formats a date for filename (dd-MM-yyyy)
 * @param {Object} timestamp - Firestore Timestamp object
 * @returns {string} Formatted date as dd-MM-yyyy
 */
export function formatDateForFileName(timestamp) {
  if (!timestamp) {
    return 'N/A';
  }

  let date;
  
  if (timestamp.seconds !== undefined) {
    date = new Date(timestamp.seconds * 1000);
  } else if (typeof timestamp.toDate === 'function') {
    date = timestamp.toDate();
  } else if (timestamp instanceof Date) {
    date = timestamp;
  } else {
    date = new Date(timestamp);
  }

  if (isNaN(date.getTime())) {
    return 'N/A';
  }

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();

  return `${day}-${month}-${year}`;
}

