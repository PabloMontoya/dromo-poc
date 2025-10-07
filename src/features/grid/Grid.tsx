// Virtualized grid of transaction rows with a sticky header.
// Uses react-window FixedSizeList for performant rendering of large lists and
// react-virtualized-auto-sizer to fill available width/height responsively.
// Only renders visible rows; per-cell errors are shown under each value with a11y attributes.

import * as React from 'react';
import { FixedSizeList as List, type ListOnItemsRenderedProps } from 'react-window';
import AutoSizer from 'react-virtualized-auto-sizer';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '../../app/store';
import { setViewport } from '../upload/uploadSlice';

// Row height accommodates value + a compact error line.
const ROW_HEIGHT = 48;

// Forward ref to the <section> element so App can scrollIntoView when work starts.
const Grid = React.forwardRef<HTMLDivElement>(function GridRef(_, ref) {
  const dispatch = useDispatch();

  // We read totalRows and the single window cache of rows + errors from Redux.
  const { totalRows, windowCache } = useSelector((s: RootState) => s.upload);

  // As the user scrolls, react-window calls this with the currently visible indices.
  // We expand a little (overscan) and request that slice from the worker via Redux action.
  const onItemsRendered = ({ visibleStartIndex, visibleStopIndex }: ListOnItemsRenderedProps) => {
    const start = Math.max(0, visibleStartIndex - 50);
    const end = Math.min(totalRows, visibleStopIndex + 50 + 1);
    dispatch(setViewport({ start, end }));
  };

  // Row renderer for FixedSizeList. Pulls the row/error from the current windowCache if present.
  const Row = ({ index, style }: { index: number; style: React.CSSProperties }) => {
    const chunk = windowCache;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let r: any, e: Record<string, string> | undefined;

    if (chunk && index >= chunk.start && index < chunk.end) {
      const localIdx = index - chunk.start;
      r = chunk.rows?.[localIdx];
      e = chunk.errors?.[localIdx];
    }

    // Create stable ids to link error messages with their cells for assistive tech.
    const mkErrId = (field: string) => `row${index}-${field}-err`;

    return (
      <div className="row" style={style}>
        <span
          className="cell"
          aria-invalid={e?.transaction_id ? 'true' : 'false'}
          aria-errormessage={e?.transaction_id ? mkErrId('transaction_id') : undefined}
        >
          {r?.transaction_id ?? ''}
          {e?.transaction_id && <span id={mkErrId('transaction_id')} className="err-msg">{e.transaction_id}</span>}
        </span>

        <span
          className="cell"
          aria-invalid={e?.amount ? 'true' : 'false'}
          aria-errormessage={e?.amount ? mkErrId('amount') : undefined}
        >
          {(r?.amount ?? '').toString()}
          {e?.amount && <span id={mkErrId('amount')} className="err-msg">{e.amount}</span>}
        </span>

        <span
          className="cell"
          aria-invalid={e?.status ? 'true' : 'false'}
          aria-errormessage={e?.status ? mkErrId('status') : undefined}
        >
          {r?.status ?? ''}
          {e?.status && <span id={mkErrId('status')} className="err-msg">{e.status}</span>}
        </span>

        <span
          className="cell"
          aria-invalid={e?.transaction_date ? 'true' : 'false'}
          aria-errormessage={e?.transaction_date ? mkErrId('transaction_date') : undefined}
        >
          {r?.transaction_date ?? ''}
          {e?.transaction_date && <span id={mkErrId('transaction_date')} className="err-msg">{e.transaction_date}</span>}
        </span>

        {/* Placeholder for future actions or spacing */}
        <span aria-hidden="true" />
      </div>
    );
  };

  // If no rows (e.g., before parsing), render nothing. The Controls handle onboarding.
  if (!totalRows) return null;

  return (
    <section ref={ref} className="grid-section" role="region" aria-label="Transactions">
      {/* Sticky header lives outside the virtualized list so it remains visible while scrolling */}
      <div className="grid-header">
        <strong>ID</strong>
        <strong>Amount</strong>
        <strong>Status</strong>
        <strong>Transaction date</strong>
        <span />
      </div>

      {/* AutoSizer provides responsive width/height to the virtual list */}
      <div className="grid-body">
        <AutoSizer>
          {({ width, height }) => (
            <List
              height={height}
              width={width}
              itemCount={totalRows}
              itemSize={ROW_HEIGHT}
              overscanCount={10}
              onItemsRendered={onItemsRendered}
            >
              {Row}
            </List>
          )}
        </AutoSizer>
      </div>
    </section>
  );
});

export default Grid;
