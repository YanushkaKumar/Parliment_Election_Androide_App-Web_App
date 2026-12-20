// Voter.js
import React, { useMemo, useState } from 'react';
import { addDoc, collection, doc, updateDoc, deleteDoc } from "firebase/firestore";
import { db } from "./firebase";
import { useLiveCollection } from "./live";
import { EmptyState, SearchBox, initials, useUi } from "./ui";

function Voter() {
  const { toast, confirm } = useUi();
  const [voterData, setVoterData] = useState({
    nic: '',
    name: '',
    email: '',
    address: '',
    district: '',
    constituency: ''
  });

  const liveVoters = useLiveCollection("voters");
  const voters = liveVoters.docs;
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editId, setEditId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  
  // Sample districts for dropdown
  const districts = ['Colombo', 'Gampaha', 'Kandy', 'Galle', 'Jaffna', 'Matale'];

  const shownVoters = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = [...voters].sort((x, y) => (x.name || '').localeCompare(y.name || ''));
    if (!q) return list;
    return list.filter((v) => [v.name, v.nic, v.email, v.constituency, v.district]
      .some((f) => (f || '').toLowerCase().includes(q)));
  }, [voters, search]);

  const handleVoterSubmit = async (e) => {
    e.preventDefault();

    // NIC is the login identifier, so normalise it and keep it unique.
    const data = {
      ...voterData,
      nic: voterData.nic.trim().toUpperCase(),
      email: voterData.email.trim(),
      constituency: voterData.constituency.trim(),
    };
    const duplicate = voters.find((v) => (v.nic || '').toUpperCase() === data.nic && v.id !== editId);
    if (duplicate) {
      toast(`NIC ${data.nic} is already registered to ${duplicate.name}.`, 'error');
      return;
    }

    setLoading(true);

    try {
      if (isEditing && editId) {
        // Update existing voter
        const voterRef = doc(db, "voters", editId);
        await updateDoc(voterRef, data);
        toast(`${data.name} updated.`);
      } else {
        // Add new voter
        await addDoc(collection(db, "voters"), data);
        toast(`${data.name} registered.`);
      }
      
      // Reset form and refresh voter list
      resetForm();
    } catch (error) {
      console.error(`Error ${isEditing ? 'updating' : 'adding'} voter: `, error);
      toast(`Failed to ${isEditing ? 'update' : 'add'} voter: ${error.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Reset form to initial state
  const resetForm = () => {
    setVoterData({
      nic: '',
      name: '',
      email: '',
      address: '',
      district: '',
      constituency: ''
    });
    setIsEditing(false);
    setEditId(null);
    setShowForm(false);
  };

  // Handle edit button click
  const handleEditVoter = (voter) => {
    setIsEditing(true);
    setShowForm(true);
    setEditId(voter.id);
    setVoterData({
      nic: voter.nic || '',
      name: voter.name || '',
      email: voter.email || '',
      address: voter.address || '',
      district: voter.district || '',
      constituency: voter.constituency || ''
    });
    
    // Scroll to the form
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Handle delete voter function
  const handleDeleteVoter = async (voterId) => {
    const target = voters.find((v) => v.id === voterId);
    const confirmDelete = await confirm({
      title: `Delete ${target?.name || 'voter'}?`,
      message: 'They will no longer be able to log in to the voter app. This cannot be undone.',
      confirmLabel: 'Delete voter',
      danger: true,
    });
    
    if (confirmDelete) {
      setLoading(true);
      try {
        // Delete the document from Firestore
        const voterRef = doc(db, "voters", voterId);
        await deleteDoc(voterRef);
        
        // Reset form if the deleted voter was being edited
        if (editId === voterId) {
          resetForm();
        }
        
        toast(`${target?.name || 'Voter'} deleted.`, 'info');
      } catch (error) {
        console.error("Error deleting voter: ", error);
        toast(`Failed to delete voter: ${error.message}`, 'error');
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div>
      {showForm && (
        <form onSubmit={handleVoterSubmit} className="form-container">
          <div className="form-head">
            <div>
              <h2 className="form-title">{isEditing ? `Edit ${voterData.name || 'voter'}` : 'Register voter'}</h2>
              <p className="form-hint">Voters sign in to the app with their NIC and a code sent to this email.</p>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="v-name">Full name</label>
              <input
                id="v-name"
                type="text"
                className="form-input"
                value={voterData.name}
                onChange={(e) => setVoterData({...voterData, name: e.target.value})}
                placeholder="e.g. Amal Perera"
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="v-nic">NIC number</label>
              <input
                id="v-nic"
                type="text"
                className="form-input"
                value={voterData.nic}
                onChange={(e) => setVoterData({...voterData, nic: e.target.value})}
                placeholder="e.g. 199012345678"
                autoCapitalize="characters"
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="v-email">Email</label>
              <input
                id="v-email"
                type="email"
                className="form-input"
                value={voterData.email}
                onChange={(e) => setVoterData({...voterData, email: e.target.value})}
                placeholder="name@example.com"
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="v-district">District</label>
              <select
                id="v-district"
                className="form-select"
                value={voterData.district}
                onChange={(e) => setVoterData({...voterData, district: e.target.value})}
                required
              >
                <option value="">Select a district</option>
                {districts.map((district) => (
                  <option key={district} value={district}>{district}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="v-constituency">Constituency</label>
              <input
                id="v-constituency"
                type="text"
                className="form-input"
                value={voterData.constituency}
                onChange={(e) => setVoterData({...voterData, constituency: e.target.value})}
                placeholder="e.g. Colombo North"
                required
              />
            </div>
            <div className="form-group span-2">
              <label className="form-label" htmlFor="v-address">Address</label>
              <textarea
                id="v-address"
                rows={2}
                value={voterData.address}
                onChange={(e) => setVoterData({...voterData, address: e.target.value})}
                placeholder="Street, city"
                required
              />
            </div>
          </div>

          <div className="form-buttons">
            <button type="button" className="cancel-button" onClick={resetForm} disabled={loading}>
              Cancel
            </button>
            <button type="submit" className="submit-button" disabled={loading}>
              {loading ? 'Saving…' : isEditing ? 'Save changes' : 'Register voter'}
            </button>
          </div>
        </form>
      )}

      <div className="page-toolbar">
        <SearchBox value={search} onChange={setSearch} placeholder="Search by name, NIC, email, constituency…" />
        {!showForm && (
          <button className="btn-primary" onClick={() => setShowForm(true)}>＋ Register voter</button>
        )}
      </div>
      <div className="list-meta">
        <span>{shownVoters.length === voters.length ? `${voters.length} voters` : `${shownVoters.length} of ${voters.length} voters`}</span>
      </div>

      {liveVoters.loading ? (
        <p className="loading-message">Loading voters…</p>
      ) : shownVoters.length === 0 ? (
        <EmptyState
          icon={search ? '🔍' : '👥'}
          title={search ? 'No matching voters' : 'No voters registered'}
          action={!search && !showForm && <button className="btn-primary" onClick={() => setShowForm(true)}>＋ Register voter</button>}
        >
          {search ? 'Try a different name, NIC or constituency.' : 'Registered voters can sign in to the voter app.'}
        </EmptyState>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Voter</th>
                <th>NIC</th>
                <th>Constituency</th>
                <th>Address</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {shownVoters.map((voter) => (
                <tr key={voter.id} className={editId === voter.id ? 'editing' : ''}>
                  <td>
                    <div className="who">
                      <span className="initials" aria-hidden>{initials(voter.name)}</span>
                      <div>
                        <strong>{voter.name}</strong>
                        <small>{voter.email}</small>
                      </div>
                    </div>
                  </td>
                  <td className="mono">{voter.nic}</td>
                  <td>{voter.constituency}<div style={{ color: 'var(--muted)', fontSize: 12 }}>{voter.district}</div></td>
                  <td style={{ color: 'var(--text-2)', maxWidth: 260 }}>{voter.address}</td>
                  <td>
                    <div className="actions">
                      <button className="edit-button" onClick={() => handleEditVoter(voter)} disabled={loading}>Edit</button>
                      <button className="delete-button" onClick={() => handleDeleteVoter(voter.id)} disabled={loading}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default Voter;