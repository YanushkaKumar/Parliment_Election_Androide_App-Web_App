// Election.jsx
import React, { useMemo, useState } from 'react';
import { addDoc, collection, doc, deleteDoc } from "firebase/firestore";
import { db } from "./firebase";
import { electionStatus, useLiveCollection, useNow } from "./live";
import { EmptyState, StatusChip, useUi } from "./ui";

// Voting times are interpreted in Asia/Colombo by the castVote Cloud Function.
const emptyElection = { name: '', date: '', startTime: '09:00', endTime: '16:00' };

function Election() {
  const { toast, confirm } = useUi();
  const now = useNow(30000);
  const [electionData, setElectionData] = useState(emptyElection);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const live = useLiveCollection("elections");

  const elections = useMemo(
    () => [...live.docs].sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [live.docs],
  );

  const handleElectionSubmit = async (e) => {
    e.preventDefault();
    const name = electionData.name.trim();
    if (electionData.startTime >= electionData.endTime) {
      toast('Voting end time must be after the start time.', 'error');
      return;
    }
    // Candidates reference elections by name, so names must be unique.
    if (elections.some((el) => el.name === name)) {
      toast(`An election named "${name}" already exists.`, 'error');
      return;
    }
    setLoading(true);
    try {
      await addDoc(collection(db, "elections"), { ...electionData, name });
      toast(`Election "${name}" created.`);
      setElectionData(emptyElection);
      setShowForm(false);
    } catch (error) {
      console.error("Error adding election: ", error);
      toast(`Failed to add election: ${error.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteElection = async (election) => {
    const ok = await confirm({
      title: `Delete "${election.name}"?`,
      message: 'The election will disappear from the voter app. Its candidates and ballots are kept.',
      confirmLabel: 'Delete election',
      danger: true,
    });
    if (!ok) return;
    setLoading(true);
    try {
      await deleteDoc(doc(db, "elections", election.id));
      toast(`Election "${election.name}" deleted.`, 'info');
    } catch (error) {
      console.error("Error deleting election: ", error);
      toast(`Failed to delete election: ${error.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  const fmtDate = (d) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return d || 'No date';
    return new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  };

  return (
    <div>
      <div className="page-toolbar">
        <div style={{ flex: 1, color: 'var(--muted)' }}>
          {live.loading ? 'Loading…' : `${elections.length} election${elections.length === 1 ? '' : 's'}`}
        </div>
        {!showForm && (
          <button className="btn-primary" onClick={() => setShowForm(true)}>＋ New election</button>
        )}
      </div>

      {showForm && (
        <form onSubmit={handleElectionSubmit} className="form-container">
          <div className="form-head">
            <div>
              <h2 className="form-title">New election</h2>
              <p className="form-hint">Voting hours are in Sri Lanka time. Candidates are linked to elections by name, so names must be unique.</p>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group span-2">
              <label className="form-label" htmlFor="el-name">Name</label>
              <input
                id="el-name"
                type="text"
                className="form-input"
                value={electionData.name}
                onChange={(e) => setElectionData({ ...electionData, name: e.target.value })}
                placeholder="e.g. Parliamentary Election 2026"
                autoFocus
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="el-date">Date</label>
              <input
                id="el-date"
                type="date"
                className="form-input"
                value={electionData.date}
                onChange={(e) => setElectionData({ ...electionData, date: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="el-start">Voting opens</label>
              <input
                id="el-start"
                type="time"
                className="form-input"
                value={electionData.startTime}
                onChange={(e) => setElectionData({ ...electionData, startTime: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="el-end">Voting closes</label>
              <input
                id="el-end"
                type="time"
                className="form-input"
                value={electionData.endTime}
                onChange={(e) => setElectionData({ ...electionData, endTime: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="form-buttons">
            <button
              type="button"
              className="cancel-button"
              onClick={() => { setShowForm(false); setElectionData(emptyElection); }}
              disabled={loading}
            >
              Cancel
            </button>
            <button type="submit" className="submit-button" disabled={loading}>
              {loading ? 'Saving…' : 'Create election'}
            </button>
          </div>
        </form>
      )}

      {live.loading ? (
        <p className="loading-message">Loading elections…</p>
      ) : elections.length === 0 ? (
        <EmptyState
          icon="🗳️"
          title="No elections yet"
          action={!showForm && <button className="btn-primary" onClick={() => setShowForm(true)}>＋ New election</button>}
        >
          Create an election, then add candidates and voters to it.
        </EmptyState>
      ) : (
        <div className="elections-container">
          {elections.map((election) => (
            <div key={election.id} className="voter-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <h3>{election.name}</h3>
                <StatusChip status={electionStatus(election, now)} />
              </div>
              <div className="meta-line">📅 {fmtDate(election.date)}</div>
              <div className="meta-line">🕒 {election.startTime || '09:00'} – {election.endTime || '16:00'} <span style={{ color: 'var(--muted)' }}>Sri Lanka time</span></div>
              <div className="card-actions">
                <button
                  className="delete-button"
                  onClick={() => handleDeleteElection(election)}
                  disabled={loading}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default Election;
