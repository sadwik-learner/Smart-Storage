import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Empty } from './Shared'
export default function Pagination({ data, size = 10, children }) {
  const [offset, set] = useState(0)
  if (!data.length) return <Empty />
  const start = Math.min(offset, Math.floor((data.length - 1) / size) * size)
  return (
    <>
      {children(data.slice(start, start + size))}
      <div className="pager">
        {start + 1}–{Math.min(data.length, start + size)} of {data.length}
        <button aria-label="Previous page" disabled={!start} onClick={() => set(start - size)}>
          <ChevronLeft size={18} />
        </button>
        <button
          aria-label="Next page"
          disabled={start + size >= data.length}
          onClick={() => set(start + size)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </>
  )
}
