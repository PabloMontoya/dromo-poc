// src/features/controls/Controls.tsx
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '../../app/store';
import { setMapping } from '../upload/uploadSlice';

const TARGET_FIELDS = [
  'transaction_id',
  'amount',
  'status',
  'transaction_date',
] as const;

export default function Controls({
  onFileSelected,
  onStart,
}: {
  onFileSelected: (f: File) => void;
  onStart: () => void;
}) {
  const dispatch = useDispatch();
  const { phase, progress, headers, totalRows, mapping } = useSelector(
    (s: RootState) => s.upload
  );

  const handleMapChange = (csvHeader: string, targetField: string) => {
    // mapping is CSV header -> target field
    const next = { ...mapping, [csvHeader]: targetField };
    dispatch(setMapping(next));
  };

  // Enable Start only when all 4 target fields have been mapped.
  const mappedTargets = new Set(Object.values(mapping));
  const mappingComplete = TARGET_FIELDS.every((t) => mappedTargets.has(t));

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <input
        type="file"
        accept=".csv"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFileSelected(f); // headers-only parse
        }}
      />

      {/* Mapping UI appears once headers are known */}
      {headers.length > 0 && (
        <div style={{ display: 'grid', gap: 6 }}>
          <h4>Column Mapping</h4>
          {TARGET_FIELDS.map((target) => (
            <div key={target} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <label style={{ minWidth: 170 }}>{target} ←</label>
              <select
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
              <span style={{ marginLeft: 8, opacity: 0.7 }}>
                (map all 4 fields to enable)
              </span>
            )}
          </div>
        </div>
      )}

      <div>
        <strong>Phase:</strong> {phase}{' '}
        {totalRows ? `• rows: ${totalRows}` : ''}
      </div>
      <progress value={progress} max={100} style={{ width: 300 }} />
    </div>
  );
}
