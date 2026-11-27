import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
// Module mocks, browser stand-ins and the per-test reset shared by the mock-interview page suites.
import {
  mocks,
  findRole,
  getRole,
  queryRole,
  importLiveSetupPage,
  importLiveStartingPage,
  installMockInterviewPageHarness,
} from "./mockInterviewPageHarness";

// Split from MockInterviewPage.test.tsx so the page suites run in parallel workers (see the harness).

installMockInterviewPageHarness([importLiveSetupPage, importLiveStartingPage]);

// Info screen -> role setup (role, interview type, experience level and a saved
// resume are all required) -> room check -> the interview starts. The consent
// gate from the old flow is gone entirely (POST /consent "no longer gates
// anything" per live-interview.txt) — there's no decline/cancel step anymore.
async function completeRoleSetup() {
  fireEvent.click(getRole("button", /choose your role/i));
  fireEvent.click(getRole("button", "Frontend Developer"));
  const setup = getRole("region", /personalise your mock interview/i);
  fireEvent.click(within(setup).getByText("Technical", { exact: true }));
  fireEvent.click(getRole("button", /^mid/i, setup));
  fireEvent.click(await findRole("radio", /frontend resume/i, setup));
  fireEvent.click(getRole("button", /continue to room check/i, setup));
}

async function completeRoomCheck() {
  fireEvent.click(getRole("button", /test microphone/i));
  await waitFor(() => expect(screen.getByText(/microphone is available/i)).toBeInTheDocument());
  fireEvent.click(getRole("button", /test camera/i));
  await waitFor(() => expect(screen.getByText(/camera preview is working/i)).toBeInTheDocument());
  fireEvent.click(getRole("button", /test speaker/i));
  await waitFor(() => expect(screen.getByText(/speaker test completed/i)).toBeInTheDocument());
  fireEvent.click(screen.getByLabelText(/quiet environment confirmed/i));
  fireEvent.click(getRole("button", /continue to interview setup/i));
}

describe("LiveSetupPage", () => {
  it("persists room-check device selections and invalidates readiness when they change", async () => {
    const LiveSetupPage = await importLiveSetupPage();
    render(<LiveSetupPage />);
    await completeRoleSetup();

    const deviceSelects = Array.from(document.querySelectorAll("select"));
    await waitFor(() => {
      expect(deviceSelects[0].querySelector('option[value="mic-1"]')).not.toBeNull();
      expect(deviceSelects[1].querySelector('option[value="cam-1"]')).not.toBeNull();
    });
    fireEvent.change(deviceSelects[0], { target: { value: "mic-1" } });
    fireEvent.change(deviceSelects[1], { target: { value: "cam-1" } });

    expect(window.sessionStorage.setItem).toHaveBeenCalledWith(
      "mock_interview_device_selection",
      JSON.stringify({ microphoneId: "mic-1", cameraId: "cam-1" }),
    );
    expect(getRole("button", /continue to interview setup/i)).toBeDisabled();
  });

  it("lists parsed resumes together with builder resumes without duplicate entries", async () => {
    mocks.getParsedResumes.mockResolvedValue([
      { resume_id: "parsed-1", file_name: "Parsed Resume.pdf", uploaded_at: "2026-11-20T08:00:00Z" },
      { resume_id: "resume-1", file_name: "Duplicate Resume.pdf" },
    ]);
    const LiveSetupPage = await importLiveSetupPage();
    render(<LiveSetupPage />);

    fireEvent.click(getRole("button", /choose your role/i));
    fireEvent.click(getRole("button", "Frontend Developer"));
    const setup = getRole("region", /personalise your mock interview/i);

    expect(await findRole("radio", /frontend resume/i, setup)).toBeInTheDocument();
    expect(await findRole("radio", /parsed resume/i, setup)).toBeInTheDocument();
    expect(within(setup).getAllByRole("radio")).toHaveLength(2);
    expect(mocks.getParsedResumes).toHaveBeenCalledWith({ skipAuthRedirect: true });
  }, 600_000);

  it("keeps parsed resumes available when the unified resume request fails", async () => {
    mocks.getAllResumesUnified.mockRejectedValue(new Error("Unavailable"));
    mocks.getParsedResumes.mockResolvedValue([{ resume_id: "parsed-1", display_name: "Parsed Resume" }]);
    const LiveSetupPage = await importLiveSetupPage();
    render(<LiveSetupPage />);

    fireEvent.click(getRole("button", /choose your role/i));
    fireEvent.click(getRole("button", "Frontend Developer"));
    const setup = getRole("region", /personalise your mock interview/i);

    expect(await findRole("radio", /parsed resume/i, setup)).toBeInTheDocument();
    expect(within(setup).queryByText(/could not load your saved resumes/i)).not.toBeInTheDocument();
  }, 600_000);

  // One render walks step 1 -> step 2 -> room check and back: each setup costs seconds of re-renders on a loaded runner.
  it("requires an interview type, experience level and resume before the room check, then goes back from the room check to step 2 with the role, type and level kept, and from step 2 to step 1", async () => {
    const LiveSetupPage = await importLiveSetupPage();
    render(<LiveSetupPage />);
    expect(getRole("heading", /get ready for your next interview/i)).toBeInTheDocument();

    fireEvent.click(getRole("button", /choose your role/i));
    expect(getRole("heading", "Choose your interview role")).toBeInTheDocument();
    fireEvent.click(getRole("button", "Frontend Developer"));

    const setup = getRole("region", /personalise your mock interview/i);
    expect(setup).toHaveTextContent("Frontend Developer");
    const proceed = () => getRole("button", /continue to room check/i, setup);
    expect(proceed()).toBeDisabled();

    fireEvent.click(within(setup).getByText("Technical", { exact: true }));
    expect(proceed()).toBeDisabled();
    fireEvent.click(getRole("button", /^mid/i, setup));
    expect(proceed()).toBeDisabled();
    fireEvent.click(await findRole("radio", /frontend resume/i, setup));
    expect(proceed()).toBeEnabled();

    fireEvent.click(proceed());
    expect(getRole("button", /test microphone/i)).toBeInTheDocument();
    expect(await screen.findByRole("img", { name: /connection test passed/i })).toBeInTheDocument();
    expect(mocks.push).not.toHaveBeenCalled();

    fireEvent.click(getRole("button", /back to step 2/i));
    const kept = getRole("region", /personalise your mock interview/i);
    expect(kept).toHaveTextContent("Frontend Developer");
    expect(within(kept).getByText("Technical", { exact: true }).closest("button")).toHaveAttribute("aria-pressed", "true");
    expect(getRole("button", /^mid/i, kept)).toHaveAttribute("aria-pressed", "true");
    expect(await findRole("button", /continue to room check/i, kept)).toBeEnabled();
    // "Back to step 1" is only offered on the role list, not inside a chosen role.
    expect(queryRole("button", /back to step 1/i)).toBeNull();

    fireEvent.click(getRole("button", /back to role selection/i, kept));
    fireEvent.click(getRole("button", /back to step 1/i));
    expect(getRole("heading", /get ready for your next interview/i)).toBeInTheDocument();
  }, 600_000);

  it("stores the fixed interviewer identity without a browser voice field", async () => {
    const LiveSetupPage = await importLiveSetupPage();
    render(<LiveSetupPage />);
    await completeRoleSetup();
    await completeRoomCheck();

    expect(mocks.createLiveSession).not.toHaveBeenCalled();
    expect(window.sessionStorage.setItem).toHaveBeenCalledWith("live_session_params", JSON.stringify({
      session_type: "technical",
      resume_id: "resume-1",
      experience_level: "mid",
      target_role: "Frontend Developer",
      interviewer_index: 0,
      interviewer_slug: "ananya",
      interviewer_name: "Ananya",
      gender: "female",
      session_type_label: "Technical",
    }));
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/live/starting");
  }, 600_000);

  it("sends Technical + Coding to the backend as the technical+coding session type", async () => {
    const LiveSetupPage = await importLiveSetupPage();
    render(<LiveSetupPage />);
    fireEvent.click(getRole("button", /choose your role/i));
    fireEvent.click(getRole("button", "Frontend Developer"));
    const setup = getRole("region", /personalise your mock interview/i);
    fireEvent.click(within(setup).getByText("Technical + Coding", { exact: true }));
    fireEvent.click(getRole("button", /^mid/i, setup));
    fireEvent.click(await findRole("radio", /frontend resume/i, setup));
    fireEvent.click(getRole("button", /continue to room check/i, setup));
    await completeRoomCheck();

    const stored = vi.mocked(window.sessionStorage.setItem).mock.calls.find(([key]) => key === "live_session_params")?.[1];
    expect(JSON.parse(stored as string)).toMatchObject({ session_type: "technical+coding", session_type_label: "Technical + Coding" });
  }, 600_000);

  it("restores a saved setup step only after hydration, so a refresh never causes a hydration mismatch", async () => {
    const { renderToString } = await import("react-dom/server");
    const { hydrateRoot } = await import("react-dom/client");
    const LiveSetupPage = await importLiveSetupPage();
    // The server has no sessionStorage: it renders step 1.
    const html = renderToString(<LiveSetupPage />);
    vi.mocked(window.sessionStorage.getItem).mockImplementation((key: string) => key === "mock_interview_setup_state"
      ? JSON.stringify({ phase: "preflight", sessionType: "Technical", targetRole: "Frontend Developer", selectedResumeId: "resume-1", experienceLevel: "mid" })
      : null);
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);
    const onRecoverableError = vi.fn();
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      await act(async () => { root = hydrateRoot(container, <LiveSetupPage />, { onRecoverableError }); });
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(getRole("button", /test microphone/i, container)).toBeInTheDocument();
    } finally {
      // Not rendered through Testing Library, so cleanup() would not remove it.
      act(() => root?.unmount());
      container.remove();
    }
  }, 600_000);

  it("remembers the in-progress role, experience level and picked resume for a refresh", async () => {
    // Earlier tests leave a picked resume in localStorage, which pre-selects the radio.
    localStorage.removeItem("current_resume_id");
    const LiveSetupPage = await importLiveSetupPage();
    render(<LiveSetupPage />);
    fireEvent.click(getRole("button", /choose your role/i));
    fireEvent.click(getRole("button", "Frontend Developer"));
    const setup = getRole("region", /personalise your mock interview/i);
    fireEvent.click(getRole("button", /^mid/i, setup));
    fireEvent.click(await findRole("radio", /frontend resume/i, setup));

    const saved = vi.mocked(window.sessionStorage.setItem).mock.calls.filter(([key]) => key === "mock_interview_setup_state").at(-1)?.[1];
    expect(JSON.parse(saved as string)).toMatchObject({ phase: "pre-interview", targetRole: "Frontend Developer", experienceLevel: "mid", selectedResumeId: "resume-1" });
  }, 600_000);

  it("does not restore a saved Technical + Coding choice for a role that cannot have a coding round", async () => {
    vi.mocked(window.sessionStorage.getItem).mockImplementation((key: string) => key === "mock_interview_setup_state"
      ? JSON.stringify({ phase: "pre-interview", sessionType: "Technical + Coding", targetRole: "Data Analyst", selectedResumeId: "resume-1", experienceLevel: "mid" })
      : null);
    const LiveSetupPage = await importLiveSetupPage();
    render(<LiveSetupPage />);
    const setup = await findRole("region", /personalise your mock interview/i);
    expect(setup).toHaveTextContent("Data Analyst");
    expect(await findRole("radio", /frontend resume/i, setup)).toBeChecked();
    expect(within(setup).queryByText("Technical + Coding", { exact: true })).not.toBeInTheDocument();
    expect(getRole("button", /continue to room check/i, setup)).toBeDisabled();
  }, 600_000);

  // One render for the three exits: each extra room-check setup costs several seconds on a loaded runner.
  it("stops the camera stream on every way out of the camera check: device list failure, device list still loading, late stream", async () => {
    const LiveSetupPage = await importLiveSetupPage();
    render(<LiveSetupPage />);
    await completeRoleSetup();
    const { getUserMedia, enumerateDevices } = navigator.mediaDevices;
    const camera = () => {
      const stop = vi.fn();
      return { stop, stream: { getTracks: () => [{ stop }] } as unknown as MediaStream };
    };

    // The device list cannot be read: the check fails as before, and the camera is released.
    const failed = camera();
    vi.mocked(getUserMedia).mockResolvedValueOnce(failed.stream);
    vi.mocked(enumerateDevices).mockRejectedValueOnce(new Error("device list unavailable"));
    fireEvent.click(getRole("button", /test camera/i));
    expect(await screen.findByText("Selected camera is unavailable. Choose another device and retry.")).toBeInTheDocument();
    expect(failed.stop).toHaveBeenCalled();

    // Back to step 2 while the device list is still loading: stopped at once, not when (or if) the list answers.
    const loading = camera();
    vi.mocked(getUserMedia).mockResolvedValueOnce(loading.stream);
    let resolveDevices: (devices: MediaDeviceInfo[]) => void = () => {};
    vi.mocked(enumerateDevices).mockImplementationOnce(() => new Promise<MediaDeviceInfo[]>((resolve) => { resolveDevices = resolve; }));
    fireEvent.click(getRole("button", /test camera/i));
    await act(async () => {}); // the stream arrives; the device list is still loading
    fireEvent.click(getRole("button", /back to step 2/i));
    expect(loading.stop).toHaveBeenCalled();
    await act(async () => { resolveDevices([]); });

    // Back to step 2 before the stream arrives: stopped at once, even if the device list never answers.
    fireEvent.click(await findRole("button", /continue to room check/i));
    const late = camera();
    let resolveCamera: (stream: MediaStream) => void = () => {};
    vi.mocked(getUserMedia).mockImplementationOnce(() => new Promise<MediaStream>((resolve) => { resolveCamera = resolve; }));
    vi.mocked(enumerateDevices).mockImplementation(() => new Promise<MediaDeviceInfo[]>(() => {}));
    fireEvent.click(getRole("button", /test camera/i));
    fireEvent.click(getRole("button", /back to step 2/i));
    await act(async () => { resolveCamera(late.stream); });
    expect(late.stop).toHaveBeenCalled();
  }, 600_000);

  it("creates the live session and relays the avatar session in memory, never through storage", async () => {
    mocks.createLiveSession.mockResolvedValue({
      session_id: "created-session",
      ticket_id: "ticket-1",
      ticket_expires_at: "2026-07-17T10:00:00Z",
      ws_url: "/ws",
      avatar: { provider: "simli", session_token: "secret-token", face_id: "f1", transport: "simli-client", audio_input_format: "pcm16;rate=16000", max_session_length: 1200, max_idle_time: 300 },
    });
    vi.mocked(window.sessionStorage.getItem).mockImplementation((key: string) => key === "live_session_params" ? JSON.stringify({
      session_type: "technical",
      resume_id: "resume-1",
      target_role: "Frontend Developer",
      interviewer_index: 0,
      interviewer_slug: "ananya",
      interviewer_name: "Ananya",
      gender: "female",
      session_type_label: "Technical",
    }) : null);

    const LiveStartingPage = await importLiveStartingPage();
    render(<LiveStartingPage />);

    // Only the documented fields go over the wire — enable_streaming_stt,
    // voice and use_orchestrator are retired per live-interview.txt.
    await waitFor(() => expect(mocks.createLiveSession).toHaveBeenCalledWith({
      session_type: "technical",
      resume_id: "resume-1",
      target_role: "Frontend Developer",
    }));

    // session_token is a live credential — never persisted, only relayed
    // in-memory via the context.
    expect(mocks.setPendingAvatarSession).toHaveBeenCalledWith(
      "created-session",
      { provider: "simli", session_token: "secret-token", face_id: "f1", transport: "simli-client", audio_input_format: "pcm16;rate=16000", max_session_length: 1200, max_idle_time: 300 }
    );
    const storedSessionData = vi.mocked(window.sessionStorage.setItem).mock.calls.find(([key]) => key === "live_session_data")?.[1];
    expect(storedSessionData).toBeDefined();
    expect(JSON.parse(storedSessionData as string)).not.toHaveProperty("avatar");

    expect(window.sessionStorage.setItem).toHaveBeenCalledWith("live_session_interviewer", JSON.stringify({
      session_id: "created-session",
      interviewer_index: 0,
      interviewer_name: "Ananya",
      gender: "female",
    }));
    expect(mocks.replace).toHaveBeenCalledWith("/mock-interview/live/created-session");
  });

  it("creates only one live session when React runs the starting effect twice", async () => {
    mocks.createLiveSession.mockResolvedValue({
      session_id: "created-session",
      ticket_id: "ticket-1",
      ticket_expires_at: "2026-11-20T10:00:00Z",
      ws_url: "/ws",
      avatar: null,
    });
    vi.mocked(window.sessionStorage.getItem).mockImplementation((key: string) => key === "live_session_params" ? JSON.stringify({
      session_type: "hr",
      interviewer_index: 0,
      interviewer_slug: "ananya",
      interviewer_name: "Ananya",
      gender: "female",
      session_type_label: "HR",
    }) : null);

    const LiveStartingPage = await importLiveStartingPage();
    render(<React.StrictMode><LiveStartingPage /></React.StrictMode>);

    await waitFor(() => expect(mocks.createLiveSession).toHaveBeenCalledTimes(1));
    expect(mocks.createLiveSession).toHaveBeenCalledWith({ session_type: "hr" });
  });

  it("surfaces create-session failure", async () => {
    mocks.createLiveSession.mockRejectedValue(new Error("network"));
    vi.mocked(window.sessionStorage.getItem).mockImplementation((key: string) => key === "live_session_params" ? JSON.stringify({
      session_type: "hr",
      interviewer_index: 0,
      interviewer_slug: "ananya",
      interviewer_name: "Ananya",
      gender: "female",
      session_type_label: "HR",
    }) : null);

    const LiveStartingPage = await importLiveStartingPage();
    render(<LiveStartingPage />);

    expect(await screen.findByText(/could not create the live interview/i)).toBeInTheDocument();
  });
});
