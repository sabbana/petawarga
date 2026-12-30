export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="id">
<body style="margin:0;padding:24px;background:#F7F9F8;font-family:system-ui,-apple-system,sans-serif;color:#172E26;">
  <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #DFE7E2;border-radius:12px;padding:24px;">
    <p style="margin:0 0 12px;font-size:15px;font-weight:700;color:#176448;">PetaWarga</p>
    <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;">${escapeHtml(title)}</h1>
    ${bodyHtml}
    <p style="margin:24px 0 0;font-size:12px;color:#52665E;">Abaikan email ini jika Anda tidak merasa melakukan permintaan tersebut.</p>
  </div>
</body>
</html>`;
}

export function buildVerifyEmailTemplate(displayName: string, verifyUrl: string) {
  const safeName = escapeHtml(displayName);
  const safeUrl = escapeHtml(verifyUrl);
  return {
    subject: 'Verifikasi email PetaWarga Anda',
    text: `Halo ${displayName},\n\nKlik tautan berikut untuk memverifikasi email akun PetaWarga Anda (berlaku 24 jam):\n${verifyUrl}\n`,
    html: wrapEmailLayout(
      'Verifikasi email Anda',
      `<p style="margin:0 0 16px;font-size:14px;line-height:1.6;">Halo ${safeName}, silakan konfirmasi alamat email akun PetaWarga Anda. Tautan ini berlaku selama <strong>24 jam</strong>.</p>
       <p style="margin:0 0 16px;"><a href="${safeUrl}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#176448;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;">Verifikasi Email</a></p>
       <p style="margin:0;font-size:12px;color:#52665E;word-break:break-all;">${safeUrl}</p>`,
    ),
  };
}

export function buildPasswordResetTemplate(displayName: string, resetUrl: string) {
  const safeName = escapeHtml(displayName);
  const safeUrl = escapeHtml(resetUrl);
  return {
    subject: 'Reset kata sandi PetaWarga',
    text: `Halo ${displayName},\n\nKlik tautan berikut untuk mengatur ulang kata sandi PetaWarga Anda (berlaku 30 menit):\n${resetUrl}\n`,
    html: wrapEmailLayout(
      'Reset kata sandi',
      `<p style="margin:0 0 16px;font-size:14px;line-height:1.6;">Halo ${safeName}, kami menerima permintaan reset kata sandi akun PetaWarga Anda. Tautan ini hanya berlaku <strong>30 menit</strong> dan sekali pakai.</p>
       <p style="margin:0 0 16px;"><a href="${safeUrl}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#176448;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;">Atur Ulang Kata Sandi</a></p>
       <p style="margin:0;font-size:12px;color:#52665E;word-break:break-all;">${safeUrl}</p>`,
    ),
  };
}

export function buildWorkspaceInviteTemplate(
  workspaceName: string,
  roleLabel: string,
  acceptUrl: string,
  expiresAtIso: string,
) {
  const safeWs = escapeHtml(workspaceName);
  const safeRole = escapeHtml(roleLabel);
  const safeUrl = escapeHtml(acceptUrl);
  const safeExp = escapeHtml(new Date(expiresAtIso).toLocaleString('id-ID'));
  return {
    subject: `Undangan bergabung ke ${workspaceName} — PetaWarga`,
    text: `Anda diundang bergabung ke workspace "${workspaceName}" di PetaWarga sebagai ${roleLabel}.\n\nTautan sekali pakai (berlaku hingga ${safeExp}):\n${acceptUrl}\n`,
    html: wrapEmailLayout(
      `Undangan workspace: ${workspaceName}`,
      `<p style="margin:0 0 16px;font-size:14px;line-height:1.6;">Anda diundang bergabung ke workspace <strong>${safeWs}</strong> di PetaWarga dengan peran <strong>${safeRole}</strong>. Tautan ini sekali pakai dan berlaku hingga ${safeExp}.</p>
       <p style="margin:0 0 16px;"><a href="${safeUrl}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#176448;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;">Terima Undangan</a></p>
       <p style="margin:0;font-size:12px;color:#52665E;word-break:break-all;">${safeUrl}</p>`,
    ),
  };
}

export function buildIncidentReportAlertTemplate(input: {
  workspaceName: string;
  categoryLabel: string;
  severityLabel: string;
  title: string;
  waterDepthCm: number | null;
  reporterLabel: string | null;
  sourceLabel: string;
  reviewUrl: string;
  isTest?: boolean;
}) {
  const safeWs = escapeHtml(input.workspaceName);
  const safeCat = escapeHtml(input.categoryLabel);
  const safeSev = escapeHtml(input.severityLabel);
  const safeTitle = escapeHtml(input.title);
  const safeSource = escapeHtml(input.sourceLabel);
  const safeReporter = input.reporterLabel ? escapeHtml(input.reporterLabel) : null;
  const safeUrl = escapeHtml(input.reviewUrl);
  const depthText = input.waterDepthCm !== null ? ` (±${input.waterDepthCm} cm)` : '';

  const prefix = input.isTest ? '[TES] ' : '';
  return {
    subject: `${prefix}Laporan baru menunggu cek: ${input.title} — ${input.workspaceName}`,
    text: `${prefix}Laporan baru menunggu verifikasi pengurus di workspace "${input.workspaceName}":\n- Judul: ${input.title}${depthText}\n- Kategori: ${input.categoryLabel} (${input.severityLabel})\n- Sumber: ${input.sourceLabel}${input.reporterLabel ? `\n- Pelapor (khusus pengurus): ${input.reporterLabel}` : ''}\n\nTinjau & verifikasi di peta:\n${input.reviewUrl}\n`,
    html: wrapEmailLayout(
      `${prefix}Laporan baru menunggu cek`,
      `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;">Ada laporan kejadian baru di workspace <strong>${safeWs}</strong> yang menunggu pengecekan pengurus sebelum tampil ke publik:</p>
       <div style="margin:0 0 16px;padding:12px 14px;border-radius:8px;background:#F7F9F8;border:1px solid #DFE7E2;font-size:13.5px;line-height:1.6;">
         <div><strong>${safeTitle}${escapeHtml(depthText)}</strong></div>
         <div style="color:#52665E;">${safeCat} · Keparahan: ${safeSev}</div>
         <div style="color:#52665E;">Sumber: ${safeSource}${safeReporter ? ` · Pelapor: <strong>${safeReporter}</strong>` : ''}</div>
       </div>
       <p style="margin:0 0 16px;"><a href="${safeUrl}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#176448;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;">Tinjau & Verifikasi di Peta</a></p>
       <p style="margin:0;font-size:12px;color:#52665E;word-break:break-all;">${safeUrl}</p>`,
    ),
  };
}
