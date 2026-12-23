import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App'
import { AuthProvider } from './lib/auth'
import { AnnouncerProvider } from './lib/a11y'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AnnouncerProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </AnnouncerProvider>
    </BrowserRouter>
  </StrictMode>,
)
