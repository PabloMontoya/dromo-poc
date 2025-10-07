// Top toolbar and mapping panel:
// - File picker to choose CSV
// - Progress bar and live status chips (phase, rows, total errors, in-view errors)
// - Toggle to collapse mapping panel for more vertical space
// - Mapping UI to map CSV columns to target schema fields
// Emits onFileSelected(File) and onStart() back to App.

import { useDispatch, useSelector } from 'react-redux';
import { useState } from 'react';
import type { RootState } from '../../app/store';
import { setMapping } from '../upload/uploadSlice';

// Required target schema fields that the user must map from CSV headers.
const TARGET_FIELDS = ['transaction_id','amount','status','transaction_date'] as const;

export default function Controls({
  onFileSelected,
  onStart,
}: {
  onFileSelected: (f: File) => void;
  onStart: () => void;
}) {
  const dispatch = useDispatch();

  // Pull current upload state values from Redux to render status and mapping form.
  const { phase, progress, headers, totalRows, mapping, windowErrorCount, errorsTotal } =
    useSelector((s: RootState) => s.upload);

  // Controls whether the mapping panel is shown (helps reduce vertical whitespace).
  const [collapsed, setCollapsed] = useState(false);

  // When a user picks a CSV column for a specific target field, update the mapping object.
  const handleMapChange = (csvHeader: string, targetField: string) => {
    const next = { ...mapping, [csvHeader]: targetField };
    dispatch(setMapping(next));
  };

  // Compute if all required target fields were mapped to enable the "Start" button.
  const mappedTargets = new Set(Object.values(mapping));
  const mappingComplete = TARGET_FIELDS.every((t) => mappedTargets.has(t));

  return (
    <div className="app-shell">
      {/* Sticky toolbar with inputs and status chips */}
      <div className="toolbar">
        <div className="controls">
          {/* CSV file input; on change, bubble file up to App for header parsing */}
          <input
            type="file"
            accept=".csv"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFileSelected(f);
            }}
          />

          {/* Progress bar reflects current worker-reported progress (0..100) */}
          <progress className="progress" value={progress} max={100} aria-label="Progress" />

          {/* Live status chips: uses aria-live="polite" so updates are announced non-intrusively */}
          <div className="chips" role="status" aria-live="polite">
            <span className={`chip ${phase === 'done' ? 'ok' : ''}`}>Phase: {phase}</span>
            <span className="chip">Rows: {totalRows}</span>
            <span className="chip bad">Errors (total): {errorsTotal}</span>
            <span className="chip bad">Errors (in view): {windowErrorCount}</span>
          </div>

          {/* Toggle mapping panel visibility once headers are known */}
          {headers.length > 0 && (
            <button onClick={() => setCollapsed((v) => !v)}>
              {collapsed ? 'Show mapping' : 'Hide mapping'}
            </button>
          )}
        </div>
      </div>

      {/* Mapping panel appears after headers are parsed, unless user collapses it */}
      {!collapsed && headers.length > 0 && (
        <div className="panel">
          <div style={{ display: 'grid', gap: 8, maxWidth: 720 }}>
            <h4 style={{ margin: 0 }}>Column Mapping</h4>

            {/* For each required target field, let the user select one CSV header */}
            {TARGET_FIELDS.map((target) => (
              <div key={target} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <label style={{ minWidth: 170 }}>{target} ←</label>
                <select
                  className="select"
                  defaultValue=""
                  onChange={(e) => handleMapChange(e.target.value, target)}
                >
                  <option value="">(choose CSV column)</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            ))}

            {/* Start button is disabled until all four fields are mapped */}
            <div>
              <button onClick={onStart} disabled={!mappingComplete}>
                Start parse &amp; validate
              </button>
              {!mappingComplete && (
                <span style={{ marginLeft: 8, opacity: 0.7 }}>(map all 4 fields to enable)</span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
