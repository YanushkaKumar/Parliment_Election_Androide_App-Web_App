import React, { useState, useEffect } from 'react';
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from './firebase';
import Login from './Login';
import Election from './Election';
import Candidate from './Candidate';
import Voter from './Voter';
import Results from './Results';
import Dashboard from './Dashboard';
import { UiProvider } from './ui';
import { useLiveCollection, useNow } from './live';
import './styles.css';

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: '📊', sub: 'Live overview of every election' },
  { id: 'election', label: 'Elections', icon: '🗳️', sub: 'Dates and voting hours', count: 'elections' },
  { id: 'candidate', label: 'Candidates', icon: '👤', sub: 'Who is on each ballot', count: 'candidates' },
  { id: 'voter', label: 'Voters', icon: '👥', sub: 'Registered voters who can sign in', count: 'voters' },
  { id: 'results', label: 'Results', icon: '📈', sub: 'Live tallies by candidate' },
];
const TAB_IDS = NAV.map((n) => n.id);

/** Current tab lives in the URL hash, so refresh and the browser back button keep you in place. */
function useHashTab() {
  const read = () => {
    const h = window.location.hash.replace('#/', '').replace('#', '');
    return TAB_IDS.includes(h) ? h : 'dashboard';
  };
  const [tab, setTab] = useState(read);
  useEffect(() => {
    const onHash = () => setTab(read());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const go = (id) => { window.location.hash = `/${id}`; };
  return [tab, go];
}

/** Voting hours are Sri Lanka time, so show the admin that clock whatever their own timezone. */
function SriLankaClock() {
  const now = useNow(1000);
  const fmt = (opts) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo', ...opts }).format(now);
  return (
    <div className="clock" title="Voting hours are interpreted in Sri Lanka time">
      🕒 {fmt({ hour: '2-digit', minute: '2-digit', second: '2-digit' })}
      <small>{fmt({ weekday: 'short', day: 'numeric', month: 'short' })} · Colombo</small>
    </div>
  );
}

function Shell({ user }) {
  const [activeTab, setActiveTab] = useHashTab();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const counts = {
    elections: useLiveCollection('elections').docs.length,
    candidates: useLiveCollection('candidates').docs.length,
    voters: useLiveCollection('voters').docs.length,
  };
  const current = NAV.find((n) => n.id === activeTab) || NAV[0];

  useEffect(() => {
    document.title = `${current.label} · Election Admin`;
    window.scrollTo(0, 0);
  }, [current.label]);

  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setSidebarOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarOpen]);

  const handleLogout = () => {
    signOut(auth).catch((error) => console.error("Logout error:", error));
  };

  return (
    <div className="app-layout">
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-header">
          <div className="logo">
            <span className="logo-icon">🗳️</span>
            <span className="logo-text">ElectionMS<span className="logo-sub">Admin console</span></span>
          </div>
          <button className="sidebar-toggle" onClick={() => setSidebarOpen(false)} aria-label="Close menu">✕</button>
        </div>

        <nav className="sidebar-nav">
          <div className="nav-section">Manage</div>
          {NAV.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
              aria-current={activeTab === item.id ? 'page' : undefined}
              onClick={() => { setActiveTab(item.id); setSidebarOpen(false); }}
            >
              <span className="nav-icon" aria-hidden>{item.icon}</span>
              <span className="nav-label">{item.label}</span>
              {item.count && <span className="nav-count">{counts[item.count]}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-profile">
            <div className="user-avatar" aria-hidden>{(user.email || 'A')[0].toUpperCase()}</div>
            <div className="user-info">
              <span className="user-name">Administrator</span>
              <span className="user-email" title={user.email}>{user.email}</span>
            </div>
          </div>
          <button onClick={handleLogout} className="logout-btn">Sign out</button>
        </div>
      </aside>

      <div className="main-content">
        <header className="top-header">
          <div className="header-left">
            <button className="mobile-menu-btn" onClick={() => setSidebarOpen(true)} aria-label="Open menu">☰</button>
            <div>
              <h1 className="page-title">{current.label}</h1>
              <div className="page-sub">{current.sub}</div>
            </div>
          </div>
          <div className="header-right">
            <SriLankaClock />
          </div>
        </header>

        <main className="content-area">
          <div className="content-wrapper" key={activeTab}>
            {activeTab === 'dashboard' && <Dashboard onNavigate={setActiveTab} />}
            {activeTab === 'election' && <Election />}
            {activeTab === 'candidate' && <Candidate />}
            {activeTab === 'voter' && <Voter />}
            {activeTab === 'results' && <Results />}
          </div>
        </main>
      </div>

      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}
    </div>
  );
}

function AdminApp() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  // Firebase auth state observer. Only accounts listed in /admins/{uid} may use the panel.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        setUser(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const adminDoc = await getDoc(doc(db, "admins", currentUser.uid));
        if (adminDoc.exists()) {
          setAuthError('');
          setUser(currentUser);
        } else {
          setAuthError(`${currentUser.email} is not an administrator. Add a document at admins/${currentUser.uid} in Firestore to grant access.`);
          await signOut(auth);
        }
      } catch (error) {
        console.error("Admin check failed:", error);
        setAuthError('Could not verify administrator access.');
        await signOut(auth);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="loading-container" role="status">
        <div className="loading-spinner" />
        <p>Checking your access…</p>
      </div>
    );
  }

  if (!user) return <Login externalError={authError} />;
  return <Shell user={user} />;
}

export default function App() {
  return (
    <UiProvider>
      <AdminApp />
    </UiProvider>
  );
}
