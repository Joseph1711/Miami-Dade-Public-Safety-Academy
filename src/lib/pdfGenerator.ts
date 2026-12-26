import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { BrandAsset, CertificateRecord } from '../shared/types';
import { EMBLEM_URLS, getJurisdictionSeal } from '../components/BrandMark';

interface DeptPalette {
  primary: [number, number, number];
  secondary: [number, number, number];
  accent: [number, number, number];
  headerLabel: string;
}

const PALETTES: Record<string, DeptPalette> = {
  MDSO: { primary: [11, 31, 58], secondary: [30, 58, 95], accent: [197, 160, 73], headerLabel: "MIAMI-DADE SHERIFF'S OFFICE" },
  MPD: { primary: [17, 34, 59], secondary: [51, 65, 85], accent: [148, 163, 184], headerLabel: 'MIAMI POLICE DEPARTMENT' },
  MBPD: { primary: [12, 94, 138], secondary: [8, 61, 92], accent: [14, 165, 233], headerLabel: 'MIAMI BEACH POLICE DEPARTMENT' },
  FHP: { primary: [20, 22, 25], secondary: [45, 50, 58], accent: [200, 157, 60], headerLabel: 'FLORIDA HIGHWAY PATROL' },
  FDOT: { primary: [0, 59, 113], secondary: [30, 41, 59], accent: [217, 119, 6], headerLabel: 'FLORIDA DEPARTMENT OF TRANSPORTATION' },
  MDFRA: { primary: [153, 27, 27], secondary: [15, 33, 56], accent: [185, 28, 28], headerLabel: 'MIAMI-DADE FIRE RESCUE ACADEMY' },
  DEFAULT: { primary: [11, 31, 58], secondary: [29, 63, 112], accent: [184, 147, 58], headerLabel: 'INTER-AGENCY DIVISION' },
};

const DEFAULT_EMBLEMS = EMBLEM_URLS;

async function loadImageAsDataUrl(src: string | null | undefined): Promise<string | null> {
  if (!src) return null;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (blob.type === 'image/svg+xml') {
      // Rasterize SVG onto canvas for reliable jsPDF embedding
      const text = await blob.text();
      return await new Promise<string | null>((resolve) => {
        const img = new Image();
        const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = 400;
          canvas.height = 400;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(url);
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0, 400, 400);
          URL.revokeObjectURL(url);
          resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          resolve(null);
        };
        img.src = url;
      });
    }
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function drawVectorFhpCrest(doc: jsPDF, cx: number, cy: number, r: number) {
  doc.setFillColor(20, 22, 25);
  doc.circle(cx, cy, r, 'F');
  doc.setDrawColor(200, 157, 60);
  doc.setLineWidth(1.2);
  doc.circle(cx, cy, r - 1.5, 'S');
  doc.setLineWidth(0.5);
  doc.circle(cx, cy, r - 4, 'S');
  // Shield silhouette inside
  doc.setFillColor(200, 157, 60);
  doc.triangle(cx, cy - r * 0.55, cx - r * 0.42, cy - r * 0.25, cx + r * 0.42, cy - r * 0.25, 'F');
  doc.rect(cx - r * 0.34, cy - r * 0.25, r * 0.68, r * 0.4, 'F');
  doc.triangle(cx, cy + r * 0.55, cx - r * 0.34, cy + r * 0.15, cx + r * 0.34, cy + r * 0.15, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(20, 22, 25);
  doc.text('FHP', cx, cy + 2.2, { align: 'center' });
}

function drawVectorFdotCrest(doc: jsPDF, cx: number, cy: number, r: number) {
  doc.setFillColor(0, 59, 113);
  doc.roundedRect(cx - r, cy - r, r * 2, r * 2, 2, 2, 'F');
  doc.setDrawColor(217, 119, 6);
  doc.setLineWidth(0.9);
  doc.roundedRect(cx - r + 1.2, cy - r + 1.2, r * 2 - 2.4, r * 2 - 2.4, 1.5, 1.5, 'S');
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.8);
  doc.line(cx - r * 0.52, cy + r * 0.35, cx - r * 0.15, cy - r * 0.5);
  doc.line(cx + r * 0.52, cy + r * 0.35, cx + r * 0.15, cy - r * 0.5);
  doc.setDrawColor(217, 119, 6);
  doc.setLineWidth(0.7);
  doc.line(cx, cy - r * 0.45, cx, cy + r * 0.25);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(255, 255, 255);
  doc.text('FDOT', cx, cy + r * 0.72, { align: 'center' });
}

function formatDateLong(iso: string | null | undefined): string {
  if (!iso) return 'Non-Expiring';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

export async function generateCertificatePdf(
  cert: CertificateRecord,
  options?: {
    origin?: string;
    brandAssets?: BrandAsset[];
    departmentLogoUrl?: string | null;
  }
): Promise<void> {
  // US Letter Landscape: 279.4mm × 215.9mm
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' });
  const W = 279.4;
  const H = 215.9;
  const deptKey = (cert.department_code || 'DEFAULT').toUpperCase();
  const palette = PALETTES[deptKey] || PALETTES.DEFAULT;
  const origin = options?.origin || window.location.origin;
  const verifyUrl = `${origin}/verify/${encodeURIComponent(cert.certificate_number)}`;

  // 1. Subtle paper backdrop
  doc.setFillColor(253, 252, 249);
  doc.rect(0, 0, W, H, 'F');

  // 2. Decorative top department ribbon
  doc.setFillColor(...palette.primary);
  doc.rect(0, 0, W, 8, 'F');
  doc.setFillColor(...palette.accent);
  doc.rect(0, 8, W, 1.6, 'F');

  // 3. Outer & Inner Institutional Double Borders
  doc.setDrawColor(...palette.primary);
  doc.setLineWidth(1.4);
  doc.rect(9, 13, W - 18, H - 22, 'S');
  doc.setDrawColor(...palette.accent);
  doc.setLineWidth(0.5);
  doc.rect(12, 16, W - 24, H - 28, 'S');
  doc.setDrawColor(210, 214, 220);
  doc.setLineWidth(0.25);
  doc.rect(14, 18, W - 28, H - 32, 'S');

  // Corner ornamental marks
  const cs = 5;
  doc.setDrawColor(...palette.accent);
  doc.setLineWidth(0.9);
  const corners = [
    [12, 16, 1, 1],
    [W - 12, 16, -1, 1],
    [12, H - 12, 1, -1],
    [W - 12, H - 12, -1, -1],
  ];
  for (const [x, y, dx, dy] of corners) {
    doc.line(x, y, x + dx * cs, y);
    doc.line(x, y, x, y + dy * cs);
  }

  // 4. Subtle institutional watermark
  doc.saveGraphicsState();
  doc.setGState(doc.GState({ opacity: 0.045 }));
  doc.setTextColor(...palette.primary);
  doc.setFont('times', 'bold');
  doc.setFontSize(46);
  doc.text('MIAMI-DADE', W / 2, H / 2 - 4, { align: 'center', angle: 20 });
  doc.setFontSize(34);
  doc.text('PUBLIC SAFETY ACADEMY', W / 2, H / 2 + 12, { align: 'center', angle: 20 });
  doc.restoreGraphicsState();

  // 5. Three-Seal Header: State of Florida + City/County (by department) + Department Logo
  const jurisdiction = getJurisdictionSeal(deptKey);
  const customStateSeal = options?.brandAssets?.find((a) => a.asset_key === 'state_seal_FL')?.url;
  const customCitySeal = options?.brandAssets?.find((a) => a.asset_key === jurisdiction.assetKey)?.url;
  const customAcademyLogo = options?.brandAssets?.find((a) => a.asset_type === 'academy_logo')?.url;
  const customDeptLogo =
    options?.departmentLogoUrl ||
    options?.brandAssets?.find((a) => a.asset_type === 'department_seal' && a.department_id === cert.department_id)?.url ||
    options?.brandAssets?.find((a) => a.asset_type === 'department_logo' && a.department_id === cert.department_id)?.url;
  const customSignature = options?.brandAssets?.find((a) => a.asset_type === 'authorized_signature')?.url;

  const stateImg = await loadImageAsDataUrl(customStateSeal || DEFAULT_EMBLEMS.STATE_FL);
  const cityImg = await loadImageAsDataUrl(
    customCitySeal || (jurisdiction.code === 'MDPSA' ? customAcademyLogo : null) || DEFAULT_EMBLEMS[jurisdiction.code]
  );
  const deptImg = await loadImageAsDataUrl(customDeptLogo || DEFAULT_EMBLEMS[deptKey] || DEFAULT_EMBLEMS.MDPSA);
  const sigImg = await loadImageAsDataUrl(customSignature);

  // Left: State of Florida Seal
  if (stateImg) {
    doc.addImage(stateImg, stateImg.includes('image/png') ? 'PNG' : 'JPEG', 20, 22, 22, 22);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.4);
    doc.setTextColor(71, 85, 105);
    doc.text('STATE OF FLORIDA', 31, 46.5, { align: 'center' });
  }

  // Left-inner: City / County Seal (or MDPSA Academy for state agencies)
  if (cityImg) {
    doc.addImage(cityImg, cityImg.includes('image/png') ? 'PNG' : 'JPEG', 46, 22, 22, 22);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.1);
    doc.setTextColor(71, 85, 105);
    doc.text(jurisdiction.label.toUpperCase(), 57, 46.5, { align: 'center' });
  }

  // Right: Department Logo / Seal
  if (deptImg) {
    doc.addImage(deptImg, deptImg.includes('image/png') ? 'PNG' : 'JPEG', W - 44, 22, 24, 24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.4);
    doc.setTextColor(71, 85, 105);
    doc.text(deptKey === 'DEFAULT' ? 'MDPSA' : deptKey, W - 32, 48.2, { align: 'center' });
  } else if (deptKey === 'FHP') {
    drawVectorFhpCrest(doc, W - 32, 34, 12);
  } else if (deptKey === 'FDOT') {
    drawVectorFdotCrest(doc, W - 32, 34, 12);
  }

  // 6. Top Header Text
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...palette.secondary);
  doc.text(palette.headerLabel, W / 2 + 6, 28, { align: 'center' });

  doc.setFont('times', 'bold');
  doc.setFontSize(19.5);
  doc.setTextColor(...palette.primary);
  doc.text('MIAMI-DADE PUBLIC SAFETY ACADEMY', W / 2 + 6, 36.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(100, 116, 139);
  doc.text('OFFICE OF STANDARDS, TRAINING & CREDENTIAL VERIFICATION', W / 2 + 6, 42.5, { align: 'center' });

  // Accent rule
  doc.setDrawColor(...palette.accent);
  doc.setLineWidth(0.7);
  doc.line(70, 48, W - 70, 48);

  // 7. Certificate Title
  doc.setFont('times', 'italic');
  doc.setFontSize(13);
  doc.setTextColor(71, 85, 105);
  doc.text('Certificate of Professional Training', W / 2, 58, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text('THIS CREDENTIAL CERTIFIES THAT', W / 2, 68, { align: 'center' });

  // 8. Recipient Name
  doc.setFont('times', 'bold');
  doc.setFontSize(30);
  doc.setTextColor(15, 23, 42);
  doc.text(cert.holder_name, W / 2, 82, { align: 'center' });

  doc.setDrawColor(180, 188, 198);
  doc.setLineWidth(0.4);
  doc.line(68, 86, W - 68, 86);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Assigned Agency: ${cert.department_name || 'Inter-Agency Community Program'}`,
    W / 2,
    93,
    { align: 'center' }
  );

  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text('HAS SATISFACTORILY COMPLETED ALL ACADEMY REQUIREMENTS FOR', W / 2, 104, { align: 'center' });

  // 9. Certification Name & Tier
  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...palette.primary);
  doc.text(`${cert.certification_name} (${cert.certification_abbreviation})`, W / 2, 115, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...palette.accent);
  doc.text(cert.tier_name.toUpperCase(), W / 2, 123, { align: 'center' });

  // Status banner if NOT valid
  if (cert.effective_status !== 'VALID') {
    doc.setFillColor(185, 28, 28);
    doc.roundedRect(W / 2 - 34, 127, 68, 7.5, 1, 1, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(`STATUS: ${cert.effective_status}`, W / 2, 132.2, { align: 'center' });
  }

  // 10. Structured Metadata Strip
  const metaY = 144;
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(246, 247, 249);
  doc.rect(24, metaY - 6, W - 48, 17, 'FD');

  const cols = [
    { label: 'CERTIFICATE ID', value: cert.certificate_number, x: 52 },
    { label: 'ISSUE DATE', value: formatDateLong(cert.issued_at), x: 112 },
    { label: 'EXPIRATION DATE', value: formatDateLong(cert.expires_at), x: 168 },
    { label: 'REGISTRY STATUS', value: cert.effective_status, x: 224 },
  ];
  for (const col of cols) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(col.label, col.x, metaY - 0.5, { align: 'center' });
    doc.setFont('courier', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...(col.label === 'REGISTRY STATUS' && cert.effective_status !== 'VALID' ? [185, 28, 28] as [number, number, number] : [15, 23, 42] as [number, number, number]));
    doc.text(col.value, col.x, metaY + 6, { align: 'center' });
  }

  // 11. Signatures & QR Verification Block
  const sigY = 176;
  // Left signature (Issuing authority)
  if (sigImg) {
    doc.addImage(sigImg, sigImg.includes('image/png') ? 'PNG' : 'JPEG', 36, sigY - 14, 42, 12);
  } else {
    doc.setFont('times', 'italic');
    doc.setFontSize(14);
    doc.setTextColor(...palette.primary);
    doc.text(cert.authorized_signatory, 58, sigY - 3, { align: 'center' });
  }
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.line(26, sigY, 90, sigY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(cert.authorized_signatory, 58, sigY + 4.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(cert.signatory_title, 58, sigY + 8.5, { align: 'center' });

  // Center seal text / Issuing authority
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text('ISSUING AUTHORITY', W / 2, sigY - 5, { align: 'center' });
  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text(cert.issuing_authority, W / 2, sigY + 0.5, { align: 'center', maxWidth: 82 });

  // Right QR code
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    margin: 1,
    width: 240,
    color: { dark: '#0B1F3A', light: '#FFFFFF' },
  });
  doc.setDrawColor(203, 213, 225);
  doc.rect(W - 56, sigY - 17, 28, 28, 'S');
  doc.addImage(qrDataUrl, 'PNG', W - 55, sigY - 16, 26, 26);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(71, 85, 105);
  doc.text('SCAN TO VERIFY', W - 42, sigY + 14.5, { align: 'center' });

  // 12. Prominent Roleplay Disclaimer Footer
  doc.setFillColor(241, 245, 249);
  doc.rect(14, H - 22.5, W - 28, 8.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(153, 27, 27);
  doc.text(
    'ROLEPLAY – NOT AN OFFICIAL GOVERNMENT CREDENTIAL · FICTIONAL TRAINING RECORD ISSUED BY MDPSA',
    W / 2,
    H - 17.2,
    { align: 'center' }
  );

  doc.save(`${cert.certificate_number}.pdf`);
}
