import { createRoot } from 'react-dom/client'
import { useState } from 'react'
import Game from './page'
import './globals.css'
import './match.css'
function App() {
  const [session, reset] = useState(0)
  return <Game key={session} refresh={() => reset((n) => n + 1)} />
}
createRoot(document.getElementById('app')).render(<App />)
