import { useRef, useState } from "react";
import { FileUp, Loader2, Upload, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { api } from "../services/api";
import { useToast } from "../contexts/ToastContext";
import { formatCurrency } from "../utils/formatCurrency";
import { formatDate } from "../utils/formatDate";
import {
  parseTransactionsCsv,
  type CsvDateFormat,
  type CsvTransactionImportError,
  type CsvTransactionImportRow,
} from "../utils/parseTransactionsCsv";
import { decodeOfxFile, parseOfxStatement } from "../utils/parseOfxStatement";

interface ImportTransactionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported: () => void;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 500;

const getPreferredDateFormat = (): CsvDateFormat => {
  const saved = localStorage.getItem("preferred_date_format");
  if (saved === "MM/DD/YYYY" || saved === "YYYY-MM-DD") return saved;
  return "DD/MM/YYYY";
};

export const ImportTransactionsModal = ({
  isOpen,
  onClose,
  onImported,
}: ImportTransactionsModalProps) => {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [transactions, setTransactions] = useState<CsvTransactionImportRow[]>([]);
  const [errors, setErrors] = useState<CsvTransactionImportError[]>([]);
  const [fatalError, setFatalError] = useState("");
  const [isImporting, setIsImporting] = useState(false);

  const reset = () => {
    setFileName("");
    setTransactions([]);
    setErrors([]);
    setFatalError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleClose = () => {
    if (isImporting) return;
    reset();
    onClose();
  };

  const handleFile = async (file?: File) => {
    reset();
    if (!file) return;

    const extension = file.name.toLowerCase().split(".").pop();
    if (extension !== "csv" && extension !== "ofx" && extension !== "qfx") {
      setFatalError(t("transactions.import.errors.csvOnly"));
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setFatalError(t("transactions.import.errors.fileTooLarge"));
      return;
    }

    try {
      const isOfx = extension === "ofx" || extension === "qfx";
      const result = isOfx
        ? await parseOfxStatement(decodeOfxFile(await file.arrayBuffer()))
        : parseTransactionsCsv(await file.text(), getPreferredDateFormat());
      const rowCount = result.transactions.length + result.errors.length;

      setFileName(file.name);
      setTransactions(result.transactions);
      setErrors(result.errors);
      if (rowCount > MAX_IMPORT_ROWS) {
        setFatalError(t("transactions.import.errors.tooManyRows", { limit: MAX_IMPORT_ROWS }));
      } else if (rowCount === 0) {
        setFatalError(t("transactions.import.errors.emptyFile"));
      }
    } catch (error) {
      console.error("Erro ao ler arquivo de importação:", error);
      setFatalError(t("transactions.import.errors.invalidCsv"));
    }
  };

  const handleImport = async () => {
    if (!transactions.length || errors.length || fatalError) return;

    try {
      setIsImporting(true);
      const response = await api.post("/transactions/import", { transactions });
      const importedCount = Number(response.data?.importedCount ?? transactions.length);
      const duplicateCount = Number(response.data?.duplicateCount ?? 0);
      showToast(
        duplicateCount > 0
          ? t("transactions.import.successWithDuplicates", { count: importedCount, duplicates: duplicateCount })
          : t("transactions.import.success", { count: importedCount }),
        "success",
      );
      reset();
      onClose();
      onImported();
    } catch (error) {
      console.error("Erro ao importar transações:", error);
      showToast(t("transactions.import.errors.importFailed"), "error");
    } finally {
      setIsImporting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label={t("transactions.import.close")}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={handleClose}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-transactions-title"
        className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-white/10 bg-[#0a0a1a] p-6 shadow-2xl sm:p-8"
      >
        <header className="mb-6 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <FileUp className="h-6 w-6 text-purple-400" />
            <div>
              <h2 id="import-transactions-title" className="text-xl font-bold">
                {t("transactions.import.title")}
              </h2>
              <p className="mt-1 text-sm text-gray-400">
                {t("transactions.import.subtitle")}
              </p>
            </div>
          </div>
          <button type="button" onClick={handleClose} className="text-gray-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="rounded-2xl border border-dashed border-white/20 bg-white/[0.03] p-6 text-center">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.ofx,.qfx,text/csv,application/x-ofx"
            className="hidden"
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
          <Upload className="mx-auto mb-3 h-7 w-7 text-gray-400" />
          <p className="mb-1 text-sm font-medium">{t("transactions.import.chooseFile")}</p>
          <p className="mb-4 text-xs text-gray-500">{t("transactions.import.fileLimit")}</p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/15"
          >
            {t("transactions.import.selectFile")}
          </button>
          {fileName && <p className="mt-3 break-all text-xs text-gray-400">{fileName}</p>}
        </div>

        {fatalError && (
          <p role="alert" className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
            {fatalError}
          </p>
        )}

        {errors.length > 0 && (
          <div role="alert" className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4">
            <p className="mb-2 text-sm font-semibold text-amber-200">
              {t("transactions.import.invalidRows", { count: errors.length })}
            </p>
            <ul className="max-h-28 space-y-1 overflow-y-auto text-xs text-amber-100/80">
              {errors.slice(0, 10).map((error) => (
                <li key={`${error.row}-${error.message}`}>
                  {t("transactions.import.rowError", {
                    row: error.row,
                    fields: error.message === "invalidHeaders"
                      ? t("transactions.import.errors.invalidHeaders")
                      : error.message === "bankTransaction"
                        ? t("transactions.import.errors.bankTransaction")
                      : error.message.split(",").map((field) => t(`transactions.import.fields.${field}`)).join(", "),
                  })}
                </li>
              ))}
              {errors.length > 10 && (
                <li>{t("transactions.import.moreErrors", { count: errors.length - 10 })}</li>
              )}
            </ul>
          </div>
        )}

        {transactions.length > 0 && (
          <div className="mt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{t("transactions.import.preview")}</h3>
              <span className="text-xs text-gray-400">
                {t("transactions.import.validRows", { count: transactions.length })}
              </span>
            </div>
            <div className="max-h-64 overflow-auto rounded-xl border border-white/10">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead className="sticky top-0 bg-[#111122] text-gray-400">
                  <tr>
                    <th className="px-3 py-2">{t("transactions.table.transaction")}</th>
                    <th className="px-3 py-2">{t("transactions.table.category")}</th>
                    <th className="px-3 py-2">{t("transactions.table.dateTime")}</th>
                    <th className="px-3 py-2">{t("transactions.table.amount")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {transactions.slice(0, 20).map((transaction, index) => (
                    <tr key={`${transaction.date}-${index}`} className="text-gray-300">
                      <td className="max-w-48 truncate px-3 py-2">{transaction.name}</td>
                      <td className="px-3 py-2">{transaction.category}</td>
                      <td className="whitespace-nowrap px-3 py-2">{formatDate(transaction.date)}</td>
                      <td className="whitespace-nowrap px-3 py-2">{formatCurrency(transaction.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {transactions.length > 20 && (
                <p className="bg-white/[0.03] px-3 py-2 text-center text-xs text-gray-400">
                  {t("transactions.import.morePreview", { count: transactions.length - 20 })}
                </p>
              )}
            </div>
          </div>
        )}

        <footer className="mt-6 flex justify-end gap-3 border-t border-white/5 pt-5">
          <button
            type="button"
            onClick={handleClose}
            disabled={isImporting}
            className="rounded-xl px-4 py-2.5 text-sm text-gray-300 hover:bg-white/10 disabled:opacity-50"
          >
            {t("transactions.import.cancel")}
          </button>
          <button
            type="button"
            onClick={() => void handleImport()}
            disabled={isImporting || transactions.length === 0 || errors.length > 0 || Boolean(fatalError)}
            className="flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isImporting && <Loader2 className="h-4 w-4 animate-spin" />}
            {isImporting
              ? t("transactions.import.importing")
              : t("transactions.import.importButton", { count: transactions.length })}
          </button>
        </footer>
      </section>
    </div>
  );
};
