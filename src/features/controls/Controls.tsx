// src/features/controls/Controls.tsx
import { useDispatch, useSelector } from 'react-redux';
import { useState } from 'react';
import type { RootState } from '../../app/store';
import { setMapping } from '../upload/uploadSlice';

const TARGET_FIELDS = ['transaction_id','amount','status','transaction_date'] as const;

export default function Controls({
  onFileSelected,
  onStart,
}: {
  onFileSelected: (f: File) => void;
  onStart: () => void;
}) {
  const dispatch = useDispatch();
  const { phase, progress, headers, totalRows, mapping, windowErrorCount, errorsTotal } =
    useSelector((s: RootState) => s.upload);

  const [collapsed, setCollapsed] = useState(false);

  const handleMapChange = (csvHeader: string, targetField: string) => {
    const next = { ...mapping, [csvHeader]: targetField };
    dispatch(setMapping(next));
  };

  const mappedTargets = new Set(Object.values(mapping));
  const mappingComplete = TARGET_FIELDS.every((t) => mappedTargets.has(t));

  return (
    <div className="app-shell">
      <div className="toolbar">
        <div className="controls">
          <input
            type="file"
            accept=".csv"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFileSelected(f);
            }}
          />
          <progress className="progress" value={progress} max={100} aria-label="Progress" />
          <div className="chips" role="status" aria-live="polite">
            <span className="chip">Phase: {phase}</span>
            <span className="chip">Rows: {totalRows}</span>
            <span className="chip bad">Errors (total): {errorsTotal}</span>
            <span className="chip bad">Errors (in view): {windowErrorCount}</span>
          </div>
          {headers.length > 0 && (
            <button onClick={() => setCollapsed((v) => !v)}>
              {collapsed ? 'Show mapping' : 'Hide mapping'}
            </button>
          )}
        </div>
      </div>

      {!collapsed && headers.length > 0 && (
        <div className="panel">
          <div style={{ display: 'grid', gap: 8, maxWidth: 720 }}>
            <h4 style={{ margin: 0 }}>Column Mapping</h4>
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
