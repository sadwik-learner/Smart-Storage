import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Menu,
  PanelLeft,
  Search,
  Store,
  ChevronDown,
  Check,
  Sun,
  Moon,
  Bell,
  UserRound,
  Settings,
  Database,
  CircleHelp,
} from 'lucide-react'
import { useWorkspace } from '../context/Workspace'
import { Tool } from './Shared'
function Dropdown({ label, trigger, children, className }) {
  const [show, set] = useState(false)
  return (
    <div
      className="popover"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) set(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') set(false)
      }}
    >
      <button
        className={className}
        aria-label={label}
        aria-expanded={show}
        onClick={() => set(!show)}
      >
        {trigger}
      </button>
      {show && (
        <div className="drop" onClick={() => set(false)}>
          {children}
        </div>
      )}
    </div>
  )
}
export default function Navbar({ title, showMenu }) {
  const {
      open,
      theme,
      toggleTheme,
      store,
      setStore,
      stores,
      state,
      alerts,
      setCompact,
      logout,
      user,
      unreadCount,
    } = useWorkspace(),
    navigate = useNavigate()
  return (
    <header>
      <Tool icon={Menu} label="Open navigation" className="mobile" onClick={showMenu} />
      <Tool
        icon={PanelLeft}
        label="Toggle sidebar"
        className="rail"
        onClick={() => setCompact((c) => !c)}
      />
      <strong>{title}</strong>

      <button className="search" aria-label="Search workspace" onClick={() => open('search')}>
        <Search size={17} />
        <span>Search workspace</span>
        <kbd>Ctrl K</kbd>
      </button>
      <Dropdown
        className="store"
        label="Select store"
        trigger={
          <>
            <Store size={18} />
            {store || 'All stores'}
            <ChevronDown size={14} />
          </>
        }
      >
        {['', ...stores].map((s) => (
          <button key={s} onClick={() => setStore(s)}>
            {s || 'All stores'}
            {store === s && <Check size={16} />}
          </button>
        ))}
      </Dropdown>
      <Tool
        icon={theme === 'dark' ? Sun : Moon}
        label="Switch theme"
        className="theme"
        onClick={toggleTheme}
      />
      <button
        className="tool bell"
        aria-label={'Notifications, ' + unreadCount + ' unread'}
        onClick={() => open('notifications')}
      >
        <Bell size={19} />
        {unreadCount > 0 && <i />}
      </button>
      <Dropdown
        className="avatar"
        label="Profile"
        trigger={state.name?.[0]?.toUpperCase() || <UserRound size={18} />}
      >
        <strong>
          {state.name} · {user.role}
        </strong>
        <button onClick={logout}>Sign out</button>
        <button onClick={() => navigate('/settings')}>
          <Settings size={18} />
          Edit profile
        </button>
        <button onClick={() => open('snapshot')}>
          <Database size={18} />
          Data source
        </button>
        <button onClick={() => open('help')}>
          <CircleHelp size={18} />
          Help & guide
        </button>
      </Dropdown>
    </header>
  )
}
