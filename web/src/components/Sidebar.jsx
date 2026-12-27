import { Fragment } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { Cpu, CircleHelp, X } from 'lucide-react'
import { pages } from '../utils/navigation'
import { useWorkspace } from '../context/Workspace'
import { Tool, Engine } from './Shared'
export default function Sidebar({ hidden, close }) {
  const { alerts, open } = useWorkspace(),
    navigate = useNavigate()
  const n = alerts.Critical.length
  return (
    <aside inert={hidden}>
      <div className="brand">
        <svg width="35" height="37" viewBox="0 0 36 38">
          <defs>
            <linearGradient id="tile" x2=".75" y2="1">
              <stop stopColor="#e1d6ff" />
              <stop offset=".47" stopColor="#9b7cff" />
              <stop offset="1" stopColor="#5933eb" />
            </linearGradient>
          </defs>
          {[18, 10, 2].map((y) => (
            <path
              key={y}
              fill="url(#tile)"
              transform={'translate(0 ' + y + ')'}
              d="M16 0.6Q18 -.5 20 .6L34 8Q36 9 34 11L20 18Q18 19 16 18L2 11Q0 9 2 8Z"
            />
          ))}
        </svg>
        <span>SmartStorage</span>
        <Tool icon={X} label="Close navigation" className="mobile" onClick={close} />
      </div>
      <nav>
        {pages.map(([path, title, Icon], i) => (
          <Fragment key={path}>
            {(i === 0 || i === 5) && <small>{i ? 'System' : 'Workspace'}</small>}
            <NavLink end to={path} title={title} aria-label={title} onClick={close}>
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.div
                      className="marker"
                      layoutId="navigation"
                      transition={{ type: 'spring', stiffness: 400, damping: 35 }}
                    />
                  )}
                  <Icon size={19} />
                  <span>{title}</span>
                  {path === '/alerts' && n > 0 && (
                    <motion.b key={n} initial={{ scale: 0.7 }} animate={{ scale: 1 }}>
                      {n}
                    </motion.b>
                  )}
                </>
              )}
            </NavLink>
          </Fragment>
        ))}
      </nav>
      <div className="bottom">
        <button
          className="engine"
          onClick={() => {
            close()
            navigate('/model-insights')
          }}
        >
          <span>
            <Cpu size={17} />
            Forecast engine
          </span>
          <Engine />
          <svg viewBox="0 0 200 55">
            {Array.from({ length: 9 }, (_, i) => (
              <path
                key={i}
                d={`M-20 32 Q20 ${i * 5} 54 31 T106 22 T157 32 T220 18`}
                fill="none"
                stroke="var(--violet)"
                opacity=".55"
              />
            ))}
          </svg>
          <b>ARIMA (1,0,0)</b>
        </button>
        <button
          className="help"
          title="Help & guide"
          onClick={() => {
            close()
            open('help')
          }}
        >
          <CircleHelp size={18} />
          <span>Help & guide</span>
        </button>
      </div>
    </aside>
  )
}
