/** Genera el documento emitido en PDF, con su código QR de verificación. */
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { config } from '../config.js';
import { formatDate } from './requests.js';

export async function issuedDocumentPdf(detail, issued) {
  const verifyUrl = `${config.frontendUrl}/verificar/${issued.verification_code}`;
  const qr = await QRCode.toBuffer(verifyUrl, { margin: 1, width: 300, errorCorrectionLevel: 'M' });

  const doc = new PDFDocument({ size: 'A4', margin: 64, info: { Title: `${detail.procedure_name} - ${detail.code}` } });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

  const ink = '#16202a';
  const accent = '#9e1b32';
  const muted = '#5c6670';

  doc.rect(0, 0, doc.page.width, 8).fill(accent);
  doc.fillColor(ink).font('Helvetica-Bold').fontSize(11).text('UNIVERSIDAD NACIONAL DE SAN ANTONIO ABAD DEL CUSCO', 64, 56);
  doc.font('Helvetica').fontSize(9.5).fillColor(muted).text(detail.office_name);

  doc.moveDown(3);
  doc.font('Helvetica-Bold').fontSize(20).fillColor(ink).text(detail.procedure_name.toUpperCase(), { align: 'left' });
  doc.moveDown(0.4);
  doc.font('Helvetica').fontSize(10).fillColor(muted).text(`Expediente ${detail.code}`);

  doc.moveDown(2);
  doc.font('Helvetica').fontSize(12).fillColor(ink).text(
    `Se deja constancia de que ${issued.holder_name}, con código ${issued.holder_id}, ` +
      `${detail.applicant_school ? `estudiante de la ${detail.applicant_school}, ` : ''}` +
      `completó el procedimiento «${detail.procedure_name}» registrado en la Plataforma TUPA con el expediente ${detail.code}.`,
    { align: 'justify', lineGap: 4 },
  );
  doc.moveDown(1);
  doc.text(`Se expide el presente documento a solicitud del interesado${detail.reason ? `, para fines de ${detail.reason.toLowerCase()}` : ''}.`, {
    align: 'justify',
    lineGap: 4,
  });
  doc.moveDown(1);
  doc.text(`Cusco, ${formatDate(new Date(issued.issued_at).toISOString())}.`);

  const boxY = 560;
  doc.roundedRect(64, boxY, doc.page.width - 128, 150, 4).lineWidth(1).strokeColor('#dcd9d0').stroke();
  doc.image(qr, 80, boxY + 16, { width: 118 });
  doc.font('Helvetica-Bold').fontSize(10.5).fillColor(ink).text('Verificación del documento', 216, boxY + 22);
  doc.font('Helvetica').fontSize(9.5).fillColor(muted).text(
    'Escanea el código QR o entra a la dirección de abajo e ingresa el código. Si los datos coinciden, el documento es auténtico y no fue modificado.',
    216, boxY + 40, { width: doc.page.width - 300, lineGap: 2 },
  );
  doc.font('Helvetica-Bold').fontSize(12).fillColor(accent).text(issued.verification_code, 216, boxY + 92);
  doc.font('Helvetica').fontSize(8).fillColor(muted).text(verifyUrl, 216, boxY + 112, { width: doc.page.width - 300 });
  doc.text(`Huella SHA-256: ${issued.sha256}`, 64, boxY + 166, { width: doc.page.width - 128 });

  doc.end();
  return done;
}
