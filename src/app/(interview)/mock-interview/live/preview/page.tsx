"use client";

import Image from "next/image";
import { useState } from "react";
import { notFound } from "next/navigation";
import { Clock, Maximize2, Mic, MicOff, PhoneOff, Settings, Video, VideoOff, Volume2, VolumeX } from "lucide-react";
import { MOCK_INTERVIEWERS } from "../../_lib/interviewers";
import { isMockInterviewPreviewEnabled } from "../../_lib/livePreview";

export default function MockInterviewLivePreviewPage() {
  // A local design preview with static data, not a real session: production
  // builds answer 404 unless NEXT_PUBLIC_ENABLE_MOCK_INTERVIEW_PREVIEW=true.
  if (!isMockInterviewPreviewEnabled()) notFound();

  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);

  const toggleFullscreen = async () => {
    if (typeof document === "undefined") return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    } catch {
      // Fullscreen can be denied by browser policy; the preview remains usable.
    }
  };

  return (
    <main className="mi-room mi-live-room min-h-screen bg-[#f6f8fb] text-[#172b57]">
      <header className="mi-room-header mi-live-room-header flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={toggleFullscreen} aria-label="Toggle fullscreen preview" title="Toggle fullscreen preview" className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7] focus-visible:ring-offset-2">
            <Image src="/assets/icons/Logo.png" alt="CareerBOT" width={34} height={34} className="rounded-full" />
          </button>
          <span className="text-lg font-bold text-slate-900">Career<span className="text-[#2557a7]">BOT</span></span>
          <span className="hidden h-6 w-px bg-slate-200 sm:block" />
          <span className="hidden text-sm font-medium text-slate-500 sm:block">AI Mock Interview</span>
        </div>
        <div className="flex items-center gap-3"><span className="rounded-lg border border-[#dbe5f5] bg-[#f8fbff] px-3 py-2 text-xs font-semibold text-[#2557a7]">Connected</span><span className="hidden text-sm text-slate-500 md:block">Session: preview</span><span className="flex items-center gap-2 rounded-lg border border-[#dbe5f5] bg-[#f8fbff] px-3 py-1.5 text-[#172b57]"><Clock size={18} aria-hidden="true" className="text-[#0d6efd]" /><span className="flex flex-col leading-none"><strong className="text-sm font-bold tabular-nums">05:15</strong><small className="mt-0.5 text-[9px] font-medium text-slate-500">Time remaining</small></span></span><button type="button" className="rounded-lg bg-red-500 px-4 py-2 text-sm font-bold text-white">End Interview</button></div>
      </header>

      <div className="mi-live-room-content min-h-0 flex-1 overflow-hidden bg-gray-100 px-4 py-6">
        <div className="mx-auto flex h-full w-full max-w-[1680px] flex-col gap-3">
          <div className="mi-live-room-grid grid min-h-0 flex-1 grid-cols-1 gap-[18px] overflow-y-auto lg:grid-cols-[minmax(0,1.65fr)_minmax(420px,1.15fr)_minmax(360px,0.95fr)] lg:overflow-hidden">
            <section className="mi-live-room-stage relative min-h-[280px] overflow-hidden rounded-lg border border-gray-200 bg-gray-950 shadow-[0_16px_48px_rgba(15,23,42,0.10)] lg:min-h-0">
              <Image src={MOCK_INTERVIEWERS[0].src} alt="Ananya, AI interviewer" fill priority sizes="(min-width: 1024px) 48vw, 100vw" className="mi-live-avatar-media object-cover object-top" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/5 to-black/25" aria-hidden="true" />
              <div className="absolute left-4 top-4 flex items-center gap-2 rounded-lg border border-white/20 bg-black/45 px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md"><span className="h-2 w-2 rounded-full bg-emerald-400" />Live interview room</div>
              <div className="absolute bottom-4 left-4 max-w-[min(380px,calc(100%-2rem))] rounded-lg border border-white/15 bg-black/50 px-4 py-3 text-white shadow-xl backdrop-blur-md"><p className="text-lg font-bold">Ananya, AI Interviewer</p><p className="mt-0.5 text-xs font-medium text-white/75">AI Interviewer - HR interview</p></div>
            </section>

            <section className="mi-live-room-conversation flex min-h-0 flex-col gap-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
              <div className="shrink-0 rounded-lg border border-gray-900 bg-gray-950 p-4 text-white"><p className="text-[11px] font-semibold uppercase tracking-wide text-white/45">Current question</p><p className="mt-1 text-sm font-bold text-white">Preview mode</p><div className="mt-3 h-12 max-w-[520px] rounded bg-white/10" aria-hidden="true" /></div>
              <div className="flex shrink-0 items-center justify-between rounded-lg border border-[#2557a7]/15 bg-[#2557a7]/5 px-3 py-2"><p className="text-xs font-semibold uppercase tracking-wide text-[#2557a7]">Ananya is listening</p><span className="flex items-center gap-1" aria-hidden="true">{[18, 30, 22, 38, 26, 34, 20].map((height, index) => <i key={index} className="w-1 rounded-full bg-[#2557a7]" style={{ height }} />)}</span></div>
              <div className="flex min-h-[220px] flex-1 flex-col rounded-lg border border-gray-200 bg-white p-3"><p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Live interview area</p><div className="min-h-0 flex-1 rounded-lg bg-gray-50" aria-hidden="true" /></div>
            </section>

            <aside className="mi-live-interviewee-panel flex min-h-0 flex-col rounded-lg border border-gray-200 bg-white p-3 shadow-sm">
              <div className="mi-live-interviewee-video relative min-h-[220px] flex-1 overflow-hidden rounded-lg bg-gray-950 lg:min-h-0"><div className="absolute inset-0 flex items-center justify-center text-gray-500"><VideoOff size={24} /></div><span className="absolute left-3 top-3 rounded-full bg-black/55 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm"><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-emerald-400" />You</span><button type="button" onClick={toggleFullscreen} className="absolute right-3 top-3 rounded-lg bg-black/55 p-2 text-white backdrop-blur-sm transition hover:bg-black/75" aria-label="Expand interviewee video"><Maximize2 size={15} /></button><div className="absolute bottom-3 left-3 right-3 flex items-center justify-between rounded-lg bg-black/55 px-3 py-2 text-white backdrop-blur-sm"><span className="text-xs font-semibold">Your camera</span><span className="text-[10px] text-white/70">Live</span></div></div>
            </aside>
          </div>

          <div className="mi-live-room-controls shrink-0 rounded-lg border border-gray-200 bg-white px-4 py-3 shadow-sm"><div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
            <button type="button" onClick={() => setIsAudioMuted((muted) => !muted)} className="mi-live-control-button mi-live-control-vertical" aria-pressed={isAudioMuted}><span className="mi-live-control-icon">{isAudioMuted ? <MicOff size={20} /> : <Mic size={20} />}</span><span>{isAudioMuted ? "Unmute" : "Mute"}</span></button>
            <button type="button" onClick={() => setIsVideoMuted((muted) => !muted)} className="mi-live-control-button mi-live-control-vertical" aria-pressed={isVideoMuted}><span className="mi-live-control-icon">{isVideoMuted ? <VideoOff size={20} /> : <Video size={20} />}</span><span>{isVideoMuted ? "Start Video" : "Stop Video"}</span></button>
            <button type="button" onClick={() => setIsAudioMuted((muted) => !muted)} className="mi-live-control-button mi-live-control-vertical" aria-pressed={isAudioMuted}><span className="mi-live-control-icon">{isAudioMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}</span><span>Audio</span></button>
            <button type="button" disabled className="mi-live-control-button mi-live-control-vertical" aria-label="Interview settings unavailable in preview"><span className="mi-live-control-icon"><Settings size={20} /></span><span>Settings</span></button>
            <button type="button" className="mi-live-control-button mi-live-control-vertical mi-live-control-end"><span className="mi-live-control-icon"><PhoneOff size={20} /></span><span>End Interview</span></button>
          </div></div>
        </div>
      </div>
    </main>
  );
}
