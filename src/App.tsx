import { Route, Router } from '@solidjs/router'
import type { JSX } from 'solid-js'
import { Layout } from './components/Layout'
import LibraryPage from './pages/LibraryPage'
import AppErrorBoundary from './components/AppErrorBoundary'

export default function App(): JSX.Element {
  return (
    <AppErrorBoundary>
      <Router root={Layout}>
        <Route path="/" component={LibraryPage} />
      </Router>
    </AppErrorBoundary>
  )
}
