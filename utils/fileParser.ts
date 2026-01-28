
import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';

// Configure PDF worker
// Using unpkg as a fallback or standard vite import if possible. 
// For simplicity in this setup, we'll try to set it to the CDN version matching the installed version
// or use a relative path if we can copy it. 
// A robust way in Vite without copying assets manually is to use the ?url import if supported, 
// or point to a public CDN.
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

export async function parseFileToText(file: File): Promise<string> {
  const extension = file.name.split('.').pop()?.toLowerCase();

  switch (extension) {
    case 'txt':
    case 'md':
    case 'csv': // CSV can be read as text, but XLSX parser is safer for structure. 
                // However, the prompt asks to "give any format... and analyze". 
                // Gemini is good with raw CSV text.
      return await file.text();
    
    case 'json':
      return await file.text();

    case 'docx':
      return await parseDocx(file);

    case 'pdf':
      return await parsePdf(file);

    case 'xlsx':
    case 'xls':
    case 'ods':
      return await parseSpreadsheet(file);

    default:
      // Try treating as text for unknown types, or throw
      console.warn(`Unknown file type: ${extension}, trying as text`);
      return await file.text();
  }
}

async function parseDocx(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value;
}

async function parseSpreadsheet(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer);
  
  // Combine all sheets or just the first one?
  // Let's take all sheets to be safe.
  let content = "";
  
  workbook.SheetNames.forEach(sheetName => {
    const sheet = workbook.Sheets[sheetName];
    // Convert to CSV for easier text analysis by LLM
    const csv = XLSX.utils.sheet_to_csv(sheet);
    content += `--- Sheet: ${sheetName} ---\n${csv}\n\n`;
  });
  
  return content;
}

async function parsePdf(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  
  let fullText = "";
  
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items
      .map((item: any) => item.str)
      .join(" ");
    fullText += `--- Page ${i} ---\n${pageText}\n\n`;
  }
  
  return fullText;
}
