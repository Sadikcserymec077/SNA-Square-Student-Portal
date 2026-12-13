import PDFDocument from "pdfkit";
import QRCode from "qrcode";

export interface CertificatePdfData {
  credentialId: string;
  studentName: string;
  internId: string;
  batchName: string;
  batchCode: string;
  startDate: Date;
  endDate: Date;
  attendancePercent: number;
  assignmentPercent: number;
  practicalTestPercent: number;
  vivaPercent: number;
  finalWeightedScore: number;
  gradeLabel: string;
  issuedAt: Date;
  verificationUrl: string;
}

function formatShortDate(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(d);
}

export async function generateCertificatePdfBuffer(
  data: CertificatePdfData
): Promise<Buffer> {
  const qrDataUrl = await QRCode.toDataURL(data.verificationUrl, {
    width: 140,
    margin: 1,
  });
  const qrBase64 = qrDataUrl.replace(/^data:image\/png;base64,/, "");
  const qrBuffer = Buffer.from(qrBase64, "base64");

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: 42,
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;

    // Outer border frame
    doc
      .rect(24, 24, pageWidth - 48, pageHeight - 48)
      .lineWidth(2.5)
      .strokeColor("#4F46E5")
      .stroke();

    doc
      .rect(32, 32, pageWidth - 64, pageHeight - 64)
      .lineWidth(0.75)
      .strokeColor("#CBD5E1")
      .stroke();

    // Header
    doc
      .fillColor("#4F46E5")
      .fontSize(12)
      .font("Helvetica-Bold")
      .text("SNA SQUARE TECHNOLOGIES • INTERNSHIP PROGRAM", 56, 56, {
        align: "left",
      });

    doc
      .fillColor("#64748B")
      .fontSize(10)
      .font("Helvetica")
      .text(`Credential ID: ${data.credentialId}`, 56, 56, {
        align: "right",
        width: pageWidth - 112,
      });

    doc.moveDown(1.1);
    doc
      .fillColor("#0F172A")
      .fontSize(26)
      .font("Helvetica-Bold")
      .text("Certificate of Completion & Transcript", { align: "left" });

    doc
      .moveDown(0.5)
      .fillColor("#475569")
      .fontSize(12)
      .font("Helvetica")
      .text("This certifies that");

    doc
      .moveDown(0.25)
      .fillColor("#0F172A")
      .fontSize(24)
      .font("Helvetica-Bold")
      .text(`${data.studentName}  (${data.internId})`);

    doc
      .moveDown(0.3)
      .fillColor("#334155")
      .fontSize(12)
      .font("Helvetica")
      .text(
        `has successfully completed the ${data.batchName} (${data.batchCode}) internship cohort held from ${formatShortDate(data.startDate)} to ${formatShortDate(data.endDate)}, achieving a standing of ${data.gradeLabel} with a final weighted score of ${data.finalWeightedScore.toFixed(1)}%.`,
        { width: pageWidth - 112, lineGap: 3 }
      );

    // Performance Transcript Box
    const boxTop = 270;
    const boxWidth = pageWidth - 260;
    doc
      .roundedRect(56, boxTop, boxWidth, 165, 8)
      .fillColor("#F8FAFC")
      .fill()
      .strokeColor("#E2E8F0")
      .lineWidth(1)
      .stroke();

    doc
      .fillColor("#0F172A")
      .fontSize(11)
      .font("Helvetica-Bold")
      .text("OFFICIAL PERFORMANCE TRANSCRIPT", 74, boxTop + 16);

    const rows = [
      {
        label: "Attendance & Participation (20% weight)",
        val: `${data.attendancePercent.toFixed(1)}%`,
      },
      {
        label: "Assignments & Milestone Projects (30% weight)",
        val: `${data.assignmentPercent.toFixed(1)}%`,
      },
      {
        label: "Weekly Practical Tests (20% weight)",
        val: `${data.practicalTestPercent.toFixed(1)}%`,
      },
      {
        label: "Technical Viva Evaluation (30% weight)",
        val: `${data.vivaPercent.toFixed(1)}%`,
      },
    ];

    let rowY = boxTop + 44;
    for (const r of rows) {
      doc
        .fillColor("#475569")
        .fontSize(10.5)
        .font("Helvetica")
        .text(r.label, 74, rowY);
      doc
        .fillColor("#0F172A")
        .fontSize(10.5)
        .font("Helvetica-Bold")
        .text(r.val, 74, rowY, { align: "right", width: boxWidth - 36 });
      rowY += 23;
    }

    doc
      .moveTo(74, rowY + 2)
      .lineTo(56 + boxWidth - 18, rowY + 2)
      .strokeColor("#CBD5E1")
      .stroke();

    doc
      .fillColor("#4F46E5")
      .fontSize(11.5)
      .font("Helvetica-Bold")
      .text(
        `Final Weighted Score: ${data.finalWeightedScore.toFixed(1)}% (${data.gradeLabel})`,
        74,
        rowY + 11
      );

    // QR Code & Verification Block on Right
    const qrX = pageWidth - 185;
    doc.image(qrBuffer, qrX, boxTop + 8, { width: 118 });
    doc
      .fillColor("#475569")
      .fontSize(8.5)
      .font("Helvetica")
      .text("Scan to verify credential", qrX - 5, boxTop + 132, {
        width: 128,
        align: "center",
      });

    // Footer Signature & Date
    const footerY = pageHeight - 86;
    doc
      .fillColor("#0F172A")
      .fontSize(10.5)
      .font("Helvetica-Bold")
      .text("Program Director, SNA Square", 56, footerY);
    doc
      .fillColor("#64748B")
      .fontSize(9.5)
      .font("Helvetica")
      .text(`Issued on ${formatShortDate(data.issuedAt)}`, 56, footerY + 16);

    doc
      .fillColor("#64748B")
      .fontSize(8.5)
      .text(`Verify at: ${data.verificationUrl}`, 280, footerY + 16, {
        align: "right",
        width: pageWidth - 336,
      });

    doc.end();
  });
}
