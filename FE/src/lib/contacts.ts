// Parse phone-contact exports (.vcf from iPhone/Android, .csv from Google Contacts)
// and keep only the contacts you saved as customers, e.g. "CUST Ramesh", "cust-ramesh", "Customer Ramesh".

export interface PhoneContact {
  name: string;
  phone: string; // 10-digit Indian mobile
}

export interface ParsedContacts {
  matched: PhoneContact[]; // saved with the CUST / customer prefix
  skipped: number; // contacts without the prefix (family, vendors, ...)
  invalid: number; // prefix matched but no valid mobile number
  total: number;
}

// "CUST Ramesh", "cust-Ramesh", "Customer: Ramesh", "CUSTOMER_Ramesh"
// "(?![a-z])" stops words like "Custard" or "Customs" from matching.
const PREFIX = /^\s*(customer|cust)(?![a-z])[\s\-_:.]*/i;

export const stripPrefix = (name: string) => name.replace(PREFIX, "").trim();
export const hasPrefix = (name: string) => PREFIX.test(name);

export const toTenDigits = (p: string) => p.replace(/\D/g, "").slice(-10);
export const isIndianMobile = (p: string) => /^[6-9]\d{9}$/.test(p);

// ── vCard ─────────────────────────────────────────────────────────────────────
const decodeQP = (v: string) => {
  try {
    const bytes = v
      .replace(/=\r?\n/g, "")
      .split(/(=[0-9A-F]{2})/i)
      .flatMap((part) =>
        /^=[0-9A-F]{2}$/i.test(part)
          ? [parseInt(part.slice(1), 16)]
          : Array.from(new TextEncoder().encode(part)),
      );
    return new TextDecoder("utf-8").decode(new Uint8Array(bytes));
  } catch {
    return v;
  }
};

const parseVCard = (text: string): { name: string; phones: string[] }[] => {
  // unfold wrapped lines
  const lines = text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const cards: { name: string; phones: string[] }[] = [];
  let cur: { name: string; phones: string[] } | null = null;

  for (const line of lines) {
    const up = line.toUpperCase();
    if (up.startsWith("BEGIN:VCARD")) cur = { name: "", phones: [] };
    else if (up.startsWith("END:VCARD")) {
      if (cur) cards.push(cur);
      cur = null;
    } else if (cur) {
      const idx = line.indexOf(":");
      if (idx < 0) continue;
      const key = line.slice(0, idx).toUpperCase();
      let value = line.slice(idx + 1);
      if (key.includes("QUOTED-PRINTABLE")) value = decodeQP(value);
      if (key.startsWith("FN")) cur.name = value.trim();
      else if (key.startsWith("N") && !cur.name && !key.startsWith("NOTE") && !key.startsWith("NICK"))
        cur.name = value.split(";").filter(Boolean).reverse().join(" ").trim();
      else if (key.startsWith("TEL")) cur.phones.push(value.trim());
    }
  }
  return cards;
};

// ── CSV ───────────────────────────────────────────────────────────────────────
const parseCSV = (text: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
};

const parseCSVContacts = (text: string): { name: string; phones: string[] }[] => {
  const rows = parseCSV(text.replace(/^\uFEFF/, ""));
  if (rows.length < 2) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (re: RegExp) => header.map((h, i) => (re.test(h) ? i : -1)).filter((i) => i >= 0);

  const nameCols = col(/^(name|display name|full name)$/);
  const firstCols = col(/^(first name|given name)$/);
  const midCols = col(/^(middle name|additional name)$/);
  const lastCols = col(/^(last name|family name)$/);
  // Google: "Phone 1 - Value"; Outlook: "Mobile Phone"; others: "Phone", "Mobile"
  const phoneCols = col(/(phone.*value|mobile|phone|number)/).filter(
    (i) => !/label|type/.test(header[i]),
  );

  return rows.slice(1).map((r) => {
    const pick = (cols: number[]) => cols.map((i) => r[i]?.trim()).find(Boolean) ?? "";
    const name =
      pick(nameCols) || [pick(firstCols), pick(midCols), pick(lastCols)].filter(Boolean).join(" ");
    const phones = phoneCols
      .flatMap((i) => (r[i] ?? "").split(/:::|,|;/))
      .map((p) => p.trim())
      .filter(Boolean);
    return { name, phones };
  });
};

// ── Public ────────────────────────────────────────────────────────────────────
export const parseContactFile = async (file: File): Promise<ParsedContacts> => {
  const text = await file.text();
  const isVcf = /\.vcf$/i.test(file.name) || /BEGIN:VCARD/i.test(text.slice(0, 200));
  const raw = isVcf ? parseVCard(text) : parseCSVContacts(text);

  const seen = new Set<string>();
  const matched: PhoneContact[] = [];
  let skipped = 0;
  let invalid = 0;

  for (const c of raw) {
    if (!hasPrefix(c.name)) {
      skipped++;
      continue;
    }
    const phone = c.phones.map(toTenDigits).find(isIndianMobile);
    if (!phone) {
      invalid++;
      continue;
    }
    if (seen.has(phone)) continue;
    seen.add(phone);
    matched.push({ name: stripPrefix(c.name), phone });
  }
  return { matched, skipped, invalid, total: raw.length };
};
