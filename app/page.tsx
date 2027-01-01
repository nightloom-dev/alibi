import './globals.css'
import { App } from '../components/App.tsx'
import { digest } from '../lib/recorded.ts'
import first from '../fixtures/venue-1.json'
import second from '../fixtures/venue-2.json'

export default function Page() {
  return <App recorded={digest([first, second])} />
}
