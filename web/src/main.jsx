import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import '@fontsource-variable/inter/index.css'
import './styles/theme.css'
import { Workspace } from './context/Workspace'
import App from './App'
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <MotionConfig reducedMotion="user">
        <Workspace>
          <App />
        </Workspace>
      </MotionConfig>
    </BrowserRouter>
  </StrictMode>,
)
