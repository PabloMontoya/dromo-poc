import * as React from 'react';
import { FixedSizeList as List, type ListOnItemsRenderedProps } from 'react-window';
import AutoSizer from 'react-virtualized-auto-sizer';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '../../app/store';
import { setViewport } from '../upload/uploadSlice';

const ROW_HEIGHT = 48;

export default function Grid() {
  const dispatch = useDispatch();
  const { totalRows, windowCache } = useSelector((s: RootState) => s.upload);

  const onItemsRendered = ({ visibleStartIndex, visibleStopIndex }: ListOnItemsRenderedProps) => {
    const start = Math.max(0, visibleStartIndex - 50);
    const end = Math.min(totalRows, visibleStopIndex + 50 + 1);
    dispatch(setViewport({ start, end }));
  };

  const Row = ({ index, style }: { index: number; style: React.CSSProperties }) => {
    const chunk = windowCache;
    let r: any = undefined;
    let e: Record<string, string> | undefined;

    if (chunk && index >= chunk.start && index < chunk.end) {
      const localIdx = index - chunk.start;
      r = chunk.rows?.[localIdx];
      e = chunk.errors?.[localIdx];
    }

    const mkErrId = (field: string) => `row${index}-${field}-err`;

    return (
      <div className="row" style={style}>
        <span className="cell" aria-invalid={e?.transaction_id ? 'true' : 'false'} aria-errormessage={e?.transaction_id ? mkErrId('transaction_id') : undefined}>
          {r?.transaction_id ?? ''}
          {e?.transaction_id && <span id={mkErrId('transaction_id')} className="err-msg">{e.transaction_id}</span>}
        </span>

        <span className="cell" aria-invalid={e?.amount ? 'true' : 'false'} aria-errormessage={e?.amount ? mkErrId('amount') : undefined}>
          {(r?.amount ?? '').toString()}
          {e?.amount && <span id={mkErrId('amount')} className="err-msg">{e.amount}</span>}
        </span>

        <span className="cell" aria-invalid={e?.status ? 'true' : 'false'} aria-errormessage={e?.status ? mkErrId('status') : undefined}>
          {r?.status ?? ''}
          {e?.status && <span id={mkErrId('status')} className="err-msg">{e.status}</span>}
        </span>

        <span className="cell" aria-invalid={e?.transaction_date ? 'true' : 'false'} aria-errormessage={e?.transaction_date ? mkErrId('transaction_date') : undefined}>
          {r?.transaction_date ?? ''}
          {e?.transaction_date && <span id={mkErrId('transaction_date')} className="err-msg">{e.transaction_date}</span>}
        </span>

        <span aria-hidden="true" />
      </div>
    );
  };

  if (!totalRows) return null;

  return (
    <section className="grid-section" role="region" aria-label="Transactions">
      <div className="grid-header">
        <strong>ID</strong>
        <strong>Amount</strong>
        <strong>Status</strong>
        <strong>Transaction date</strong>
        <span />
      </div>

      {/* This container defines the sizing box for AutoSizer */}
      <div className="grid-body">
        <AutoSizer>
          {({ width, height }) => (
            <List
              height={height}    // full available height
              width={width}      // full available width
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
}
