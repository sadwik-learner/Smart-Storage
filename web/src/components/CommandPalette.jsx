import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Sun, Plus } from 'lucide-react'
import { useWorkspace } from '../context/Workspace'
import { pages } from '../utils/navigation'
import { matches } from '../utils/inventory'
import { Item, StatusBadge, Empty } from './Shared'
export default function CommandPalette() {
  const [query, set] = useState('')
  const { all, user, open, toggleTheme } = useWorkspace(),
    navigate = useNavigate()
  const input = useRef(null),
    results = useRef([])
  useEffect(() => {
    input.current.focus()
  }, [])
  const commands = [
    ...pages,
    ...(user.role === 'manager' ? [] : [['add', 'Add data', Plus]]),
    ['theme', 'Switch theme', Sun],
  ].filter(([, n]) => n.toLowerCase().includes(query.toLowerCase()))
  const products = all.filter((x) => matches(x, query))
  function run(k) {
    if (k === 'add') return open('add')
    open(null)
    if (k === 'theme') toggleTheme()
    else navigate(k)
  }
  function move(e, index) {
    if (e.key === 'Enter' && index === -1) {
      e.preventDefault()
      results.current[0]?.click()
    }
    if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault()
      const n = commands.length + products.length
      const next = index + (e.key === 'ArrowDown' ? 1 : -1)
      if (next < 0 || next >= n) input.current.focus()
      else results.current[next].focus()
    }
  }
  function props(i) {
    return {
      ref: (el) => {
        results.current[i] = el
      },
      onKeyDown: (e) => move(e, i),
    }
  }
  return (
    <>
      <input
        autoFocus
        ref={input}
        type="search"
        placeholder="Go to a page, find a product or run an action"
        value={query}
        onKeyDown={(e) => move(e, -1)}
        onChange={(e) => set(e.target.value)}
      />
      <div id="results">
        {commands.map(([k, n, Icon], i) => (
          <button key={k} {...props(i)} onClick={() => run(k)}>
            <Icon size={18} />
            {n}
          </button>
        ))}
        {products.map((x, i) => (
          <button key={x.id} {...props(i + commands.length)} onClick={() => open(x.id)}>
            <Item item={x} />
            {x.store}
            <StatusBadge item={x} />
          </button>
        ))}
        {!commands.length && !products.length && <Empty />}
      </div>
    </>
  )
}
