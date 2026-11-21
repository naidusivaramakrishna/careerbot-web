/**
 * The comma-separated details printed after a certification's name in the preview:
 *   Issuer, Year – Expiry, Credential ID: X
 * Same shape the PDF export prints (backend `_pdf_certification_comma_line`), so the preview and the download agree.
 * Empty fields are left out; "Never expires" is not printed as a date.
 */
export interface CertificationLike {
  issuer?: string;
  issuedBy?: string;
  issueDate?: string;
  year?: string;
  expiryDate?: string;
  credentialId?: string;
}

const NEVER_EXPIRES = new Set(["", "never", "never expires"]);

/** True when an expiry value is a date to print: "Never expires" (and an empty value) is not one. */
export const hasExpiry = (value?: string): boolean => !NEVER_EXPIRES.has((value || "").trim().toLowerCase());

export function certificationDetailParts(
  cert: CertificationLike,
  formatDate: (value?: string) => string = (value) => value || "",
): string[] {
  const parts: string[] = [];
  const issuer = (cert.issuer || cert.issuedBy || "").trim();
  if (issuer) parts.push(issuer);

  const issued = formatDate((cert.issueDate || cert.year || "").trim());
  const expiryRaw = (cert.expiryDate || "").trim();
  const expiry = NEVER_EXPIRES.has(expiryRaw.toLowerCase()) ? "" : formatDate(expiryRaw);
  const dates = [issued, expiry].filter(Boolean).join(" – ");
  if (dates) parts.push(dates);

  const credentialId = (cert.credentialId || "").trim();
  if (credentialId) parts.push(`Credential ID: ${credentialId}`);
  return parts;
}
