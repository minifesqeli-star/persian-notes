import { OutputPicker, RecordingTime, SourceTabs, SourceWorkspace, StudioHeader } from './Studio';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AltArrowLeftIcon, AltArrowRightIcon, CoinsIcon, FileAudioIcon, LoaderIcon, MagicWand2Icon, MicrophoneIcon, PaletteIcon, PauseIcon, PlayIcon, RectangleIcon, ScissorsIcon, StarsIcon, TrashBinMinimalisticIcon, UndoLeftIcon, UploadIcon } from '@/components/icons';

import { aiNotesApi, aiVoiceApi, type PipelineCostEstimate } from '@/api/endpoints';
import { useApp } from '@/store/AppProvider';
import { Button, ButtonWithSpinner, Card, Select } from '@/components/ui';
import { PageBorder } from '@/components/border/PageBorder';
import { docJsonToHtml } from '@/utils/staticSchema';
import { faDigits } from '@/utils/fa';
import { applyNoteDesignStyle, paginateAiDoc } from '@/utils/aiNoteLayout';
import { DEFAULT_NOTE_PRESET_ID, designFromPreset, NOTE_PRESETS } from '@/theme/notePresets';
import NoteDesignStage, { DesignSummary, initialWizardDesign } from '@/components/ai/NoteDesignStage';
import { runningHeadsHtml } from '@/utils/runningHeads';
import { resolvePageGeometry } from '@/utils/pageGeometry';
import { mergePreset } from '@/utils/presetMerge';
import {
  audioBufferToWavBlob,
  splitAudioBufferChunks,
  isAudioBufferSilent,
  cutAudioBuffer,
  decodeAudioBlob,
  extractWaveformPeaks,
  formatAudioTime,
  trimAudioBuffer,
} from '@/utils/audioEdit';
import {
  DEFAULT_BORDER_SETTINGS,
  type AINoteDraft,
  type AINoteType,
  type BorderSettings,
  type NoteDesign,
} from '@/types';

type Step = 'source' | 'transcript' | 'design' | 'preview';
const STEPS: Step[] = ['source', 'transcript', 'design', 'preview'];

const NOTE_TYPES = (['full', 'exam', 'summary', 'flashcards', 'tree'] as const).map((id) => ({ id }));

export function VoiceToNoteStudio({ active, onMode }: {
  active: boolean;
  onMode: (mode: 'voice' | 'text') => void;
}) {
  const [designValid, setDesignValid] = useState(true);
  const { subjects, settings, toast } = useApp();
  const navigate = useNavigate();

  const [step, setStep] = useState<Step>('source');

  /* ── Step 1: Audio + Timeline ──────────────────────────────────────── */
  const [audioName, setAudioName] = useState('');
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [directAudioBlob, setDirectAudioBlob] = useState<Blob | null>(null);
  const [sttProvider, setSttProvider] = useState<'whisper' | 'elevenlabs'>('whisper');
  const [history, setHistory] = useState<AudioBuffer[]>([]);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [selStart, setSelStart] = useState(0);
  const [selEnd, setSelEnd] = useState(0);
  const [decoding, setDecoding] = useState(false);
  const [requestingMic, setRequestingMic] = useState(false);
  const [recording, setRecording] = useState(false);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const transcriptAudio = useRef<HTMLAudioElement>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  /* ── Step 2: Transcript & Literary Editing ─────────────────────────── */
  const [rawTranscript, setRawTranscript] = useState('');
  const [editedTranscript, setEditedTranscript] = useState('');
  const [textView, setTextView] = useState<'edited' | 'raw'>('raw');
  const [transcribing, setTranscribing] = useState(false);
  const [sttProgress, setSttProgress] = useState<{ current: number; total: number; percent: number } | null>(null);
  const [proofreading, setProofreading] = useState(false);
  const [aiTick, setAiTick] = useState(0);

  /* ── Step 3: Graphical Booklet ─────────────────────────────────────── */
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [noteType, setNoteType] = useState<AINoteType>('full');
  const [instruction, setInstruction] = useState('');
  const [generating, setGenerating] = useState(false);
  const [draft, setDraft] = useState<AINoteDraft | null>(null);
  const [rawDoc, setRawDoc] = useState<Record<string, unknown> | null>(null);

  /* ── Step 4: Theme & Presets ───────────────────────────────────────── */
  const [noteDesign, setNoteDesign] = useState<NoteDesign>(() => initialWizardDesign(designFromPreset(DEFAULT_NOTE_PRESET_ID)));
  const [pageIdx, setPageIdx] = useState(0);

  /* ── Commit ────────────────────────────────────────────────── */
  const [committing, setCommitting] = useState(false);
  const [estimate, setEstimate] = useState<PipelineCostEstimate | null>(null);

  const busy = requestingMic || decoding || recording || transcribing || proofreading || generating || committing;
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!active) {
      audioElRef.current?.pause();
      transcriptAudio.current?.pause();
    }
  }, [active]);

  const activeTextValue = textView === 'edited' ? editedTranscript : rawTranscript;
  const estimateRequest = useRef(0);
  const refreshEstimate = useCallback(() => {
    const requestId = ++estimateRequest.current;
    const durationSec = audioBuffer ? Math.max(0, Math.round(selEnd - selStart)) : 0;
    const textChars = activeTextValue.trim().length;
    aiVoiceApi
      .estimate({ durationSec, textChars, noteType, sttProvider })
      .then((result) => {
        if (requestId === estimateRequest.current) setEstimate(result);
      })
      .catch(() => undefined);
  }, [audioBuffer, selStart, selEnd, activeTextValue, noteType, sttProvider]);

  useEffect(() => {
    if (!proofreading && !generating) {
      setAiTick(0);
      return;
    }
    const id = window.setInterval(() => setAiTick((n) => n + 1), 1600);
    return () => window.clearInterval(id);
  }, [proofreading, generating]);

  useEffect(() => {
    const t = window.setTimeout(() => refreshEstimate(), 280);
    return () => {
      estimateRequest.current++;
      window.clearTimeout(t);
    };
  }, [refreshEstimate]);

  const syncAudioElementUrl = useCallback((buf: AudioBuffer) => {
    const wav = audioBufferToWavBlob(buf, 22050);
    const url = URL.createObjectURL(wav);
    setAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
    setPlaying(false);
    setCurrentTime(0);
    setSelStart(0);
    setSelEnd(buf.duration);
  }, []);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const loadAudioBlob = useCallback(
    async (blob: Blob, name: string) => {
      setDecoding(true);
      try {
        const decoded = await decodeAudioBlob(blob);
        setDirectAudioBlob(null);
        setAudioName(name);
        setHistory([]);
        setAudioBuffer(decoded);
        const url = URL.createObjectURL(blob);
        setAudioUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
        setPlaying(false);
        setCurrentTime(0);
        setSelStart(0);
        setSelEnd(decoded.duration);
        toast('فایل صوتی بارگذاری شد.', 'success');
      } catch {
        if (blob.size <= 18 * 1024 * 1024) {
          setAudioBuffer(null);
          setDirectAudioBlob(blob);
          setAudioName(name);
          setHistory([]);
          const url = URL.createObjectURL(blob);
          setAudioUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return url;
          });
          setPlaying(false);
          setCurrentTime(0);
          setSelStart(0);
          setSelEnd(0);
          toast('مرورگر نتوانست موج این فرمت را نمایش دهد، اما ارسال مستقیم به تبدیل متن فعال است.', 'warning');
        } else {
          toast('مرورگر این فرمت را پشتیبانی نکرد (مثلاً AMR/WMA) و حجم آن بیش از ۱۸ مگابایت است. لطفاً به MP3، WAV یا M4A تبدیل کنید.', 'error');
        }
      } finally {
        setDecoding(false);
      }
    },
    [toast]
  );

  useEffect(() => () => {
    const recorder = mediaRecRef.current;
    if (recorder) {
      recorder.onstop = null;
      recorder.stream.getTracks().forEach((track) => track.stop());
    }
  }, []);

  const startRecording = async () => {
    setRequestingMic(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      recChunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) recChunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        rec.stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recChunksRef.current, { type: rec.mimeType || 'audio/webm' });
        void loadAudioBlob(blob, `صدای ضبط‌شده.webm`);
      };
      mediaRecRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      toast('ضبط شروع نشد. دسترسی مرورگر به میکروفون را بررسی کن.', 'error');
    } finally {
      setRequestingMic(false);
    }
  };

  const stopRecording = () => {
    mediaRecRef.current?.stop();
    setRecording(false);
  };

  const peaks = useMemo(
    () => (audioBuffer ? extractWaveformPeaks(audioBuffer, 140) : []),
    [audioBuffer]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !audioBuffer || !peaks.length) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const dur = Math.max(0.01, audioBuffer.duration);
    const sX = (selStart / dur) * w;
    const eX = (selEnd / dur) * w;

    ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
    ctx.fillRect(sX, 0, Math.max(2, eX - sX), h);

    const barW = w / peaks.length;
    peaks.forEach((p, idx) => {
      const x = idx * barW;
      const barH = p * (h * 0.8);
      const y = (h - barH) / 2;
      const inSel = x >= sX && x <= eX;
      ctx.fillStyle = inSel ? '#0284c7' : 'rgba(120, 130, 145, 0.35)';
      ctx.fillRect(x + 1, y, Math.max(1.5, barW - 2), barH);
    });

    const playX = (currentTime / dur) * w;
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(playX, 0, 2, h);
  }, [audioBuffer, peaks, selStart, selEnd, currentTime, step]);

  const applyTrim = () => {
    if (!audioBuffer) return;
    if (selEnd - selStart < 0.3) {
      toast('بازهٔ انتخاب‌شده خیلی کوتاه است.', 'warning');
      return;
    }
    setHistory((h) => [...h, audioBuffer]);
    const next = trimAudioBuffer(audioBuffer, selStart, selEnd);
    setAudioBuffer(next);
    syncAudioElementUrl(next);
    toast('فقط بازهٔ انتخابی نگه داشته شد.', 'success');
  };

  const applyCut = () => {
    if (!audioBuffer) return;
    if (selEnd - selStart < 0.2) {
      toast('بازهٔ انتخاب‌شده خیلی کوتاه است.', 'warning');
      return;
    }
    try {
      setHistory((h) => [...h, audioBuffer]);
      const next = cutAudioBuffer(audioBuffer, selStart, selEnd);
      setAudioBuffer(next);
      syncAudioElementUrl(next);
      toast('بخش انتخابی حذف شد.', 'success');
    } catch (e) {
      toast((e as Error).message, 'warning');
    }
  };

  const undoAudio = () => {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setAudioBuffer(prev);
    syncAudioElementUrl(prev);
  };

  const togglePlay = () => {
    const el = audioElRef.current;
    if (!el) return;
    if (el.paused) {
      if (currentTime < selStart || currentTime >= selEnd) el.currentTime = selStart;
      void el.play();
      setPlaying(true);
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  /* ── Step 2 Actions ────────────────────────────────────────────────── */
  const runStt = async () => {
    if (!audioBuffer && !directAudioBlob) {
      toast('ابتدا فایل صوتی را بارگذاری کنید.', 'warning');
      return;
    }
    setTranscribing(true);
    setTextView('raw');
    try {
      if (!audioBuffer && directAudioBlob) {
        setSttProgress({ current: 1, total: 1, percent: 25 });
        const res = await aiVoiceApi.transcribeBlob(directAudioBlob, {
          filename: audioName || 'voice.mp3',
          language: 'fa',
          provider: sttProvider,
        });
        const text = (res.text || '').trim();
        if (!text) throw new Error('متنی در فایل صوتی تشخیص داده نشد.');
        setRawTranscript(text);
        setEditedTranscript(text);
        setSttProgress({ current: 1, total: 1, percent: 100 });
        toast('متن صدا با موفقیت استخراج شد.', 'success');
        refreshEstimate();
        return;
      }
      const buf = audioBuffer!;
      const hasSubRange = selStart > 0.1 || selEnd < buf.duration - 0.1;
      const activeBuffer = hasSubRange ? trimAudioBuffer(buf, selStart, selEnd) : buf;
      const chunks = splitAudioBufferChunks(activeBuffer, 60);
      setSttProgress({ current: 1, total: chunks.length, percent: 5 });
      let combined = '';
      for (let i = 0; i < chunks.length; i++) {
        setSttProgress({
          current: i + 1,
          total: chunks.length,
          percent: Math.round(((i + 0.2) / chunks.length) * 100),
        });
        if (isAudioBufferSilent(chunks[i])) {
          setSttProgress({
            current: i + 1,
            total: chunks.length,
            percent: Math.round(((i + 1) / chunks.length) * 100),
          });
          continue;
        }
        const wav = audioBufferToWavBlob(chunks[i], 16000);
        const res = await aiVoiceApi.transcribeBlob(wav, {
          filename: `part-${i + 1}.wav`,
          language: 'fa',
          durationSec: Math.round(chunks[i].duration),
          provider: sttProvider,
        });
        const partText = (res.text || '').trim();
        if (partText) {
          combined = combined ? `${combined}\n${partText}` : partText;
          setRawTranscript(combined);
          setEditedTranscript(combined);
        }
        setSttProgress({
          current: i + 1,
          total: chunks.length,
          percent: Math.round(((i + 1) / chunks.length) * 100),
        });
      }
      if (!combined.trim()) {
        throw new Error('متنی در بازهٔ انتخابی تشخیص داده نشد.');
      }
      toast('متن صدا با موفقیت استخراج شد.', 'success');
      refreshEstimate();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setTranscribing(false);
      setSttProgress(null);
    }
  };

  const runProofread = async () => {
    const source = (textView === 'raw' ? rawTranscript : editedTranscript || rawTranscript).trim();
    if (source.length < 5) {
      toast('ابتدا متن را وارد کنید یا از فایل صوتی استخراج نمایید.', 'warning');
      return;
    }
    setProofreading(true);
    try {
      const res = await aiVoiceApi.proofread(source);
      setEditedTranscript(res.editedText);
      setTextView('edited');
      toast('متن از نظر نگارشی و ادبی اصلاح شد.', 'success');
      refreshEstimate();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setProofreading(false);
    }
  };

  /* ── Step 3 Actions ────────────────────────────────────────────────── */
  const runGenerateBooklet = async () => {
    if (!designValid || busy) return;
    const source = activeTextValue.trim();
    if (source.length < 20) {
      toast('متن برای ساخت جزوه خیلی کوتاه است.', 'warning');
      return;
    }
    setGenerating(true);
    try {
      const res = await aiNotesApi.generate({
        noteDesign,
        text: source,
        noteType,
        title: title.trim() || undefined,
        instruction: instruction.trim() || undefined,
      });
      setDraft(res.draft);
      setRawDoc(res.doc);
      if (!title.trim() && res.draft.title) setTitle(res.draft.title);
      setPageIdx(0);
      setStep('preview');
      toast('جزوهٔ شما ساخته شد.', 'success');
      refreshEstimate();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setGenerating(false);
    }
  };

  /* ── Live Paginated Preview ─────────────────────────────────── */
  useEffect(() => {
    if (active) applyNoteDesignStyle(noteDesign);
  }, [noteDesign, active]);

  const layout = useMemo(() => {
    if (!active || step !== 'preview' || !rawDoc) return null;
    return paginateAiDoc(rawDoc, {
      design: noteDesign,
      pageKind: 'framed',
      maxPages: 200,
    });
  }, [rawDoc, noteDesign, active, step]);

  const previewPages = useMemo(() => {
    if (!layout) return [];
    const nodes = Array.isArray(layout.doc.content)
      ? (layout.doc.content as Array<Record<string, unknown>>)
      : [];
    const pages: Array<{ id: string; html: string }> = [];
    let chunk: Array<Record<string, unknown>> = [];
    const flush = () => {
      pages.push({
        id: `p${pages.length + 1}`,
        html: docJsonToHtml({ type: 'doc', content: chunk.length ? chunk : [{ type: 'paragraph' }] }),
      });
      chunk = [];
    };
    for (const n of nodes) {
      if (n.type === 'pageBreak') flush();
      else chunk.push(n);
    }
    flush();
    return pages;
  }, [layout]);

  const previewGeom = useMemo(() => resolvePageGeometry(noteDesign, 'framed'), [noteDesign]);

  const paperHost = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.65);
  useEffect(() => {
    const host = paperHost.current;
    if (!host || !active) return;
    const observer = new ResizeObserver(([entry]) => {
      setScale(Math.min(1, entry.contentRect.width / previewGeom.widthPx));
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, [active, step, previewGeom.widthPx]);

  const activePage = previewPages[Math.min(pageIdx, Math.max(0, previewPages.length - 1))] ?? null;
  const activeBorder: BorderSettings = {
    ...DEFAULT_BORDER_SETTINGS,
    ...(settings?.border ?? {}),
    ...(noteDesign.border ?? {}),
  };

  /* ── Commit ─────────────────────────────────────────────────── */
  const commitAndOpenEditor = async () => {
    if (!draft || !layout) return;
    setCommitting(true);
    try {
      const res = await aiNotesApi.commit({
        draftId: draft.id,
        title: title.trim() || draft.title,
        subjectId: subjectId || null,
        doc: layout.doc,
        noteDesign: noteDesign as unknown as Record<string, unknown>,
      });
      toast('جزوه ذخیره شد.', 'success');
      navigate(`/editor/${res.note._id}`);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setCommitting(false);
    }
  };

  const wordCount = activeTextValue.trim().split(/\s+/).filter(Boolean).length;

  return (
    <div>
      <StudioHeader mode="voice" active={active} onMode={onMode} disabled={busy}
        current={STEPS.indexOf(step)} onBack={(index) => setStep(STEPS[index])} />

      {/* ── STEP 1: VOICE UPLOAD & TIMELINE CUT ───────────────────────── */}
      {step === 'source' && (
        <SourceWorkspace
          tabs={<SourceTabs mode="voice" onMode={onMode} disabled={busy} />}
          source={<>
            {!audioBuffer && !decoding && !directAudioBlob && (
              <div className={`luna-drop ${dragging ? 'is-over' : ''}`}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (!busy) setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  const file = event.dataTransfer.files[0];
                  if (!file || busy) return;
                  if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|ogg|opus|webm|flac|aac|mp4)$/i.test(file.name)) {
                    toast('یک فایل صوتی انتخاب کن.', 'warning');
                    return;
                  }
                  void loadAudioBlob(file, file.name);
                }}>
                <span className="luna-drop-icon" aria-hidden="true"><FileAudioIcon /></span>
                {recording ? <>
                  <RecordingTime />
                  <Button variant="danger" onClick={stopRecording}><RectangleIcon className="h-4 w-4" /> توقف ضبط</Button>
                </> : <>
                  <strong>فایل صوتی کلاس را اینجا رها کن</strong>
                  <small dir="ltr">MP3 · WAV · M4A · OGG · WebM</small>
                  <div className="luna-upload">
                    <label><UploadIcon /> انتخاب فایل صوتی
                      <input type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg,.opus,.webm,.flac,.aac,.mp4"
                        className="sr-only" disabled={busy} onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) void loadAudioBlob(file, file.name);
                        }} />
                    </label>
                    <Button variant="secondary" disabled={busy} onClick={() => void startRecording()}>
                      <MicrophoneIcon /> ضبط با میکروفون
                    </Button>
                  </div>
                </>}
              </div>
            )}
            {directAudioBlob && (
              <div className="space-y-3">
                <strong className="break-all">{audioName}</strong>
                <p>این فرمت بدون برش برای تبدیل به متن ارسال می‌شود.</p>
                <Button variant="secondary" onClick={() => { setDirectAudioBlob(null); setAudioUrl(null); }}>تغییر فایل</Button>
              </div>
            )}
            {decoding && (
              <div className="flex items-center justify-center gap-2 py-14 text-[0.82rem] text-ink-500">
                <LoaderIcon className="h-5 w-5 animate-spin text-accent-600" />
                در حال آماده‌سازی فایل صوتی…
              </div>
            )}

            {audioBuffer && audioUrl && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[0.82rem] font-bold text-ink-800 dark:text-ink-100">
                    <FileAudioIcon className="h-4 w-4 text-accent-600" />
                    <span className="max-w-[260px] truncate">{audioName}</span>
                  </div>
                  <div className="flex items-center gap-3 text-[0.74rem] text-ink-500">
                    <span>مدت کل: {faDigits(formatAudioTime(audioBuffer.duration))}</span>
                    <span>
                      بازه: {faDigits(formatAudioTime(selStart))} تا {faDigits(formatAudioTime(selEnd))}
                    </span>
                    <label className="cursor-pointer font-semibold text-accent-600 hover:underline">
                      تغییر فایل
                      <input
                        type="file"
                        accept="audio/*,.mp3,.wav,.m4a,.ogg,.opus,.webm,.flac,.aac,.mp4"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void loadAudioBlob(f, f.name);
                        }}
                      />
                    </label>
                  </div>
                </div>

                <canvas
                  ref={canvasRef}
                  width={840}
                  height={110}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    const t = ratio * audioBuffer.duration;
                    setCurrentTime(t);
                    if (audioElRef.current) audioElRef.current.currentTime = t;
                  }}
                  className="h-28 w-full cursor-pointer rounded-xl border border-line bg-surface-2/40"
                />

                <audio
                  ref={audioElRef}
                  src={audioUrl}
                  onTimeUpdate={(e) => {
                    const t = e.currentTarget.currentTime;
                    setCurrentTime(t);
                    if (t >= selEnd && playing) {
                      e.currentTarget.pause();
                      setPlaying(false);
                    }
                  }}
                  onEnded={() => setPlaying(false)}
                  className="hidden"
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="grid gap-1 text-[0.72rem] font-semibold text-ink-600 dark:text-ink-300">
                    شروع بازه ({faDigits(formatAudioTime(selStart))})
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0.1, audioBuffer.duration - 0.1)}
                      step={0.1}
                      value={selStart}
                      onChange={(e) => setSelStart(Math.min(Number(e.target.value), selEnd - 0.2))}
                    />
                  </label>
                  <label className="grid gap-1 text-[0.72rem] font-semibold text-ink-600 dark:text-ink-300">
                    پایان بازه ({faDigits(formatAudioTime(selEnd))})
                    <input
                      type="range"
                      min={0.1}
                      max={audioBuffer.duration}
                      step={0.1}
                      value={selEnd}
                      onChange={(e) => setSelEnd(Math.max(Number(e.target.value), selStart + 0.2))}
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
                  <Button size="sm" variant="secondary" onClick={togglePlay}>
                    {playing ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4" />}
                    {playing ? 'توقف' : 'پخش بازه'}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={applyTrim}>
                    <ScissorsIcon className="h-4 w-4" />
                    نگه‌داشتن بازه
                  </Button>
                  <Button size="sm" variant="secondary" onClick={applyCut}>
                    <TrashBinMinimalisticIcon className="h-4 w-4" />
                    حذف بازه
                  </Button>
                  <Button size="sm" variant="ghost" disabled={!history.length} onClick={undoAudio}>
                    <UndoLeftIcon className="h-4 w-4" />
                    بازگردانی
                  </Button>
                </div>
              </div>
            )}
          </>}
          metadata={
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5 text-[0.76rem] font-bold text-ink-700 dark:text-ink-200">
                عنوان جزوه (اختیاری)
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثلاً: جلسهٔ اول درس"
                  className="h-10 rounded-xl border border-line bg-surface-1 px-3 text-[0.82rem] outline-none focus:ring-2 focus:ring-accent-500/30 dark:bg-surface-2"
                />
              </label>
              <Select label="درس (اختیاری)" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                  <option value="">بدون درس</option>
                  {subjects.map((s) => (
                    <option key={s._id} value={s._id}>{s.name}</option>
                  ))}
              </Select>
            </div>

          }
          output={<OutputPicker types={NOTE_TYPES} selected={noteType} onSelect={setNoteType} />}
          actions={<>
            <button type="button" disabled={busy} onClick={() => setStep('transcript')}>متن پیاده‌شده دارم</button>
            <Button disabled={busy || (!audioBuffer && !directAudioBlob)} onClick={() => setStep('transcript')}>
              ادامه و بازبینی متن <AltArrowLeftIcon className="h-4 w-4" />
            </Button>
          </>}
        />
      )}

      {/* ── STEP 2: TRANSCRIPTION & LITERARY EDITING ──────────────────── */}
      {step === 'transcript' && (
        <div className="luna-transcript">
          <Card className="space-y-4 p-6">
            <h2>بازبینی متن درس</h2>
            {audioUrl && <audio ref={transcriptAudio} className="w-full" src={audioUrl} controls preload="metadata" />}
            <p>متنِ تب انتخاب‌شده برای ساخت جزوه استفاده می‌شود.</p>
            <fieldset disabled={busy} className="flex min-w-0 flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 rounded-xl bg-surface-2 p-1 dark:bg-surface-3">
                <button
                  type="button"
                  aria-pressed={textView === 'raw'}
                  onClick={() => setTextView('raw')}
                  className={`rounded-lg px-3 py-1.5 text-[0.75rem] font-bold transition ${
                    textView === 'raw' ? 'bg-white text-ink-900 shadow-sm dark:bg-surface-1 dark:text-white' : 'text-ink-500'
                  }`}
                >
                  متن اولیه
                </button>
                <button
                  type="button"
                  aria-pressed={textView === 'edited'}
                  onClick={() => setTextView('edited')}
                  className={`rounded-lg px-3 py-1.5 text-[0.75rem] font-bold transition ${
                    textView === 'edited' ? 'bg-white text-ink-900 shadow-sm dark:bg-surface-1 dark:text-white' : 'text-ink-500'
                  }`}
                >
                  متن ویراسته‌شده
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {(audioBuffer || directAudioBlob) && (
                  <>
                    <div className="inline-flex items-center rounded-xl border border-ink-200 dark:border-ink-700 bg-ink-50 dark:bg-ink-900 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setSttProvider('whisper')}
                        className={`px-2.5 py-1.5 rounded-lg font-medium transition ${
                          sttProvider === 'whisper'
                            ? 'bg-white dark:bg-ink-800 text-ink-900 dark:text-white shadow-sm'
                            : 'text-ink-500 hover:text-ink-800 dark:hover:text-ink-200'
                        }`}
                      >
                        Whisper
                      </button>
                      <button
                        type="button"
                        onClick={() => setSttProvider('elevenlabs')}
                        className={`px-2.5 py-1.5 rounded-lg font-medium transition ${
                          sttProvider === 'elevenlabs'
                            ? 'bg-white dark:bg-ink-800 text-ink-900 dark:text-white shadow-sm'
                            : 'text-ink-500 hover:text-ink-800 dark:hover:text-ink-200'
                        }`}
                      >
                        ElevenLabs
                      </button>
                    </div>
                    <ButtonWithSpinner loading={transcribing} onClick={() => void runStt()}>
                      <StarsIcon className="h-4 w-4" />
                      استخراج متن از صدا
                    </ButtonWithSpinner>
                  </>
                )}
                <ButtonWithSpinner disabled={busy || activeTextValue.trim().length < 5} loading={proofreading} onClick={() => void runProofread()}>
                  <MagicWand2Icon className="h-4 w-4" />
                  اصلاح نگارشی و ادبی
                </ButtonWithSpinner>
              </div>
            </fieldset>

            {(transcribing || proofreading) && (
              <div role="status" className="space-y-2 rounded-xl border border-accent-500/30 bg-accent-600/[0.06] px-4 py-3 text-[0.76rem]">
                <div className="flex items-center justify-between gap-2 font-bold text-accent-700 dark:text-accent-300">
                  <span className="flex items-center gap-2">
                    <LoaderIcon className="h-4 w-4 animate-spin" />
                    {transcribing
                      ? `در حال تبدیل بخش ${faDigits(sttProgress?.current ?? 1)} از ${faDigits(sttProgress?.total ?? 1)} صدا به متن…`
                      : ['در حال تحلیل جملات گفتاری…', 'اصلاح املا، نیم‌فاصله و علائم نگارشی…', 'بازنویسی به نثر روان جزوه‌ای…'][aiTick % 3]}
                  </span>
                  {transcribing && sttProgress && (
                    <span>{faDigits(sttProgress.percent)}٪</span>
                  )}
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-accent-600/15">
                  <div
                    className={`h-full rounded-full bg-accent-600 transition-all duration-300 ${
                      proofreading ? 'animate-pulse' : ''
                    }`}
                    style={{ width: transcribing && sttProgress ? `${Math.max(8, sttProgress.percent)}%` : '68%' }}
                  />
                </div>
              </div>
            )}

            <textarea
              rows={9} aria-label="متن درس" disabled={busy}
              value={activeTextValue}
              onChange={(e) => {
                if (textView === 'edited') setEditedTranscript(e.target.value);
                else setRawTranscript(e.target.value);
              }}
              dir="auto"
              placeholder={
                textView === 'raw'
                  ? 'متن استخراج‌شده از صدا اینجا قرار می‌گیرد؛ همچنین می‌توانید متن خودتان را مستقیماً وارد کنید…'
                  : 'نسخهٔ ویراسته‌شده از نظر املا، نیم‌فاصله و نثر کتابی اینجا نمایش داده می‌شود و قابل اصلاح دستی است…'
              }
              className="w-full rounded-xl border border-line bg-surface-1 p-4 text-[0.84rem] leading-8 text-ink-900 outline-none focus:ring-2 focus:ring-accent-500/30 dark:bg-surface-2 dark:text-ink-100"
            />

            <label className="grid gap-1.5 text-[0.76rem] font-bold text-ink-700 dark:text-ink-200">
              توضیح تکمیلی (اختیاری)
              <input
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder="مثلاً: نکات امتحانی را در کادر جداگانه قرار بده"
                className="h-10 rounded-xl border border-line bg-surface-1 px-3 text-[0.82rem] outline-none focus:ring-2 focus:ring-accent-500/30 dark:bg-surface-2"
              />
            </label>

            <div className="luna-actions">
              <Button variant="ghost" disabled={busy} onClick={() => setStep('source')}>
                <AltArrowRightIcon className="h-4 w-4" />
                مرحلهٔ قبل
              </Button>
              <span className="text-[0.72rem] text-ink-400">
                {activeTextValue.trim().length < 20 ? 'حداقل ۲۰ نویسه وارد کن' : faDigits(wordCount) + ' کلمه'}
              </span>
              <Button
                disabled={busy || activeTextValue.trim().length < 20}
                onClick={() => setStep('design')}
              >
                طراحی و ظاهر جزوه
                <AltArrowLeftIcon className="h-4 w-4" />
              </Button>
            </div>
          </Card>
        </div>
      )}

      {step === 'design' && (
        <Card className="space-y-4">
          <h2 className="font-bold">طراحی و ظاهر جزوه</h2>
          <p className="text-[0.75rem] leading-6 text-ink-500 dark:text-ink-400">
            ظاهر و ساختار جزوه‌ات را قبل از تولید مشخص کن.
          </p>
          <p className="text-sm text-ink-500">{title || audioName || 'متن درس'} · {faDigits(wordCount)} کلمه</p>
          <fieldset disabled={generating} className="min-w-0">
            <NoteDesignStage design={noteDesign} onChange={setNoteDesign} onValidityChange={setDesignValid} />
          </fieldset>
          <div className="rounded-xl bg-surface-2/60 px-3.5 py-3 dark:bg-surface-3/40">
            <h3 className="mb-2 text-[0.78125rem] font-bold text-ink-800 dark:text-ink-100">مرور تنظیمات</h3>
            <DesignSummary design={noteDesign} />
          </div>
          {generating && (
            <div role="status" className="space-y-2 rounded-xl border border-accent-500/30 bg-accent-600/[0.06] px-4 py-3 text-[0.76rem]">
              <div className="flex items-center gap-2 font-bold text-accent-700 dark:text-accent-300">
                <LoaderIcon className="h-4 w-4 animate-spin" />
                <span>
                  {['در حال استخراج تیترها و مفاهیم اصلی…', 'طراحی کادرهای آموزشی، مثال‌ها و جدول‌ها…', 'چیدمان و صفحه‌بندی نهایی روی صفحه‌ها…'][aiTick % 3]}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-accent-600/15">
                <div className="h-full w-3/4 animate-pulse rounded-full bg-accent-600" />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <Button variant="ghost" disabled={generating} onClick={() => setStep('transcript')}>بازگشت به متن</Button>
            <ButtonWithSpinner loading={generating} disabled={busy || !designValid} onClick={() => void runGenerateBooklet()}>
              <StarsIcon className="h-4 w-4" />
              تأیید و تولید پیش‌نویس
            </ButtonWithSpinner>
          </div>
        </Card>
      )}

      {/* ── REVIEW: PRESETS & LIVE PREVIEW ─────────────────────────── */}
      {step === 'preview' && (
        <div className="luna-review luna-audio-review grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Card className="space-y-3 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[0.78rem] font-bold text-ink-700 dark:text-ink-200">
                صفحهٔ {faDigits(pageIdx + 1)} از {faDigits(Math.max(1, previewPages.length))}
              </span>
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={pageIdx <= 0}
                  onClick={() => setPageIdx((i) => Math.max(0, i - 1))}
                >
                  قبلی
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={pageIdx >= previewPages.length - 1}
                  onClick={() => setPageIdx((i) => Math.min(previewPages.length - 1, i + 1))}
                >
                  بعدی
                </Button>
              </div>
            </div>
            {activePage ? (
              <div ref={paperHost} className="overflow-x-auto rounded-xl bg-surface-2 p-4">
                <div
                  className="pn-note-design relative mx-auto bg-white text-ink-900 shadow-card"
                  style={{
                    width: previewGeom.widthPx,
                    height: previewGeom.heightPx,
                    zoom: scale,
                    '--pn-page-pad-top': `${previewGeom.paddingPx.top}px`,
                    '--pn-page-pad-right': `${previewGeom.paddingPx.right}px`,
                    '--pn-page-pad-bottom': `${previewGeom.paddingPx.bottom}px`,
                    '--pn-page-pad-left': `${previewGeom.paddingPx.left}px`,
                  } as CSSProperties}
                >
                  <PageBorder settings={activeBorder} title={title || draft?.title} pageNumber={previewGeom.isLegacy ? pageIdx + 1 : undefined} totalPages={previewPages.length} />
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[2]"
                    dangerouslySetInnerHTML={{ __html: runningHeadsHtml(previewGeom, pageIdx + 1) }} />
                  <div
                    className="ProseMirror relative z-10"
                    style={{
                      height: '100%',
                      paddingTop: previewGeom.paddingPx.top,
                      paddingRight: previewGeom.paddingPx.right,
                      paddingBottom: previewGeom.paddingPx.bottom,
                      paddingLeft: previewGeom.paddingPx.left,
                      ...(previewGeom.columns.count > 1 ? {
                        columnCount: previewGeom.columns.count,
                        columnGap: previewGeom.columns.gapPx,
                        columnFill: 'auto' as const,
                        ...(previewGeom.columns.separator ? { columnRule: '1px solid rgba(0,0,0,0.18)' } : {}),
                      } : {}),
                    }}
                    dangerouslySetInnerHTML={{ __html: activePage.html }}
                  />
                </div>
              </div>
            ) : (
              <p className="py-16 text-center text-[0.8rem] text-ink-400">
                پیش‌نمایش جزوه آماده نیست.
              </p>
            )}
          </Card>
          <aside>
            <Card>
              <fieldset disabled={committing} className="min-w-0 space-y-3">
                <div className="flex items-center gap-2 text-[0.84rem] font-bold text-ink-900 dark:text-ink-100">
                  <PaletteIcon className="h-4 w-4 text-accent-600" />
                  سبک جزوه
                </div>
                <div className="grid gap-2">
                  {NOTE_PRESETS.map((p) => {
                    const selected = noteDesign.preset === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setNoteDesign((d) => mergePreset(d, designFromPreset(p.id)).design)}
                        className={`rounded-xl border p-3 text-right transition ${
                          selected
                            ? 'border-accent-500 bg-accent-600/10'
                            : 'border-line bg-surface-1 hover:bg-surface-2/60 dark:bg-surface-2/40'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[0.78rem] font-bold text-ink-900 dark:text-ink-100">{p.label}</span>
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-black/10"
                            style={{ background: p.design.border?.primaryColor ?? '#1e3a5f' }}
                          />
                        </div>
                        <p className="mt-1 text-[0.67rem] leading-5 text-ink-500">{p.description}</p>
                      </button>
                    );
                  })}
                </div>
                <details className="rounded-xl border border-line px-3 py-2">
                  <summary className="cursor-pointer text-[0.75rem] font-bold text-ink-800 dark:text-ink-100">
                    اندازه، حاشیه، سربرگ و ستون‌ها
                  </summary>
                  <div className="mt-3">
                    <NoteDesignStage
                      design={noteDesign}
                      onChange={setNoteDesign}
                      onValidityChange={setDesignValid}
                      pageKind="framed"
                      showPresets={false}
                      showPreview={false}
                    />
                  </div>
                </details>
              </fieldset>
            </Card>
          </aside>
          <div className="luna-actions luna-save">
            <strong className="break-words">{title || draft?.title} · {faDigits(previewPages.length)} صفحه</strong>
            <div className="flex flex-wrap gap-2">
              <ButtonWithSpinner loading={committing} disabled={busy || !designValid || !draft || !layout}
                onClick={() => void commitAndOpenEditor()}>
                ذخیره و ورود به ویرایشگر
              </ButtonWithSpinner>
              <Button variant="ghost" size="sm" disabled={committing} onClick={() => setStep('design')}>
                بازگشت به طراحی
              </Button>
            </div>
          </div>
        </div>
      )}

      {estimate && (
        <details className="luna-cost">
          <summary>
            <CoinsIcon className="inline h-5 w-5" /> برآورد مصرف · {estimate.totalTokens ? faDigits(estimate.totalCoinsNeeded) + ' کوین' : 'پس از ورود محتوا'}
            {' · '}موجودی {faDigits(estimate.billing.coinBalance)} کوین
          </summary>
          <div className="space-y-2.5 rounded-xl border border-line bg-surface-1/80 px-4 py-3 text-[0.73rem] dark:bg-surface-2/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-ink-800 dark:text-ink-100">
                  <CoinsIcon className="h-4 w-4 text-amber-500" />
                  برآورد مصرف:
                </span>
                {estimate.totalTokens > 0 ? (
                  <span className="font-semibold text-ink-700 dark:text-ink-200">
                    {faDigits(estimate.totalTokens.toLocaleString('en-US'))} توکن
                    <span className="mx-1.5 text-ink-300">·</span>
                    <span dir="ltr" className="font-mono text-[0.72rem] text-emerald-700 dark:text-emerald-300">
                      ~${estimate.totalUsd.toFixed(4)}
                    </span>
                    {estimate.totalCoinsNeeded > 0 && (
                      <>
                        <span className="mx-1.5 text-ink-300">·</span>
                        <span className="text-amber-700 dark:text-amber-300">
                          {faDigits(estimate.totalCoinsNeeded)} کوین
                        </span>
                      </>
                    )}
                  </span>
                ) : (
                  <span className="text-ink-500">پس از ورود صدا یا متن محاسبه می‌شود</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-ink-600 dark:text-ink-300">
                <span>
                  سهمیهٔ {estimate.billing.planName}:{' '}
                  <strong className="text-ink-900 dark:text-ink-100">
                    {faDigits(estimate.quotaPercent)}٪
                  </strong>
                  {estimate.totalTokens > 0 && estimate.projectedQuotaPercent > estimate.quotaPercent && (
                    <span className="text-accent-600 dark:text-accent-300">
                      {' '}← {faDigits(estimate.projectedQuotaPercent)}٪
                    </span>
                  )}
                </span>
                <span>
                  کوین:{' '}
                  <strong className="text-ink-900 dark:text-ink-100">
                    {faDigits(estimate.billing.coinBalance)}
                  </strong>
                </span>
                {!estimate.canAfford && (
                  <Link
                    to="/subscription"
                    className="rounded-lg bg-amber-500/15 px-2.5 py-0.5 font-bold text-amber-700 hover:bg-amber-500/25 dark:text-amber-300"
                  >
                    افزایش اعتبار
                  </Link>
                )}
              </div>
            </div>

            {/* 0 to 100% quota progress bar */}
            <div className="space-y-1">
              <div
                className="relative h-2 w-full overflow-hidden rounded-full bg-surface-2 dark:bg-surface-3"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={estimate.projectedQuotaPercent}
                aria-label="نوار مصرف سهمیه از ۰ تا ۱۰۰ درصد"
              >
                <div
                  className="absolute inset-y-0 right-0 rounded-full bg-accent-500/35 transition-all"
                  style={{ width: `${estimate.projectedQuotaPercent}%` }}
                />
                <div
                  className="absolute inset-y-0 right-0 rounded-full bg-accent-600 transition-all"
                  style={{ width: `${estimate.quotaPercent}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[0.67rem] text-ink-400">
                <div className="flex flex-wrap items-center gap-1.5">
                  {estimate.steps.map((s) => {
                    const isCur = s.step === STEPS.indexOf(step) + 1;
                    let badgeText = 'رایگان';
                    if (s.pendingInput) badgeText = 'وابسته به حجم';
                    else if (!s.free) {
                      badgeText = `${faDigits(s.tokens)} توکن ($${s.usd.toFixed(4)})`;
                    }
                    return (
                      <span
                        key={s.step}
                        className={`rounded-md px-2 py-0.5 ${
                          isCur
                            ? 'bg-accent-600/15 font-bold text-accent-700 dark:text-accent-300'
                            : 'bg-surface-2/80 text-ink-500 dark:bg-surface-3/60 dark:text-ink-400'
                        }`}
                      >
                        {s.title}: {badgeText}
                      </span>
                    );
                  })}
                </div>
                <span>
                  باقی‌مانده: {faDigits(estimate.billing.monthlyRemaining.toLocaleString('en-US'))} از{' '}
                  {faDigits(estimate.billing.monthlyLimit.toLocaleString('en-US'))} توکن
                </span>
              </div>
            </div>
          </div>
        </details>
      )}
    </div>
  );
}

export default VoiceToNoteStudio;
