"use client";

import React from "react";

const JDHeader: React.FC = () => (
  <div className="sticky top-0 z-10 bg-white border-b border-[#E2E8F0]">
    <div className="h-12 px-5 flex items-center justify-between">
      <div className="flex items-center gap-2.5">
        <div className="w-1.5 h-6 bg-[#2557A7] rounded-full" />
        <div>
          <h3 className="text-[15px] leading-[1.35] font-bold text-[#111827]">Job Description</h3>
        </div>
      </div>
      <div className="flex items-center gap-4 text-[12px] text-[#64748B]">
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="w-[11px] h-[11px] rounded-[2px] bg-[#D9F2DF] border border-[#BBF7D0]" />{" "}
          Matched
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="w-[11px] h-[11px] rounded-[2px] bg-[#FDE3E3] border border-[#FECACA]" />{" "}
          Missing
        </span>
      </div>
    </div>
  </div>
);

export default JDHeader;
