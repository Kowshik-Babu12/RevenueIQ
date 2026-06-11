/**
 * Simple, robust CSV parser for client-side business intelligence.
 * Exposes parsing functions globally on the window object.
 */
window.parseCSV = function(text) {
  if (!text) return [];
  const lines = text.split(/\r?\n/);
  if (lines.length === 0) return [];
  
  const headers = lines[0].split(',').map(h => h.trim().replace(/^["']|["']$/g, ''));
  const records = [];
  
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    
    // Split on commas not inside quotes
    const values = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(v => {
      if (!v) return '';
      let val = v.trim();
      if (val.startsWith('"') && val.endsWith('"')) {
        val = val.substring(1, val.length - 1).replace(/""/g, '"');
      }
      return val;
    });
    
    // Ensure we don't map misaligned rows
    if (values.length < headers.length) continue;
    
    const record = {};
    headers.forEach((header, index) => {
      const val = values[index];
      if (header === 'Amount' || header === 'Profit' || header === 'Quantity') {
        record[header] = Number(val) || 0;
      } else {
        record[header] = val || '';
      }
    });
    
    records.push(record);
  }
  
  return records;
};
