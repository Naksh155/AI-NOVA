import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { motion, MotionConfig } from 'framer-motion';
import { Mic, Send, Paperclip, Square, Plus, Trash2, Pencil, Copy, RefreshCw, Menu, Settings, X } from 'lucide-react';
import Markdown from 'react-markdown';
import gfm from 'remark-gfm';
import { listen, speak, hush } from './voice';
import './styles.css';

type Msg = { role: 'user' | 'model'; text: string; at: number; image?: { mimeType: string; data: string }; file?: string };
type Chat = { id: string; title: string; messages: Msg[] };
const fresh = (): Chat => ({ id: crypto.randomUUID(), title: 'New conversation', messages: [] });
const load = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k)!) ?? d; } catch { return d; } };

function App() {
  const [chats, setChats] = useState<Chat[]>(() => load('mt-chats', [fresh()]));
  const [id, setId] = useState(chats[0].id);
  const [p, setP] = useState(() => load('mt-prefs', { theme: 'dark', voice: true, rate: 1, tone: 'Concise', voiceName: '' }));
  const [mode, setMode] = useState('General');
  const [text, setText] = useState('');
  const [att, setAtt] = useState<{ name: string; image?: Msg['image']; text?: string }>();
  const [state, setState] = useState('idle');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [panel, setPanel] = useState<'' | 'chats' | 'settings'>('');
  const [api, setApi] = useState('Checking…');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const abort = useRef<AbortController | null>(null), end = useRef<HTMLDivElement>(null), mic = useRef<any>(null);
  const chat = chats.find(c => c.id === id) ?? chats[0];

  useEffect(() => { try { localStorage.setItem('mt-chats', JSON.stringify(chats, (k, v) => k === 'image' ? undefined : v)); } catch { setNote('Browser storage is full. Delete old chats.'); } }, [chats]);
  useEffect(() => { localStorage.setItem('mt-prefs', JSON.stringify(p)); document.documentElement.dataset.theme = p.theme; }, [p]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [chat.messages]);
  useEffect(() => {
    fetch('/api/status').then(r => r.json()).then(s => setApi(s.ok ? `Connected (${s.model})` : 'Not connected. Check the key and model.')).catch(() => setApi('Server unreachable'));
    if ('speechSynthesis' in window) { const f = () => setVoices(speechSynthesis.getVoices()); f(); speechSynthesis.onvoiceschanged = f; }
  }, []);

  const stop = () => { abort.current?.abort(); mic.current?.abort(); hush(); setState('idle'); };
  const patch = (cid: string, f: (c: Chat) => Chat) => setChats(all => all.map(c => c.id === cid ? f(c) : c));

  async function run(history: Msg[]) {
    const cid = chat.id, ctl = new AbortController(); abort.current = ctl;
    const reply: Msg = { role: 'model', text: '', at: Date.now() };
    const show = () => patch(cid, c => ({ ...c, messages: [...history, { ...reply }] }));
    setBusy(true); setNote(''); setState('thinking'); show();
    try {
      let recent = history.filter(m => m.text || m.image).slice(-20);
      while (recent[0]?.role === 'model') recent = recent.slice(1);
      const lastImg = recent.map(m => !!m.image).lastIndexOf(true);
      const r = await fetch('/api/chat', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, tone: p.tone, messages: recent.map((m, i) => ({ role: m.role, text: m.text, image: i === lastImg ? m.image : undefined })) }) });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? 'Too many requests or server unavailable.');
      const reader = r.body!.getReader(), dec = new TextDecoder();
      for (;;) { const { done, value } = await reader.read(); if (done) break; reply.text += dec.decode(value, { stream: true }); show(); }
      if (p.voice && speak(reply.text, p.rate, p.voiceName, () => setState('idle'))) setState('speaking'); else setState('idle');
    } catch (e: any) {
      if (ctl.signal.aborted) setState('idle'); else { setState('error'); setNote(e.message); }
    } finally { setBusy(false); }
  }

  function send(raw = text) {
    if (busy || (!raw.trim() && !att)) return;
    hush();
    const body = att?.text ? `${raw}\n\nFile ${att.name}:\n${att.text}` : raw;
    const m: Msg = { role: 'user', text: body, at: Date.now(), image: att?.image, file: att?.name };
    if (!chat.messages.length) patch(chat.id, c => ({ ...c, title: (raw || att!.name).slice(0, 36) }));
    setText(''); setAtt(undefined); run([...chat.messages, m]);
  }

  function pick(f?: File) {
    if (!f) return;
    const image = /^image\/(png|jpeg|webp)$/.test(f.type);
    if (f.size > (image ? 4_000_000 : 80_000)) return setNote('Limit: images 4 MB, text files 80 KB.');
    const r = new FileReader();
    r.onload = () => setAtt(image ? { name: f.name, image: { mimeType: f.type, data: String(r.result).split(',')[1] } } : { name: f.name, text: String(r.result) });
    image ? r.readAsDataURL(f) : r.readAsText(f);
  }

  const talk = () => {
    stop(); setNote('');
    mic.current = listen(t => send(t), () => setState(s => s === 'listening' ? 'idle' : s), e => { setState('error'); setNote(e); });
    if (mic.current) setState('listening');
  };
  const add = () => { stop(); const c = fresh(); setChats([c, ...chats]); setId(c.id); setPanel(''); };
  const del = (cid: string) => { if (!confirm('Delete this conversation?')) return; stop(); const rest = chats.filter(c => c.id !== cid); const next = rest.length ? rest : [fresh()]; setChats(next); setId(next[0].id); };
  const hour = new Date().getHours(), greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return <MotionConfig reducedMotion="user"><div className="h-dvh flex flex-col max-w-3xl mx-auto px-3">
    <header className="flex items-center gap-2 py-3">
      <button aria-label="Chats" onClick={() => setPanel('chats')}><Menu size={18} /></button>
      <strong className="flex-1 tracking-wide">MIDNIGHT TECH</strong>
      <select aria-label="Tool" value={mode} onChange={e => setMode(e.target.value)}>{['General', 'Coding', 'Research', 'Study', 'Writing', 'Image analysis'].map(m => <option key={m}>{m}</option>)}</select>
      <button aria-label="Settings" onClick={() => setPanel('settings')}><Settings size={18} /></button>
    </header>

    {panel && <motion.aside initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className="fixed inset-y-0 left-0 w-80 max-w-full z-10 p-4 overflow-y-auto flex flex-col gap-3 bg-[var(--bg2)] border-r border-[var(--line)]">
      <button className="self-end" aria-label="Close" onClick={() => setPanel('')}><X size={16} /></button>
      {panel === 'chats' ? <>
        <button onClick={add}><Plus size={16} />New conversation</button>
        {chats.map(c => <div key={c.id} className="flex gap-1">
          <button className="flex-1 min-w-0 truncate" aria-current={c.id === id} onClick={() => { stop(); setId(c.id); setPanel(''); }}>{c.title}</button>
          <button aria-label="Rename" onClick={() => { const title = prompt('Rename conversation', c.title)?.trim(); if (title) patch(c.id, x => ({ ...x, title })); }}><Pencil size={14} /></button>
          <button aria-label="Delete" onClick={() => del(c.id)}><Trash2 size={14} /></button>
        </div>)}
      </> : <>
        <label><input type="checkbox" checked={p.theme === 'light'} onChange={e => setP({ ...p, theme: e.target.checked ? 'light' : 'dark' })} /> Light appearance</label>
        <label><input type="checkbox" checked={p.voice} onChange={e => { setP({ ...p, voice: e.target.checked }); if (!e.target.checked) stop(); }} /> Voice (mic and spoken replies)</label>
        <label>Speech speed {p.rate}×<input className="w-full" type="range" min=".6" max="1.6" step=".1" value={p.rate} onChange={e => setP({ ...p, rate: +e.target.value })} /></label>
        <label>Personality <select value={p.tone} onChange={e => setP({ ...p, tone: e.target.value })}>{['Concise', 'Friendly', 'Detailed'].map(t => <option key={t}>{t}</option>)}</select></label>
        <label>Voice <select className="w-full" value={p.voiceName} onChange={e => setP({ ...p, voiceName: e.target.value })}><option value="">System default</option>{voices.map(v => <option key={v.name}>{v.name}</option>)}</select></label>
        <p>Gemini: {api}</p>
        <button onClick={() => { if (confirm('Clear all chat history?')) { stop(); const c = fresh(); setChats([c]); setId(c.id); } }}>Clear chat history</button>
      </>}
    </motion.aside>}

    <main className="flex-1 overflow-y-auto min-h-0">
      <motion.div layout className={chat.messages.length ? 'w-28 mx-auto py-2' : 'py-8'}><div role="img" aria-label={`Reactor ${state}`} className={`reactor ${state}`} style={chat.messages.length ? { width: 96 } : undefined}>
        {[0, 10, 21].map((n, i) => <i key={n} style={{ '--i': `${n}%`, '--s': `${30 - i * 8}s`, animationDirection: i % 2 ? 'reverse' : 'normal' } as any} />)}<b />
      </div></motion.div>
      {!chat.messages.length && <h1 className="text-center text-xl">{greet}. How can I assist you?</h1>}
      {chat.messages.map((m, i) => <motion.article initial={{ opacity: 0 }} animate={{ opacity: 1 }} key={m.at + m.role} className={`my-3 p-3 rounded-xl border border-[var(--line)] ${m.role === 'user' ? 'ml-10 bg-[var(--bg2)]' : 'bg-[var(--card)]'}`}>
        {m.file && <small>Attached: {m.file}</small>}
        <div className="md break-words"><Markdown remarkPlugins={[gfm]}>{m.text || (busy && i === chat.messages.length - 1 ? 'Thinking…' : m.role === 'model' ? 'No response.' : '')}</Markdown></div>
        <footer className="flex gap-2 items-center text-xs text-[var(--mute)]">
          <time>{new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
          {m.role === 'model' && <button aria-label="Copy" onClick={() => navigator.clipboard?.writeText(m.text).then(() => setNote('Copied.'))}><Copy size={13} /></button>}
          {m.role === 'model' && !busy && i === chat.messages.length - 1 && <button aria-label="Regenerate" onClick={() => { stop(); run(chat.messages.slice(0, -1)); }}><RefreshCw size={13} /></button>}
        </footer>
      </motion.article>)}
      <div ref={end} />
    </main>

    <p role="status" className="text-sm text-[var(--mute)]">{note}{att && ` Attached: ${att.name}`}</p>
    <div className="flex gap-2 pb-[max(12px,env(safe-area-inset-bottom))]">
      <label className="p-2 cursor-pointer" aria-label="Attach image or text file"><Paperclip size={20} /><input type="file" className="hidden" accept="image/png,image/jpeg,image/webp,.txt,.md,.csv,.json,.js,.ts,.py" onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} /></label>
      <input className="flex-1 min-w-0" placeholder="Message MIDNIGHT TECH" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && !e.nativeEvent.isComposing && send()} />
      {p.voice && <button aria-label="Speak" disabled={busy} onClick={talk}><Mic size={18} /></button>}
      {busy || state !== 'idle' && state !== 'error' ? <button aria-label="Stop" onClick={stop}><Square size={18} /></button> : <button aria-label="Send" onClick={() => send()}><Send size={18} /></button>}
    </div>
  </div></MotionConfig>;
}
createRoot(document.getElementById('root')!).render(<App />);
