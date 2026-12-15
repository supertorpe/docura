/* @refresh reload */
import { render } from 'solid-js/web'
import 'flag-icons/css/flag-icons.min.css'
import './index.css'
import App from './App.tsx'
import { initTheme } from './lib/theme'
import { applyDocumentLocale } from './i18n/index'
import { installGlobalErrorHandlers } from './lib/observability'

initTheme()
applyDocumentLocale()
installGlobalErrorHandlers()

const root = document.getElementById('root')

render(() => <App />, root!)
