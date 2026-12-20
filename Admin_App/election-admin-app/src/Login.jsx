import React, { useState } from 'react';
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth } from './firebase';

const MESSAGES = {
  'auth/invalid-credential': 'Incorrect email or password.',
  'auth/wrong-password': 'Incorrect email or password.',
  'auth/user-not-found': 'Incorrect email or password.',
  'auth/invalid-email': 'That email address is not valid.',
  'auth/too-many-requests': 'Too many attempts. Wait a minute and try again.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
  'auth/user-disabled': 'This account has been disabled.',
};

// The auth listener in App decides whether the signed-in account is an admin.
function Login({ externalError }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const error = localError || externalError;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setError(MESSAGES[err.code] || 'Could not sign in. Please try again.');
      console.error("Login error: ", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <aside className="login-aside">
        <div className="brand"><span className="brand-mark">🗳️</span> ElectionMS</div>
        <div>
          <h1>Run elections with confidence.</h1>
          <p>Manage elections, candidates and voters, and watch turnout and results update the moment ballots are cast.</p>
        </div>
        <ul className="login-points">
          <li>Live turnout and leaderboard</li>
          <li>One-time email codes for voters</li>
          <li>Every vote checked on the server</li>
        </ul>
      </aside>

      <main className="login-main">
        <form className="login-form" onSubmit={handleSubmit} noValidate={false}>
          <h2>Admin sign in</h2>
          <p className="subtitle">Use your administrator account to continue.</p>

          {error && <p className="error-message" role="alert">{error}</p>}

          <div className="form-group" style={{ marginBottom: 16 }}>
            <label className="form-label" htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              className="form-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@example.com"
              autoComplete="username"
              autoFocus
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: 16 }}>
            <label className="form-label" htmlFor="login-password">Password</label>
            <div className="password-field">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className="form-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <button type="submit" className="submit-button" disabled={loading}>
            {loading ? <><span className="spinner" style={{ borderColor: 'rgba(255,255,255,.4)', borderTopColor: '#fff' }} /> Signing in…</> : 'Sign in'}
          </button>
          <p className="login-foot">Only accounts listed as administrators can access this panel.</p>
        </form>
      </main>
    </div>
  );
}

export default Login;
