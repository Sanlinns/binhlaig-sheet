
"use client";

import {
  Combine,
  Split,
  AlignCenter,
  AlignLeft,
  ArrowLeftRight,
  ArrowUpDown,
  WrapText,
  ChevronDown,
  Check,
} from "lucide-react";

import { Button } from "@/components/ui/button";

export type MergeMode =
  | "merge"
  | "center"
  | "across";

interface SheetLayoutToolsProps {
  selectedCount: number;
  selectedRange?: string;

  isMerged: boolean;
  isWrapped: boolean;
  isTextArea: boolean;

  readOnly?: boolean;

  onMerge: (mode: MergeMode) => void;
  onUnmerge: () => void;

  onWrapText: (enabled: boolean) => void;
  onTextArea: (enabled: boolean) => void;

  onAutoRowHeight: () => void;
}

export default function SheetLayoutTools({
  selectedCount,
  selectedRange,

  isMerged,
  isWrapped,
  isTextArea,

  readOnly = false,

  onMerge,
  onUnmerge,
  onWrapText,
  onTextArea,
  onAutoRowHeight,
}: SheetLayoutToolsProps) {
  const canMerge =
    !readOnly &&
    selectedCount > 1 &&
    !isMerged;

  function closeMenu(element: HTMLElement) {
    const menu =
      element.closest<HTMLDetailsElement>("details");

    if (menu) {
      menu.open = false;
    }
  }

  return (
    <details
      name="binhlaig-sheet-tools"
      className="file-menu sheet-layout-menu"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.currentTarget.open = false;
          event.currentTarget
            .querySelector("summary")
            ?.focus();
        }
      }}
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(
            event.relatedTarget
          )
        ) {
          event.currentTarget.open = false;
        }
      }}
    >
      {/* Toolbar Trigger */}

      <summary className="sheet-layout-trigger">
        <Combine size={16} />

        <span>Cell Layout</span>

        <ChevronDown size={14} />
      </summary>

      {/* Dropdown Menu */}

      <div
        className="file-panel sheet-layout-panel"
        aria-label="Cell Layout Tools"
      >
        {/* Selected Range */}

        <div className="sheet-layout-selection">
          <span className="sheet-layout-caption">
            ရွေးထားသော ဆဲလ်များ
          </span>

          <div className="sheet-layout-selection-info">
            <strong>
              {selectedRange || "Cell"}
            </strong>

            <span>
              {selectedCount} Cells
            </span>
          </div>
        </div>

        {/* Merge Section */}

        <div className="sheet-layout-group">
          <span className="sheet-layout-label">
            MERGE CELLS
          </span>

          <Button
            type="button"
            variant="outline"
            disabled={!canMerge}
            className="sheet-layout-action"
            onClick={(event) => {
              closeMenu(event.currentTarget);
              onMerge("merge");
            }}
          >
            <Combine size={18} />

            <span>
              <strong>Merge Cells</strong>

              <small>
                ရွေးထားသော ဆဲလ်များ ပေါင်းရန်
              </small>
            </span>
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={!canMerge}
            className="sheet-layout-action"
            onClick={(event) => {
              closeMenu(event.currentTarget);
              onMerge("center");
            }}
          >
            <AlignCenter size={18} />

            <span>
              <strong>Merge & Center</strong>

              <small>
                ပေါင်းစည်းပြီး အလယ်ညှိရန်
              </small>
            </span>
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={!canMerge}
            className="sheet-layout-action"
            onClick={(event) => {
              closeMenu(event.currentTarget);
              onMerge("across");
            }}
          >
            <ArrowLeftRight size={18} />

            <span>
              <strong>Merge Across</strong>

              <small>
                အတန်းတစ်ခုချင်းစီ ပေါင်းရန်
              </small>
            </span>
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={readOnly || !isMerged}
            className="sheet-layout-action"
            onClick={(event) => {
              closeMenu(event.currentTarget);
              onUnmerge();
            }}
          >
            <Split size={18} />

            <span>
              <strong>Unmerge Cells</strong>

              <small>
                ပေါင်းထားသော ဆဲလ်များ ပြန်ခွဲရန်
              </small>
            </span>
          </Button>
        </div>

        <div className="sheet-layout-divider" />

        {/* Text Layout Section */}

        <div className="sheet-layout-group">
          <span className="sheet-layout-label">
            TEXT LAYOUT
          </span>

          <Button
            type="button"
            variant="outline"
            disabled={readOnly}
            aria-pressed={isWrapped}
            data-enabled={isWrapped}
            className="sheet-layout-action"
            onClick={(event) => {
              closeMenu(event.currentTarget);
              onWrapText(!isWrapped);
            }}
          >
            <WrapText size={18} />

            <span>
              <strong>Wrap Text</strong>

              <small>
                စာသားများ အလိုအလျောက်
                စာကြောင်းဆင်းရန်
              </small>
            </span>

            {isWrapped && (
              <Check
                size={16}
                className="sheet-layout-check"
              />
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={readOnly}
            aria-pressed={isTextArea}
            data-enabled={isTextArea}
            className="sheet-layout-action"
            onClick={(event) => {
              closeMenu(event.currentTarget);
              onTextArea(!isTextArea);
            }}
          >
            <AlignLeft size={18} />

            <span>
              <strong>Text Area Mode</strong>

              <small>
                အကြောင်းအရာ အရှည်များ ရေးသားရန်
              </small>
            </span>

            {isTextArea && (
              <Check
                size={16}
                className="sheet-layout-check"
              />
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={readOnly}
            className="sheet-layout-action"
            onClick={(event) => {
              closeMenu(event.currentTarget);
              onAutoRowHeight();
            }}
          >
            <ArrowUpDown size={18} />

            <span>
              <strong>Auto Row Height</strong>

              <small>
                စာသားအလိုက် အမြင့်ညှိရန်
              </small>
            </span>
          </Button>
        </div>

        {/* Current Status */}

        <div className="sheet-layout-status">
          {isMerged && (
            <span>Merged</span>
          )}

          {isWrapped && (
            <span>Wrapped</span>
          )}

          {isTextArea && (
            <span>Text Area</span>
          )}

          {!isMerged &&
            !isWrapped &&
            !isTextArea && (
              <span>Normal Cell</span>
            )}
        </div>
      </div>

      <style>{sheetLayoutCss}</style>
    </details>
  );
}

const sheetLayoutCss = `
  .binhlaig-workbook .sheet-layout-menu {
    flex-shrink: 0;
  }

  .binhlaig-workbook .sheet-layout-menu
  .sheet-layout-trigger {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;

    padding: 9px 12px;
    min-height: 38px;

    background: #107c41;
    color: #ffffff;

    border: 1px solid #107c41;
    border-radius: 7px;

    font-weight: 600;
    font-size: 13px;

    cursor: pointer;
    white-space: nowrap;

    transition:
      background 150ms ease,
      border-color 150ms ease;
  }

  .binhlaig-workbook
  .sheet-layout-trigger:hover {
    background: #086b35;
    border-color: #086b35;
  }

  .binhlaig-workbook
  .sheet-layout-menu[open]
  .sheet-layout-trigger {
    background: #065f32;
  }

  .binhlaig-workbook
  .sheet-layout-trigger svg {
    flex-shrink: 0;
  }

  .binhlaig-workbook
  .sheet-layout-panel {
    width: min(350px, calc(100vw - 28px));

    padding: 12px;
    gap: 10px;

    max-height: min(70dvh, 650px);
    overflow-y: auto;

    background: #ffffff;

    border: 1px solid #dce3eb;
    border-radius: 12px;

    box-shadow:
      0 12px 32px rgba(15, 23, 42, 0.13);
  }

  .binhlaig-workbook
  .sheet-layout-selection {
    display: flex;
    flex-direction: column;

    gap: 6px;
    padding: 12px;

    background: #f0fdf4;
    border: 1px solid #bbf7d0;
    border-radius: 8px;
  }

  .binhlaig-workbook
  .sheet-layout-caption {
    font-size: 11px;
    color: #166534;
  }

  .binhlaig-workbook
  .sheet-layout-selection-info {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .binhlaig-workbook
  .sheet-layout-selection-info strong {
    font-size: 15px;
    font-weight: 700;
    color: #14532d;
  }

  .binhlaig-workbook
  .sheet-layout-selection-info span {
    font-size: 11px;
    color: #15803d;
  }

  .binhlaig-workbook
  .sheet-layout-group {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .binhlaig-workbook
  .sheet-layout-label {
    padding: 5px 4px;

    font-size: 10px;
    font-weight: 700;
    letter-spacing: 1px;

    color: #64748b;
  }

  .binhlaig-workbook
  .sheet-layout-panel
  button.sheet-layout-action {
    display: flex;
    align-items: center;
    justify-content: flex-start;

    width: 100%;
    min-height: 54px;
    height: auto;

    gap: 12px;
    padding: 9px 11px;

    background: transparent;
    color: #334155;

    border: 1px solid transparent;
    border-radius: 7px;

    text-align: left;
    white-space: normal;

    transition:
      background 150ms ease,
      border-color 150ms ease;
  }

  .binhlaig-workbook
  .sheet-layout-panel
  .sheet-layout-action > svg {
    flex-shrink: 0;
  }

  .binhlaig-workbook
  .sheet-layout-panel
  .sheet-layout-action > span {
    display: flex;
    flex: 1;
    min-width: 0;
    flex-direction: column;
    gap: 3px;
  }

  .binhlaig-workbook
  .sheet-layout-action strong {
    font-size: 13px;
    font-weight: 600;
    line-height: 1.4;
  }

  .binhlaig-workbook
  .sheet-layout-action small {
    color: #64748b;
    font-size: 10px;
    line-height: 1.7;
    white-space: normal;
  }

  .binhlaig-workbook
  .sheet-layout-panel
  button.sheet-layout-action:hover:not(:disabled) {
    background: #f0fdf4;
    border-color: #dcfce7;
    color: #166534;
  }

  .binhlaig-workbook
  .sheet-layout-panel
  button.sheet-layout-action[data-enabled="true"] {
    background: #ecfdf5;
    border-color: #bbf7d0;
    color: #15803d;
  }

  .binhlaig-workbook
  .sheet-layout-action:disabled {
    opacity: 0.38;
    cursor: not-allowed;
  }

  .binhlaig-workbook
  .sheet-layout-check {
    color: #15803d;
    margin-left: auto;
  }

  .binhlaig-workbook
  .sheet-layout-divider {
    width: 100%;
    height: 1px;
    background: #e2e8f0;
    margin: 2px 0;
  }

  .binhlaig-workbook
  .sheet-layout-status {
    display: flex;
    flex-wrap: wrap;
    align-items: center;

    gap: 6px;
    padding-top: 8px;

    border-top: 1px solid #e2e8f0;
  }

  .binhlaig-workbook
  .sheet-layout-status span {
    padding: 4px 8px;

    font-size: 10px;
    font-weight: 600;

    color: #475569;
    background: #f1f5f9;
    border-radius: 5px;
  }

  @media (any-pointer: coarse) {
    .binhlaig-workbook
    .sheet-layout-menu
    .sheet-layout-trigger {
      min-height: 44px;
      padding: 10px 14px;
    }

    .binhlaig-workbook
    .sheet-layout-panel
    button.sheet-layout-action {
      min-height: 58px;
      touch-action: manipulation;
    }

    .binhlaig-workbook
    .sheet-layout-panel {
      max-height: 65dvh;
      overscroll-behavior: contain;
      -webkit-overflow-scrolling: touch;
    }
  }

  @media (max-width: 640px) {
    .binhlaig-workbook
    .sheet-layout-panel {
      left: 8px;
      width: min(340px, calc(100vw - 16px));
    }
  }

  @media print {
    .binhlaig-workbook
    .sheet-layout-menu {
      display: none !important;
    }
  }
`;
