import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import './index.css'
import Login from './pages/admin/Login'
import AdminLayout from './layout/AdminLayout'
import Overview from './pages/admin/Overview'
import MasterPlans from './pages/admin/MasterPlans'
import Inventory from './pages/admin/Inventory'
import PaymentPlans from './pages/admin/PaymentPlans'
import PlanBuilder from './pages/admin/PlanBuilder'
import Inbox from './pages/admin/crm/Inbox'
import Rules from './pages/admin/crm/Rules'
import Pipeline from './pages/admin/crm/Pipeline'
import MyLeads from './pages/admin/crm/MyLeads'
import LeadDetail from './pages/admin/crm/LeadDetail'
import WhatsApp from './pages/admin/crm/WhatsApp'
import FollowUps from './pages/admin/crm/FollowUps'
import Team from './pages/admin/team/Team'
import AgentProfile from './pages/admin/team/AgentProfile'
import Projects from './pages/admin/expenses/Projects'
import ProjectDetail from './pages/admin/expenses/ProjectDetail'
import Office from './pages/admin/expenses/Office'
import Activity from './pages/admin/Activity'
import Documents from './pages/admin/Documents'
import SettingsPage from './pages/admin/Settings'
import Reset from './pages/admin/Reset'
import Bills from './pages/admin/Bills'
import BillBuilder from './pages/admin/BillBuilder'
import Investors from './pages/admin/Investors'
import InvestorDetail from './pages/admin/InvestorDetail'
import InvestorPortal from './pages/InvestorPortal'
import { LIVE } from './lib/supabase'

if (LIVE) void import('./lib/live').then(m => m.liveBoot())

const Router = __HASH_ROUTER__ ? HashRouter : BrowserRouter

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0); document.querySelector('main')?.scrollTo(0, 0) }, [pathname])
  return null
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <ScrollTop />
      <Routes>
        <Route path="/" element={<Navigate to="/admin" replace />} />
        <Route path="/admin/login" element={<Login />} />
        <Route path="/admin/reset" element={<Reset />} />
        <Route path="/investor" element={<InvestorPortal />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="overview" replace />} />
          <Route path="overview" element={<Overview />} />
          <Route path="master-plans" element={<MasterPlans />} />
          <Route path="inventory" element={<Inventory />} />
          <Route path="payment-plans" element={<PaymentPlans />} />
          <Route path="payment-plans/new" element={<PlanBuilder />} />
          <Route path="bills" element={<Bills />} />
          <Route path="bills/new" element={<BillBuilder />} />
          <Route path="investors" element={<Investors />} />
          <Route path="investors/:id" element={<InvestorDetail />} />
          <Route path="leads" element={<Inbox />} />
          <Route path="rules" element={<Rules />} />
          <Route path="pipeline" element={<Pipeline />} />
          <Route path="my-leads" element={<MyLeads />} />
          <Route path="lead/:id" element={<LeadDetail />} />
          <Route path="whatsapp" element={<WhatsApp />} />
          <Route path="follow-ups" element={<FollowUps />} />
          <Route path="team" element={<Team />} />
          <Route path="team/:id" element={<AgentProfile />} />
          <Route path="projects" element={<Projects />} />
          <Route path="projects/:id" element={<ProjectDetail />} />
          <Route path="office-expenses" element={<Office />} />
          <Route path="activity" element={<Activity />} />
          <Route path="documents" element={<Documents />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="overview" replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </Router>
  </StrictMode>,
)
