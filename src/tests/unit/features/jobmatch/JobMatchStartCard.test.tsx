import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import JobMatchStartCard from "@/modules/b2c/jobmatch/wizard/JobMatchStartCard";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const resume = () => new File(["%PDF"], "Resume.pdf", { type: "application/pdf" });

describe("JobMatchStartCard", () => {
  it("Browse Files opens the file chooser instead of only opening the wizard", () => {
    const onStart = vi.fn();
    const pick = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    render(<JobMatchStartCard mounted onStart={onStart} onFileDrop={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Browse Files/ }));
    expect(pick).toHaveBeenCalledTimes(1);
    expect(onStart).not.toHaveBeenCalled();
  });

  it("a chosen file opens the upload step with that file", () => {
    const onStart = vi.fn();
    const onFileDrop = vi.fn();
    render(<JobMatchStartCard mounted onStart={onStart} onFileDrop={onFileDrop} />);
    const file = resume();
    fireEvent.change(screen.getByLabelText("Browse for a resume file"), { target: { files: [file] } });
    expect(onFileDrop).toHaveBeenCalledWith(file);
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it("a dropped file opens the upload step with that file", () => {
    const onStart = vi.fn();
    const onFileDrop = vi.fn();
    render(<JobMatchStartCard mounted onStart={onStart} onFileDrop={onFileDrop} />);
    const file = resume();
    fireEvent.drop(screen.getByRole("region", { name: "Start matching your resume" }), { dataTransfer: { types: ["Files"], files: [file] } });
    expect(onFileDrop).toHaveBeenCalledWith(file);
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it("clicking the band still opens the wizard (control)", () => {
    const onStart = vi.fn();
    render(<JobMatchStartCard mounted onStart={onStart} onFileDrop={vi.fn()} />);
    fireEvent.click(screen.getByRole("region", { name: "Start matching your resume" }));
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it("without a file handler, Browse Files opens the wizard", () => {
    const onStart = vi.fn();
    render(<JobMatchStartCard mounted onStart={onStart} />);
    fireEvent.click(screen.getByRole("button", { name: /Browse Files/ }));
    expect(onStart).toHaveBeenCalledTimes(1);
  });
});
