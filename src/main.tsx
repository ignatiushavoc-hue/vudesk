import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import DialogFocusManager from './DialogFocusManager'
import './styles.css'
import './discovery.css'
import './pink-theme.css'
import './landing.css'
import './design-system.css'
import './workspace.css'
import './layout-refinements.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><DialogFocusManager/><App /></React.StrictMode>,
)
