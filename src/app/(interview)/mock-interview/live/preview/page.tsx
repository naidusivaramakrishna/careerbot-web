"use client";

import Image from "next/image";
import { useState } from "react";
import { notFound } from "next/navigation";
import { Bot, ChevronRight, Clock, Maximize2, Mic, MicOff, PhoneOff, Settings, Video, VideoOff, Volume2, VolumeX } from "lucide-react";
import { MOCK_INTERVIEWERS } from "@/modules/candidate-features/practice/mock-interview/_lib/interviewers";
import { isMockInterviewPreviewEnabled } from "@/modules/candidate-features/practice/mock-interview/_lib/livePreview";

export default function MockInterviewLivePreviewPage() {
  // A local design preview with static data, not a real session: production
  // builds answer 404 unless NEXT_PUBLIC_ENABLE_MOCK_INTERVIEW_PREVIEW=true.
  if (!isMockInterviewPreviewEnabled()) notFound();

  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isMicMuted, setIsMicMuted] = useState(false);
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
    <main className="mi-room mi-live-room mi-live-session-room">
      <header className="mi-room-header mi-live-room-header">
        <div className="mi-live-header-brand flex items-center gap-3">
          <button type="button" onClick={toggleFullscreen} aria-label="Toggle fullscreen preview" title="Toggle fullscreen preview" className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7] focus-visible:ring-offset-2">
            <Image src="/assets/icons/Logo.png" alt="CareerBOT" width={34} height={34} className="rounded-full" />
          </button>
          <span className="text-lg font-bold text-slate-900">Career<span className="text-[#2557a7]">BOT</span></span>
          <span className="hidden h-6 w-px bg-slate-200 sm:block" aria-hidden="true" />
          <span className="hidden text-sm font-medium text-slate-500 sm:block">AI Mock Interview</span>
          <ChevronRight size={16} className="hidden text-slate-300 sm:block" aria-hidden="true" />
          <span className="mi-live-header-type text-sm font-semibold text-[#102350]">HR Interview</span>
        </div>
        <div className="mi-live-header-actions flex items-center gap-3">
          <span className="mi-session-timer flex items-center gap-2 rounded-lg border border-[#dbe5f5] px-3 py-1.5" aria-label="Time remaining 05:15"><Clock size={18} className="text-[#0d6efd]" aria-hidden="true" /><span className="flex flex-col leading-none"><strong className="tabular-nums">05:15</strong><small>Time remaining</small></span></span>
          <button type="button" className="mi-live-header-end flex items-center gap-2 rounded-lg bg-red-500 px-4 py-2 text-sm font-semibold text-white"><PhoneOff size={17} aria-hidden="true" />End Interview</button>
        </div>
      </header>
      <div className="mi-live-room-content min-h-0 flex-1 overflow-hidden">
        <div className="mi-live-room-grid">
          <div className="mi-live-stage-column">
            <section className="mi-live-room-stage relative overflow-hidden bg-gray-950">
              <Image src={MOCK_INTERVIEWERS[0].src} alt="Ananya, AI interviewer" fill priority sizes="(min-width: 1024px) 66vw, 100vw" className="mi-live-avatar-media object-contain" />
              <div className="mi-live-stage-shade absolute inset-0 bg-linear-to-t from-black/45 via-transparent to-transparent" aria-hidden="true" />
              <div className="mi-live-interviewer-identity absolute left-5 top-5 flex items-center gap-3 rounded-2xl bg-[#0b162a]/80 p-3 text-white backdrop-blur-md"><span className="mi-live-robot-icon flex items-center justify-center rounded-full bg-[#0866e9]"><Bot size={25} aria-hidden="true" /></span><span><strong className="block text-sm">Ananya</strong><small className="block text-xs text-white/75">AI Interviewer</small></span></div>
              <div className="mi-live-speaking-badge absolute right-5 top-5 flex items-center gap-2 rounded-xl bg-[#0b162a]/85 px-3 py-2 text-xs font-semibold text-white backdrop-blur-md"><span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />Preview</div>
              <div className="mi-live-stage-caption absolute bottom-4 left-5 flex max-w-[min(570px,calc(100%-2.5rem))] items-center gap-3 rounded-xl border border-white/20 bg-[#0b162a]/70 px-4 py-3 text-white backdrop-blur-md"><p className="text-sm leading-relaxed">Your live interview question will appear here.</p></div>
            </section>
            <div className="mi-live-room-controls" aria-label="Interview controls preview"><div className="mi-live-controls-list">
              <button type="button" onClick={() => setIsMicMuted((muted) => !muted)} className="mi-live-control-button mi-live-control-vertical" aria-pressed={isMicMuted}><span className="mi-live-control-icon">{isMicMuted ? <MicOff size={20} /> : <Mic size={20} />}</span><span>{isMicMuted ? "Unmute" : "Mute"}</span></button>
              <button type="button" onClick={() => setIsVideoMuted((muted) => !muted)} className="mi-live-control-button mi-live-control-vertical" aria-pressed={isVideoMuted}><span className="mi-live-control-icon">{isVideoMuted ? <VideoOff size={20} /> : <Video size={20} />}</span><span>{isVideoMuted ? "Show self-view" : "Hide self-view"}</span></button>
              <button type="button" onClick={() => setIsAudioMuted((muted) => !muted)} className="mi-live-control-button mi-live-control-vertical" aria-pressed={isAudioMuted}><span className="mi-live-control-icon">{isAudioMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}</span><span>Audio</span></button>
              <button type="button" disabled className="mi-live-control-button mi-live-control-vertical" aria-label="Interview settings unavailable in preview"><span className="mi-live-control-icon"><Settings size={20} /></span><span>Settings</span></button>
              <button type="button" className="mi-live-control-button mi-live-control-vertical mi-live-control-end"><span className="mi-live-control-icon"><PhoneOff size={20} /></span><span>End Interview</span></button>
            </div></div>
          </div>
          <div className="mi-live-side-column">
            <section className="mi-live-room-conversation flex min-h-0 flex-col" aria-label="Interview conversation preview">
              <div className="mi-live-question-card shrink-0"><div className="mi-live-question-meta flex items-center justify-between gap-3"><span>Question preview</span><span className="mi-live-type-pill">HR Interview</span></div><div className="mi-live-question-text"><p className="font-semibold leading-snug text-[#0e1d48]">Your live interview question will appear here.</p></div></div>
              <div className="mi-live-voice-status shrink-0 rounded-xl bg-[#eff5ff] px-4 py-3"><div className="flex items-center gap-3"><span className="mi-live-voice-orb"><Mic size={21} aria-hidden="true" /></span><p className="mi-live-voice-label">Ananya is listening...</p></div></div>
              <div className="mi-live-transcript-card flex min-h-0 flex-1 flex-col"><div className="mi-live-transcript-heading"><h2>Live Transcript</h2></div><div className="mi-live-transcript-scroll min-h-0 flex-1 overflow-y-auto"><p className="mi-live-transcript-placeholder">Transcript will appear during a live interview.</p></div></div>
            </section>
            <aside className="mi-live-interviewee-panel" aria-label="Your camera preview"><div className="mi-live-interviewee-video relative overflow-hidden rounded-xl bg-gray-950"><div className="absolute inset-0 flex items-center justify-center text-gray-500"><VideoOff size={24} /></div><span className="absolute left-3 top-3 rounded-full bg-black/55 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm"><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-emerald-400" />You</span><button type="button" onClick={toggleFullscreen} className="absolute right-3 top-3 rounded-lg bg-black/55 p-2 text-white backdrop-blur-sm transition hover:bg-black/75" aria-label="Expand interviewee video"><Maximize2 size={15} /></button></div></aside>
          </div>
        </div>
      </div>
    </main>
  );
}
