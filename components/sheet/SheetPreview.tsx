"use client";

import { useEffect, useState } from "react";
import {
  FileSpreadsheet,
  History,
} from "lucide-react";

type CellFont = {
  color?: string;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
};

type PreviewSheet = {
  name: string;
  cells: Record<string, string>;
  fills?: Record<string, string>;
  fonts?: Record<string, CellFont>;
  alignments?: Record<
    string,
    "left" | "center" | "right"
  >;
};

const STORAGE_KEY = "binhlaig-sheet-v1";

const columns = ["A", "B", "C", "D", "E", "F"];

const rows = [1, 2, 3, 4, 5, 6];

export default function SheetPreview() {
  const [sheets, setSheets] = useState<PreviewSheet[]>([]);

  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    function loadDraft() {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);

        if (!saved) {
          setSheets([]);
          return;
        }

        const parsed: unknown = JSON.parse(saved);

        // Existing SheetEditor storage uses Sheet[]
        const data = Array.isArray(parsed)
          ? parsed
          : [];

        const validSheets = data.filter(
          (sheet): sheet is PreviewSheet =>
            sheet !== null &&
            typeof sheet === "object" &&
            typeof sheet.name === "string" &&
            sheet.cells !== null &&
            typeof sheet.cells === "object" &&
            !Array.isArray(sheet.cells)
        );

        setSheets(validSheets);
      } catch {
        setSheets([]);
      } finally {
        setLoaded(true);
      }
    }

    loadDraft();

    window.addEventListener("focus", loadDraft);
    window.addEventListener("storage", loadDraft);
    window.addEventListener("pageshow", loadDraft);

    return () => {
      window.removeEventListener("focus", loadDraft);
      window.removeEventListener("storage", loadDraft);
      window.removeEventListener("pageshow", loadDraft);
    };
  }, []);

  const sheet = sheets[0];

  function cellValue(address: string) {
    const value = sheet?.cells?.[address];

    return typeof value === "string"
      ? value
      : "";
  }

  return (
    <div className="w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">

      {/* Preview Header */}

      <div className="flex items-center justify-between gap-2 bg-emerald-600 px-3 py-2 text-white">

        <div className="flex min-w-0 items-center gap-2">

          <FileSpreadsheet className="size-4 shrink-0" />

          <span className="truncate text-xs font-medium">
            {sheet?.name || "Binhlaig Sheet"}
          </span>

        </div>

        <span className="shrink-0 text-[10px] text-white/80">
          Local Draft
        </span>

      </div>

      {/* Spreadsheet Grid */}

      <div className="overflow-hidden">

        <table className="w-full table-fixed border-collapse text-[10px] sm:text-xs">

          <colgroup>

            <col className="w-7" />

            {columns.map((column) => (
              <col key={column} />
            ))}

          </colgroup>

          <thead>

            <tr className="bg-slate-100 dark:bg-slate-800">

              <th className="h-7 border-b border-r border-slate-200 dark:border-slate-700" />

              {columns.map((column) => (
                <th
                  key={column}
                  className="h-7 border-b border-r border-slate-200 font-normal text-slate-500 dark:border-slate-700 dark:text-slate-400"
                >
                  {column}
                </th>
              ))}

            </tr>

          </thead>

          <tbody>

            {rows.map((row) => (
              <tr key={row}>

                {/* Row Number */}

                <th className="h-8 border-b border-r border-slate-200 bg-slate-100 text-[10px] font-normal text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">

                  {row}

                </th>

                {/* Cell Data */}

                {columns.map((column) => {
                  const address = `${column}${row}`;

                  const value = cellValue(address);

                  const font = sheet?.fonts?.[address];

                  const fill = sheet?.fills?.[address];

                  const alignment =
                    sheet?.alignments?.[address];

                  return (
                    <td
                      key={address}
                      className="h-8 overflow-hidden border-b border-r border-slate-200 px-1 dark:border-slate-700"
                      style={{
                        backgroundColor: fill,

                        color: font?.color,

                        fontWeight: font?.bold
                          ? 700
                          : 400,

                        fontStyle: font?.italic
                          ? "italic"
                          : "normal",

                        textAlign: alignment ?? "left",

                        textDecoration: [
                          font?.underline && "underline",
                          font?.strike && "line-through",
                        ]
                          .filter(Boolean)
                          .join(" ") || undefined,
                      }}
                    >

                      <div
                        title={value}
                        className="truncate whitespace-nowrap"
                      >
                        {value}
                      </div>

                    </td>
                  );
                })}

              </tr>
            ))}

          </tbody>

        </table>

      </div>

      {/* Sheet Tabs */}

      <div className="flex items-center gap-2 overflow-hidden bg-slate-50 px-3 py-2 dark:bg-slate-800">

        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">

          {(sheets.length
            ? sheets.slice(0, 3)
            : [{ name: "စာရွက် ၁" }]
          ).map((item, index) => (

            <div
              key={`${item.name}-${index}`}
              className={`max-w-28 truncate rounded-md px-2 py-1 text-[10px] ${
                index === 0
                  ? "bg-emerald-500/10 font-semibold text-emerald-600 dark:text-emerald-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              {item.name}
            </div>

          ))}

        </div>

        {sheets.length > 3 && (
          <span className="text-[10px] text-slate-400">
            +{sheets.length - 3}
          </span>
        )}

      </div>

      {/* Status */}

      <div className="flex items-center gap-2 border-t border-slate-200 px-3 py-2 dark:border-slate-700">

        <History className="size-3 text-emerald-600" />

        <span className="text-[10px] text-slate-500 dark:text-slate-400">

          {!loaded
            ? "Loading preview..."
            : sheets.length
              ? `${sheets.length} Sheet${sheets.length > 1 ? "s" : ""} · Saved on this device`
              : "No saved draft"}

        </span>

      </div>

    </div>
  );
}