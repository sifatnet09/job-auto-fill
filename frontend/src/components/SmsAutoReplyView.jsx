import React, { useEffect, useState, useCallback } from 'react';
import { API } from '../services/api.js';

const SOURCE_LABEL = {
  saved: { text: 'Saved answer', color: '#047857' },
  'price-pic': { text: 'Price picture', color: '#0f766e' },
  builtin: { text: 'Built-in', color: '#2563eb' },
  ai: { text: 'AI', color: '#7c3aed' },
  pending: { text: 'Asked owner', color: '#d97706' },
  owner: { text: 'Owner reply', color: '#be185d' }
};

function timeAgo(iso) {
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  return `${Math.floor(s / 86400)} day ago`;
}

export default function SmsAutoReplyView({ showToast, onPendingChange }) {
  const [tab, setTab] = useState('pending'); // pending | prices | saved | log
  const [priceDraft, setPriceDraft] = useState(null); // { label, text, preview }
  const [reading, setReading] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const priceFileRef = React.useRef(null);
  const [data, setData] = useState({ faq: [], pending: [], log: [], config: {} });
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState({}); // pending id -> { answer, keywords, save, sendSms }
  const [busyId, setBusyId] = useState('');
  const [newQ, setNewQ] = useState({ question: '', answer: '', keywords: '' });
  const [editing, setEditing] = useState(null); // faq item being edited

  const load = useCallback(async () => {
    try {
      const res = await API.getSmsData();
      setData(res);
      onPendingChange?.(res.pending.filter((p) => p.status === 'open').length);
    } catch (err) {
      showToast(`SMS data load failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [showToast, onPendingChange]);

  useEffect(() => {
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [load]);

  const open = data.pending.filter((p) => p.status === 'open');
  const closed = data.pending.filter((p) => p.status !== 'open').slice(0, 15);
  const draftOf = (id) => drafts[id] || { answer: '', keywords: '', save: true, sendSms: true };
  const setDraft = (id, patch) => setDrafts((d) => ({ ...d, [id]: { ...draftOf(id), ...patch } }));

  const sendAnswer = async (p) => {
    const d = draftOf(p.id);
    if (!d.answer.trim()) return showToast('Please write an answer first.');
    setBusyId(p.id);
    try {
      const res = await API.answerSmsPending(p.id, { answer: d.answer, keywords: d.keywords, save: d.save, sendSms: d.sendSms });
      showToast(res.smsSent ? 'Answer sent to the customer by SMS' + (d.save ? ' and saved for next time!' : '!') : 'Answer saved' + (d.save ? ' for next time.' : '.'));
      setDrafts((x) => { const n = { ...x }; delete n[p.id]; return n; });
      await load();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusyId('');
    }
  };

  const dismiss = async (p) => {
    if (!window.confirm('Dismiss this question without answering?')) return;
    try { await API.dismissSmsPending(p.id); await load(); } catch (err) { alert(err.message); }
  };

  const addSaved = async () => {
    if (!newQ.question.trim() || !newQ.answer.trim()) return showToast('Write both a question and an answer.');
    try {
      await API.addSmsFaq(newQ);
      setNewQ({ question: '', answer: '', keywords: '' });
      showToast('Saved! The system will use this answer from now on.');
      await load();
    } catch (err) { alert(err.message); }
  };

  const saveEdit = async () => {
    try {
      await API.updateSmsFaq(editing.id, { question: editing.question, answer: editing.answer, keywords: editing.keywords });
      setEditing(null);
      showToast('Updated!');
      await load();
    } catch (err) { alert(err.message); }
  };

  const delSaved = async (f) => {
    if (!window.confirm('Delete this saved answer?')) return;
    try { await API.deleteSmsFaq(f.id); await load(); } catch (err) { alert(err.message); }
  };

  // Shrinks the picture (max 1600px, JPEG) so it uploads fast, then AI reads the prices
  const handlePriceFile = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return showToast('Please choose a picture (JPG/PNG).');
    setReading(true);
    try {
      const url = URL.createObjectURL(file);
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not open this picture'));
        el.src = url;
      });
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const dataUrl = c.toDataURL('image/jpeg', 0.85);
      const res = await API.readSmsPriceImage(dataUrl);
      setPriceDraft({ label: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Price list', text: res.text, preview: dataUrl });
      showToast('Picture read! Please check the prices below, then Save.');
    } catch (err) {
      alert(err.message);
    } finally {
      setReading(false);
      if (priceFileRef.current) priceFileRef.current.value = '';
    }
  };

  const savePriceDraft = async () => {
    if (!priceDraft?.text.trim()) return showToast('Price text is empty.');
    try {
      await API.addSmsNote({ label: priceDraft.label, text: priceDraft.text });
      setPriceDraft(null);
      showToast('Saved! Customers asking this price will now get it by SMS.');
      await load();
    } catch (err) { alert(err.message); }
  };

  const saveNoteEdit = async () => {
    try {
      await API.updateSmsNote(editingNote.id, { label: editingNote.label, text: editingNote.text });
      setEditingNote(null);
      showToast('Updated!');
      await load();
    } catch (err) { alert(err.message); }
  };

  const delNote = async (n) => {
    if (!window.confirm('Delete this price list?')) return;
    try { await API.deleteSmsNote(n.id); await load(); } catch (err) { alert(err.message); }
  };

  const cfg = data.config || {};
  const tabBtn = (id, label, count) => (
    <button
      type="button"
      className={`btn btn-sm ${tab === id ? 'btn-primary' : 'btn-outline'}`}
      onClick={() => setTab(id)}
    >
      {label}{count ? ` (${count})` : ''}
    </button>
  );

  return (
    <section id="view-sms" className="content-view active">
      <div className="view-header">
        <div>
          <h1>SMS Auto-Reply</h1>
          <p>Customer SMS gets an automatic answer. Anything the system cannot answer comes to you here — answer once and it learns for next time.</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-outline" onClick={load}><i className="fa-solid fa-rotate"></i> Refresh</button>
        </div>
      </div>

      {(!cfg.webhookReady || !cfg.openaiReady || !cfg.canReplyBySms || !cfg.ownerNotifyReady) && !loading && (
        <div className="panel" style={{ borderLeft: '4px solid #d97706', marginBottom: 14 }}>
          <div className="panel-body" style={{ fontSize: 13 }}>
            <strong>Setup status:</strong>{' '}
            {cfg.webhookReady ? '✅ Twilio webhook' : '❌ Twilio auth token missing'} •{' '}
            {cfg.openaiReady ? '✅ OpenAI' : '❌ OpenAI key missing'} •{' '}
            {cfg.canReplyBySms ? '✅ Reply to customer by SMS' : '❌ Needs TWILIO_ACCOUNT_SID + TWILIO_FROM'} •{' '}
            {cfg.ownerNotifyReady ? '✅ SMS alert to you' : '❌ Needs OWNER_PHONE (you still see questions here with the red badge)'}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
        {tabBtn('pending', 'Questions waiting for you', open.length)}
        {tabBtn('prices', 'Price pictures', (data.notes || []).length)}
        {tabBtn('saved', 'Saved answers', data.faq.length)}
        {tabBtn('log', 'Recent messages', 0)}
      </div>

      {tab === 'pending' && (
        <div className="panel">
          <div className="panel-body">
            {open.length === 0 && (
              <div style={{ color: '#64748b', padding: 16, textAlign: 'center' }}>
                🎉 No questions waiting. When a customer asks something the system cannot answer, it appears here.
              </div>
            )}
            {open.map((p) => {
              const d = draftOf(p.id);
              return (
                <div key={p.id} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 14, marginBottom: 12, background: '#fffbeb' }}>
                  <div style={{ fontSize: 12, color: '#64748b', marginBottom: 4 }}>
                    <i className="fa-solid fa-phone"></i> {p.from} • {timeAgo(p.createdAt)}
                  </div>
                  <div style={{ fontWeight: 700, marginBottom: 8 }}>“{p.question}”</div>
                  <textarea
                    className="form-control"
                    rows={3}
                    placeholder="Write your answer (this SMS goes to the customer)..."
                    value={d.answer}
                    onChange={(e) => setDraft(p.id, { answer: e.target.value })}
                  />
                  <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', marginTop: 8, fontSize: 12.5 }}>
                    <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                      <input type="checkbox" checked={d.save} onChange={(e) => setDraft(p.id, { save: e.target.checked })} />
                      Save this answer for similar questions
                    </label>
                    <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                      <input type="checkbox" checked={d.sendSms} onChange={(e) => setDraft(p.id, { sendSms: e.target.checked })} />
                      Send SMS to customer
                    </label>
                  </div>
                  {d.save && (
                    <input
                      className="form-control"
                      style={{ marginTop: 8 }}
                      placeholder="Keywords (optional, comma separated) e.g. laptop screen, display repair"
                      value={d.keywords}
                      onChange={(e) => setDraft(p.id, { keywords: e.target.value })}
                    />
                  )}
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button className="btn btn-primary btn-sm" disabled={busyId === p.id} onClick={() => sendAnswer(p)}>
                      <i className={`fa-solid ${busyId === p.id ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`}></i> Send Answer
                    </button>
                    <button className="btn btn-outline btn-sm" onClick={() => dismiss(p)}>Dismiss</button>
                  </div>
                </div>
              );
            })}

            {closed.length > 0 && (
              <>
                <div style={{ fontWeight: 700, margin: '18px 0 8px', fontSize: 13 }}>Recently handled</div>
                {closed.map((p) => (
                  <div key={p.id} style={{ fontSize: 12.5, padding: '6px 0', borderBottom: '1px solid #f1f5f9', color: '#475569' }}>
                    <strong>{p.from}</strong>: “{p.question}” →{' '}
                    {p.status === 'answered' ? <span style={{ color: '#047857' }}>answered: {p.answer}</span> : <em>dismissed</em>}
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}

      {tab === 'prices' && (
        <div className="panel">
          <div className="panel-body">
            <div style={{ border: '1px dashed #0f766e', borderRadius: 10, padding: 14, marginBottom: 16, background: '#f0fdfa' }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>Upload a price picture</div>
              <div style={{ fontSize: 12.5, color: '#475569', marginBottom: 10 }}>
                Upload a photo/screenshot of your price list. AI reads the item names &amp; prices. You check the text, then save. After that, when a customer asks the price by SMS, the exact price is sent back as text.
              </div>
              <input
                ref={priceFileRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => handlePriceFile(e.target.files?.[0])}
              />
              <button className="btn btn-primary btn-sm" disabled={reading} onClick={() => priceFileRef.current?.click()}>
                <i className={`fa-solid ${reading ? 'fa-spinner fa-spin' : 'fa-image'}`}></i> {reading ? 'Reading picture...' : 'Choose Picture'}
              </button>

              {priceDraft && (
                <div style={{ marginTop: 14, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                  <img src={priceDraft.preview} alt="Price list" style={{ maxWidth: 200, maxHeight: 260, borderRadius: 8, border: '1px solid #cbd5e1', objectFit: 'contain' }} />
                  <div style={{ flex: 1, minWidth: 240 }}>
                    <input className="form-control" value={priceDraft.label} onChange={(e) => setPriceDraft({ ...priceDraft, label: e.target.value })} placeholder="Name (e.g. Photo price list)" />
                    <div style={{ fontSize: 12, color: '#b45309', margin: '8px 0 4px' }}>
                      Check every price carefully (one per line: Item - Price). Fix anything the AI read wrongly.
                    </div>
                    <textarea className="form-control" rows={9} value={priceDraft.text} onChange={(e) => setPriceDraft({ ...priceDraft, text: e.target.value })} />
                    <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                      <button className="btn btn-primary btn-sm" onClick={savePriceDraft}><i className="fa-solid fa-check"></i> Save Prices</button>
                      <button className="btn btn-outline btn-sm" onClick={() => setPriceDraft(null)}>Cancel</button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {(data.notes || []).length === 0 && <div style={{ color: '#64748b', textAlign: 'center', padding: 12 }}>No price pictures saved yet.</div>}
            {(data.notes || []).map((n) => (
              <div key={n.id} style={{ borderBottom: '1px solid #f1f5f9', padding: '10px 0' }}>
                {editingNote?.id === n.id ? (
                  <>
                    <input className="form-control" value={editingNote.label} onChange={(e) => setEditingNote({ ...editingNote, label: e.target.value })} />
                    <textarea className="form-control" style={{ marginTop: 6 }} rows={8} value={editingNote.text} onChange={(e) => setEditingNote({ ...editingNote, text: e.target.value })} />
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                      <button className="btn btn-primary btn-sm" onClick={saveNoteEdit}>Save</button>
                      <button className="btn btn-outline btn-sm" onClick={() => setEditingNote(null)}>Cancel</button>
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ fontWeight: 700 }}><i className="fa-solid fa-tags" style={{ color: '#0f766e' }}></i> {n.label}</div>
                    <pre style={{ whiteSpace: 'pre-wrap', margin: '6px 0', fontFamily: 'inherit', fontSize: 13, color: '#334155' }}>{n.text}</pre>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn btn-outline btn-sm" onClick={() => setEditingNote({ ...n })}>Edit prices</button>
                      <button className="btn btn-outline btn-sm" style={{ color: '#dc2626', borderColor: '#dc2626' }} onClick={() => delNote(n)}>Delete</button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'saved' && (
        <div className="panel">
          <div className="panel-body">
            <div style={{ border: '1px dashed #94a3b8', borderRadius: 10, padding: 12, marginBottom: 16 }}>
              <div style={{ fontWeight: 700, marginBottom: 8 }}>Add a question &amp; answer yourself</div>
              <input className="form-control" placeholder="Customer question (e.g. Do you repair laptop screens?)" value={newQ.question} onChange={(e) => setNewQ({ ...newQ, question: e.target.value })} />
              <textarea className="form-control" style={{ marginTop: 8 }} rows={2} placeholder="Your answer" value={newQ.answer} onChange={(e) => setNewQ({ ...newQ, answer: e.target.value })} />
              <input className="form-control" style={{ marginTop: 8 }} placeholder="Keywords (optional, comma separated)" value={newQ.keywords} onChange={(e) => setNewQ({ ...newQ, keywords: e.target.value })} />
              <button className="btn btn-primary btn-sm" style={{ marginTop: 10 }} onClick={addSaved}><i className="fa-solid fa-plus"></i> Save Answer</button>
            </div>

            {data.faq.length === 0 && <div style={{ color: '#64748b', textAlign: 'center', padding: 12 }}>No saved answers yet.</div>}
            {data.faq.map((f) => (
              <div key={f.id} style={{ borderBottom: '1px solid #f1f5f9', padding: '10px 0' }}>
                {editing?.id === f.id ? (
                  <>
                    <input className="form-control" value={editing.question} onChange={(e) => setEditing({ ...editing, question: e.target.value })} />
                    <textarea className="form-control" style={{ marginTop: 6 }} rows={2} value={editing.answer} onChange={(e) => setEditing({ ...editing, answer: e.target.value })} />
                    <input className="form-control" style={{ marginTop: 6 }} placeholder="Keywords, comma separated" value={Array.isArray(editing.keywords) ? editing.keywords.join(', ') : editing.keywords} onChange={(e) => setEditing({ ...editing, keywords: e.target.value })} />
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                      <button className="btn btn-primary btn-sm" onClick={saveEdit}>Save</button>
                      <button className="btn btn-outline btn-sm" onClick={() => setEditing(null)}>Cancel</button>
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ fontWeight: 700 }}>Q: {f.question}</div>
                    <div style={{ margin: '4px 0', color: '#334155' }}>A: {f.answer}</div>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>
                      {f.keywords?.length ? `Keywords: ${f.keywords.join(', ')} • ` : ''}Used {f.uses || 0} times
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                      <button className="btn btn-outline btn-sm" onClick={() => setEditing({ ...f })}>Edit</button>
                      <button className="btn btn-outline btn-sm" style={{ color: '#dc2626', borderColor: '#dc2626' }} onClick={() => delSaved(f)}>Delete</button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'log' && (
        <div className="panel">
          <div className="panel-body">
            {data.log.length === 0 && <div style={{ color: '#64748b', textAlign: 'center', padding: 12 }}>No messages yet.</div>}
            {data.log.slice(0, 60).map((l, i) => {
              const s = SOURCE_LABEL[l.source] || { text: l.source, color: '#475569' };
              return (
                <div key={i} style={{ borderBottom: '1px solid #f1f5f9', padding: '8px 0', fontSize: 13 }}>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>
                    {l.from} • {timeAgo(l.at)} • <strong style={{ color: s.color }}>{s.text}</strong>
                  </div>
                  <div><strong>Customer:</strong> {l.question}</div>
                  <div><strong>Reply:</strong> {l.reply}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
