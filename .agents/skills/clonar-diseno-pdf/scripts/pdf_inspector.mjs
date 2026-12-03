import { chromium } from 'playwright';
import { pdf } from 'pdf-to-img';
import fs from 'node:fs/promises';
import path from 'node:path';

const [,, command, inputPath, outputPath, widthArg] = process.argv;

async function pdfToPng(pdfFile, outDir) {
  await fs.mkdir(outDir, { recursive: true });
  const document = await pdf(pdfFile, { scale: 2.5 });
  let pageNum = 1;
  for await (const image of document) {
    const filePath = path.join(outDir, `page_${pageNum}.png`);
    await fs.writeFile(filePath, image);
    console.log(`Generado: ${filePath}`);
    pageNum++;
  }
}

async function htmlToPdf(htmlFile, pdfOut, widthMm = '80mm') {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const htmlContent = await fs.readFile(htmlFile, 'utf-8');
  
  await page.setContent(htmlContent, { waitUntil: 'networkidle' });

  const isTicket = widthMm.endsWith('mm') && parseInt(widthMm, 10) <= 100;
  
  if (isTicket) {
    const bodyHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.pdf({
      path: pdfOut,
      width: widthMm,
      height: `${bodyHeight + 20}px`,
      printBackground: true,
      margin: { top: '4mm', right: '4mm', bottom: '4mm', left: '4mm' }
    });
  } else {
    await page.pdf({
      path: pdfOut,
      format: widthMm || 'Letter',
      printBackground: true,
      margin: { top: '12mm', right: '12mm', bottom: '12mm', left: '12mm' }
    });
  }

  await browser.close();
  console.log(`PDF compilado en: ${pdfOut}`);
}

if (command === 'inspect') {
  await pdfToPng(inputPath, outputPath);
} else if (command === 'render') {
  await htmlToPdf(inputPath, outputPath, widthArg);
} else {
  console.log('Uso:\n  node pdf_inspector.mjs inspect <archivo.pdf> <carpeta_salida>\n  node pdf_inspector.mjs render <plantilla.html> <salida.pdf> [80mm|Letter]');
}
