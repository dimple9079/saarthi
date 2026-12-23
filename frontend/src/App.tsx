import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import Layout from './components/Layout'
import { Loading } from './components/Status'
import { useAuth } from './lib/auth'
import { PageHeading } from './lib/a11y'
import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import SubjectPage from './pages/SubjectPage'
import ChapterPage from './pages/ChapterPage'
import TopicPage from './pages/TopicPage'

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, signedOut } = useAuth()
  const location = useLocation()
  if (loading) return <Loading what="your account" />
  if (!user) return <Navigate to="/login" replace state={signedOut ? null : { from: location.pathname }} />
  return <>{children}</>
}

function NotFound() {
  return <PageHeading title="Page not found">Page not found</PageHeading>
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<RequireAuth><DashboardPage /></RequireAuth>} />
        <Route path="/class/:classLevel/:subject" element={<RequireAuth><SubjectPage /></RequireAuth>} />
        <Route path="/chapters/:chapterId" element={<RequireAuth><ChapterPage /></RequireAuth>} />
        <Route path="/topics/:topicId" element={<RequireAuth><TopicPage /></RequireAuth>} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
