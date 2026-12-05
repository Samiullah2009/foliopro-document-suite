import React, { useState } from 'react';
import {
  BatteryCharging,
  BookOpen,
  Check,
  Download,
  Maximize2,
  Moon,
  Smartphone,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { AppSettings, purgeTransientCaches } from '../engines/storage';
import { DocFormat, DocumentRecord, FORMAT_META, ThemeMode } from '../types/document';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface CreateModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (title: string, format: DocFormat, template: string) => void;
}

export const CreateDocumentModal: React.FC<CreateModalProps> = ({ open, onClose, onCreate }) => {
  const [title, setTitle] = useState('Untitled Document');
  const [format, setFormat] = useState<DocFormat>('docx');
  const [template, setTemplate] = useState('blank');

  if (!open) return null;

  const formats: DocFormat[] = [
    'docx',
    'xlsx',
    'pptx',
    'pdf',
    'md',
    'ods',
    'csv',
    'rtf',
    'txt',
    'html',
    'json',
  ];

  const templates =
    format === 'pptx'
      ? [
          { id: 'blank', label: 'Investor Pitch Deck (3 Slides)' },
          { id: 'report', label: 'Quarterly Review Deck' },
        ]
      : format === 'xlsx' || format === 'ods' || format === 'csv'
      ? [
          { id: 'budget', label: 'Monthly Budget & Variance (=SUM Formulas)' },
          { id: 'sales', label: 'Quarterly Sales Pipeline Tracker' },
          { id: 'blank', label: 'Empty 24×8 Worksheet' },
        ]
      : [
          { id: 'blank', label: 'Blank Canvas' },
          { id: 'report', label: 'Executive Report' },
          { id: 'meeting', label: 'Meeting Notes & Action Items' },
          { id: 'invoice', label: 'Client Invoice / Proposal' },
        ];

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Create New Document</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-900"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1.5">Document Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-neutral-900 text-sm outline-none focus:border-blue-600"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-2">Target Format</label>
          <div className="grid grid-cols-3 gap-2">
            {formats.map((f) => {
              const active = format === f;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    setFormat(f);
                    setTemplate('blank');
                  }}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="text-xs font-bold" style={{ color: FORMAT_META[f].color }}>
                    .{f}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{FORMAT_META[f].label}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1.5">Starter Template</label>
          <select
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-neutral-900 text-sm"
          >
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onCreate(title.trim() || 'Untitled Document', format, template);
              onClose();
            }}
            className="min-h-[44px] px-5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
          >
            Create Document
          </button>
        </div>
      </div>
    </div>
  );
};

interface ExportModalProps {
  doc: DocumentRecord | null;
  onClose: () => void;
  onExport: (doc: DocumentRecord, target: DocFormat) => Promise<void>;
}

export const ExportModal: React.FC<ExportModalProps> = ({ doc, onClose, onExport }) => {
  const [busy, setBusy] = useState<DocFormat | null>(null);
  if (!doc) return null;

  const targets: DocFormat[] =
    doc.category === 'pdf'
      ? ['pdf']
      : doc.category === 'presentation'
      ? ['pptx', 'pdf', 'md', 'txt']
      : doc.category === 'spreadsheet'
      ? doc.format === 'json'
        ? ['json']
        : ['xlsx', 'ods', 'csv', 'pdf']
      : ['docx', 'pdf', 'md', 'html', 'rtf', 'txt'];

  const handleRun = async (fmt: DocFormat) => {
    setBusy(fmt);
    try {
      await onExport(doc, fmt);
      onClose();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Export &amp; Convert</h2>
            <p className="text-xs text-slate-500 truncate max-w-[260px]">{doc.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-900"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {targets.map((fmt) => {
            const meta = FORMAT_META[fmt];
            return (
              <button
                key={fmt}
                type="button"
                disabled={busy !== null}
                onClick={() => handleRun(fmt)}
                className="min-h-[52px] px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-600 flex items-center justify-between transition-colors"
              >
                <div className="text-left">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {meta.label} ({meta.ext})
                  </div>
                  <div className="text-xs text-slate-500">
                    {fmt === doc.format ? 'Native format export' : `Convert ${doc.format.toUpperCase()} to ${fmt.toUpperCase()}`}
                  </div>
                </div>
                <Download className="w-4 h-4 text-blue-600 shrink-0" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface DisplayModalProps {
  open: boolean;
  settings: AppSettings;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onClose: () => void;
}

export const DisplayPowerModal: React.FC<DisplayModalProps> = ({
  open,
  settings,
  onUpdate,
  onClose,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIosTip, setShowIosTip] = useState(false);
  const [cacheNote, setCacheNote] = useState('');

  if (!open) return null;

  const themes: Array<{ id: ThemeMode; label: string; desc: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'daylight', label: 'Vibrant Daylight', desc: 'Crisp high-legibility canvas', icon: Sun },
    { id: 'paper', label: 'Warm Paper', desc: 'Low-glare editorial sepia', icon: BookOpen },
    { id: 'oled', label: 'OLED Pitch Black', desc: 'True #000000 for 1000mAh battery', icon: Moon },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Display &amp; Power Saver</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-900"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-500">Surface Theme</div>
          {themes.map((t) => {
            const Icon = t.icon;
            const active = settings.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onUpdate({ theme: t.id })}
                className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between text-left ${
                  active
                    ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/40'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className="w-4 h-4 text-blue-600" />
                  <div>
                    <div className="text-sm font-semibold">{t.label}</div>
                    <div className="text-xs text-slate-500">{t.desc}</div>
                  </div>
                </div>
                {active && <Check className="w-4 h-4 text-blue-600" />}
              </button>
            );
          })}
        </div>

        <div className="pt-1 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <button
            type="button"
            onClick={() =>
              onUpdate({
                powerProfile: settings.powerProfile === 'ultra_saver' ? 'balanced' : 'ultra_saver',
                theme: settings.powerProfile === 'balanced' ? 'oled' : settings.theme,
              })
            }
            className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between text-left ${
              settings.powerProfile === 'ultra_saver'
                ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex items-center gap-3">
              <BatteryCharging className="w-5 h-5 text-emerald-600" />
              <div>
                <div className="text-sm font-semibold">1 GB RAM / 1000 mAh Ultra Saver</div>
                <div className="text-xs text-slate-500">
                  Caps canvas DPR to 1.0x, disables blurs &amp; animations, enables OLED black
                </div>
              </div>
            </div>
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {settings.powerProfile === 'ultra_saver' ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onUpdate({ immersiveAutoHide: !settings.immersiveAutoHide })}
            className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between text-left ${
              settings.immersiveAutoHide
                ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex items-center gap-3">
              <Maximize2 className="w-4 h-4 text-blue-600" />
              <div>
                <div className="text-sm font-semibold">Immersive Fullscreen Auto-Hide</div>
                <div className="text-xs text-slate-500">
                  Hides status &amp; nav bars after 2.5s; swipe down from top edge to reveal
                </div>
              </div>
            </div>
            <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
              {settings.immersiveAutoHide ? 'ON' : 'OFF'}
            </span>
          </button>

          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Reader Font Size</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onUpdate({ fontSizePx: Math.max(13, settings.fontSizePx - 1) })}
                className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-200 dark:border-slate-800 text-sm font-semibold"
              >
                -
              </button>
              <span className="text-xs font-code tabular-nums w-10 text-center">
                {settings.fontSizePx}px
              </span>
              <button
                type="button"
                onClick={() => onUpdate({ fontSizePx: Math.min(22, settings.fontSizePx + 1) })}
                className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-200 dark:border-slate-800 text-sm font-semibold"
              >
                +
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              const cleared = await purgeTransientCaches();
              setCacheNote(
                cleared > 0
                  ? `Purged ${cleared} cache bucket${cleared > 1 ? 's' : ''} cleanly`
                  : 'Zero bloat — no stale temp caches active'
              );
            }}
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-neutral-900 flex items-center justify-center gap-2"
          >
            <Trash2 className="w-4 h-4 text-slate-500" />
            {cacheNote || 'Clear Temp Cache & Free Storage'}
          </button>

          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={install}
              className="w-full min-h-[44px] rounded-xl bg-blue-600 text-white text-sm font-semibold flex items-center justify-center gap-2"
            >
              <Smartphone className="w-4 h-4" />
              Install Offline App
            </button>
          )}

          {!isInstalled && isIOS && (
            <button
              type="button"
              onClick={() => setShowIosTip((v) => !v)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium"
            >
              {showIosTip ? 'Tap Share → Add to Home Screen in Safari' : 'Install on iPhone / iPad'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
