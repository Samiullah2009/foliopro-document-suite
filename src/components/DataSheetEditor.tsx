import React, { useMemo, useState } from 'react';
import { Code, Plus, Table as TableIcon, Trash2 } from 'lucide-react';
import { parseCsv, serializeCsv } from '../engines/textFormats';
import { countWordsFromText, DocumentRecord } from '../types/document';

interface DataSheetEditorProps {
  doc: DocumentRecord;
  onUpdate: (patch: Partial<DocumentRecord>) => void;
}

export const DataSheetEditor: React.FC<DataSheetEditorProps> = ({ doc, onUpdate }) => {
  const isCsv = doc.format === 'csv';
  const [rawMode, setRawMode] = useState(!isCsv);
  const [jsonError, setJsonError] = useState('');

  const rows = useMemo(() => (isCsv ? parseCsv(doc.plainContent || '') : []), [isCsv, doc.plainContent]);

  const updatePlain = (nextText: string) => {
    onUpdate({
      plainContent: nextText,
      wordCount: countWordsFromText(nextText),
      sizeBytes: new Blob([nextText]).size,
    });
  };

  const updateCell = (rIdx: number, cIdx: number, val: string) => {
    const next = rows.map((r, ri) => (ri === rIdx ? r.map((c, ci) => (ci === cIdx ? val : c)) : r));
    updatePlain(serializeCsv(next));
  };

  const addRow = () => {
    const cols = rows[0]?.length || 3;
    const next = [...rows, Array.from({ length: cols }, () => '')];
    updatePlain(serializeCsv(next));
  };

  const addCol = () => {
    const next = rows.map((r, ri) => [...r, ri === 0 ? `Col ${r.length + 1}` : '']);
    updatePlain(serializeCsv(next));
  };

  const removeRow = (rIdx: number) => {
    if (rows.length <= 1) return;
    updatePlain(serializeCsv(rows.filter((_, idx) => idx !== rIdx)));
  };

  const formatJson = () => {
    try {
      const parsed = JSON.parse(doc.plainContent || '{}');
      updatePlain(JSON.stringify(parsed, null, 2));
      setJsonError('');
    } catch (err) {
      setJsonError(err instanceof Error ? err.message : 'Invalid JSON');
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {isCsv ? (
            <>
              <button
                type="button"
                onClick={() => setRawMode((v) => !v)}
                className="min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5"
              >
                {rawMode ? <TableIcon className="w-4 h-4" /> : <Code className="w-4 h-4" />}
                {rawMode ? 'Grid View' : 'Raw CSV'}
              </button>
              {!rawMode && (
                <>
                  <button
                    type="button"
                    onClick={addRow}
                    className="min-h-[38px] px-3 rounded-lg bg-blue-600 text-white text-xs font-medium flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Row
                  </button>
                  <button
                    type="button"
                    onClick={addCol}
                    className="min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Column
                  </button>
                </>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={formatJson}
              className="min-h-[38px] px-3 rounded-lg bg-blue-600 text-white text-xs font-medium"
            >
              Prettify &amp; Validate JSON
            </button>
          )}
        </div>

        <span className="text-xs font-code tabular-nums text-slate-500">
          {isCsv ? `${rows.length} rows × ${rows[0]?.length || 0} cols` : 'JSON Editor'}
        </span>
      </div>

      {jsonError && (
        <div className="bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 px-4 py-1.5 text-xs">
          {jsonError}
        </div>
      )}

      {rawMode || !isCsv ? (
        <textarea
          value={doc.plainContent || ''}
          onChange={(e) => updatePlain(e.target.value)}
          spellCheck={false}
          className="flex-1 w-full p-5 font-code text-sm bg-white dark:bg-black text-slate-900 dark:text-slate-100 outline-none resize-none leading-relaxed"
        />
      ) : (
        <div className="flex-1 overflow-auto p-4 bg-slate-50 dark:bg-black">
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950">
            <table className="w-full border-collapse text-sm">
              <tbody>
                {rows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className={
                      rIdx === 0
                        ? 'bg-slate-100/80 dark:bg-neutral-900 font-semibold'
                        : 'border-t border-slate-200 dark:border-slate-800'
                    }
                  >
                    <td className="w-10 text-center text-xs font-code tabular-nums text-slate-400 border-r border-slate-200 dark:border-slate-800">
                      {rIdx + 1}
                    </td>
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="border-r border-slate-200 dark:border-slate-800 min-w-[130px]">
                        <input
                          type="text"
                          value={cell}
                          onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                          className="w-full px-3 py-2 bg-transparent outline-none focus:bg-blue-50/50 dark:focus:bg-blue-950/30 text-sm"
                        />
                      </td>
                    ))}
                    <td className="w-10 text-center">
                      <button
                        type="button"
                        onClick={() => removeRow(rIdx)}
                        disabled={rows.length <= 1}
                        className="p-2 text-slate-400 hover:text-rose-600 disabled:opacity-20"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
