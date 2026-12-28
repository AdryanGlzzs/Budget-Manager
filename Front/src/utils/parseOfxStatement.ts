import type { CsvTransactionImportError, CsvTransactionImportRow } from "./parseTransactionsCsv";

export interface OfxStatementImportResult {
  transactions: CsvTransactionImportRow[];
  errors: CsvTransactionImportError[];
}

function getTagValue(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>\\s*([^<\\r\\n]*)`, "i"));
  return match?.[1]?.trim() ?? "";
}

function decodeOfxText(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function parsePostedDate(value: string): string | null {
  const match = value.match(/^(\d{4})(\d{2})(\d{2})/);
  if (!match) return null;

  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    return null;
  }
  return `${year}-${month}-${day}`;
}

async function createImportKey(identity: unknown[]): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(identity));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `ofx:${hash}`;
}

export async function parseOfxStatement(content: string): Promise<OfxStatementImportResult> {
  const transactionStarts = Array.from(content.matchAll(/<STMTTRN(?:\s[^>]*)?>/gi)).slice(0, 501);
  if (transactionStarts.length === 0) {
    return { transactions: [], errors: [{ row: 1, message: "bankTransaction" }] };
  }

  const accountMatch = content.match(
    /<(?:BANKACCTFROM|CCACCTFROM)\b[\s\S]*?<ACCTID>\s*([^<\r\n]+)/i,
  );
  const accountId = accountMatch?.[1]?.trim() ?? "account-not-specified";
  const transactions: CsvTransactionImportRow[] = [];
  const errors: CsvTransactionImportError[] = [];
  const fallbackOccurrences = new Map<string, number>();

  for (let index = 0; index < transactionStarts.length; index += 1) {
    const start = transactionStarts[index].index ?? 0;
    const end = transactionStarts[index + 1]?.index ?? content.length;
    const block = content.slice(start, end);
    const rawAmount = Number(getTagValue(block, "TRNAMT"));
    const date = parsePostedDate(getTagValue(block, "DTPOSTED"));
    const fitId = getTagValue(block, "FITID");
    const name = decodeOfxText(
      getTagValue(block, "NAME") || getTagValue(block, "MEMO") || getTagValue(block, "TRNTYPE"),
    ).slice(0, 100);

    if (!Number.isFinite(rawAmount) || rawAmount === 0 || !date || !name) {
      errors.push({ row: index + 1, message: "bankTransaction" });
      continue;
    }

    const type = rawAmount > 0 ? "revenue" : "expense";
    const fallbackIdentity = [accountId, date, rawAmount.toFixed(2), name];
    const fallbackKey = JSON.stringify(fallbackIdentity);
    const occurrence = fallbackOccurrences.get(fallbackKey) ?? 0;
    fallbackOccurrences.set(fallbackKey, occurrence + 1);
    const importKey = await createImportKey(
      fitId
        ? ["ofx", accountId, fitId]
        : ["ofx-fallback", ...fallbackIdentity, occurrence],
    );

    transactions.push({
      name,
      category: "Outros",
      date,
      amount: Math.abs(rawAmount),
      color: type === "revenue" ? "#22C55E" : "#EF4444",
      type,
      status: true,
      importKey,
    });
  }

  return { transactions, errors };
}

export function decodeOfxFile(bytes: ArrayBuffer): string {
  const data = new Uint8Array(bytes);
  const header = new TextDecoder().decode(data.slice(0, 512));
  const charset = header.match(/CHARSET\s*:\s*([A-Z0-9_-]+)/i)?.[1]?.toLowerCase();
  const encoding = charset === "1252" || charset === "iso-8859-1"
    ? "windows-1252"
    : "utf-8";
  return new TextDecoder(encoding).decode(data);
}
