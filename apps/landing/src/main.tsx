import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AppRouter } from '@/lib/router'

createRoot(document.getElementById('root')!).render(
  <AppRouter>
    <App />
  </AppRouter>,
)
