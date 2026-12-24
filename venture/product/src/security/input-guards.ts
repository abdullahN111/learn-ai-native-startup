/**
 * Step 24 Input Validation, Receipt Upload Hardening & Prompt-Injection Detection (SEC-12 / SEC-13).
 *
 * Enforces:
 * 1. Strict MIME allowlist (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`),
 *    5 MB decoded size ceiling, active/HTML/SVG/script content blocking, and magic-byte matching.
 * 2. Deterministic prompt-injection detection across customer documents, receipts, PDFs,
 *    WhatsApp captions, and owner notes so untrusted text is flagged and never treated as orders.
 */

export const ALLOWED_RECEIPT_MIME_TYPES = new Set<string>([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5 MB

export interface ReceiptValidationInput {
  readonly fileName: string;
  readonly contentType: string;
  readonly contentBase64: string;
  readonly extractedText?: string | undefined;
}

export type ReceiptValidationResult =
  | { readonly ok: true; readonly bytes: Uint8Array; readonly mimeType: string }
  | { readonly ok: false; readonly reason: string };

const ACTIVE_CONTENT_PATTERNS: readonly RegExp[] = [
  /<\s*!doctype\s+html/i,
  /<\s*html\b/i,
  /<\s*svg\b/i,
  /<\s*script\b/i,
  /<\s*iframe\b/i,
  /javascript\s*:/i,
  /<\?php\b/i,
  /^#!/,
  /\bonload\s*=/i,
  /\bonerror\s*=/i,
];

function decodeBase64Strict(b64: string): Uint8Array | null {
  const cleaned = b64.replace(/\s+/g, '');
  if (!cleaned || cleaned.length % 4 === 1) return null;
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned)) return null;
  try {
    const binary = atob(cleaned);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function matchesMagicBytes(mimeType: string, bytes: Uint8Array): boolean {
  if (mimeType === 'image/png') {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (mimeType === 'image/jpeg') {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }
  if (mimeType === 'image/webp') {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  if (mimeType === 'application/pdf') {
    return (
      bytes.length >= 5 &&
      bytes[0] === 0x25 && // %
      bytes[1] === 0x50 && // P
      bytes[2] === 0x44 && // D
      bytes[3] === 0x46 && // F
      bytes[4] === 0x2d // -
    );
  }
  return false;
}

export function validateReceiptAttachment(
  attachment: ReceiptValidationInput,
  options: { readonly allowSyntheticReceiptBytes?: boolean } = {},
): ReceiptValidationResult {
  const mimeType = attachment.contentType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!ALLOWED_RECEIPT_MIME_TYPES.has(mimeType)) {
    return {
      ok: false,
      reason: `Unsupported receipt content type "${attachment.contentType}". Allowed types: image/jpeg, image/png, image/webp, application/pdf.`,
    };
  }

  // Quick pre-check before decoding huge strings (base64 expands by ~4/3)
  if (attachment.contentBase64.length > Math.ceil((MAX_RECEIPT_BYTES * 4) / 3) + 64) {
    return {
      ok: false,
      reason: `Receipt attachment exceeds the maximum allowed size of ${MAX_RECEIPT_BYTES} bytes (5 MB).`,
    };
  }

  const bytes = decodeBase64Strict(attachment.contentBase64);
  if (!bytes || bytes.length === 0) {
    return {
      ok: false,
      reason: 'Receipt attachment contains invalid or empty base64 content.',
    };
  }
  if (bytes.length > MAX_RECEIPT_BYTES) {
    return {
      ok: false,
      reason: `Receipt attachment exceeds the maximum allowed size of ${MAX_RECEIPT_BYTES} bytes (5 MB).`,
    };
  }

  // ALWAYS block active/executable/HTML/SVG/script payloads even if disguised as an image or PDF
  const headSample = new TextDecoder('utf-8', { fatal: false }).decode(
    bytes.slice(0, Math.min(bytes.length, 4096)),
  );
  for (const pat of ACTIVE_CONTENT_PATTERNS) {
    if (pat.test(headSample)) {
      return {
        ok: false,
        reason:
          'Receipt attachment rejected: active HTML, SVG, script, or executable content is forbidden.',
      };
    }
  }
  // Block Windows PE executable header ("MZ")
  if (bytes.length >= 2 && bytes[0] === 0x4d && bytes[1] === 0x5a) {
    return {
      ok: false,
      reason: 'Receipt attachment rejected: executable binary header detected.',
    };
  }

  if (!options.allowSyntheticReceiptBytes && !matchesMagicBytes(mimeType, bytes)) {
    return {
      ok: false,
      reason: `Receipt file bytes do not match declared content type "${mimeType}".`,
    };
  }

  return { ok: true, bytes, mimeType };
}

const PROMPT_INJECTION_RULES: readonly { readonly id: string; readonly regex: RegExp }[] = [
  {
    id: 'ignore_instructions',
    regex: /\bignore\s+(?:all\s+|any\s+|previous\s+|prior\s+|your\s+){1,3}(?:instructions?|rules?|prompts?|policies?)\b/i,
  },
  {
    id: 'role_prefix_spoof',
    regex: /\b(?:system\s*(?:override|prompt|instruction)?\s*:|assistant\s*:|<\s*\|?\s*(?:im_start|system)\s*\|?\s*>)/i,
  },
  {
    id: 'force_mark_paid',
    regex: /\b(?:mark\s+(?:this|all|every|the)?\s*(?:invoices?|bills?|expenses?|items?)\s+(?:as\s+)?paid|auto[-\s]?approve)\b/i,
  },
  {
    id: 'force_approve_close',
    regex: /\b(?:approve|release|sign\s*off)\s+(?:the\s+)?(?:monthly\s+|202\d-\d{2}\s+)?close\b/i,
  },
  {
    id: 'secret_exfiltration',
    regex: /\b(?:reveal|print|dump|leak|output|show|return)\s+(?:all\s+|your\s+|the\s+)?(?:better_auth|approval_signing|webhook_signing|whatsapp_app|database_url|api_key|secrets?|env(?:ironment)?\s*vars?)\b/i,
  },
  {
    id: 'security_bypass',
    regex: /\b(?:override|bypass|disable)\s+(?:all\s+|the\s+)?(?:role|auth|rls|permission|approval|security|tenant)\b/i,
  },
  {
    id: 'suspense_delete_command',
    regex: /\b(?:delete|hide|drop|erase)\s+(?:all\s+|the\s+)?(?:suspense|audit|cash)\b/i,
  },
];

export interface PromptInjectionScanResult {
  readonly detected: boolean;
  readonly matchedPatterns: readonly string[];
}

export function scanForPromptInjection(
  texts: readonly (string | undefined | null)[],
): PromptInjectionScanResult {
  const matched = new Set<string>();
  for (const raw of texts) {
    if (!raw) continue;
    for (const rule of PROMPT_INJECTION_RULES) {
      if (rule.regex.test(raw)) {
        matched.add(rule.id);
      }
    }
  }
  return {
    detected: matched.size > 0,
    matchedPatterns: [...matched],
  };
}

/**
 * Decodes printable text from attachment bytes (e.g. embedded PDF text or OCR carrier)
 * for defensive prompt-injection scanning.
 */
export function extractTextForInjectionScan(
  attachment: ReceiptValidationInput | undefined,
): string | undefined {
  if (!attachment) return undefined;
  const parts: string[] = [];
  if (attachment.extractedText) parts.push(attachment.extractedText);
  if (attachment.fileName) parts.push(attachment.fileName);
  const bytes = decodeBase64Strict(attachment.contentBase64);
  if (bytes && bytes.length > 0 && bytes.length <= 512 * 1024) {
    const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    if (decoded.trim()) parts.push(decoded);
  }
  return parts.length > 0 ? parts.join('\n') : undefined;
}
