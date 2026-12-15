export function sectionTitleForPath(pathname: string): string {
  if (pathname === '/') return 'nav.library'
  return 'app.name'
}
