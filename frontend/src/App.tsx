import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import Layout from './components/Layout'
import { Loading } from './components/Status'
import { useAuth } from './lib/auth'
import { PageHeading } from './lib/a11y'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import DashboardPage from './pages/DashboardPage'
import SubjectPage from './pages/SubjectPage'
import ChapterPage from './pages/ChapterPage'
import TopicPage from './pages/TopicPage'
import PracticePage from './pages/PracticePage'
import AssessmentPage from './pages/AssessmentPage'
import AskTeacherPage from './pages/AskTeacherPage'
import SettingsPage from './pages/SettingsPage'
import AccessibleFormatsPage from './pages/AccessibleFormatsPage'
import MockExamsPage from './pages/MockExamsPage'
import StemLabPage from './pages/StemLabPage'
import SnapToStemPage from './pages/SnapToStemPage'
import { ReviewListPage, ReviewTopicPage } from './pages/ReviewPage'
import ReadinessPage from './pages/ReadinessPage'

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
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/" element={<RequireAuth><DashboardPage /></RequireAuth>} />
        <Route path="/dashboard" element={<RequireAuth><Navigate to="/" replace /></RequireAuth>} />
        <Route path="/progress" element={<RequireAuth><Navigate to="/" replace /></RequireAuth>} />
        <Route path="/exams" element={<RequireAuth><MockExamsPage /></RequireAuth>} />
        <Route path="/class/:classLevel/:subject" element={<RequireAuth><SubjectPage /></RequireAuth>} />
        <Route path="/chapters/:chapterId" element={<RequireAuth><ChapterPage /></RequireAuth>} />
        <Route path="/topics/:topicId" element={<RequireAuth><TopicPage /></RequireAuth>} />
        <Route path="/topics/:topicId/practice" element={<RequireAuth><PracticePage /></RequireAuth>} />
        <Route path="/topics/:topicId/assessment" element={<RequireAuth><AssessmentPage /></RequireAuth>} />
        <Route path="/topics/:topicId/ask" element={<RequireAuth><AskTeacherPage /></RequireAuth>} />
        <Route path="/topics/:topicId/formats" element={<RequireAuth><AccessibleFormatsPage /></RequireAuth>} />
        <Route path="/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
        <Route path="/review" element={<RequireAuth><ReviewListPage /></RequireAuth>} />
        <Route path="/review/:topicId" element={<RequireAuth><ReviewTopicPage /></RequireAuth>} />
        <Route path="/readiness" element={<RequireAuth><ReadinessPage /></RequireAuth>} />
        <Route path="/ask" element={<RequireAuth><AskTeacherPage /></RequireAuth>} />
        <Route path="/stem" element={<RequireAuth><StemLabPage /></RequireAuth>} />
        <Route path="/snap-to-stem" element={<RequireAuth><SnapToStemPage /></RequireAuth>} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
