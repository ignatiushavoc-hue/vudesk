import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import ScrollDepthGallery from './ScrollDepthGallery'
import './styles.css'
import './gallery-preview.css'

const isGalleryPreview = window.location.pathname === '/gallery-preview'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isGalleryPreview ? <ScrollDepthGallery /> : <App />}
  </React.StrictMode>,
)
