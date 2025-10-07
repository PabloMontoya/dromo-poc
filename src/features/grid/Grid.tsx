// src/features/grid/Grid.tsx (react-window v1)
import * as React from 'react';
import { FixedSizeList as List, type ListOnItemsRenderedProps } from 'react-window';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '../../app/store';
import { setViewport } from '../upload/uploadSlice';

const ROW_HEIGHT = 34;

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
    let content: React.ReactNode = <em>loading…</em>;

    if (chunk && index >= chunk.start && index < chunk.end) {
      const localIdx = index - chunk.start;
      const r = chunk.rows?.[localIdx];
      const e = chunk.errors?.[localIdx];
      // Guard to avoid "Cannot convert undefined or null to object"
      const errorFields = e && typeof e === 'object' ? Object.keys(e as Record<string, string>) : [];

      content = (
        <>
          <span className="cell id">{r?.transaction_id ?? ''}</span>
          <span className="cell num">{r?.amount ?? ''}</span>
          <span className="cell st">{r?.status ?? ''}</span>
          <span className="cell dt">{r?.transaction_date ?? ''}</span>
          <span className="cell err">{errorFields.join(', ')}</span>
        </>
      );
    }

    return (
      <div style={style} className="row">
        {content}
      </div>
    );
  };

  if (!totalRows) return null;

  return (
    <List
      height={500}
      width={1000}
      itemCount={totalRows}
      itemSize={ROW_HEIGHT}
      overscanCount={10}
      onItemsRendered={onItemsRendered}
    >
      {Row}
    </List>
  );
}
