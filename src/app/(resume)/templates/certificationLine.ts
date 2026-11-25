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

/**
 * True when an expiry value means the certificate never expires ("Never expires", "Lifetime", "Permanent"). The one
 * rule for the editor's "Never expires" box and for every template, so a value the editor shows as never expiring is
 * never printed as a date.
 */
export const isNeverExpires = (value?: string): boolean => {
  const lower = (value ?? "").trim().toLowerCase();
  return lower.includes("never") || lower.includes("lifetime") || lower.includes("permanent");
};

/** True when an expiry value is a date to print: a never-expiring value (and an empty one) is not. */
export const hasExpiry = (value?: string): boolean => (value ?? "").trim() !== "" && !isNeverExpires(value);

export function certificationDetailParts(
  cert: CertificationLike,
  formatDate: (value?: string) => string = (value) => value || "",
): string[] {
  const parts: string[] = [];
  const issuer = (cert.issuer || cert.issuedBy || "").trim();
  if (issuer) parts.push(issuer);

  const issued = formatDate((cert.issueDate || cert.year || "").trim());
  const expiryRaw = (cert.expiryDate || "").trim();
  const expiry = hasExpiry(expiryRaw) ? formatDate(expiryRaw) : "";
  const dates = [issued, expiry].filter(Boolean).join(" – ");
  if (dates) parts.push(dates);

  const credentialId = (cert.credentialId || "").trim();
  if (credentialId) parts.push(`Credential ID: ${credentialId}`);
  return parts;
}
