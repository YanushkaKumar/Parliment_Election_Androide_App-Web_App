import React, { useMemo, useState, useRef } from 'react';
import { addDoc, collection, doc, updateDoc, deleteDoc } from "firebase/firestore";
import { db } from "./firebase";
import { imageSrc, useLiveCollection } from "./live";
import { EmptyState, ImagePicker, SearchBox, initials, useUi } from "./ui";

function Candidate() {
  const { toast, confirm } = useUi();
  const [candidateData, setCandidateData] = useState({
    candidateId: '',
    candidateName: '',
    candidateParty: '',
    district: '',
    constituency: '',
    electionName: '',
    votes: 0,
    candidatePhotoBase64: '',
    partySymbolBase64: ''
  });

  const [photoPreview, setPhotoPreview] = useState(null);
  const [symbolPreview, setSymbolPreview] = useState(null);
  const elections = useLiveCollection("elections").docs;
  const liveCandidates = useLiveCollection("candidates");
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editId, setEditId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [electionFilter, setElectionFilter] = useState('');
  
  // Use refs to access the file inputs directly
  const photoInputRef = useRef(null);
  const symbolInputRef = useRef(null);
  
  const districts = ['Colombo', 'Gampaha', 'Kandy', 'Galle', 'Jaffna', 'Matale'];

  // Live list (updates instantly when anyone edits a candidate), filtered by the search box.
  const candidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = [...liveCandidates.docs]
      .filter((c) => !electionFilter || c.electionName === electionFilter)
      .sort((x, y) => (x.candidateName || '').localeCompare(y.candidateName || ''));
    if (!q) return list;
    return list.filter((c) =>
      [c.candidateName, c.candidateId, c.candidateParty, c.constituency, c.district, c.electionName]
        .some((v) => (v || '').toLowerCase().includes(q)));
  }, [liveCandidates.docs, search, electionFilter]);

  // Compress image before converting to base64
  const compressImage = (file, maxWidth = 500, maxHeight = 500, quality = 0.7) => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target.result;
        img.onload = () => {
          // Create canvas
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          
          // Calculate new dimensions
          if (width > height) {
            if (width > maxWidth) {
              height *= maxWidth / width;
              width = maxWidth;
            }
          } else {
            if (height > maxHeight) {
              width *= maxHeight / height;
              height = maxHeight;
            }
          }
          
          canvas.width = width;
          canvas.height = height;
          
          // Draw resized image
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          
          // Get compressed base64 string
          const base64 = canvas.toDataURL('image/jpeg', quality);
          resolve(base64);
        };
      };
    });
  };

  // Handle candidate photo selection
  const handleCandidatePhotoChange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      try {
        setLoading(true);
        const compressedBase64 = await compressImage(file);
        setCandidateData({...candidateData, candidatePhotoBase64: compressedBase64});
        setPhotoPreview(compressedBase64);
      } catch (error) {
        console.error("Error processing image:", error);
        toast("Failed to process image. Please try a smaller image.", "error");
      } finally {
        setLoading(false);
      }
    }
  };

  // Handle party symbol selection
  const handlePartySymbolChange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      try {
        setLoading(true);
        const compressedBase64 = await compressImage(file, 300, 300, 0.6);
        setCandidateData({...candidateData, partySymbolBase64: compressedBase64});
        setSymbolPreview(compressedBase64);
      } catch (error) {
        console.error("Error processing image:", error);
        toast("Failed to process image. Please try a smaller image.", "error");
      } finally {
        setLoading(false);
      }
    }
  };

  const handleCandidateSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    
    try {
      // Check if both images are provided and warn about data size if needed
      if (candidateData.candidatePhotoBase64 && candidateData.partySymbolBase64) {
        const totalSize = (candidateData.candidatePhotoBase64.length + candidateData.partySymbolBase64.length) / 1024 / 1024;
        if (totalSize > 0.8) {
          const proceed = await confirm({
            title: 'Large images',
            message: `The images are ${totalSize.toFixed(2)} MB together, close to Firestore's 1 MB document limit. Save anyway?`,
            confirmLabel: 'Save anyway',
          });
          if (!proceed) {
            setLoading(false);
            return;
          }
        }
      }
      
      // `votes` is maintained by the castVote Cloud Function; never overwrite it from the form.
      const { votes, ...fields } = candidateData;
      const data = {
        ...fields,
        candidateId: fields.candidateId.trim(),
        constituency: fields.constituency.trim(), // must match voters' constituency exactly
      };

      if (isEditing && editId) {
        // Update existing candidate
        const candidateRef = doc(db, "candidates", editId);
        await updateDoc(candidateRef, data);
        toast(`${data.candidateName} updated — voters see the change instantly.`);
      } else {
        // Add new candidate
        await addDoc(collection(db, "candidates"), { ...data, votes: 0 });
        toast(`${data.candidateName} added.`);
      }
      
      // Reset form and preview images
      resetForm();
    } catch (error) {
      console.error("Error handling candidate: ", error);
      toast(`Failed to ${isEditing ? 'update' : 'add'} candidate: ${error.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Reset form to initial state
  const resetForm = () => {
    // Clear all form data
    setCandidateData({
      candidateId: '',
      candidateName: '',
      candidateParty: '',
      district: '',
      constituency: '',
      electionName: '',
      votes: 0,
      candidatePhotoBase64: '',
      partySymbolBase64: ''
    });
    
    // Clear preview states
    setPhotoPreview(null);
    setSymbolPreview(null);
    
    // Reset editing state
    setIsEditing(false);
    setEditId(null);
    setShowForm(false);
    
    // Reset file inputs using refs
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }
    
    if (symbolInputRef.current) {
      symbolInputRef.current.value = '';
    }
  };

  // Handle edit button click
  const handleEditCandidate = (candidate) => {
    setIsEditing(true);
    setShowForm(true);
    setEditId(candidate.id);
    setCandidateData({
      candidateId: candidate.candidateId || '',
      candidateName: candidate.candidateName || '',
      candidateParty: candidate.candidateParty || '',
      district: candidate.district || '',
      constituency: candidate.constituency || '',
      electionName: candidate.electionName || '',
      votes: candidate.votes || 0,
      candidatePhotoBase64: candidate.candidatePhotoBase64 || '',
      partySymbolBase64: candidate.partySymbolBase64 || ''
    });
    setPhotoPreview(imageSrc(candidate.candidatePhotoBase64));
    setSymbolPreview(imageSrc(candidate.partySymbolBase64));
    
    // Scroll to the form
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Handle delete candidate function
  const handleDeleteCandidate = async (candidateId) => {
    const target = liveCandidates.docs.find((c) => c.id === candidateId);
    const confirmDelete = await confirm({
      title: `Delete ${target?.candidateName || 'candidate'}?`,
      message: 'This cannot be undone. Ballots already cast are kept in the results history.',
      confirmLabel: 'Delete candidate',
      danger: true,
    });
    
    if (confirmDelete) {
      setLoading(true);
      try {
        // Delete the document from Firestore
        const candidateRef = doc(db, "candidates", candidateId);
        await deleteDoc(candidateRef);
        
        // Reset form if the deleted candidate was being edited
        if (editId === candidateId) {
          resetForm();
        }
        
        toast(`${target?.candidateName || 'Candidate'} deleted.`, 'info');
      } catch (error) {
        console.error("Error deleting candidate: ", error);
        toast(`Failed to delete candidate: ${error.message}`, 'error');
      } finally {
        setLoading(false);
      }
    }
  };

  const total = liveCandidates.docs.length;

  return (
    <div>
      {showForm && (
        <form onSubmit={handleCandidateSubmit} className="form-container">
          <div className="form-head">
            <div>
              <h2 className="form-title">{isEditing ? `Edit ${candidateData.candidateName || 'candidate'}` : 'New candidate'}</h2>
              <p className="form-hint">
                {isEditing
                  ? 'Changes appear in the voter app instantly. Vote counts are not affected.'
                  : 'The constituency must match the voters\' constituency exactly for them to see this candidate.'}
              </p>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="c-candidateName">Full name</label>
              <input
                id="c-candidateName"
                type="text"
                className="form-input"
                value={candidateData.candidateName}
                onChange={(e) => setCandidateData({...candidateData, candidateName: e.target.value})}
                placeholder="e.g. Sunil Rathnayake"
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="c-candidateId">Candidate ID</label>
              <input
                id="c-candidateId"
                type="text"
                className="form-input"
                value={candidateData.candidateId}
                onChange={(e) => setCandidateData({...candidateData, candidateId: e.target.value})}
                placeholder="e.g. PE-CN-01"
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="c-candidateParty">Party</label>
              <input
                id="c-candidateParty"
                type="text"
                className="form-input"
                value={candidateData.candidateParty}
                onChange={(e) => setCandidateData({...candidateData, candidateParty: e.target.value})}
                placeholder="e.g. Green Unity Party"
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="c-election">Election</label>
              <select
                id="c-election"
                className="form-select"
                value={candidateData.electionName}
                onChange={(e) => setCandidateData({...candidateData, electionName: e.target.value})}
                required
              >
                <option value="">Select an election</option>
                {elections.map((election) => (
                  <option key={election.id} value={election.name}>{election.name}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="c-district">District</label>
              <select
                id="c-district"
                className="form-select"
                value={candidateData.district}
                onChange={(e) => setCandidateData({...candidateData, district: e.target.value})}
                required
              >
                <option value="">Select a district</option>
                {districts.map((district) => (
                  <option key={district} value={district}>{district}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="c-constituency">Constituency</label>
              <input
                id="c-constituency"
                type="text"
                className="form-input"
                value={candidateData.constituency}
                onChange={(e) => setCandidateData({...candidateData, constituency: e.target.value})}
                placeholder="e.g. Colombo North"
                required
              />
            </div>

            <ImagePicker
              label={<>Candidate photo {isEditing && <span className="opt">(optional)</span>}</>}
              value={photoPreview}
              onChange={handleCandidatePhotoChange}
              inputRef={photoInputRef}
              required={!isEditing && !photoPreview}
            />
            <ImagePicker
              label={<>Party symbol {isEditing && <span className="opt">(optional)</span>}</>}
              value={symbolPreview}
              onChange={handlePartySymbolChange}
              inputRef={symbolInputRef}
              required={!isEditing && !symbolPreview}
              contain
            />
          </div>

          <div className="form-buttons">
            <button type="button" className="cancel-button" onClick={resetForm} disabled={loading}>
              Cancel
            </button>
            <button type="submit" className="submit-button" disabled={loading}>
              {loading ? 'Saving…' : isEditing ? 'Save changes' : 'Add candidate'}
            </button>
          </div>
        </form>
      )}

      <div className="page-toolbar">
        <SearchBox value={search} onChange={setSearch} placeholder="Search by name, party, ID, constituency…" />
        <select
          className="form-select"
          style={{ width: 'auto', minWidth: 220 }}
          value={electionFilter}
          onChange={(e) => setElectionFilter(e.target.value)}
          aria-label="Filter by election"
        >
          <option value="">All elections</option>
          {elections.map((el) => <option key={el.id} value={el.name}>{el.name}</option>)}
        </select>
        {!showForm && (
          <button className="btn-primary" onClick={() => setShowForm(true)}>＋ New candidate</button>
        )}
      </div>
      <div className="list-meta">
        <span>{candidates.length === total ? `${total} candidates` : `${candidates.length} of ${total} candidates`}</span>
      </div>

      {liveCandidates.loading ? (
        <p className="loading-message">Loading candidates…</p>
      ) : candidates.length === 0 ? (
        <EmptyState
          icon={search || electionFilter ? '🔍' : '👤'}
          title={search || electionFilter ? 'No matching candidates' : 'No candidates yet'}
          action={!search && !electionFilter && !showForm && (
            <button className="btn-primary" onClick={() => setShowForm(true)}>＋ New candidate</button>
          )}
        >
          {search || electionFilter ? 'Try a different search or election.' : 'Add the first candidate to an election.'}
        </EmptyState>
      ) : (
        <div className="candidates-container">
          {candidates.map((candidate) => (
            <div key={candidate.id} className={`candidate-card ${editId === candidate.id ? 'editing' : ''}`}>
              <div className="candidate-image">
                {imageSrc(candidate.candidatePhotoBase64)
                  ? <img src={imageSrc(candidate.candidatePhotoBase64)} alt="" />
                  : <div className="no-image">{initials(candidate.candidateName)}</div>}
                {imageSrc(candidate.partySymbolBase64) && (
                  <span className="party-symbol" title={`${candidate.candidateParty} symbol`}>
                    <img src={imageSrc(candidate.partySymbolBase64)} alt="" />
                  </span>
                )}
              </div>
              <div className="candidate-details">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <h3>{candidate.candidateName}</h3>
                  <span className="vote-pill" title="Votes">{candidate.votes || 0} <small style={{ color: 'var(--muted)', fontWeight: 500 }}>votes</small></span>
                </div>
                <div className="sub">{candidate.candidateParty} · <span className="mono">{candidate.candidateId}</span></div>
                <div className="tag-row">
                  <span className="tag primary" title={candidate.electionName}>{candidate.electionName}</span>
                  <span className="tag">📍 {candidate.constituency}, {candidate.district}</span>
                </div>
                <div className="card-actions">
                  <button className="edit-button" onClick={() => handleEditCandidate(candidate)}>Edit</button>
                  <button
                    className="delete-button"
                    onClick={() => handleDeleteCandidate(candidate.id)}
                    disabled={loading}
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default Candidate;